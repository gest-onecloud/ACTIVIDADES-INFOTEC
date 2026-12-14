<?php
declare(strict_types=1);

date_default_timezone_set('America/Mexico_City');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('X-Content-Type-Options: nosniff');

const NONCE_TTL = 600;
const MAX_ENC_CHUNKS = 64;
const SUPER_ADMIN_EMAIL = 'tutor.cpfia34@infotec.mx';
const ADMIN_MAX_ATTEMPTS = 5;
const ADMIN_LOCKOUT_SEC = 300;

const COURSE_SCHEDULE = [
    'C1' => ['start' => '2026-08-24', 'end' => '2026-08-30', 'name' => 'Introducción a Ciberseguridad'],
    'C2' => ['start' => '2026-08-31', 'end' => '2026-09-20', 'name' => 'Conceptos básicos de redes'],
    'C3' => ['start' => '2026-09-21', 'end' => '2026-10-11', 'name' => 'Dispositivos de Red y Configuración Inicial'],
    'C4' => ['start' => '2026-10-12', 'end' => '2026-11-01', 'name' => 'Seguridad de Terminales'],
    'C5' => ['start' => '2026-11-02', 'end' => '2026-11-29', 'name' => 'Defensa de la Red'],
    'C6' => ['start' => '2026-11-30', 'end' => '2026-12-13', 'name' => 'Administración de Amenazas Cibernéticas'],
    'C7' => ['start' => '2026-12-14', 'end' => '2026-12-23', 'name' => 'Examen Final (CS7)'],
];

const COURSE_KEYS = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7'];
const PROGRAM_FINAL_CLOSE = '2026-12-23';
const CURRENT_RULES_VERSION = 2;

