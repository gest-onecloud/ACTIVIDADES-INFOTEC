<?php
declare(strict_types=1);

date_default_timezone_set('America/Mexico_City');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

const USERS_FILE = __DIR__ . '/users.csv';
const SCORES_FILE = __DIR__ . '/scores.csv';
const ACTIVE_FILE = __DIR__ . '/active_now.json';
const ACTIVE_TTL = 90;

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
            ftruncate($fp, 0);
            rewind($fp);
            fputcsv($fp, $header);
            fflush($fp);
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

function with_active_locked(callable $fn): array {
    $fp = fopen(ACTIVE_FILE, 'c+');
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

function get_input(): array {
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

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$input = get_input();
$action = strtolower(trim((string)($input['action'] ?? '')));

if ($method === 'GET' && ($action === 'list' || $action === '')) {
    $users = read_csv_locked(USERS_FILE, ['id', 'alias', 'email', 'registered_at']);
    $scoresRaw = read_csv_locked(SCORES_FILE, ['alias', 'activity', 'points', 'attempts', 'recorded_at', 'duration_sec']);
    $activeMap = with_active_locked(static function (array $data): array {
        return $data;
    });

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
        $userCanonical[mb_strtolower($alias, 'UTF-8')] = $alias;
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

if ($method !== 'POST') {
    respond(['ok' => false, 'error' => 'Método no permitido.'], 405);
}

if ($action === 'register') {
    $alias = trim((string)($input['alias'] ?? ''));
    $email = trim((string)($input['email'] ?? ''));

    if (mb_strlen($alias, 'UTF-8') < 3 || mb_strlen($alias, 'UTF-8') > 32) {
        respond(['ok' => false, 'error' => 'El alias debe tener entre 3 y 32 caracteres.'], 400);
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 120) {
        respond(['ok' => false, 'error' => 'Ingresa un correo electrónico válido.'], 400);
    }

    $fp = fopen(USERS_FILE, 'c+');
    if (!$fp) {
        respond(['ok' => false, 'error' => 'No se pudo abrir la base de usuarios.'], 500);
    }
    flock($fp, LOCK_EX);
    $users = [];
    $first = fgetcsv($fp);
    if ($first === false) {
        rewind($fp);
        fputcsv($fp, ['id', 'alias', 'email', 'registered_at']);
    } else {
        while (($data = fgetcsv($fp)) !== false) {
            if (count($data) >= 4) {
                $users[] = [
                    'id' => (int)$data[0],
                    'alias' => unsanitize_csv_display((string)$data[1]),
                    'email' => unsanitize_csv_display((string)$data[2]),
                    'registered_at' => (string)$data[3],
                ];
            }
        }
    }

    $aliasLower = mb_strtolower($alias, 'UTF-8');
    $emailLower = mb_strtolower($email, 'UTF-8');
    foreach ($users as $u) {
        if (mb_strtolower($u['alias'], 'UTF-8') === $aliasLower) {
            flock($fp, LOCK_UN);
            fclose($fp);
            respond(['ok' => false, 'error' => 'Ese alias ya está registrado. Elige otro o inicia sesión.'], 409);
        }
        if (mb_strtolower($u['email'], 'UTF-8') === $emailLower) {
            flock($fp, LOCK_UN);
            fclose($fp);
            respond(['ok' => false, 'error' => 'Ese correo ya está registrado. Inicia sesión con tu cuenta.'], 409);
        }
    }

    $nextId = count($users) + 1;
    $registeredAt = now_cdmx();
    fseek($fp, 0, SEEK_END);
    fputcsv($fp, [
        $nextId,
        sanitize_csv_cell($alias),
        sanitize_csv_cell($emailLower),
        $registeredAt,
    ]);
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);

    respond([
        'ok' => true,
        'user' => [
            'id' => $nextId,
            'alias' => $alias,
            'email' => $emailLower,
            'registered_at' => $registeredAt,
        ],
        'server_time' => $registeredAt,
    ]);
}

if ($action === 'login') {
    $alias = trim((string)($input['alias'] ?? ''));
    $email = trim((string)($input['email'] ?? ''));
    if ($alias === '' || $email === '') {
        respond(['ok' => false, 'error' => 'Ingresa tu alias y tu correo electrónico.'], 400);
    }

    $users = read_csv_locked(USERS_FILE, ['id', 'alias', 'email', 'registered_at']);
    $aliasLower = mb_strtolower($alias, 'UTF-8');
    $emailLower = mb_strtolower($email, 'UTF-8');
    foreach ($users as $u) {
        $uAlias = unsanitize_csv_display($u['alias']);
        $uEmail = unsanitize_csv_display($u['email']);
        if (mb_strtolower($uAlias, 'UTF-8') === $aliasLower && mb_strtolower($uEmail, 'UTF-8') === $emailLower) {
            respond([
                'ok' => true,
                'user' => [
                    'id' => (int)$u['id'],
                    'alias' => $uAlias,
                    'email' => $uEmail,
                    'registered_at' => $u['registered_at'],
                ],
                'server_time' => now_cdmx(),
            ]);
        }
    }
    respond(['ok' => false, 'error' => 'Alias o correo no coinciden con una cuenta registrada.'], 401);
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

    $activeMap = with_active_locked(static function (array $data, int $nowTs) use ($key, $aliasClean, $actClean, $titleClean, $stepClean, $nowStr): array {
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

// Default POST: save score
$alias = trim((string)($input['alias'] ?? ''));
$activity = trim((string)($input['activity'] ?? ''));
$points = max(0, min(100, (int)round((float)($input['points'] ?? 0))));
$attempts = max(1, (int)($input['attempts'] ?? 1));
$durationSec = max(0, (int)($input['duration_sec'] ?? 0));

if ($alias === '' || !preg_match('/^[a-z0-9_]{2,32}$/', $activity)) {
    respond(['ok' => false, 'error' => 'Alias o identificador de actividad inválido.'], 400);
}

$users = read_csv_locked(USERS_FILE, ['id', 'alias', 'email', 'registered_at']);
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
    SCORES_FILE,
    ['alias', 'activity', 'points', 'attempts', 'recorded_at', 'duration_sec'],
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

with_active_locked(static function (array $data) use ($aliasLower): array {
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
