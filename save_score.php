<?php
declare(strict_types=1);

date_default_timezone_set('America/Mexico_City');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('X-Content-Type-Options: nosniff');

const REQUIRE_ENCRYPTION = true;
const ACTIVE_TTL = 90;
const NONCE_TTL = 600;
const MAX_ENC_CHUNKS = 64;
const SUPER_ADMIN_ALIAS = 'Tutor34';
const SUPER_ADMIN_EMAIL = 'tutor.cpfia34@infotec.mx';
const ADMIN_MAX_ATTEMPTS = 5;
const ADMIN_LOCKOUT_SEC = 300;

const USERS_HEADER = ['id', 'alias', 'email_hmac', 'email_enc', 'registered_at'];
const SCORES_HEADER = ['alias', 'activity', 'points', 'attempts', 'recorded_at', 'duration_sec'];

function respond(array $payload, int $status = 200): void {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function now_cdmx(): string {
    return date('Y-m-d H:i:s');
}

function today_cdmx(): string {
    return date('Y-m-d');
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

function ensure_app_secret(string $dataDir): string {
    $secretPath = $dataDir . '/secret.key';
    $lockPath = $dataDir . '/secret.lock';
    $lockFp = fopen($lockPath, 'c+');
    if ($lockFp) {
        flock($lockFp, LOCK_EX);
    }
    try {
        if (file_exists($secretPath)) {
            $raw = (string)file_get_contents($secretPath);
            $trimmed = trim($raw);
            if ($trimmed !== '') {
                if (strlen($trimmed) === 64 && ctype_xdigit($trimmed)) {
                    $bin = hex2bin($trimmed);
                    if ($bin !== false && strlen($bin) === 32) {
                        return $bin;
                    }
                }
                return hash('sha256', $raw, true);
            }
        }
        $secretHex = bin2hex(random_bytes(32));
        if (file_put_contents($secretPath, $secretHex . "\n", LOCK_EX) === false) {
            respond(['ok' => false, 'error' => 'No se pudo generar la llave secreta del servidor.'], 500);
        }
        @chmod($secretPath, 0600);
        $bin = hex2bin($secretHex);
        return $bin !== false ? $bin : hash('sha256', $secretHex, true);
    } finally {
        if ($lockFp) {
            flock($lockFp, LOCK_UN);
            fclose($lockFp);
        }
    }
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

        $res = openssl_pkey_new([
            'private_key_bits' => 2048,
            'private_key_type' => OPENSSL_KEYTYPE_RSA,
        ]);
        if ($res === false) {
            respond(['ok' => false, 'error' => 'Error OpenSSL al generar par de llaves RSA-2048.'], 500);
        }
        $privPem = '';
        if (!openssl_pkey_export($res, $privPem) || $privPem === '') {
            respond(['ok' => false, 'error' => 'No se pudo exportar la llave privada RSA.'], 500);
        }
        $details = openssl_pkey_get_details($res);
        $pubPem = is_array($details) ? (string)($details['key'] ?? '') : '';
        if ($pubPem === '') {
            respond(['ok' => false, 'error' => 'No se pudo extraer la llave pública RSA.'], 500);
        }

        if (file_put_contents($privPath, $privPem, LOCK_EX) === false || file_put_contents($pubPath, $pubPem, LOCK_EX) === false) {
            respond(['ok' => false, 'error' => 'No se pudieron guardar las llaves RSA en el directorio privado.'], 500);
        }
        @chmod($privPath, 0600);
        @chmod($pubPath, 0644);
        return ['private' => $privPem, 'public' => $pubPem];
    } finally {
        if ($lockFp) {
            flock($lockFp, LOCK_UN);
            fclose($lockFp);
        }
    }
}

function compute_email_hmac(string $emailLower, string $appSecret): string {
    return hash_hmac('sha256', $emailLower, $appSecret);
}

function is_super_admin_email_hmac(string $emailHmac, string $appSecret): bool {
    $adminHmac = compute_email_hmac(mb_strtolower(SUPER_ADMIN_EMAIL, 'UTF-8'), $appSecret);
    return $emailHmac !== '' && hash_equals($adminHmac, $emailHmac);
}

function is_super_admin_alias(string $alias): bool {
    return mb_strtolower(trim($alias), 'UTF-8') === mb_strtolower(SUPER_ADMIN_ALIAS, 'UTF-8');
}

function assert_super_admin_reservation(string $alias, string $emailHmac, string $appSecret): bool {
    $aliasIsAdmin = is_super_admin_alias($alias);
    $emailIsAdmin = is_super_admin_email_hmac($emailHmac, $appSecret);
    if ($aliasIsAdmin !== $emailIsAdmin) {
        respond([
            'ok' => false,
            'error' => 'Cuenta reservada: el alias Tutor34 y el correo tutor.cpfia34@infotec.mx solo pueden utilizarse juntos.',
            'code' => 'RESERVED_ACCOUNT_MISMATCH',
        ], 403);
    }
    return $aliasIsAdmin && $emailIsAdmin;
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

function ensure_super_admin_user_row(string $usersFile, string $appSecret): array {
    $fp = fopen($usersFile, 'c+');
    if (!$fp) {
        respond(['ok' => false, 'error' => 'No se pudo abrir la base de usuarios.'], 500);
    }
    flock($fp, LOCK_EX);
    try {
        $users = [];
        $first = fgetcsv($fp);
        if ($first === false) {
            rewind($fp);
            fputcsv($fp, USERS_HEADER);
        } else {
            while (($data = fgetcsv($fp)) !== false) {
                if (count($data) >= 5) {
                    $users[] = [
                        'id' => (int)$data[0],
                        'alias' => unsanitize_csv_display((string)$data[1]),
                        'email_hmac' => (string)$data[2],
                        'email_enc' => (string)$data[3],
                        'registered_at' => (string)$data[4],
                    ];
                }
            }
        }

        $emailLower = mb_strtolower(SUPER_ADMIN_EMAIL, 'UTF-8');
        $emailHmac = compute_email_hmac($emailLower, $appSecret);
        foreach ($users as $u) {
            if ($u['email_hmac'] !== '' && hash_equals($u['email_hmac'], $emailHmac)) {
                return ['id' => $u['id'], 'alias' => SUPER_ADMIN_ALIAS, 'registered_at' => $u['registered_at']];
            }
        }

        $nextId = count($users) + 1;
        $registeredAt = now_cdmx();
        $emailEnc = encrypt_email_gcm($emailLower, $appSecret);
        fseek($fp, 0, SEEK_END);
        fputcsv($fp, [
            $nextId,
            sanitize_csv_cell(SUPER_ADMIN_ALIAS),
            $emailHmac,
            $emailEnc,
            $registeredAt,
        ]);
        fflush($fp);
        return ['id' => $nextId, 'alias' => SUPER_ADMIN_ALIAS, 'registered_at' => $registeredAt];
    } finally {
        flock($fp, LOCK_UN);
        fclose($fp);
    }
}

function encrypt_email_gcm(string $emailLower, string $appSecret): string {
    $iv = random_bytes(12);
    $tag = '';
    $cipher = openssl_encrypt($emailLower, 'aes-256-gcm', $appSecret, OPENSSL_RAW_DATA, $iv, $tag, '', 16);
    if ($cipher === false || strlen($tag) !== 16) {
        respond(['ok' => false, 'error' => 'Error al cifrar datos en reposo.'], 500);
    }
    return base64_encode($iv . $tag . $cipher);
}

function get_env_tutor_key(): string {
    $val = getenv('MARATON_TUTOR_KEY');
    return is_string($val) ? trim($val) : '';
}

function tutor_key_file(string $dataDir): string {
    return $dataDir . '/tutor_key.hash';
}

function maraton_pin_file(string $dataDir): string {
    return $dataDir . '/maraton_pin.json';
}

function read_maraton_pin(string $dataDir): ?array {
    $file = maraton_pin_file($dataDir);
    if (!file_exists($file)) {
        return null;
    }
    $fp = @fopen($file, 'r');
    if (!$fp) {
        return null;
    }
    flock($fp, LOCK_SH);
    $raw = stream_get_contents($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
    $parsed = $raw ? json_decode($raw, true) : null;
    if (!is_array($parsed)) {
        return null;
    }
    $pinHash = trim((string)($parsed['pin_hash'] ?? $parsed['hash'] ?? ''));
    if ($pinHash === '') {
        return null;
    }
    $parsed['pin_hash'] = $pinHash;
    return $parsed;
}

function write_maraton_pin(string $dataDir, string $pinHash): array {
    $file = maraton_pin_file($dataDir);
    $nowStr = now_cdmx();
    $payload = [
        'pin_hash' => $pinHash,
        'updated_at' => $nowStr,
        'updated_by' => SUPER_ADMIN_ALIAS,
    ];
    $fp = @fopen($file, 'c+');
    if (!$fp) {
        respond(['ok' => false, 'error' => 'No se pudo abrir maraton_pin.json para escritura.'], 500);
    }
    if (!flock($fp, LOCK_EX)) {
        fclose($fp);
        respond(['ok' => false, 'error' => 'No se pudo bloquear maraton_pin.json.'], 500);
    }
    try {
        ftruncate($fp, 0);
        rewind($fp);
        $ok = fwrite($fp, json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT) . "\n") !== false;
        fflush($fp);
        if (!$ok) {
            respond(['ok' => false, 'error' => 'No se pudo guardar el nuevo PIN en maraton_pin.json.'], 500);
        }
        @chmod($file, 0600);
    } finally {
        flock($fp, LOCK_UN);
        fclose($fp);
    }
    return $payload;
}

function get_tutor_key_status(string $dataDir): array {
    $pinData = read_maraton_pin($dataDir);
    if ($pinData !== null) {
        return [
            'configured' => true,
            'via_env' => false,
            'via_pin_file' => true,
            'updated_at' => (string)($pinData['updated_at'] ?? ''),
        ];
    }
    $envKey = get_env_tutor_key();
    if ($envKey !== '') {
        return ['configured' => true, 'via_env' => true, 'via_pin_file' => false, 'updated_at' => ''];
    }
    $hashFile = tutor_key_file($dataDir);
    if (file_exists($hashFile) && trim((string)file_get_contents($hashFile)) !== '') {
        return ['configured' => true, 'via_env' => false, 'via_pin_file' => false, 'updated_at' => ''];
    }
    return ['configured' => false, 'via_env' => false, 'via_pin_file' => false, 'updated_at' => ''];
}

function verify_tutor_key(string $dataDir, string $candidate): bool {
    $cand = trim($candidate);
    if ($cand === '') {
        return false;
    }
    $pinData = read_maraton_pin($dataDir);
    if ($pinData !== null) {
        $pinHash = (string)($pinData['pin_hash'] ?? '');
        if ($pinHash !== '' && str_starts_with($pinHash, '$')) {
            return password_verify($cand, $pinHash);
        }
        return false;
    }
    $envKey = get_env_tutor_key();
    if ($envKey !== '') {
        return hash_equals($envKey, $cand);
    }
    $hashFile = tutor_key_file($dataDir);
    if (!file_exists($hashFile)) {
        return false;
    }
    $raw = trim((string)file_get_contents($hashFile));
    if ($raw === '') {
        return false;
    }
    if (str_starts_with($raw, '$')) {
        return password_verify($cand, $raw);
    }
    $decoded = json_decode($raw, true);
    if (is_array($decoded) && ($decoded['alg'] ?? '') === 'scrypt' && !empty($decoded['salt']) && !empty($decoded['hash'])) {
        // Fallback compatibility if created by Node process
        return false;
    }
    return false;
}

function maraton_room_file(string $dataDir): string {
    return $dataDir . '/maraton_room.json';
}

function read_maraton_room(string $dataDir): ?array {
    $file = maraton_room_file($dataDir);
    if (!file_exists($file)) {
        return null;
    }
    $fp = fopen($file, 'r');
    if (!$fp) {
        return null;
    }
    flock($fp, LOCK_SH);
    $raw = stream_get_contents($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
    $parsed = $raw ? json_decode($raw, true) : null;
    return is_array($parsed) ? $parsed : null;
}

function write_maraton_room(string $dataDir, array $room): bool {
    $file = maraton_room_file($dataDir);
    $fp = fopen($file, 'c+');
    if (!$fp) {
        return false;
    }
    flock($fp, LOCK_EX);
    ftruncate($fp, 0);
    rewind($fp);
    $ok = fwrite($fp, json_encode($room, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT)) !== false;
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
    return $ok;
}

function sanitize_csv_cell(string $value): string {
    $clean = str_replace(["\r", "\n"], ' ', trim($value));
    if ($clean !== '' && preg_match('/^[=+\-@\t\r]/', $clean)) {
        return "'" . $clean;
    }
    return $clean;
}

function unsanitize_csv_display(string $value): string {
    return str_starts_with($value, "'") && strlen($value) > 1 && preg_match('/^.[=+\-@]/', $value)
        ? substr($value, 1)
        : $value;
}

function ensure_csv_header(string $path, array $header): void {
    if (!file_exists($path) || filesize($path) === 0) {
        $fp = fopen($path, 'c+');
        if ($fp) {
            flock($fp, LOCK_EX);
            if (filesize($path) === 0) {
                ftruncate($fp, 0);
                rewind($fp);
                fputcsv($fp, $header);
                fflush($fp);
            }
            flock($fp, LOCK_UN);
            fclose($fp);
        }
    }
}

function read_csv_locked(string $path, array $header): array {
    ensure_csv_header($path, $header);
    $rows = [];
    $fp = fopen($path, 'r');
    if (!$fp) {
        return $rows;
    }
    flock($fp, LOCK_SH);
    $cols = fgetcsv($fp);
    if (is_array($cols)) {
        while (($data = fgetcsv($fp)) !== false) {
            if (count($data) < count($header)) {
                continue;
            }
            $row = [];
            foreach ($header as $idx => $key) {
                $row[$key] = (string)($data[$idx] ?? '');
            }
            $rows[] = $row;
        }
    }
    flock($fp, LOCK_UN);
    fclose($fp);
    return $rows;
}

function append_csv_locked(string $path, array $header, array $row): bool {
    ensure_csv_header($path, $header);
    $fp = fopen($path, 'c+');
    if (!$fp) {
        return false;
    }
    flock($fp, LOCK_EX);
    fseek($fp, 0, SEEK_END);
    $ok = fputcsv($fp, $row) !== false;
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
    return $ok;
}

function migrate_legacy_if_needed(string $dataDir, string $appSecret): void {
    $privUsers = $dataDir . '/users.csv';
    $legacyUsers = __DIR__ . '/users.csv';
    if (!file_exists($privUsers) && file_exists($legacyUsers) && filesize($legacyUsers) > 35) {
        $fp = fopen($legacyUsers, 'r');
        if ($fp) {
            flock($fp, LOCK_SH);
            $hdr = fgetcsv($fp);
            if (is_array($hdr) && in_array('email', $hdr, true)) {
                ensure_csv_header($privUsers, USERS_HEADER);
                while (($data = fgetcsv($fp)) !== false) {
                    if (count($data) < 4) {
                        continue;
                    }
                    $id = (int)$data[0];
                    $alias = unsanitize_csv_display((string)$data[1]);
                    $emailLower = mb_strtolower(unsanitize_csv_display((string)$data[2]), 'UTF-8');
                    $regAt = (string)$data[3];
                    if ($alias === '' || $emailLower === '') {
                        continue;
                    }
                    append_csv_locked($privUsers, USERS_HEADER, [
                        $id,
                        sanitize_csv_cell($alias),
                        compute_email_hmac($emailLower, $appSecret),
                        encrypt_email_gcm($emailLower, $appSecret),
                        $regAt,
                    ]);
                }
            }
            flock($fp, LOCK_UN);
            fclose($fp);
        }
    }

    $privScores = $dataDir . '/scores.csv';
    $legacyScores = __DIR__ . '/scores.csv';
    if (!file_exists($privScores) && file_exists($legacyScores) && filesize($legacyScores) > 60) {
        $legacyRows = read_csv_locked($legacyScores, SCORES_HEADER);
        ensure_csv_header($privScores, SCORES_HEADER);
        foreach ($legacyRows as $r) {
            append_csv_locked($privScores, SCORES_HEADER, [
                sanitize_csv_cell(unsanitize_csv_display($r['alias'])),
                sanitize_csv_cell($r['activity']),
                max(0, min(100, (int)$r['points'])),
                max(1, (int)$r['attempts']),
                $r['recorded_at'],
                max(0, (int)$r['duration_sec']),
            ]);
        }
    }
}

function with_active_locked(string $activeFile, callable $fn): array {
    $fp = fopen($activeFile, 'c+');
    if (!$fp) {
        return [];
    }
    flock($fp, LOCK_EX);
    $raw = stream_get_contents($fp);
    $data = json_decode($raw ?: '{}', true);
    if (!is_array($data)) {
        $data = [];
    }
    $nowTs = time();
    foreach ($data as $k => $entry) {
        if (!is_array($entry) || ($nowTs - (int)($entry['last_seen'] ?? 0)) > ACTIVE_TTL) {
            unset($data[$k]);
        }
    }
    $updated = $fn($data, $nowTs);
    if ($updated !== null) {
        $data = $updated;
        rewind($fp);
        ftruncate($fp, 0);
        fwrite($fp, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
        fflush($fp);
    }
    flock($fp, LOCK_UN);
    fclose($fp);
    return $data;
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

function get_raw_input(): array {
    $raw = file_get_contents('php://input');
    $contentType = $_SERVER['CONTENT_TYPE'] ?? '';
    if (stripos($contentType, 'application/json') !== false && $raw) {
        $decoded = json_decode($raw, true);
        if (is_array($decoded)) {
            return array_merge($_GET, $decoded);
        }
    }
    return array_merge($_GET, $_POST);
}

$dataDir = resolve_data_dir();
$usersFile = $dataDir . '/users.csv';
$scoresFile = $dataDir . '/scores.csv';
$activeFile = $dataDir . '/active_now.json';
$nonceFile = $dataDir . '/used_nonces.json';

$appSecret = ensure_app_secret($dataDir);
$rsaKeys = ensure_rsa_keypair($dataDir);
migrate_legacy_if_needed($dataDir, $appSecret);

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$rawInput = get_raw_input();

if ($method === 'GET') {
    $action = strtolower(trim((string)($rawInput['action'] ?? '')));

    if ($action === 'pubkey') {
        start_nd_session();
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

    if ($action === 'admin_status' || $action === 'session_status') {
        start_nd_session();
        $sessAlias = (string)($_SESSION['user_alias'] ?? '');
        $isSuperAdmin = !empty($_SESSION['is_super_admin']) && is_super_admin_alias($sessAlias);
        $configured = read_admin_auth($dataDir) !== null;
        $unlocked = $isSuperAdmin && !empty($_SESSION['admin_unlocked']);
        $scope = strtolower(trim((string)($rawInput['scope'] ?? '')));
        $requestedAlias = trim((string)($rawInput['alias'] ?? ''));

        if ($scope === 'seguimiento' && (!$isSuperAdmin || !$unlocked)) {
            respond([
                'ok' => false,
                'is_super_admin' => false,
                'configured' => false,
                'unlocked' => false,
                'error' => 'Acceso denegado: sesión válida de Super Administrador requerida.',
                'code' => 'FORBIDDEN',
            ], 403);
        }
        if ($requestedAlias !== '' && is_super_admin_alias($requestedAlias) && !$isSuperAdmin) {
            respond([
                'ok' => false,
                'is_super_admin' => false,
                'configured' => false,
                'unlocked' => false,
                'error' => 'Sesión no autorizada para Tutor34.',
                'code' => 'FORBIDDEN',
            ], 403);
        }

        respond([
            'ok' => true,
            'authenticated' => $sessAlias !== '',
            'alias' => $sessAlias,
            'is_super_admin' => $isSuperAdmin,
            'configured' => $isSuperAdmin ? $configured : false,
            'unlocked' => $unlocked,
            'server_time' => now_cdmx(),
        ]);
    }

    if ($action === 'maraton_tutor_status') {
        $st = get_tutor_key_status($dataDir);
        respond([
            'ok' => true,
            'configured' => $st['configured'],
            'via_env' => $st['via_env'],
            'via_pin_file' => !empty($st['via_pin_file']),
            'updated_at' => $st['updated_at'] ?? '',
            'server_time' => now_cdmx(),
        ]);
    }

    if ($action === 'maraton_poll') {
        $room = read_maraton_room($dataDir);
        $nowFloat = microtime(true);
        if (is_array($room)) {
            $phase = strtoupper((string)($room['phase'] ?? 'READING'));
            $dur = max(5, min(120, (int)($room['answer_duration_sec'] ?? 25)));
            $startedAt = isset($room['answer_started_at']) && is_numeric($room['answer_started_at'])
                ? (float)$room['answer_started_at']
                : null;
            $rem = 0.0;
            if ($phase === 'ANSWERING' && $startedAt !== null && ($room['room_status'] ?? '') === 'playing') {
                $rem = max(0.0, round($dur - ($nowFloat - $startedAt), 2));
            }
            $room['remaining_sec'] = $rem;
            if ($phase !== 'REVEAL' && !in_array($room['room_status'] ?? '', ['resolved', 'finished'], true)) {
                if (isset($room['current_card_public']) && is_array($room['current_card_public'])) {
                    unset($room['current_card_public']['correct'], $room['current_card_public']['why']);
                }
            }
        }
        respond([
            'ok' => true,
            'room' => $room,
            'server_now' => $nowFloat,
            'server_time' => now_cdmx(),
        ]);
    }

    if ($action === 'list' || $action === '') {
        $users = read_csv_locked($usersFile, USERS_HEADER);
        $scoresRaw = read_csv_locked($scoresFile, SCORES_HEADER);
        $activeMap = with_active_locked($activeFile, static fn(array $data): array => $data);

        $today = today_cdmx();
        $todayCount = 0;
        $allSubmissions = [];

        foreach ($scoresRaw as $row) {
            $alias = unsanitize_csv_display($row['alias']);
            $activity = trim($row['activity']);
            $points = max(0, min(100, (int)$row['points']));
            $attempts = max(1, (int)$row['attempts']);
            $recordedAt = trim($row['recorded_at']);
            $durationSec = max(0, (int)$row['duration_sec']);

            if (str_starts_with($recordedAt, $today)) {
                $todayCount++;
            }

            $allSubmissions[] = [
                'alias' => $alias,
                'activity' => $activity,
                'points' => $points,
                'attempts' => $attempts,
                'recorded_at' => $recordedAt,
                'duration_sec' => $durationSec,
            ];
        }

        $bestByUserAct = [];
        foreach ($allSubmissions as $sub) {
            $uKey = mb_strtolower($sub['alias'], 'UTF-8');
            $aKey = $sub['activity'];
            if (!isset($bestByUserAct[$uKey][$aKey])) {
                $bestByUserAct[$uKey][$aKey] = $sub;
                continue;
            }
            $cur = $bestByUserAct[$uKey][$aKey];
            $better = ($sub['points'] > $cur['points'])
                || ($sub['points'] === $cur['points'] && $sub['attempts'] < $cur['attempts'])
                || ($sub['points'] === $cur['points'] && $sub['attempts'] === $cur['attempts'] && $sub['duration_sec'] < $cur['duration_sec']);
            if ($better) {
                $bestByUserAct[$uKey][$aKey] = $sub;
            }
        }

        $scoresByActivity = [];
        foreach ($bestByUserAct as $acts) {
            foreach ($acts as $actId => $entry) {
                $scoresByActivity[$actId][] = $entry;
            }
        }
        foreach ($scoresByActivity as $actId => &$list) {
            usort($list, static function (array $a, array $b): int {
                if ($a['points'] !== $b['points']) {
                    return $b['points'] <=> $a['points'];
                }
                if ($a['attempts'] !== $b['attempts']) {
                    return $a['attempts'] <=> $b['attempts'];
                }
                if ($a['duration_sec'] !== $b['duration_sec']) {
                    return $a['duration_sec'] <=> $b['duration_sec'];
                }
                return strcmp($a['recorded_at'], $b['recorded_at']);
            });
        }
        unset($list);

        $userCanonical = [];
        foreach ($users as $u) {
            $alias = unsanitize_csv_display($u['alias']);
            if ($alias !== '') {
                $userCanonical[mb_strtolower($alias, 'UTF-8')] = $alias;
            }
        }
        foreach ($bestByUserAct as $uKey => $acts) {
            if (!isset($userCanonical[$uKey])) {
                $first = reset($acts);
                $userCanonical[$uKey] = $first['alias'];
            }
        }

        $persons = [];
        foreach ($userCanonical as $uKey => $displayAlias) {
            $acts = $bestByUserAct[$uKey] ?? [];
            $totalPoints = 0;
            $totalAttempts = 0;
            $totalDuration = 0;
            $lastAt = '';
            foreach ($acts as $entry) {
                $totalPoints += $entry['points'];
                $totalAttempts += $entry['attempts'];
                $totalDuration += $entry['duration_sec'];
                if ($entry['recorded_at'] > $lastAt) {
                    $lastAt = $entry['recorded_at'];
                }
            }
            $completed = count($acts);
            $persons[] = [
                'alias' => $displayAlias,
                'total_points' => $totalPoints,
                'completed' => $completed,
                'avg_points' => $completed > 0 ? round($totalPoints / $completed, 1) : 0,
                'total_attempts' => $totalAttempts,
                'total_duration' => $totalDuration,
                'last_at' => $lastAt,
            ];
        }

        usort($persons, static function (array $a, array $b): int {
            if ($a['total_points'] !== $b['total_points']) {
                return $b['total_points'] <=> $a['total_points'];
            }
            if ($a['completed'] !== $b['completed']) {
                return $b['completed'] <=> $a['completed'];
            }
            if ($a['total_attempts'] !== $b['total_attempts']) {
                return $a['total_attempts'] <=> $b['total_attempts'];
            }
            if ($a['total_duration'] !== $b['total_duration']) {
                return $a['total_duration'] <=> $b['total_duration'];
            }
            return strcasecmp($a['alias'], $b['alias']);
        });

        $recent = array_slice(array_reverse($allSubmissions), 0, 40);
        $nowTs = time();
        $activeList = [];
        foreach ($activeMap as $entry) {
            $activeList[] = [
                'alias' => (string)($entry['alias'] ?? ''),
                'activity' => (string)($entry['activity'] ?? ''),
                'title' => (string)($entry['title'] ?? ''),
                'step' => (string)($entry['step'] ?? ''),
                'seconds_ago' => max(0, $nowTs - (int)($entry['last_seen'] ?? $nowTs)),
                'updated_at' => (string)($entry['updated_at'] ?? ''),
            ];
        }
        usort($activeList, static fn(array $a, array $b): int => $a['seconds_ago'] <=> $b['seconds_ago']);

        respond([
            'ok' => true,
            'persons' => $persons,
            'scores' => $scoresByActivity,
            'recent' => $recent,
            'active' => $activeList,
            'stats' => [
                'users' => count($users),
                'submissions' => count($allSubmissions),
                'today' => $todayCount,
                'active_now' => count($activeList),
            ],
            'server_time' => now_cdmx(),
        ]);
    }

    respond(['ok' => false, 'error' => 'Acción GET no válida.'], 400);
}

if ($method !== 'POST') {
    respond(['ok' => false, 'error' => 'Método no permitido.'], 405);
}

verify_same_origin();
start_nd_session();

if (REQUIRE_ENCRYPTION) {
    $encChunks = $rawInput['enc'] ?? null;
    if (!is_array($encChunks) || count($encChunks) === 0 || count($encChunks) > MAX_ENC_CHUNKS) {
        respond(['ok' => false, 'error' => 'Esta API requiere envío cifrado RSA.'], 400);
    }

    $privKey = openssl_pkey_get_private($rsaKeys['private']);
    if ($privKey === false) {
        respond(['ok' => false, 'error' => 'Error al cargar la llave privada del servidor.'], 500);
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

    $sessionToken = (string)($_SESSION['nd_token'] ?? '');
    $reqToken = (string)($input['token'] ?? '');
    if ($sessionToken === '' || $reqToken === '' || !hash_equals($sessionToken, $reqToken)) {
        respond(['ok' => false, 'error' => 'Token de seguridad expirado o inválido.', 'code' => 'TOKEN_INVALID'], 403);
    }

    $reqId = (string)($input['req_id'] ?? '');
    if (!check_and_record_nonce($nonceFile, $reqId)) {
        respond(['ok' => false, 'error' => 'Identificador de solicitud duplicado o inválido.', 'code' => 'NONCE_REPLAY'], 403);
    }
} else {
    $input = $rawInput;
}

$action = strtolower(trim((string)($input['action'] ?? '')));

if ($action === 'register') {
    $alias = trim((string)($input['alias'] ?? ''));
    $email = trim((string)($input['email'] ?? ''));

    if (mb_strlen($alias, 'UTF-8') < 3 || mb_strlen($alias, 'UTF-8') > 32) {
        respond(['ok' => false, 'error' => 'El alias debe tener entre 3 y 32 caracteres.'], 400);
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 120) {
        respond(['ok' => false, 'error' => 'Ingresa un correo electrónico válido.'], 400);
    }

    $aliasLower = mb_strtolower($alias, 'UTF-8');
    $emailLower = mb_strtolower($email, 'UTF-8');
    $emailHmac = compute_email_hmac($emailLower, $appSecret);

    if (assert_super_admin_reservation($alias, $emailHmac, $appSecret)) {
        $_SESSION['is_super_admin'] = false;
        $_SESSION['admin_unlocked'] = false;
        unset($_SESSION['user_alias']);
        $configured = read_admin_auth($dataDir) !== null;
        respond([
            'ok' => false,
            'admin_flow' => $configured ? 'require_password' : 'setup_password',
            'alias' => SUPER_ADMIN_ALIAS,
            'server_time' => now_cdmx(),
        ]);
    }

    $fp = fopen($usersFile, 'c+');
    if (!$fp) {
        respond(['ok' => false, 'error' => 'No se pudo abrir la base de usuarios.'], 500);
    }
    flock($fp, LOCK_EX);
    $users = [];
    $first = fgetcsv($fp);
    if ($first === false) {
        rewind($fp);
        fputcsv($fp, USERS_HEADER);
    } else {
        while (($data = fgetcsv($fp)) !== false) {
            if (count($data) >= 5) {
                $users[] = [
                    'id' => (int)$data[0],
                    'alias' => unsanitize_csv_display((string)$data[1]),
                    'email_hmac' => (string)$data[2],
                    'email_enc' => (string)$data[3],
                    'registered_at' => (string)$data[4],
                ];
            }
        }
    }

    foreach ($users as $u) {
        if (mb_strtolower($u['alias'], 'UTF-8') === $aliasLower) {
            flock($fp, LOCK_UN);
            fclose($fp);
            respond(['ok' => false, 'error' => 'Ese alias ya está registrado. Elige otro o inicia sesión.'], 409);
        }
        if ($u['email_hmac'] !== '' && hash_equals($u['email_hmac'], $emailHmac)) {
            flock($fp, LOCK_UN);
            fclose($fp);
            respond(['ok' => false, 'error' => 'Ese correo ya está registrado. Inicia sesión con tu cuenta.'], 409);
        }
    }

    $nextId = count($users) + 1;
    $registeredAt = now_cdmx();
    $emailEnc = encrypt_email_gcm($emailLower, $appSecret);

    fseek($fp, 0, SEEK_END);
    fputcsv($fp, [
        $nextId,
        sanitize_csv_cell($alias),
        $emailHmac,
        $emailEnc,
        $registeredAt,
    ]);
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);

    $_SESSION['is_super_admin'] = false;
    $_SESSION['admin_unlocked'] = false;
    $_SESSION['user_alias'] = $alias;

    respond([
        'ok' => true,
        'user' => [
            'id' => $nextId,
            'alias' => $alias,
            'registered_at' => $registeredAt,
            'is_super_admin' => false,
        ],
        'is_super_admin' => false,
        'server_time' => $registeredAt,
    ]);
}

if ($action === 'login') {
    $alias = trim((string)($input['alias'] ?? ''));
    $email = trim((string)($input['email'] ?? ''));
    if ($alias === '' || $email === '') {
        respond(['ok' => false, 'error' => 'Ingresa tu alias y tu correo electrónico.'], 400);
    }

    $aliasLower = mb_strtolower($alias, 'UTF-8');
    $emailLower = mb_strtolower($email, 'UTF-8');
    $emailHmac = compute_email_hmac($emailLower, $appSecret);

    if (assert_super_admin_reservation($alias, $emailHmac, $appSecret)) {
        $_SESSION['is_super_admin'] = false;
        $_SESSION['admin_unlocked'] = false;
        unset($_SESSION['user_alias']);
        $configured = read_admin_auth($dataDir) !== null;
        respond([
            'ok' => false,
            'admin_flow' => $configured ? 'require_password' : 'setup_password',
            'alias' => SUPER_ADMIN_ALIAS,
            'server_time' => now_cdmx(),
        ]);
    }

    $users = read_csv_locked($usersFile, USERS_HEADER);
    foreach ($users as $u) {
        $uAlias = unsanitize_csv_display($u['alias']);
        if (
            mb_strtolower($uAlias, 'UTF-8') === $aliasLower
            && $u['email_hmac'] !== ''
            && hash_equals($u['email_hmac'], $emailHmac)
        ) {
            $_SESSION['is_super_admin'] = false;
            $_SESSION['admin_unlocked'] = false;
            $_SESSION['user_alias'] = $uAlias;

            respond([
                'ok' => true,
                'user' => [
                    'id' => (int)$u['id'],
                    'alias' => $uAlias,
                    'registered_at' => $u['registered_at'],
                    'is_super_admin' => false,
                ],
                'is_super_admin' => false,
                'server_time' => now_cdmx(),
            ]);
        }
    }
    respond(['ok' => false, 'error' => 'Alias o correo no coinciden con una cuenta registrada.'], 401);
}

if ($action === 'admin_setup_login') {
    $alias = trim((string)($input['alias'] ?? ''));
    $email = trim((string)($input['email'] ?? ''));
    $emailLower = mb_strtolower($email, 'UTF-8');
    $emailHmac = compute_email_hmac($emailLower, $appSecret);
    if (!assert_super_admin_reservation($alias, $emailHmac, $appSecret)) {
        respond(['ok' => false, 'error' => 'Solo la cuenta Super Administrador autorizada puede configurar esta clave.'], 403);
    }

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
    if ($lockFp) {
        flock($lockFp, LOCK_EX);
    }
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

    $adminUser = ensure_super_admin_user_row($usersFile, $appSecret);
    session_regenerate_id(true);
    $_SESSION['nd_token'] = bin2hex(random_bytes(24));
    $_SESSION['is_super_admin'] = true;
    $_SESSION['admin_unlocked'] = true;
    $_SESSION['user_alias'] = SUPER_ADMIN_ALIAS;

    respond([
        'ok' => true,
        'alias' => SUPER_ADMIN_ALIAS,
        'is_super_admin' => true,
        'user' => ['alias' => SUPER_ADMIN_ALIAS],
        'admin_configured' => true,
        'admin_unlocked' => true,
        'server_time' => $adminUser['registered_at'],
    ]);
}

if ($action === 'admin_verify_login') {
    $alias = trim((string)($input['alias'] ?? ''));
    $email = trim((string)($input['email'] ?? ''));
    $emailLower = mb_strtolower($email, 'UTF-8');
    $emailHmac = compute_email_hmac($emailLower, $appSecret);
    if (!assert_super_admin_reservation($alias, $emailHmac, $appSecret)) {
        respond(['ok' => false, 'error' => 'Solo la cuenta Super Administrador autorizada puede acceder.'], 403);
    }

    $password = (string)($input['password'] ?? '');
    if ($password === '') {
        respond(['ok' => false, 'error' => 'Ingresa tu contraseña de Super Administrador.'], 400);
    }
    $auth = read_admin_auth($dataDir);
    if ($auth === null) {
        respond(['ok' => false, 'admin_flow' => 'setup_password', 'error' => 'Aún no se ha configurado la contraseña de Super Administrador.'], 200);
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

    ensure_super_admin_user_row($usersFile, $appSecret);
    session_regenerate_id(true);
    $_SESSION['nd_token'] = bin2hex(random_bytes(24));
    $_SESSION['is_super_admin'] = true;
    $_SESSION['admin_unlocked'] = true;
    $_SESSION['user_alias'] = SUPER_ADMIN_ALIAS;

    respond([
        'ok' => true,
        'alias' => SUPER_ADMIN_ALIAS,
        'is_super_admin' => true,
        'user' => ['alias' => SUPER_ADMIN_ALIAS],
        'admin_configured' => true,
        'admin_unlocked' => true,
        'server_time' => now_cdmx(),
    ]);
}

if ($action === 'logout') {
    $_SESSION['is_super_admin'] = false;
    $_SESSION['admin_unlocked'] = false;
    unset($_SESSION['user_alias']);
    respond([
        'ok' => true,
        'server_time' => now_cdmx(),
    ]);
}

if ($action === 'admin_setup') {
    if (empty($_SESSION['is_super_admin']) || !is_super_admin_alias((string)($_SESSION['user_alias'] ?? ''))) {
        respond(['ok' => false, 'error' => 'Acceso denegado: exclusivo para Super Administrador.', 'code' => 'FORBIDDEN'], 403);
    }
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
    if ($lockFp) {
        flock($lockFp, LOCK_EX);
    }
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
    respond([
        'ok' => true,
        'configured' => true,
        'unlocked' => true,
        'server_time' => now_cdmx(),
    ]);
}

if ($action === 'admin_unlock') {
    if (empty($_SESSION['is_super_admin']) || !is_super_admin_alias((string)($_SESSION['user_alias'] ?? ''))) {
        respond(['ok' => false, 'error' => 'Acceso denegado: exclusivo para Super Administrador.', 'code' => 'FORBIDDEN'], 403);
    }
    $password = (string)($input['password'] ?? '');
    if ($password === '') {
        respond(['ok' => false, 'error' => 'Ingresa tu contraseña de Super Administrador.'], 400);
    }
    $auth = read_admin_auth($dataDir);
    if ($auth === null) {
        respond(['ok' => false, 'error' => 'Aún no se ha configurado la contraseña de Super Administrador.', 'code' => 'ADMIN_NOT_CONFIGURED'], 400);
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
    $_SESSION['admin_unlocked'] = true;
    respond([
        'ok' => true,
        'configured' => true,
        'unlocked' => true,
        'server_time' => now_cdmx(),
    ]);
}

if ($action === 'admin_lock') {
    $_SESSION['admin_unlocked'] = false;
    respond([
        'ok' => true,
        'unlocked' => false,
        'server_time' => now_cdmx(),
    ]);
}

if ($action === 'heartbeat') {
    $alias = trim((string)($input['alias'] ?? ''));
    $activity = trim((string)($input['activity'] ?? ''));
    $title = trim((string)($input['title'] ?? ''));
    $step = trim((string)($input['step'] ?? ''));

    if ($alias === '' || $activity === '') {
        respond(['ok' => false, 'error' => 'Faltan parámetros de heartbeat.'], 400);
    }

    $aliasClean = mb_substr(str_replace(["\r", "\n"], ' ', $alias), 0, 32, 'UTF-8');
    $titleClean = mb_substr(str_replace(["\r", "\n"], ' ', $title), 0, 90, 'UTF-8');
    $stepClean = mb_substr(str_replace(["\r", "\n"], ' ', $step), 0, 60, 'UTF-8');
    $actClean = preg_replace('/[^a-zA-Z0-9_]/', '', $activity);
    $key = mb_strtolower($aliasClean, 'UTF-8');
    $nowStr = now_cdmx();

    $activeMap = with_active_locked($activeFile, static function (array $data, int $nowTs) use ($key, $aliasClean, $actClean, $titleClean, $stepClean, $nowStr): array {
        $data[$key] = [
            'alias' => $aliasClean,
            'activity' => $actClean,
            'title' => $titleClean,
            'step' => $stepClean,
            'last_seen' => $nowTs,
            'updated_at' => $nowStr,
        ];
        return $data;
    });

    respond([
        'ok' => true,
        'active_now' => count($activeMap),
        'server_time' => $nowStr,
    ]);
}

if ($action === 'reset_maraton_pin') {
    $alias = trim((string)($input['alias'] ?? SUPER_ADMIN_ALIAS));
    $email = trim((string)($input['email'] ?? SUPER_ADMIN_EMAIL));
    $emailLower = mb_strtolower($email, 'UTF-8');
    $emailHmac = compute_email_hmac($emailLower, $appSecret);
    if (!assert_super_admin_reservation($alias, $emailHmac, $appSecret)) {
        respond(['ok' => false, 'error' => 'Solo la cuenta Super Administrador autorizada (Tutor34) puede restablecer el PIN del Maratón.', 'code' => 'FORBIDDEN'], 403);
    }

    $adminPassword = (string)($input['admin_password'] ?? '');
    if ($adminPassword === '') {
        respond(['ok' => false, 'error' => 'Ingresa la contraseña de Super Administrador (Tutor34).'], 400);
    }

    $newPin = trim((string)($input['new_pin'] ?? ''));
    $confirmPin = trim((string)($input['confirm_pin'] ?? ''));
    if (mb_strlen($newPin, 'UTF-8') < 4 || mb_strlen($newPin, 'UTF-8') > 64) {
        respond(['ok' => false, 'error' => 'El nuevo PIN del Maratón debe tener entre 4 y 64 caracteres.'], 400);
    }
    if (!hash_equals($newPin, $confirmPin)) {
        respond(['ok' => false, 'error' => 'La confirmación del nuevo PIN no coincide.'], 400);
    }

    $auth = read_admin_auth($dataDir);
    if ($auth === null) {
        respond([
            'ok' => false,
            'error' => 'Aún no se ha configurado la contraseña de Super Administrador (Tutor34). Configúrala primero desde Inicio o Seguimiento.',
            'code' => 'ADMIN_NOT_CONFIGURED',
        ], 400);
    }

    $rlResult = with_admin_rate_limit($dataDir, static function (array &$rlState, int $now) use ($adminPassword, $auth): array {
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
        if (!password_verify($adminPassword, (string)$auth['password_hash'])) {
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

    $pinHash = password_hash($newPin, PASSWORD_DEFAULT);
    if (!$pinHash) {
        respond(['ok' => false, 'error' => 'No se pudo generar el hash del nuevo PIN.'], 500);
    }

    $saved = write_maraton_pin($dataDir, $pinHash);
    respond([
        'ok' => true,
        'message' => 'PIN actualizado correctamente',
        'updated_at' => $saved['updated_at'],
        'server_time' => $saved['updated_at'],
    ]);
}

if ($action === 'maraton_tutor_claim') {
    $tutorKey = trim((string)($input['tutor_key'] ?? ''));
    if (mb_strlen($tutorKey, 'UTF-8') < 4 || mb_strlen($tutorKey, 'UTF-8') > 64) {
        respond(['ok' => false, 'error' => 'El PIN de Tutor debe tener entre 4 y 64 caracteres.'], 400);
    }
    $st = get_tutor_key_status($dataDir);
    if ($st['configured']) {
        if (verify_tutor_key($dataDir, $tutorKey)) {
            respond(['ok' => true, 'configured' => true, 'verified' => true, 'server_time' => now_cdmx()]);
        }
        respond(['ok' => false, 'error' => 'Ya existe una clave de Tutor configurada. Ingresa la clave vigente.'], 409);
    }
    $hash = password_hash($tutorKey, PASSWORD_BCRYPT);
    if (!$hash || file_put_contents(tutor_key_file($dataDir), $hash . "\n", LOCK_EX) === false) {
        respond(['ok' => false, 'error' => 'No se pudo guardar el PIN de Tutor en el servidor.'], 500);
    }
    @chmod(tutor_key_file($dataDir), 0600);
    respond(['ok' => true, 'configured' => true, 'claimed' => true, 'server_time' => now_cdmx()]);
}

if ($action === 'maraton_tutor') {
    $tutorKey = trim((string)($input['tutor_key'] ?? ''));
    $st = get_tutor_key_status($dataDir);
    if (!$st['configured']) {
        respond(['ok' => false, 'error' => 'Configura primero el PIN de Tutor en el panel.'], 403);
    }
    if (!verify_tutor_key($dataDir, $tutorKey)) {
        respond(['ok' => false, 'error' => 'Clave o PIN de Tutor inválido.'], 403);
    }

    $roomCode = strtoupper(preg_replace('/[^a-zA-Z0-9]/', '', (string)($input['room_code'] ?? '')));
    $roomStatus = strtolower(trim((string)($input['room_status'] ?? 'waiting')));
    if (!in_array($roomStatus, ['waiting', 'playing', 'paused', 'resolved', 'finished'], true)) {
        $roomStatus = 'waiting';
    }
    $motive = strtolower(trim((string)($input['motive'] ?? 'bootcamp')));
    if (!in_array($motive, ['bootcamp', 'curso1', 'curso2', 'curso3', 'curso5', 'curso6'], true)) {
        $motive = 'bootcamp';
    }
    $phase = strtoupper(trim((string)($input['phase'] ?? 'READING')));
    if (!in_array($phase, ['READING', 'ANSWERING', 'REVEAL'], true)) {
        $phase = 'READING';
    }
    $qIndex = max(0, (int)($input['q_index'] ?? 0));
    $questionId = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($input['question_id'] ?? ''));
    $durSec = max(5, min(120, (int)($input['answer_duration_sec'] ?? 25)));
    $activeCount = max(0, (int)($input['active_count'] ?? 0));
    $answerStartedAt = null;
    if ($phase === 'ANSWERING' && $roomStatus === 'playing') {
        $prevRoom = read_maraton_room($dataDir);
        if (
            is_array($prevRoom)
            && ($prevRoom['room_code'] ?? '') === $roomCode
            && (int)($prevRoom['q_index'] ?? -1) === $qIndex
            && strtoupper((string)($prevRoom['phase'] ?? '')) === 'ANSWERING'
            && !empty($prevRoom['answer_started_at'])
        ) {
            $answerStartedAt = (float)$prevRoom['answer_started_at'];
        } else {
            $answerStartedAt = microtime(true);
        }
    }

    $cardIn = $input['current_card_public'] ?? null;
    $cardPublic = null;
    if (is_array($cardIn) && !empty($cardIn['q'])) {
        $optsClean = [];
        if (!empty($cardIn['opts']) && is_array($cardIn['opts'])) {
            foreach (array_slice($cardIn['opts'], 0, 4) as $optVal) {
                $optsClean[] = mb_substr(trim((string)$optVal), 0, 260, 'UTF-8');
            }
        }
        $cardPublic = [
            'id' => preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($cardIn['id'] ?? $questionId)),
            'q' => mb_substr(trim((string)$cardIn['q']), 0, 500, 'UTF-8'),
            'opts' => $optsClean,
            'cat' => mb_substr(trim((string)($cardIn['cat'] ?? $cardIn['mod'] ?? '')), 0, 80, 'UTF-8'),
            'diff' => mb_substr(trim((string)($cardIn['diff'] ?? '')), 0, 24, 'UTF-8'),
            'mod' => mb_substr(trim((string)($cardIn['mod'] ?? '')), 0, 80, 'UTF-8'),
        ];
        if ($phase === 'REVEAL' || in_array($roomStatus, ['resolved', 'finished'], true)) {
            if (isset($cardIn['correct'])) {
                $cardPublic['correct'] = (int)$cardIn['correct'];
            }
            if (isset($cardIn['why'])) {
                $cardPublic['why'] = mb_substr(trim((string)$cardIn['why']), 0, 500, 'UTF-8');
            }
        }
    }

    $nowStr = now_cdmx();
    $roomSnapshot = [
        'room_code' => $roomCode,
        'room_status' => $roomStatus,
        'motive' => $motive,
        'q_index' => $qIndex,
        'question_id' => $questionId,
        'phase' => $phase,
        'answer_duration_sec' => $durSec,
        'answer_started_at' => $answerStartedAt,
        'active_count' => $activeCount,
        'current_card_public' => $cardPublic,
        'updated_at' => $nowStr,
    ];
    if (!write_maraton_room($dataDir, $roomSnapshot)) {
        respond(['ok' => false, 'error' => 'No se pudo actualizar el estado sincronizado del Maratón.'], 500);
    }

    respond([
        'ok' => true,
        'room' => $roomSnapshot,
        'server_time' => $nowStr,
    ]);
}

// Default POST (save score)
$alias = trim((string)($input['alias'] ?? ''));
$activity = trim((string)($input['activity'] ?? ''));
$points = max(0, min(100, (int)round((float)($input['points'] ?? 0))));
$attempts = max(1, (int)($input['attempts'] ?? 1));
$durationSec = max(0, (int)($input['duration_sec'] ?? 0));

if ($alias === '' || !preg_match('/^[a-z0-9_]{2,32}$/', $activity)) {
    respond(['ok' => false, 'error' => 'Alias o identificador de actividad inválido.'], 400);
}

$users = read_csv_locked($usersFile, USERS_HEADER);
$aliasLower = mb_strtolower($alias, 'UTF-8');
$canonicalAlias = null;
foreach ($users as $u) {
    $uAlias = unsanitize_csv_display($u['alias']);
    if (mb_strtolower($uAlias, 'UTF-8') === $aliasLower) {
        $canonicalAlias = $uAlias;
        break;
    }
}
if ($canonicalAlias === null) {
    respond(['ok' => false, 'error' => 'Cuenta no registrada. Regístrate antes de enviar puntaje.'], 403);
}

$recordedAt = now_cdmx();
$saved = append_csv_locked(
    $scoresFile,
    SCORES_HEADER,
    [
        sanitize_csv_cell($canonicalAlias),
        sanitize_csv_cell($activity),
        $points,
        $attempts,
        $recordedAt,
        $durationSec,
    ]
);

if (!$saved) {
    respond(['ok' => false, 'error' => 'No se pudo guardar la calificación.'], 500);
}

with_active_locked($activeFile, static function (array $data) use ($aliasLower): array {
    unset($data[$aliasLower]);
    return $data;
});

respond([
    'ok' => true,
    'alias' => $canonicalAlias,
    'activity' => $activity,
    'points' => $points,
    'attempts' => $attempts,
    'duration_sec' => $durationSec,
    'recorded_at' => $recordedAt,
    'server_time' => $recordedAt,
]);