function respond(array $payload, int $status = 200): void {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function now_cdmx(): string {
    return date('Y-m-d H:i:s');
}

function try_prepare_dir(string $dir): bool {
    if (!@is_dir($dir)) {
        if (!@mkdir($dir, 0750, true) && !@is_dir($dir)) {
            return false;
        }
    }
    if (!@is_writable($dir)) {
        return false;
    }
    $probe = $dir . '/.rw_probe_' . bin2hex(random_bytes(4));
    $fp = @fopen($probe, 'wb');
    if (!$fp) {
        return false;
    }
    fclose($fp);
    @unlink($probe);
    return true;
}

function harden_local_private_dir(string $dir): void {
    $htaccessPath = $dir . '/.htaccess';
    if (!file_exists($htaccessPath)) {
        $rules = "Options -Indexes\n"
            . "<IfModule mod_authz_core.c>\n"
            . "  Require all denied\n"
            . "</IfModule>\n"
            . "<IfModule !mod_authz_core.c>\n"
            . "  Order allow,deny\n"
            . "  Deny from all\n"
            . "</IfModule>\n";
        @file_put_contents($htaccessPath, $rules, LOCK_EX);
    }
    $indexPhpPath = $dir . '/index.php';
    if (!file_exists($indexPhpPath)) {
        @file_put_contents($indexPhpPath, "<?php\nhttp_response_code(403);\nexit;\n", LOCK_EX);
    }
}

function resolve_data_dir(): string {
    $outsideDir = dirname(__DIR__) . '/nd_private_data';
    if (try_prepare_dir($outsideDir)) {
        return $outsideDir;
    }
    $localDir = __DIR__ . '/_private_data';
    if (!try_prepare_dir($localDir)) {
        respond(['ok' => false, 'error' => 'No se pudo inicializar el almacenamiento privado seguro.'], 500);
    }
    harden_local_private_dir($localDir);
    return $localDir;
}

function ensure_rsa_keypair(string $dataDir): array {
    $privPath = $dataDir . '/rsa_private.pem';
    $pubPath = $dataDir . '/rsa_public.pem';
    $lockPath = $dataDir . '/rsa.lock';

    $lockFp = fopen($lockPath, 'c+');
    if ($lockFp) {
        flock($lockFp, LOCK_EX);
    }
    try {
        if (file_exists($privPath) && file_exists($pubPath)) {
            $privPem = (string)file_get_contents($privPath);
            $pubPem = (string)file_get_contents($pubPath);
            $testKey = @openssl_pkey_get_private($privPem);
            if ($testKey !== false && str_contains($pubPem, 'BEGIN PUBLIC KEY')) {
                return ['private' => $privPem, 'public' => $pubPem];
            }
        }
        respond(['ok' => false, 'error' => 'Llaves RSA no inicializadas en el servidor.'], 500);
    } finally {
        if ($lockFp) {
            flock($lockFp, LOCK_UN);
            fclose($lockFp);
        }
    }
}

function admin_auth_file(string $dataDir): string {
    return $dataDir . '/admin_auth.json';
}

function read_admin_auth(string $dataDir): ?array {
    $file = admin_auth_file($dataDir);
    if (!file_exists($file)) {
        return null;
    }
    $raw = @file_get_contents($file);
    $parsed = $raw ? json_decode($raw, true) : null;
    if (!is_array($parsed) || empty($parsed['password_hash'])) {
        return null;
    }
    return $parsed;
}

function admin_rate_limit_file(string $dataDir): string {
    return $dataDir . '/admin_rate_limit.json';
}

function with_admin_rate_limit(string $dataDir, callable $fn) {
    $file = admin_rate_limit_file($dataDir);
    $fp = fopen($file, 'c+');
    if (!$fp) {
        respond(['ok' => false, 'error' => 'Error al verificar intentos de autenticación.'], 500);
    }
    flock($fp, LOCK_EX);
    try {
        $raw = stream_get_contents($fp);
        $state = $raw ? json_decode($raw, true) : null;
        if (!is_array($state)) {
            $state = ['attempts' => 0, 'locked_until' => 0];
        }
        $now = time();
        if ((int)($state['locked_until'] ?? 0) > 0 && (int)$state['locked_until'] <= $now) {
            $state['attempts'] = 0;
            $state['locked_until'] = 0;
        }
        $result = $fn($state, $now);
        rewind($fp);
        ftruncate($fp, 0);
        fwrite($fp, json_encode($state, JSON_UNESCAPED_UNICODE));
        fflush($fp);
        @chmod($file, 0600);
        return $result;
    } finally {
        flock($fp, LOCK_UN);
        fclose($fp);
    }
}

function seguimiento_history_file(string $dataDir): string {
    return $dataDir . '/seguimiento_history.json';
}

function backup_seguimiento_history(string $dataDir, string $historyFile, string $reason = 'manual'): ?string {
    if (!file_exists($historyFile)) {
        return null;
    }
    $raw = @file_get_contents($historyFile);
    if (!is_string($raw) || trim($raw) === '') {
        return null;
    }
    $backupDir = $dataDir . '/backups';
    if (!try_prepare_dir($backupDir)) {
        return null;
    }
    if (basename($dataDir) === '_private_data') {
        harden_local_private_dir($backupDir);
    }
    $safeReason = preg_replace('/[^a-zA-Z0-9_-]+/', '', $reason) ?: 'op';
    $stamp = date('Ymd_His');
    $backupName = "seguimiento_history_{$stamp}_{$safeReason}.json";
    $backupPath = $backupDir . '/' . $backupName;
    if (file_exists($backupPath)) {
        $backupName = "seguimiento_history_{$stamp}_" . substr(bin2hex(random_bytes(3)), 0, 6) . "_{$safeReason}.json";
        $backupPath = $backupDir . '/' . $backupName;
    }
    if (@file_put_contents($backupPath, $raw, LOCK_EX) === false) {
        return null;
    }
    @chmod($backupPath, 0600);

    $existing = glob($backupDir . '/seguimiento_history_*.json');
    if (is_array($existing) && count($existing) > 5) {
        usort($existing, static function (string $a, string $b): int {
            $mt = (@filemtime($b) ?: 0) <=> (@filemtime($a) ?: 0);
            return $mt !== 0 ? $mt : strcmp($b, $a);
        });
        foreach (array_slice($existing, 5) as $oldFile) {
            @unlink($oldFile);
        }
    }
    return $backupName;
}

function read_history_unlocked(string $file): array {
    if (!file_exists($file)) {
        return [
            'version' => 1,
            'rules_version' => CURRENT_RULES_VERSION,
            'integrity_migrated' => CURRENT_RULES_VERSION,
            'roster' => [],
            'weeks' => [],
            'updated_at' => '',
        ];
    }
    $raw = @file_get_contents($file);
    $parsed = $raw ? json_decode($raw, true) : null;
    if (!is_array($parsed)) {
        return [
            'version' => 1,
            'rules_version' => CURRENT_RULES_VERSION,
            'integrity_migrated' => CURRENT_RULES_VERSION,
            'roster' => [],
            'weeks' => [],
            'updated_at' => '',
        ];
    }
    if (!isset($parsed['roster']) || !is_array($parsed['roster'])) {
        $parsed['roster'] = [];
    }
    if (!isset($parsed['weeks']) || !is_array($parsed['weeks'])) {
        $parsed['weeks'] = [];
    }
    return $parsed;
}

function serialize_history_payload(array $history): array {
    $out = $history;
    if (!isset($out['version'])) $out['version'] = 1;
    if (!isset($out['updated_at'])) $out['updated_at'] = '';

    $rosterOut = [];
    if (!empty($out['roster']) && is_array($out['roster'])) {
        foreach ($out['roster'] as $em => $rInfo) {
            if (!is_array($rInfo)) continue;
            $rCopy = $rInfo;
            $rCopy['completion_weeks'] = (!empty($rInfo['completion_weeks']) && is_array($rInfo['completion_weeks']))
                ? $rInfo['completion_weeks']
                : new \stdClass();
            $rosterOut[(string)$em] = $rCopy;
        }
    }
    $out['roster'] = count($rosterOut) > 0 ? $rosterOut : new \stdClass();

    $weeksOut = [];
    if (!empty($out['weeks']) && is_array($out['weeks'])) {
        foreach ($out['weeks'] as $wkKey => $wkObj) {
            if (!is_array($wkObj)) continue;
            $wkCopy = $wkObj;
            $wkCopy['files_meta'] = array_values(is_array($wkObj['files_meta'] ?? null) ? $wkObj['files_meta'] : []);
            $wkCopy['course_module_headers'] = (!empty($wkObj['course_module_headers']) && is_array($wkObj['course_module_headers']))
                ? $wkObj['course_module_headers']
                : new \stdClass();
            $studentsOut = [];
            if (!empty($wkObj['students']) && is_array($wkObj['students'])) {
                foreach ($wkObj['students'] as $em => $stObj) {
                    if (!is_array($stObj)) continue;
                    $stCopy = $stObj;
                    $coursesOut = [];
                    if (!empty($stObj['courses']) && is_array($stObj['courses'])) {
                        foreach ($stObj['courses'] as $cKey => $cObj) {
                            if (!is_array($cObj)) continue;
                            $cCopy = $cObj;
                            if (isset($cCopy['modules']) && is_array($cCopy['modules'])) {
                                $cCopy['modules'] = count($cCopy['modules']) > 0 ? $cCopy['modules'] : new \stdClass();
                            } elseif (!isset($cCopy['modules']) || !is_object($cCopy['modules'])) {
                                $cCopy['modules'] = new \stdClass();
                            }
                            $coursesOut[(string)$cKey] = $cCopy;
                        }
                    }
                    $stCopy['courses'] = count($coursesOut) > 0 ? $coursesOut : new \stdClass();
                    $studentsOut[(string)$em] = $stCopy;
                }
            }
            $wkCopy['students'] = count($studentsOut) > 0 ? $studentsOut : new \stdClass();
            $weeksOut[(string)$wkKey] = $wkCopy;
        }
    }
    $out['weeks'] = count($weeksOut) > 0 ? $weeksOut : new \stdClass();
    return $out;
}

function rebuild_roster_from_weeks(array &$history): void {
    $oldRoster = is_array($history['roster'] ?? null) ? $history['roster'] : [];
    $weeks = is_array($history['weeks'] ?? null) ? $history['weeks'] : [];
    ksort($weeks, SORT_NUMERIC);
    $history['weeks'] = $weeks;

    $newRoster = [];
    foreach ($weeks as $wkKey => $wkObj) {
        if (!is_array($wkObj)) continue;
        $wkNum = (int)$wkKey;
        $wkLabel = 'Sem ' . $wkNum;
        $students = is_array($wkObj['students'] ?? null) ? $wkObj['students'] : [];
        foreach ($students as $emailKey => $stObj) {
            if (!is_array($stObj)) continue;
            $email = mb_strtolower(trim((string)($stObj['email'] ?? $emailKey)), 'UTF-8');
            if ($email === '') continue;
            $prev = is_array($oldRoster[$email] ?? null) ? $oldRoster[$email] : [];
            if (!isset($newRoster[$email])) {
                $newRoster[$email] = [
                    'email' => $email,
                    'name' => (string)($prev['name'] ?? ''),
                    'first_name' => (string)($prev['first_name'] ?? ''),
                    'last_name' => (string)($prev['last_name'] ?? ''),
                    'academy_id' => (string)($prev['academy_id'] ?? ''),
                    'verified' => (string)($prev['verified'] ?? ''),
                    'first_week' => $wkNum,
                    'completion_weeks' => [],
                ];
            } else {
                $newRoster[$email]['first_week'] = min((int)$newRoster[$email]['first_week'], $wkNum);
            }
            $stName = trim((string)($stObj['name'] ?? ''));
            $stAcad = trim((string)($stObj['academy_id'] ?? ''));
            $stVer = normalize_verified((string)($stObj['verified'] ?? ''));
            if ($stName !== '') $newRoster[$email]['name'] = $stName;
            if ($stAcad !== '') $newRoster[$email]['academy_id'] = $stAcad;
            if ($stVer !== '') $newRoster[$email]['verified'] = $stVer;
            if ($newRoster[$email]['name'] === '') $newRoster[$email]['name'] = $email;

            foreach (COURSE_KEYS as $cKey) {
                $code = (string)($stObj['courses'][$cKey]['code'] ?? '-');
                if ($code === 'CC' && empty($newRoster[$email]['completion_weeks'][$cKey])) {
                    $newRoster[$email]['completion_weeks'][$cKey] = $wkLabel;
                }
            }
        }
    }
    $history['roster'] = $newRoster;
}

function start_nd_session(): void {
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https');
    session_name('ND_CYBER_SESS');
    session_set_cookie_params([
        'lifetime' => 7200,
        'path' => '/',
        'httponly' => true,
        'samesite' => $isHttps ? 'None' : 'Lax',
        'secure' => $isHttps,
    ]);
    session_start();
}

function verify_same_origin(): void {
    $host = strtolower((string)($_SERVER['HTTP_HOST'] ?? ''));
    if ($host === '') {
        return;
    }
    $origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
    $referer = (string)($_SERVER['HTTP_REFERER'] ?? '');
    $headerUrl = $origin !== '' ? $origin : $referer;
    if ($headerUrl === '') {
        return;
    }
    $parsedHost = strtolower((string)(parse_url($headerUrl, PHP_URL_HOST) ?? ''));
    $parsedPort = parse_url($headerUrl, PHP_URL_PORT);
    $full = $parsedPort ? "{$parsedHost}:{$parsedPort}" : $parsedHost;
    if ($parsedHost !== '' && $parsedHost !== $host && $full !== $host) {
        respond(['ok' => false, 'error' => 'Origen de solicitud no autorizado.'], 403);
    }
}

function check_and_record_nonce(string $nonceFile, string $reqId): bool {
    if (!preg_match('/^[a-fA-F0-9_-]{16,64}$/', $reqId)) {
        return false;
    }
    $fp = fopen($nonceFile, 'c+');
    if (!$fp) {
        return false;
    }
    flock($fp, LOCK_EX);
    try {
        $raw = stream_get_contents($fp);
        $map = json_decode($raw ?: '{}', true);
        if (!is_array($map)) {
            $map = [];
        }
        $nowTs = time();
        foreach ($map as $k => $ts) {
            if (($nowTs - (int)$ts) > NONCE_TTL) {
                unset($map[$k]);
            }
        }
        if (isset($map[$reqId])) {
            return false;
        }
        $map[$reqId] = $nowTs;
        rewind($fp);
        ftruncate($fp, 0);
        fwrite($fp, json_encode($map));
        fflush($fp);
        return true;
    } finally {
        flock($fp, LOCK_UN);
        fclose($fp);
    }
}

function normalize_course_key(string $raw): string {
    $u = strtoupper(trim($raw));
    if ($u === 'CS7' || $u === 'C7') return 'C7';
    if (preg_match('/^CS?([1-7])$/', $u, $m)) {
        return 'C' . $m[1];
    }
    return '';
}

function normalize_status_code(string $raw): array {
    $v = mb_strtoupper(trim($raw), 'UTF-8');
    $v = str_replace(['Á', 'É', 'Í', 'Ó', 'Ú', 'Ü'], ['A', 'E', 'I', 'O', 'U', 'U'], $v);
    if ($v === '' || $v === '-' || $v === 'N/A') {
        return ['code' => '-', 'raw' => ''];
    }
    if (str_contains($v, 'COMPLET') || str_contains($v, 'APROBAD') || str_contains($v, 'PASSED')) {
        return ['code' => 'CC', 'raw' => 'CURSO COMPLETADO'];
    }
    if (str_contains($v, 'BAJA') || str_contains($v, 'DROPPED') || str_contains($v, 'WITHDRAWN') || str_contains($v, 'UNENROLLED') || str_contains($v, 'REMOVED')) {
        return ['code' => 'DB', 'raw' => 'DADO DE BAJA'];
    }
    if (str_contains($v, 'INSCRIT') || str_contains($v, 'ENROLLED') || str_contains($v, 'ACTIVO') || str_contains($v, 'ACTIVE')) {
        return ['code' => 'IC', 'raw' => 'INSCRITO'];
    }
    if (str_contains($v, 'INVITAD') || str_contains($v, 'INVITED') || str_contains($v, 'PENDIENTE') || str_contains($v, 'PENDING')) {
        return ['code' => 'IV', 'raw' => 'INVITADO'];
    }
    return ['code' => '-', 'raw' => trim($raw)];
}

function normalize_verified(string $raw): string {
    $v = mb_strtoupper(trim($raw), 'UTF-8');
    $v = str_replace(['Í'], ['I'], $v);
    if ($v === 'SI' || $v === 'YES' || $v === 'TRUE' || $v === '1') return 'SI';
    if ($v === 'NO' || $v === 'FALSE' || $v === '0') return 'NO';
    return $v !== '' ? $v : '';
}

function normalize_grade($val): ?float {
    if ($val === null || $val === '' || $val === '-' || $val === 'N/A') {
        return null;
    }
    if (is_numeric($val)) {
        $num = (float)$val;
        return round(max(0.0, min(100.0, $num)), 1);
    }
    $str = trim((string)$val);
    $str = str_replace(['%', ','], ['', '.'], $str);
    if ($str === '' || !is_numeric($str)) {
        return null;
    }
    return round(max(0.0, min(100.0, (float)$str)), 1);
}

function get_effective_course_grade(?array $c): ?float {
    if (!is_array($c)) return null;
    $clamp = static function ($v): ?float {
        if ($v === null || !is_numeric($v)) return null;
        return round(max(0.0, min(100.0, (float)$v)), 1);
    };
    $cg = $clamp($c['class_grade'] ?? null);
    $av = $clamp($c['average'] ?? null);
    $fe = $clamp($c['final_exam'] ?? null);

    $modVals = [];
    $modMax = null;
    if (isset($c['modules']) && is_array($c['modules'])) {
        foreach ($c['modules'] as $mVal) {
            $mn = $clamp($mVal);
            if ($mn !== null) {
                $modVals[] = $mn;
                if ($modMax === null || $mn > $modMax) {
                    $modMax = $mn;
                }
            }
        }
    }
    $modAvg = count($modVals) > 0 ? round(array_sum($modVals) / count($modVals), 1) : null;

    if ($cg !== null && $cg > 0.0) return $cg;
    if ($av !== null && $av > 0.0) return $av;
    if ($fe !== null && $fe > 0.0) return $fe;
    if ($modAvg !== null && $modMax !== null && $modMax > 0.0) return $modAvg;
    if ($cg !== null) return $cg;
    if ($av !== null) return $av;
    if ($fe !== null) return $fe;
    if ($modAvg !== null) return $modAvg;
    return null;
}

function classify_student_week(array $studentRecord, string $cutoffDate): array {
    $courses = $studentRecord['courses'] ?? [];
    $verified = (string)($studentRecord['verified'] ?? '');

    $countCC = 0;
    $countIC = 0;
    $countIV = 0;
    $countDB = 0;

    $gradeSum = 0.0;
    $evaluatedCount = 0;
    $hasClassGradeGt0 = false;
    $hasPartialGt0 = false;
    $hasNonCCPositiveActivity = false;

    $dueCourses = [];
    $endedCourses = [];
    foreach (COURSE_SCHEDULE as $cKey => $win) {
        if ($cutoffDate >= $win['start']) {
            $dueCourses[] = $cKey;
        }
        if ($cutoffDate > $win['end']) {
            $endedCourses[] = $cKey;
        }
    }
    if (empty($dueCourses)) {
        $dueCourses = ['C1'];
    }

    $icOnlyInCurrentOrFuture = true;

    foreach (COURSE_KEYS as $cKey) {
        $c = $courses[$cKey] ?? null;
        if (!is_array($c)) {
            continue;
        }
        $code = (string)($c['code'] ?? '-');
        if ($code === 'CC') $countCC++;
        elseif ($code === 'IC') $countIC++;
        elseif ($code === 'IV') $countIV++;
        elseif ($code === 'DB') $countDB++;

        $cg = isset($c['class_grade']) && is_numeric($c['class_grade'])
            ? round(max(0.0, min(100.0, (float)$c['class_grade'])), 1)
            : null;
        $av = isset($c['average']) && is_numeric($c['average'])
            ? round(max(0.0, min(100.0, (float)$c['average'])), 1)
            : null;
        $fe = isset($c['final_exam']) && is_numeric($c['final_exam'])
            ? round(max(0.0, min(100.0, (float)$c['final_exam'])), 1)
            : null;

        $coursePositive = ($cg !== null && $cg > 0.0) || ($av !== null && $av > 0.0) || ($fe !== null && $fe > 0.0);
        if ($cg !== null && $cg > 0.0) {
            $hasClassGradeGt0 = true;
        }
        if (($av !== null && $av > 0.0) || ($fe !== null && $fe > 0.0)) {
            $hasPartialGt0 = true;
        }
        $modules = $c['modules'] ?? [];
        if (is_array($modules)) {
            foreach ($modules as $mVal) {
                if ($mVal !== null && is_numeric($mVal) && (float)$mVal > 0.0) {
                    $hasPartialGt0 = true;
                    $coursePositive = true;
                    break;
                }
            }
        }
        if ($coursePositive && $code !== 'CC') {
            $hasNonCCPositiveActivity = true;
        }

        $grade = get_effective_course_grade($c);
        if ($grade !== null) {
            $gradeSum += $grade;
            $evaluatedCount++;
        }

        if ($code === 'IC' && in_array($cKey, $endedCourses, true)) {
            $icOnlyInCurrentOrFuture = false;
        }
    }

    $hasPositiveActivity = $hasClassGradeGt0 || $hasPartialGt0;
    $lastEnded = !empty($endedCourses) ? $endedCourses[count($endedCourses) - 1] : null;
    $completedLatestEnded = $lastEnded !== null && (($courses[$lastEnded]['code'] ?? '-') === 'CC');
    $avgGrade = $evaluatedCount > 0 ? round($gradeSum / $evaluatedCount, 1) : 0.0;

    if ($avgGrade >= 70.0) {
        $alert = 'En tiempo';
    } elseif ($avgGrade >= 60.0) {
        $alert = 'Rezagado';
    } else {
        $alert = 'Crítico';
    }

    // 6 Estatus Operativos (En riesgo / Rezagado se desglosa dentro de Activo)
    if ($countDB > 0 && $countCC === 0 && !$hasPositiveActivity) {
        $status = 'Baja temporal o definitiva';
    } elseif ($countCC === 0 && $countIC === 0 && $countIV > 0 && !$hasPositiveActivity) {
        $status = 'Ausente';
    } elseif ($countCC === 0 && $countIC > 0 && !$hasPositiveActivity) {
        if ($verified === 'NO' || $icOnlyInCurrentOrFuture) {
            $status = 'Inscrito pendiente';
        } else {
            $status = 'Inactivo';
        }
    } elseif (
        ($cutoffDate > PROGRAM_FINAL_CLOSE && $countCC < count(COURSE_KEYS) && ($countCC > 0 || $countIC > 0))
        || ($countCC >= 1 && $countIC === 0 && !$hasNonCCPositiveActivity && !$completedLatestEnded && count($endedCourses) > 0 && $countCC < count($endedCourses))
    ) {
        $status = 'Inconcluso';
    } elseif ($countCC >= 1 || $hasPositiveActivity) {
        $status = 'Activo';
    } elseif ($countIC > 0) {
        $status = 'Inactivo';
    } else {
        $status = 'Ausente';
    }

    return [
        'status_operativo' => $status,
        'alert' => $alert,
        'evaluated_count' => $evaluatedCount,
        'avg_grade' => $avgGrade,
        'has_cc' => $countCC > 0,
        'has_class_grade_gt0' => $hasClassGradeGt0,
        'has_partial_gt0' => $hasPartialGt0,
    ];
}

function promote_gradebook_completion(array &$weekData): void {
    if (!isset($weekData['students']) || !is_array($weekData['students'])) {
        $weekData['students'] = [];
        return;
    }
    $numericModulesByCourse = [];
    foreach (COURSE_KEYS as $cKey) {
        $numericCols = [];
        foreach ($weekData['students'] as $st) {
            if (!is_array($st)) continue;
            $mods = $st['courses'][$cKey]['modules'] ?? null;
            if (!is_array($mods)) continue;
            foreach ($mods as $mName => $mVal) {
                if ($mVal !== null && $mVal !== '' && is_numeric($mVal)) {
                    $numericCols[(string)$mName] = true;
                }
            }
        }
        $numericModulesByCourse[$cKey] = array_keys($numericCols);
    }

    foreach ($weekData['students'] as $emailKey => &$st) {
        if (!is_array($st)) {
            $st = [
                'email' => (string)$emailKey,
                'name' => (string)$emailKey,
                'academy_id' => '',
                'verified' => '',
                'courses' => [],
            ];
        }
        if (!isset($st['email']) || $st['email'] === '') {
            $st['email'] = (string)$emailKey;
        }
        if (!isset($st['name'])) $st['name'] = (string)$st['email'];
        if (!isset($st['academy_id'])) $st['academy_id'] = '';
        $st['verified'] = normalize_verified((string)($st['verified'] ?? ''));
        if (!isset($st['courses']) || !is_array($st['courses'])) {
            $st['courses'] = [];
            continue;
        }
        foreach (COURSE_KEYS as $cKey) {
            if (!isset($st['courses'][$cKey]) || !is_array($st['courses'][$cKey])) continue;
            $c = &$st['courses'][$cKey];
            $rawCode = (string)($c['code'] ?? '-');
            if ($rawCode === '' || !in_array($rawCode, ['CC', 'IC', 'IV', 'DB', '-'], true)) {
                $norm = normalize_status_code($rawCode);
                $c['code'] = $norm['code'];
                if (empty($c['status_raw']) && $norm['raw'] !== '') {
                    $c['status_raw'] = $norm['raw'];
                }
            } else {
                $c['code'] = $rawCode;
            }
            if (!isset($c['status_raw'])) $c['status_raw'] = '';
            if (!isset($c['invitation_date'])) $c['invitation_date'] = '';
            if (!isset($c['enrollment_date'])) $c['enrollment_date'] = '';

            $cg = normalize_grade($c['class_grade'] ?? null);
            $av = normalize_grade($c['average'] ?? null);
            $fe = normalize_grade($c['final_exam'] ?? null);
            if ($cg === null && $av !== null) {
                $cg = $av;
            }
            $c['class_grade'] = $cg;
            $c['average'] = $av;
            $c['final_exam'] = $fe;

            $cleanMods = [];
            if (isset($c['modules']) && is_array($c['modules'])) {
                foreach ($c['modules'] as $mName => $mVal) {
                    $cleanMods[(string)$mName] = normalize_grade($mVal);
                }
            }
            $c['modules'] = count($cleanMods) > 0 ? $cleanMods : new \stdClass();

            $code = (string)$c['code'];
            if ($code === 'CC' || $code === 'DB') {
                unset($c);
                continue;
            }
            $gbCompleted = !empty($c['gradebook_completed']);
            $effectiveGrade = $cg ?? $av;
            $passedWithExam = ($fe !== null && $fe >= 70.0 && $effectiveGrade !== null && $effectiveGrade >= 70.0);

            $allModsCompleted = false;
            $reqMods = $numericModulesByCourse[$cKey] ?? [];
            if ($fe === null && $effectiveGrade !== null && $effectiveGrade >= 70.0 && count($reqMods) > 0) {
                $allModsCompleted = true;
                $modsMap = is_array($cleanMods) ? $cleanMods : [];
                foreach ($reqMods as $mKey) {
                    if (!isset($modsMap[$mKey]) || $modsMap[$mKey] === null || !is_numeric($modsMap[$mKey])) {
                        $allModsCompleted = false;
                        break;
                    }
                }
            }

            if ($gbCompleted || $passedWithExam || $allModsCompleted) {
                $c['code'] = 'CC';
                $c['status_raw'] = 'CURSO COMPLETADO';
            } elseif (($code === '-' || $code === '') && get_effective_course_grade($c) !== null) {
                $c['code'] = 'IC';
                if (empty($c['status_raw'])) {
                    $c['status_raw'] = 'INSCRITO';
                }
            }
            unset($c);
        }
    }
    unset($st);
}

function recompute_week_aggregates(array &$weekData): void {
    promote_gradebook_completion($weekData);
    $statusCounts = [
        'Activo' => 0,
        'En riesgo / Rezagado' => 0,
        'Inactivo' => 0,
        'Inscrito pendiente' => 0,
        'Ausente' => 0,
        'Inconcluso' => 0,
        'Baja temporal o definitiva' => 0,
    ];
    $courseCounts = [];
    foreach (COURSE_KEYS as $cKey) {
        $courseCounts[$cKey] = [
            'CC' => 0,
            'IC' => 0,
            'IV' => 0,
            'DB' => 0,
            'assigned' => 0,
            'grade_sum' => 0.0,
            'grade_cnt' => 0,
            'eval_sum' => 0.0,
            'eval_cnt' => 0,
        ];
    }

    $activosEnTiempo = 0;
    $activosEnRiesgo = 0;
    $cutoffDate = (string)($weekData['cutoff_date'] ?? '2026-12-09');
    if (!isset($weekData['files_meta']) || !is_array($weekData['files_meta'])) {
        $weekData['files_meta'] = [];
    }
    if (!isset($weekData['course_module_headers']) || !is_array($weekData['course_module_headers'])) {
        $weekData['course_module_headers'] = [];
    }
    foreach ($weekData['students'] as $email => &$st) {
        $metrics = classify_student_week($st, $cutoffDate);
        $st['status_operativo'] = $metrics['status_operativo'];
        $st['alert'] = $metrics['alert'];
        $st['evaluated_count'] = $metrics['evaluated_count'];
        $st['avg_grade'] = $metrics['avg_grade'];

        $globalSum7 = 0.0;
        $concluidosCount = 0;

        $op = $metrics['status_operativo'];
        if (!isset($statusCounts[$op])) {
            $statusCounts[$op] = 0;
        }
        $statusCounts[$op]++;
        if ($op === 'Activo') {
            if ($metrics['alert'] === 'En tiempo') {
                $activosEnTiempo++;
            } else {
                $activosEnRiesgo++;
            }
        }

        foreach (COURSE_KEYS as $cKey) {
            $c = $st['courses'][$cKey] ?? null;
            if (!is_array($c)) continue;
            $code = (string)($c['code'] ?? '-');
            if (in_array($code, ['CC', 'IC', 'IV', 'DB'], true)) {
                $courseCounts[$cKey][$code]++;
                $courseCounts[$cKey]['assigned']++;
            }
            $g = get_effective_course_grade($c);
            if ($code === 'CC' || ($g !== null && $g >= 70.0)) {
                $concluidosCount++;
            }
            if ($g !== null) {
                $gf = (float)$g;
                $globalSum7 += $gf;
                $courseCounts[$cKey]['grade_sum'] += $gf;
                $courseCounts[$cKey]['grade_cnt']++;
                if ($gf > 0.0) {
                    $courseCounts[$cKey]['eval_sum'] += $gf;
                    $courseCounts[$cKey]['eval_cnt']++;
                }
            }
        }
        $st['concluidos_count'] = $concluidosCount;
        $st['global_sum_7'] = round($globalSum7, 1);
        $st['global_avg_7'] = round($globalSum7 / count(COURSE_KEYS), 1);
    }
    unset($st);

    foreach (COURSE_KEYS as $cKey) {
        $cnt = $courseCounts[$cKey]['grade_cnt'];
        $evalCnt = $courseCounts[$cKey]['eval_cnt'];
        $avgGlobal = $cnt > 0 ? round($courseCounts[$cKey]['grade_sum'] / $cnt, 1) : null;
        $avgEval = $evalCnt > 0 ? round($courseCounts[$cKey]['eval_sum'] / $evalCnt, 1) : null;
        $courseCounts[$cKey]['avg_global_grade'] = $avgGlobal;
        $courseCounts[$cKey]['avg_eval_grade'] = $avgEval;
        $courseCounts[$cKey]['avg_grade'] = $avgEval !== null ? $avgEval : $avgGlobal;
        unset($courseCounts[$cKey]['grade_sum'], $courseCounts[$cKey]['eval_sum']);
    }

    $total = count($weekData['students']);
    $weekData['status_counts'] = $statusCounts;
    $weekData['course_counts'] = $courseCounts;
    $weekData['rules_version'] = CURRENT_RULES_VERSION;
    $weekData['integrity_migrated'] = CURRENT_RULES_VERSION;
    $weekData['migrated_at'] = now_cdmx();
    $weekData['summary'] = [
        'total_assigned' => $total,
        'activos' => $statusCounts['Activo'],
        'activos_en_tiempo' => $activosEnTiempo,
        'activos_en_riesgo' => $activosEnRiesgo,
        'en_riesgo' => $activosEnRiesgo,
        'inactivos' => $statusCounts['Inactivo'],
        'inconclusos' => $statusCounts['Inconcluso'],
        'ausentes' => $statusCounts['Ausente'],
        'con_baja' => $statusCounts['Baja temporal o definitiva'],
        'inscritos_pendientes' => $statusCounts['Inscrito pendiente'],
    ];
}

$dataDir = resolve_data_dir();
$nonceFile = $dataDir . '/used_nonces.json';
$historyFile = seguimiento_history_file($dataDir);

start_nd_session();

// Strict Super Admin session check on ALL requests
if (
    empty($_SESSION['is_super_admin'])
    || mb_strtolower(trim((string)($_SESSION['user_alias'] ?? '')), 'UTF-8') !== 'tutor34'
) {
    respond([
        'ok' => false,
        'error' => 'Acceso denegado: este módulo es exclusivo para el Super Administrador.',
        'code' => 'FORBIDDEN',
    ], 403);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $action = strtolower(trim((string)($_GET['action'] ?? 'status')));

    if ($action === 'pubkey') {
        $rsaKeys = ensure_rsa_keypair($dataDir);
        if (empty($_SESSION['nd_token']) || !is_string($_SESSION['nd_token'])) {
            $_SESSION['nd_token'] = bin2hex(random_bytes(24));
        }
        respond([
            'ok' => true,
            'pubkey' => $rsaKeys['public'],
            'token' => $_SESSION['nd_token'],
            'server_time' => now_cdmx(),
        ]);
    }

    if ($action === 'status') {
        $configured = read_admin_auth($dataDir) !== null;
        $unlocked = !empty($_SESSION['admin_unlocked']);
        respond([
            'ok' => true,
            'is_super_admin' => true,
            'configured' => $configured,
            'unlocked' => $unlocked,
            'server_time' => now_cdmx(),
        ]);
    }

    if (empty($_SESSION['admin_unlocked'])) {
        respond([
            'ok' => false,
            'error' => 'Debes desbloquear el panel con tu contraseña de Super Administrador.',
            'code' => 'ADMIN_LOCKED',
        ], 403);
    }

    if ($action === 'get_data') {
        $fp = fopen($historyFile, 'c+');
        if (!$fp) {
            respond(['ok' => false, 'error' => 'No se pudo leer el historial de seguimiento.'], 500);
        }
        flock($fp, LOCK_SH);
        $raw = stream_get_contents($fp);
        flock($fp, LOCK_UN);
        fclose($fp);

        $history = $raw ? json_decode($raw, true) : null;
        if (!is_array($history)) {
            $history = ['version' => 1, 'roster' => [], 'weeks' => [], 'updated_at' => ''];
        }
        respond([
            'ok' => true,
            'history' => serialize_history_payload($history),
            'server_time' => now_cdmx(),
        ]);
    }

    respond(['ok' => false, 'error' => 'Acción GET no válida.'], 400);
}

if ($method !== 'POST') {
    respond(['ok' => false, 'error' => 'Método no permitido.'], 405);
}

verify_same_origin();

$rawBody = file_get_contents('php://input');
$decodedBody = $rawBody ? json_decode($rawBody, true) : null;
if (!is_array($decodedBody)) {
    respond(['ok' => false, 'error' => 'Cuerpo JSON inválido.'], 400);
}

// RSA-2048 encrypted envelope path (used for admin_setup, admin_unlock, admin_lock, reset/delete actions)
$isEncryptedEnvelope = false;
if (isset($decodedBody['enc']) && is_array($decodedBody['enc'])) {
    $isEncryptedEnvelope = true;
    $rsaKeys = ensure_rsa_keypair($dataDir);
    $encChunks = $decodedBody['enc'];
    if (count($encChunks) === 0 || count($encChunks) > MAX_ENC_CHUNKS) {
        respond(['ok' => false, 'error' => 'Bloques RSA inválidos.'], 400);
    }
    $privKey = openssl_pkey_get_private($rsaKeys['private']);
    if ($privKey === false) {
        respond(['ok' => false, 'error' => 'Error al cargar llave privada.'], 500);
    }
    $decryptedB64 = '';
    foreach ($encChunks as $chunk) {
        if (!is_string($chunk) || $chunk === '') {
            respond(['ok' => false, 'error' => 'Bloque cifrado inválido.'], 400);
        }
        $cipherBin = base64_decode($chunk, true);
        if ($cipherBin === false) {
            respond(['ok' => false, 'error' => 'Formato de bloque cifrado inválido.'], 400);
        }
        $plainChunk = '';
        if (!openssl_private_decrypt($cipherBin, $plainChunk, $privKey, OPENSSL_PKCS1_PADDING)) {
            respond(['ok' => false, 'error' => 'Llave pública desactualizada o bloque inválido.', 'code' => 'RSA_DECRYPT_FAILED'], 403);
        }
        $decryptedB64 .= $plainChunk;
    }
    $jsonStr = base64_decode($decryptedB64, true);
    $input = is_string($jsonStr) ? json_decode($jsonStr, true) : null;
    if (!is_array($input)) {
        respond(['ok' => false, 'error' => 'Carga útil descifrada inválida.'], 400);
    }
} else {
    // Session-authenticated + CSRF token + nonce path (used for multi-CSV week uploads once unlocked)
    $input = $decodedBody;
}

$sessionToken = (string)($_SESSION['nd_token'] ?? '');
$reqToken = (string)($input['token'] ?? '');
if ($sessionToken === '' || $reqToken === '' || !hash_equals($sessionToken, $reqToken)) {
    respond(['ok' => false, 'error' => 'Token de seguridad expirado o inválido.', 'code' => 'TOKEN_INVALID'], 403);
}

$reqId = (string)($input['req_id'] ?? '');
if (!check_and_record_nonce($nonceFile, $reqId)) {
    respond(['ok' => false, 'error' => 'Identificador de solicitud duplicado o inválido.', 'code' => 'NONCE_REPLAY'], 403);
}

$action = strtolower(trim((string)($input['action'] ?? '')));

if ($action === 'admin_setup') {
    $password = (string)($input['password'] ?? '');
    $confirm = (string)($input['confirm_password'] ?? '');
    if (mb_strlen($password, 'UTF-8') < 8 || mb_strlen($password, 'UTF-8') > 128) {
        respond(['ok' => false, 'error' => 'La contraseña debe tener entre 8 y 128 caracteres.'], 400);
    }
    if (!hash_equals($password, $confirm)) {
        respond(['ok' => false, 'error' => 'Las contraseñas no coinciden.'], 400);
    }
    $authFile = admin_auth_file($dataDir);
    $lockFp = fopen($dataDir . '/admin_auth.lock', 'c+');
    if ($lockFp) flock($lockFp, LOCK_EX);
    try {
        if (read_admin_auth($dataDir) !== null) {
            respond(['ok' => false, 'error' => 'La contraseña de Super Administrador ya fue configurada previamente.'], 409);
        }
        $hash = password_hash($password, PASSWORD_DEFAULT);
        if (!$hash) {
            respond(['ok' => false, 'error' => 'No se pudo generar el hash de la contraseña.'], 500);
        }
        $payload = [
            'password_hash' => $hash,
            'created_at' => now_cdmx(),
            'updated_at' => now_cdmx(),
        ];
        if (file_put_contents($authFile, json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX) === false) {
            respond(['ok' => false, 'error' => 'No se pudo guardar admin_auth.json.'], 500);
        }
        @chmod($authFile, 0600);
    } finally {
        if ($lockFp) {
            flock($lockFp, LOCK_UN);
            fclose($lockFp);
        }
    }
    $_SESSION['admin_unlocked'] = true;
    respond(['ok' => true, 'configured' => true, 'unlocked' => true, 'server_time' => now_cdmx()]);
}

if ($action === 'admin_unlock') {
    $password = (string)($input['password'] ?? '');
    if ($password === '') {
        respond(['ok' => false, 'error' => 'Ingresa tu contraseña de Super Administrador.'], 400);
    }
    $auth = read_admin_auth($dataDir);
    if ($auth === null) {
        respond(['ok' => false, 'error' => 'Aún no se ha configurado la contraseña de Super Administrador.', 'code' => 'ADMIN_NOT_CONFIGURED'], 400);
    }
    if (!password_verify($password, (string)$auth['password_hash'])) {
        respond(['ok' => false, 'error' => 'Contraseña de Super Administrador incorrecta.'], 401);
    }
    $_SESSION['admin_unlocked'] = true;
    respond(['ok' => true, 'configured' => true, 'unlocked' => true, 'server_time' => now_cdmx()]);
}

if ($action === 'admin_lock') {
    $_SESSION['admin_unlocked'] = false;
    respond(['ok' => true, 'unlocked' => false, 'server_time' => now_cdmx()]);
}

if (empty($_SESSION['admin_unlocked'])) {
    respond([
        'ok' => false,
        'error' => 'Debes desbloquear el panel con tu contraseña de Super Administrador.',
        'code' => 'ADMIN_LOCKED',
    ], 403);
}

if ($action === 'save_week') {
    $weekNum = (int)($input['week'] ?? 0);
    if ($weekNum < 1 || $weekNum > 18) {
        respond(['ok' => false, 'error' => 'Número de semana inválido (debe ser Sem 1 a Sem 18).'], 400);
    }
    $cutoffDate = trim((string)($input['cutoff_date'] ?? ''));
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $cutoffDate)) {
        respond(['ok' => false, 'error' => 'Fecha de corte inválida (formato yyyy-mm-dd).'], 400);
    }
    $replaceCurrentWeek = !empty($input['replace_current_week']);
    $allowPastEdit = !empty($input['allow_past_edit']);
    $files = $input['files'] ?? null;
    if (!is_array($files) || count($files) === 0) {
        respond(['ok' => false, 'error' => 'No se recibieron archivos CSV procesados para guardar.'], 400);
    }

    $fp = fopen($historyFile, 'c+');
    if (!$fp) {
        respond(['ok' => false, 'error' => 'No se pudo abrir el almacenamiento de historial.'], 500);
    }
    flock($fp, LOCK_EX);
    try {
        $raw = stream_get_contents($fp);
        $history = $raw ? json_decode($raw, true) : null;
        if (!is_array($history)) {
            $history = ['version' => 1, 'roster' => [], 'weeks' => [], 'updated_at' => ''];
        }
        if (!isset($history['roster']) || !is_array($history['roster'])) $history['roster'] = [];
        if (!isset($history['weeks']) || !is_array($history['weeks'])) $history['weeks'] = [];

        $maxSavedWeek = 0;
        foreach (array_keys($history['weeks']) as $wkKey) {
            $maxSavedWeek = max($maxSavedWeek, (int)$wkKey);
        }
        if ($weekNum < $maxSavedWeek && isset($history['weeks'][(string)$weekNum]) && !$allowPastEdit) {
            respond([
                'ok' => false,
                'error' => "La Semana {$weekNum} ya está congelada en el historial (Regla de Inmutabilidad). Activa la opción explícita de corrección si realmente deseas modificarla.",
                'code' => 'WEEK_FROZEN',
            ], 409);
        }

        $weekKey = (string)$weekNum;
        if (!$replaceCurrentWeek && isset($history['weeks'][$weekKey]) && is_array($history['weeks'][$weekKey])) {
            $weekData = $history['weeks'][$weekKey];
            $weekData['cutoff_date'] = $cutoffDate;
            $weekData['saved_at'] = now_cdmx();
            if (!isset($weekData['students']) || !is_array($weekData['students'])) $weekData['students'] = [];
            if (!isset($weekData['files_meta']) || !is_array($weekData['files_meta'])) $weekData['files_meta'] = [];
            if (!isset($weekData['course_module_headers']) || !is_array($weekData['course_module_headers'])) $weekData['course_module_headers'] = [];
        } else {
            $weekData = [
                'week' => $weekNum,
                'cutoff_date' => $cutoffDate,
                'saved_at' => now_cdmx(),
                'files_meta' => [],
                'course_module_headers' => [],
                'students' => [],
                'status_counts' => [],
                'course_counts' => [],
                'summary' => [],
            ];
        }

        foreach ($files as $f) {
            if (!is_array($f)) continue;
            $course = normalize_course_key((string)($f['course'] ?? ''));
            $type = strtoupper(trim((string)($f['type'] ?? '')));
            $filename = mb_substr(trim((string)($f['filename'] ?? 'archivo.csv')), 0, 120, 'UTF-8');
            $rows = $f['rows'] ?? [];
            if ($course === '' || !in_array($type, ['ESTATUS', 'GRADEBOOK'], true) || !is_array($rows)) {
                continue;
            }

            if ($type === 'GRADEBOOK' && !empty($f['module_headers']) && is_array($f['module_headers'])) {
                $cleanHeaders = [];
                foreach ($f['module_headers'] as $mh) {
                    $hStr = trim((string)$mh);
                    if ($hStr !== '') $cleanHeaders[] = $hStr;
                }
                $weekData['course_module_headers'][$course] = $cleanHeaders;
            }

            $processedCount = 0;
            foreach ($rows as $row) {
                if (!is_array($row)) continue;
                $email = mb_strtolower(trim((string)($row['email'] ?? '')), 'UTF-8');
                if ($email === '' || !str_contains($email, '@')) continue;
                $processedCount++;

                if (!isset($history['roster'][$email]) || !is_array($history['roster'][$email])) {
                    $history['roster'][$email] = [
                        'email' => $email,
                        'name' => '',
                        'first_name' => '',
                        'last_name' => '',
                        'academy_id' => '',
                        'verified' => '',
                        'first_week' => $weekNum,
                        'completion_weeks' => [],
                    ];
                } else {
                    $history['roster'][$email]['first_week'] = min((int)($history['roster'][$email]['first_week'] ?? $weekNum), $weekNum);
                }

                $firstName = trim((string)($row['first_name'] ?? ''));
                $lastName = trim((string)($row['last_name'] ?? ''));
                $fullName = trim((string)($row['name'] ?? ''));
                if ($fullName === '' && ($firstName !== '' || $lastName !== '')) {
                    $fullName = trim($firstName . ' ' . $lastName);
                }
                $academyId = trim((string)($row['academy_id'] ?? ''));
                $verified = normalize_verified((string)($row['verified'] ?? ''));

                if ($firstName !== '') $history['roster'][$email]['first_name'] = $firstName;
                if ($lastName !== '') $history['roster'][$email]['last_name'] = $lastName;
                if ($fullName !== '') $history['roster'][$email]['name'] = $fullName;
                if ($academyId !== '') $history['roster'][$email]['academy_id'] = $academyId;
                if ($verified !== '') $history['roster'][$email]['verified'] = $verified;

                if (!isset($weekData['students'][$email]) || !is_array($weekData['students'][$email])) {
                    $weekData['students'][$email] = [
                        'email' => $email,
                        'name' => $history['roster'][$email]['name'],
                        'academy_id' => $history['roster'][$email]['academy_id'],
                        'verified' => $history['roster'][$email]['verified'],
                        'courses' => [],
                    ];
                }
                if ($history['roster'][$email]['name'] !== '') $weekData['students'][$email]['name'] = $history['roster'][$email]['name'];
                if ($history['roster'][$email]['academy_id'] !== '') $weekData['students'][$email]['academy_id'] = $history['roster'][$email]['academy_id'];
                if ($history['roster'][$email]['verified'] !== '') $weekData['students'][$email]['verified'] = $history['roster'][$email]['verified'];

                if (!isset($weekData['students'][$email]['courses'][$course]) || !is_array($weekData['students'][$email]['courses'][$course])) {
                    $weekData['students'][$email]['courses'][$course] = [
                        'code' => '-',
                        'status_raw' => '',
                        'invitation_date' => '',
                        'enrollment_date' => '',
                        'class_grade' => null,
                        'average' => null,
                        'final_exam' => null,
                        'modules' => [],
                    ];
                }

                $cEntry = &$weekData['students'][$email]['courses'][$course];
                if ($type === 'ESTATUS') {
                    $normSt = normalize_status_code((string)($row['status'] ?? ''));
                    $cEntry['code'] = $normSt['code'];
                    $cEntry['status_raw'] = $normSt['raw'];
                    if (!empty($row['invitation_date'])) $cEntry['invitation_date'] = trim((string)$row['invitation_date']);
                    if (!empty($row['enrollment_date'])) $cEntry['enrollment_date'] = trim((string)$row['enrollment_date']);
                } else {
                    $classGrade = normalize_grade($row['class_grade'] ?? null);
                    $avgGrade = normalize_grade($row['average'] ?? null);
                    $finalExam = normalize_grade($row['final_exam'] ?? null);
                    $modulesIn = $row['modules'] ?? [];
                    $cleanModules = [];
                    if (is_array($modulesIn)) {
                        foreach ($modulesIn as $mName => $mVal) {
                            $cleanModules[(string)$mName] = normalize_grade($mVal);
                        }
                    }
                    if ($classGrade === null && $avgGrade !== null) {
                        $classGrade = $avgGrade;
                    }
                    $cEntry['class_grade'] = $classGrade;
                    $cEntry['average'] = $avgGrade;
                    $cEntry['final_exam'] = $finalExam;
                    $cEntry['modules'] = $cleanModules;
                    if (!empty($row['gradebook_completed'])) {
                        $cEntry['gradebook_completed'] = true;
                    }
                }
                unset($cEntry);
            }

            $weekData['files_meta'][] = [
                'filename' => $filename,
                'course' => $course,
                'type' => $type,
                'rows' => $processedCount,
                'uploaded_at' => now_cdmx(),
            ];
        }

        // Recompute ONLY this week's KPIs and operational classifications; prior weeks remain frozen!
        recompute_week_aggregates($weekData);
        $history['weeks'][$weekKey] = $weekData;
        ksort($history['weeks'], SORT_NUMERIC);

        // Recompute earliest CC completion week on roster from immutable saved weeks
        foreach ($history['roster'] as $email => &$rInfo) {
            $rInfo['completion_weeks'] = [];
        }
        unset($rInfo);

        foreach ($history['weeks'] as $wkKey => $wkObj) {
            $wkLabel = 'Sem ' . (int)$wkKey;
            foreach (($wkObj['students'] ?? []) as $email => $stObj) {
                if (!isset($history['roster'][$email])) continue;
                foreach (COURSE_KEYS as $cKey) {
                    $code = (string)($stObj['courses'][$cKey]['code'] ?? '-');
                    if ($code === 'CC' && empty($history['roster'][$email]['completion_weeks'][$cKey])) {
                        $history['roster'][$email]['completion_weeks'][$cKey] = $wkLabel;
                    }
                }
            }
        }

        $history['updated_at'] = now_cdmx();

        rewind($fp);
        ftruncate($fp, 0);
        fwrite($fp, json_encode($history, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        fflush($fp);
    } finally {
        flock($fp, LOCK_UN);
        fclose($fp);
    }

    respond([
        'ok' => true,
        'week' => $weekNum,
        'history' => $history,
        'server_time' => now_cdmx(),
    ]);
}

if ($action === 'recalculate_all' || $action === 'recalculate_weeks') {
    $fp = fopen($historyFile, 'c+');
    if (!$fp) {
        respond(['ok' => false, 'error' => 'No se pudo abrir el almacenamiento de historial.'], 500);
    }
    $recalculatedWeeks = 0;
    $updatedWeeks = [];
    $summaryByWeek = [];
    flock($fp, LOCK_EX);
    try {
        $raw = stream_get_contents($fp);
        $history = $raw ? json_decode($raw, true) : null;
        if (!is_array($history) || empty($history['weeks']) || !is_array($history['weeks'])) {
            respond(['ok' => false, 'error' => 'Aún no hay semanas guardadas para recalcular.'], 400);
        }
        if (!isset($history['roster']) || !is_array($history['roster'])) {
            $history['roster'] = [];
        }

        foreach ($history['weeks'] as $wkKey => &$wkObj) {
            if (!is_array($wkObj)) {
                continue;
            }
            if (!isset($wkObj['week'])) {
                $wkObj['week'] = (int)$wkKey;
            }
            if (!isset($wkObj['students']) || !is_array($wkObj['students'])) {
                $wkObj['students'] = [];
            }
            recompute_week_aggregates($wkObj);
            $recalculatedWeeks++;
            $wNum = (int)$wkKey;
            $updatedWeeks[] = $wNum;
            $summaryByWeek[(string)$wNum] = [
                'total' => count($wkObj['students']),
                'activos' => (int)($wkObj['summary']['activos'] ?? 0),
                'inactivos' => (int)($wkObj['summary']['inactivos'] ?? 0),
                'rules_version' => CURRENT_RULES_VERSION,
            ];
        }
        unset($wkObj);

        ksort($history['weeks'], SORT_NUMERIC);
        sort($updatedWeeks, SORT_NUMERIC);

        foreach ($history['roster'] as $email => &$rInfo) {
            if (!is_array($rInfo)) continue;
            $rInfo['completion_weeks'] = [];
        }
        unset($rInfo);

        foreach ($history['weeks'] as $wkKey => $wkObj) {
            $wkLabel = 'Sem ' . (int)$wkKey;
            foreach (($wkObj['students'] ?? []) as $email => $stObj) {
                if (!isset($history['roster'][$email]) || !is_array($stObj)) continue;
                foreach (COURSE_KEYS as $cKey) {
                    $code = (string)($stObj['courses'][$cKey]['code'] ?? '-');
                    if ($code === 'CC' && empty($history['roster'][$email]['completion_weeks'][$cKey])) {
                        $history['roster'][$email]['completion_weeks'][$cKey] = $wkLabel;
                    }
                }
            }
        }

        $history['rules_version'] = CURRENT_RULES_VERSION;
        $history['integrity_migrated'] = CURRENT_RULES_VERSION;
        $history['updated_at'] = now_cdmx();

        $encoded = json_encode($history, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($encoded === false) {
            respond(['ok' => false, 'error' => 'Error al codificar el historial migrado en JSON.'], 500);
        }
        rewind($fp);
        ftruncate($fp, 0);
        if (fwrite($fp, $encoded) === false) {
            respond(['ok' => false, 'error' => 'No se pudo escribir el historial migrado en disco.'], 500);
        }
        fflush($fp);
    } finally {
        flock($fp, LOCK_UN);
        fclose($fp);
    }

    respond([
        'ok' => true,
        'rules_version' => CURRENT_RULES_VERSION,
        'recalculated_weeks' => $recalculatedWeeks,
        'updated_weeks' => $updatedWeeks,
        'summary_by_week' => $summaryByWeek,
        'server_time' => now_cdmx(),
    ]);
}

if ($action === 'delete_week') {
    if (!$isEncryptedEnvelope) {
        respond(['ok' => false, 'error' => 'Esta operación administrativa requiere cifrado RSA-2048.'], 400);
    }
    $weekNum = (int)($input['week'] ?? 0);
    if ($weekNum < 1 || $weekNum > 18) {
        respond(['ok' => false, 'error' => 'Número de semana inválido (debe ser Sem 1 a Sem 18).'], 400);
    }
    $weekKey = (string)$weekNum;

    $fp = fopen($historyFile, 'c+');
    if (!$fp) {
        respond(['ok' => false, 'error' => 'No se pudo abrir el almacenamiento de historial.'], 500);
    }
    $backupFile = null;
    $serializedHistory = null;
    flock($fp, LOCK_EX);
    try {
        $raw = stream_get_contents($fp);
        $history = $raw ? json_decode($raw, true) : null;
        if (!is_array($history) || empty($history['weeks']) || !is_array($history['weeks']) || !isset($history['weeks'][$weekKey])) {
            respond(['ok' => false, 'error' => "La Semana {$weekNum} no existe en el historial guardado."], 404);
        }

        $backupFile = backup_seguimiento_history($dataDir, $historyFile, "del_sem{$weekNum}");
        unset($history['weeks'][$weekKey]);
        rebuild_roster_from_weeks($history);
        $history['rules_version'] = CURRENT_RULES_VERSION;
        $history['integrity_migrated'] = CURRENT_RULES_VERSION;
        $history['updated_at'] = now_cdmx();

        $serializedHistory = serialize_history_payload($history);
        $encoded = json_encode($serializedHistory, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($encoded === false) {
            respond(['ok' => false, 'error' => 'Error al codificar el historial actualizado.'], 500);
        }
        rewind($fp);
        ftruncate($fp, 0);
        if (fwrite($fp, $encoded) === false) {
            respond(['ok' => false, 'error' => 'No se pudo guardar el historial actualizado en disco.'], 500);
        }
        fflush($fp);
    } finally {
        flock($fp, LOCK_UN);
        fclose($fp);
    }

    respond([
        'ok' => true,
        'deleted_week' => $weekNum,
        'backup_file' => $backupFile,
        'history' => $serializedHistory,
        'server_time' => now_cdmx(),
    ]);
}

if ($action === 'delete_file_from_week') {
    if (!$isEncryptedEnvelope) {
        respond(['ok' => false, 'error' => 'Esta operación administrativa requiere cifrado RSA-2048.'], 400);
    }
    $weekNum = (int)($input['week'] ?? 0);
    if ($weekNum < 1 || $weekNum > 18) {
        respond(['ok' => false, 'error' => 'Número de semana inválido (debe ser Sem 1 a Sem 18).'], 400);
    }
    $weekKey = (string)$weekNum;
    $reqIndex = isset($input['file_index']) && is_numeric($input['file_index']) ? (int)$input['file_index'] : -1;
    $reqFilename = trim((string)($input['filename'] ?? ''));
    $reqCourse = normalize_course_key((string)($input['course'] ?? ''));
    $reqType = strtoupper(trim((string)($input['type'] ?? '')));

    $fp = fopen($historyFile, 'c+');
    if (!$fp) {
        respond(['ok' => false, 'error' => 'No se pudo abrir el almacenamiento de historial.'], 500);
    }
    $backupFile = null;
    $removedMeta = null;
    $weekRemoved = false;
    $serializedHistory = null;
    flock($fp, LOCK_EX);
    try {
        $raw = stream_get_contents($fp);
        $history = $raw ? json_decode($raw, true) : null;
        if (!is_array($history) || !isset($history['weeks'][$weekKey]) || !is_array($history['weeks'][$weekKey])) {
            respond(['ok' => false, 'error' => "La Semana {$weekNum} no existe en el historial guardado."], 404);
        }
        $weekData = $history['weeks'][$weekKey];
        $filesMeta = isset($weekData['files_meta']) && is_array($weekData['files_meta']) ? array_values($weekData['files_meta']) : [];
        if (count($filesMeta) === 0) {
            respond([
                'ok' => false,
                'error' => "La Semana {$weekNum} no tiene desglose individual de archivos CSV guardado. Usa 'Eliminar Semana' para rehacer el corte.",
            ], 400);
        }

        $targetIdx = -1;
        if ($reqIndex >= 0 && $reqIndex < count($filesMeta)) {
            $cand = $filesMeta[$reqIndex];
            $candCourse = normalize_course_key((string)($cand['course'] ?? ''));
            $candType = strtoupper(trim((string)($cand['type'] ?? '')));
            $candName = trim((string)($cand['filename'] ?? ''));
            if (
                ($reqFilename === '' || $candName === $reqFilename)
                && ($reqCourse === '' || $candCourse === $reqCourse)
                && ($reqType === '' || $candType === $reqType)
            ) {
                $targetIdx = $reqIndex;
            }
        }
        if ($targetIdx < 0) {
            foreach ($filesMeta as $idx => $cand) {
                if (!is_array($cand)) continue;
                $candCourse = normalize_course_key((string)($cand['course'] ?? ''));
                $candType = strtoupper(trim((string)($cand['type'] ?? '')));
                $candName = trim((string)($cand['filename'] ?? ''));
                if ($reqFilename !== '' && $candName === $reqFilename && ($reqCourse === '' || $candCourse === $reqCourse) && ($reqType === '' || $candType === $reqType)) {
                    $targetIdx = (int)$idx;
                    break;
                }
            }
        }
        if ($targetIdx < 0) {
            respond(['ok' => false, 'error' => 'No se encontró el archivo CSV indicado dentro de esa semana.'], 404);
        }

        $backupFile = backup_seguimiento_history($dataDir, $historyFile, "delfile_sem{$weekNum}");
        $removedMeta = $filesMeta[$targetIdx];
        $remCourse = normalize_course_key((string)($removedMeta['course'] ?? ''));
        $remType = strtoupper(trim((string)($removedMeta['type'] ?? '')));
        array_splice($filesMeta, $targetIdx, 1);
        $weekData['files_meta'] = array_values($filesMeta);

        $hasOtherSameCourseAndType = false;
        $hasRemainingEstatusForCourse = false;
        $hasRemainingGradebookForCourse = false;
        foreach ($weekData['files_meta'] as $fm) {
            if (!is_array($fm)) continue;
            $fc = normalize_course_key((string)($fm['course'] ?? ''));
            $ft = strtoupper(trim((string)($fm['type'] ?? '')));
            if ($fc !== $remCourse) continue;
            if ($ft === 'ESTATUS') $hasRemainingEstatusForCourse = true;
            if ($ft === 'GRADEBOOK') $hasRemainingGradebookForCourse = true;
            if ($ft === $remType) $hasOtherSameCourseAndType = true;
        }

        if (!$hasOtherSameCourseAndType && $remCourse !== '') {
            if ($remType === 'GRADEBOOK') {
                if (isset($weekData['course_module_headers']) && is_array($weekData['course_module_headers'])) {
                    unset($weekData['course_module_headers'][$remCourse]);
                }
                if (isset($weekData['students']) && is_array($weekData['students'])) {
                    foreach ($weekData['students'] as $em => &$stObj) {
                        if (!is_array($stObj) || !isset($stObj['courses'][$remCourse]) || !is_array($stObj['courses'][$remCourse])) {
                            continue;
                        }
                        if (!$hasRemainingEstatusForCourse) {
                            unset($stObj['courses'][$remCourse]);
                        } else {
                            $stObj['courses'][$remCourse]['class_grade'] = null;
                            $stObj['courses'][$remCourse]['average'] = null;
                            $stObj['courses'][$remCourse]['final_exam'] = null;
                            $stObj['courses'][$remCourse]['modules'] = new \stdClass();
                            unset($stObj['courses'][$remCourse]['gradebook_completed']);
                        }
                    }
                    unset($stObj);
                }
            } elseif ($remType === 'ESTATUS') {
                if (isset($weekData['students']) && is_array($weekData['students'])) {
                    foreach ($weekData['students'] as $em => &$stObj) {
                        if (!is_array($stObj) || !isset($stObj['courses'][$remCourse]) || !is_array($stObj['courses'][$remCourse])) {
                            continue;
                        }
                        if (!$hasRemainingGradebookForCourse) {
                            unset($stObj['courses'][$remCourse]);
                        } else {
                            $stObj['courses'][$remCourse]['code'] = '-';
                            $stObj['courses'][$remCourse]['status_raw'] = '';
                            $stObj['courses'][$remCourse]['invitation_date'] = '';
                            $stObj['courses'][$remCourse]['enrollment_date'] = '';
                        }
                    }
                    unset($stObj);
                }
            }

            if (isset($weekData['students']) && is_array($weekData['students'])) {
                foreach ($weekData['students'] as $em => $stObj) {
                    $cMap = is_array($stObj['courses'] ?? null) ? $stObj['courses'] : [];
                    if (count($cMap) === 0) {
                        unset($weekData['students'][$em]);
                    }
                }
            }
        }

        if (count($weekData['files_meta']) === 0 || empty($weekData['students'])) {
            unset($history['weeks'][$weekKey]);
            $weekRemoved = true;
        } else {
            $weekData['saved_at'] = now_cdmx();
            recompute_week_aggregates($weekData);
            $history['weeks'][$weekKey] = $weekData;
        }

        rebuild_roster_from_weeks($history);
        $history['rules_version'] = CURRENT_RULES_VERSION;
        $history['integrity_migrated'] = CURRENT_RULES_VERSION;
        $history['updated_at'] = now_cdmx();

        $serializedHistory = serialize_history_payload($history);
        $encoded = json_encode($serializedHistory, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($encoded === false) {
            respond(['ok' => false, 'error' => 'Error al codificar el historial actualizado.'], 500);
        }
        rewind($fp);
        ftruncate($fp, 0);
        if (fwrite($fp, $encoded) === false) {
            respond(['ok' => false, 'error' => 'No se pudo guardar el historial actualizado en disco.'], 500);
        }
        fflush($fp);
    } finally {
        flock($fp, LOCK_UN);
        fclose($fp);
    }

    respond([
        'ok' => true,
        'week' => $weekNum,
        'week_removed' => $weekRemoved,
        'removed_file' => $removedMeta,
        'backup_file' => $backupFile,
        'history' => $serializedHistory,
        'server_time' => now_cdmx(),
    ]);
}

if ($action === 'reset_all_seguimiento') {
    if (!$isEncryptedEnvelope) {
        respond(['ok' => false, 'error' => 'El reinicio total requiere envío cifrado con RSA-2048.'], 400);
    }
    $password = (string)($input['password'] ?? '');
    if ($password === '') {
        respond(['ok' => false, 'error' => 'Ingresa tu contraseña de Super Administrador para confirmar el reinicio total.'], 400);
    }
    $auth = read_admin_auth($dataDir);
    if ($auth === null) {
        respond(['ok' => false, 'error' => 'No se encontró configuración de Super Administrador.'], 400);
    }

    $rlResult = with_admin_rate_limit($dataDir, static function (array &$rlState, int $now) use ($password, $auth): array {
        $lockedUntil = (int)($rlState['locked_until'] ?? 0);
        if ($lockedUntil > $now) {
            $remSec = $lockedUntil - $now;
            $remMin = (int)ceil($remSec / 60);
            return [
                'ok' => false,
                'status' => 429,
                'error' => "Demasiados intentos fallidos. Espera {$remMin} minuto(s) ({$remSec}s) antes de volver a intentarlo.",
            ];
        }
        if (!password_verify($password, (string)$auth['password_hash'])) {
            $rlState['attempts'] = (int)($rlState['attempts'] ?? 0) + 1;
            if ($rlState['attempts'] >= ADMIN_MAX_ATTEMPTS) {
                $rlState['locked_until'] = $now + ADMIN_LOCKOUT_SEC;
                return [
                    'ok' => false,
                    'status' => 429,
                    'error' => 'Has superado el límite de 5 intentos fallidos. Acceso bloqueado durante 5 minutos.',
                ];
            }
            $left = ADMIN_MAX_ATTEMPTS - $rlState['attempts'];
            return [
                'ok' => false,
                'status' => 401,
                'error' => "Contraseña de Super Administrador incorrecta. Te quedan {$left} intento(s).",
            ];
        }
        $rlState['attempts'] = 0;
        $rlState['locked_until'] = 0;
        return ['ok' => true, 'status' => 200];
    });

    if (!$rlResult['ok']) {
        respond(['ok' => false, 'error' => $rlResult['error']], (int)$rlResult['status']);
    }

    $fp = fopen($historyFile, 'c+');
    if (!$fp) {
        respond(['ok' => false, 'error' => 'No se pudo abrir el almacenamiento de historial.'], 500);
    }
    $backupFile = null;
    $serializedHistory = null;
    flock($fp, LOCK_EX);
    try {
        $backupFile = backup_seguimiento_history($dataDir, $historyFile, 'reset_all');
        $cleanHistory = [
            'version' => 1,
            'rules_version' => CURRENT_RULES_VERSION,
            'integrity_migrated' => CURRENT_RULES_VERSION,
            'roster' => [],
            'weeks' => [],
            'updated_at' => now_cdmx(),
        ];
        $serializedHistory = serialize_history_payload($cleanHistory);
        $encoded = json_encode($serializedHistory, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($encoded === false) {
            respond(['ok' => false, 'error' => 'Error al codificar el historial reiniciado.'], 500);
        }
        rewind($fp);
        ftruncate($fp, 0);
        if (fwrite($fp, $encoded) === false) {
            respond(['ok' => false, 'error' => 'No se pudo escribir el historial reiniciado en disco.'], 500);
        }
        fflush($fp);
        @chmod($historyFile, 0600);
    } finally {
        flock($fp, LOCK_UN);
        fclose($fp);
    }

    respond([
        'ok' => true,
        'reset' => true,
        'backup_file' => $backupFile,
        'history' => $serializedHistory,
        'server_time' => now_cdmx(),
    ]);
}

respond(['ok' => false, 'error' => 'Acción POST no válida.'], 400);
