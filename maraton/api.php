<?php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

date_default_timezone_set('America/Mexico_City');
$dir = __DIR__ . '/rooms';
if (!is_dir($dir)) mkdir($dir, 0755, true);

$raw = file_get_contents('php://input');
$data = json_decode($raw, true) ?: [];
$action = $data['action'] ?? ($_GET['action'] ?? '');
$room = preg_replace('/[^a-zA-Z0-9]/', '', $data['room'] ?? ($_GET['room'] ?? ''));
$role = $data['role'] ?? ($_GET['role'] ?? 'player');

function roomFile($dir, $room) {
    return $dir . '/' . $room . '.json';
}

function resolveMaratonDataDir() {
    $outside = dirname(__DIR__, 2) . '/nd_private_data';
    $local = dirname(__DIR__) . '/_private_data';
    if (is_dir($outside) && is_writable($outside)) return $outside;
    if (is_dir($local) && is_writable($local)) return $local;
    if (is_dir($outside)) return $outside;
    if (is_dir($local)) return $local;
    return null;
}

function readMaratonPinHash() {
    $candidates = [
        dirname(__DIR__, 2) . '/nd_private_data/maraton_pin.json',
        dirname(__DIR__) . '/_private_data/maraton_pin.json',
    ];
    foreach ($candidates as $path) {
        if (!file_exists($path)) continue;
        $fp = @fopen($path, 'r');
        if (!$fp) continue;
        flock($fp, LOCK_SH);
        $raw = stream_get_contents($fp);
        flock($fp, LOCK_UN);
        fclose($fp);
        $parsed = $raw ? json_decode($raw, true) : null;
        if (is_array($parsed)) {
            $hash = trim((string)($parsed['pin_hash'] ?? $parsed['hash'] ?? ''));
            if ($hash !== '') return $hash;
        }
    }
    return '';
}

function isTutorKeyConfigured() {
    if (readMaratonPinHash() !== '') return true;
    $envKey = getenv('MARATON_TUTOR_KEY');
    if (is_string($envKey) && trim($envKey) !== '') return true;
    $dataDir = resolveMaratonDataDir();
    if ($dataDir && file_exists($dataDir . '/tutor_key.hash')) {
        return trim((string)file_get_contents($dataDir . '/tutor_key.hash')) !== '';
    }
    return false;
}

function checkTutorAuth($data) {
    if (!isTutorKeyConfigured()) return true;
    $cand = trim(strval($data['tutorKey'] ?? ''));
    if ($cand === '') return false;
    $pinHash = readMaratonPinHash();
    if ($pinHash !== '') {
        if (str_starts_with($pinHash, '$')) {
            return password_verify($cand, $pinHash);
        }
        return false;
    }
    $envKey = getenv('MARATON_TUTOR_KEY');
    if (is_string($envKey) && trim($envKey) !== '') {
        return hash_equals(trim($envKey), $cand);
    }
    $dataDir = resolveMaratonDataDir();
    if ($dataDir && file_exists($dataDir . '/tutor_key.hash')) {
        $raw = trim((string)file_get_contents($dataDir . '/tutor_key.hash'));
        if ($raw !== '' && str_starts_with($raw, '$')) {
            return password_verify($cand, $raw);
        }
    }
    return false;
}

function requireTutorAuth($data) {
    if (!checkTutorAuth($data)) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'Clave o PIN de Tutor requerido o inválido.', 'code' => 'TUTOR_AUTH_FAILED']);
        exit;
    }
}

function resolvePhase($state) {
    if (!empty($state['phase']) && in_array($state['phase'], ['READING', 'ANSWERING', 'REVEAL'], true)) {
        return $state['phase'];
    }
    $status = $state['status'] ?? 'waiting';
    if (in_array($status, ['resolved', 'finished'], true)) return 'REVEAL';
    if (!empty($state['cardStarted'])) return 'ANSWERING';
    return 'READING';
}

function getRemaining($state) {
    $status = $state['status'] ?? 'waiting';
    $phase = resolvePhase($state);
    $duration = floatval($state['duration'] ?? 25);
    if ($status === 'playing' && $phase === 'ANSWERING' && !empty($state['cardStarted'])) {
        $elapsed = microtime(true) - floatval($state['cardStarted']);
        return max(0.0, round($duration - $elapsed, 2));
    }
    if ($status === 'paused' && isset($state['pausedRemaining']) && $state['pausedRemaining'] !== null) {
        return max(0.0, round(floatval($state['pausedRemaining']), 2));
    }
    return 0.0;
}

function normalizeMotive($m) {
    return in_array($m, ['bootcamp', 'curso1', 'curso2', 'curso3', 'curso5', 'curso6'], true) ? $m : 'bootcamp';
}

function sanitizeStateForClient($state, $role) {
    $copy = $state;
    $copy['motive'] = normalizeMotive($copy['motive'] ?? 'bootcamp');
    $status = $copy['status'] ?? 'waiting';
    $phase = resolvePhase($copy);
    $copy['phase'] = $phase;

    if (!empty($copy['players']) && is_array($copy['players'])) {
        foreach ($copy['players'] as &$pl) {
            unset($pl['sessionToken']);
        }
        unset($pl);
    }

    $revealSafe = ($phase === 'REVEAL' || in_array($status, ['resolved', 'finished'], true));
    if ($role !== 'presenter' && !$revealSafe) {
        if (!empty($copy['currentCard']) && is_array($copy['currentCard'])) {
            unset($copy['currentCard']['correct'], $copy['currentCard']['why']);
        }
    }

    $copy['answeredIds'] = array_keys($copy['answers'] ?? []);
    if ($role !== 'presenter' && $status === 'playing') {
        $copy['answers'] = [];
    }

    $copy['remaining'] = getRemaining($state);
    $copy['serverNow'] = microtime(true);
    return $copy;
}

function withRoomLock($file, $callback) {
    if (!file_exists($file)) {
        return ['ok' => false, 'error' => 'Sala no existe'];
    }
    $fp = fopen($file, 'c+');
    if (!$fp) {
        return ['ok' => false, 'error' => 'No se pudo abrir la sala'];
    }
    if (!flock($fp, LOCK_EX)) {
        fclose($fp);
        return ['ok' => false, 'error' => 'Error de concurrencia'];
    }

    rewind($fp);
    $content = stream_get_contents($fp);
    $state = $content ? json_decode($content, true) : null;
    if (!$state) {
        flock($fp, LOCK_UN);
        fclose($fp);
        return ['ok' => false, 'error' => 'Estado de sala inválido'];
    }

    $res = $callback($state);
    if (!empty($res['save'])) {
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($state, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
        fflush($fp);
    }

    flock($fp, LOCK_UN);
    fclose($fp);

    return ['ok' => true, 'payload' => $res['payload'] ?? [], 'state' => $state];
}

if ($action === 'create') {
    requireTutorAuth($data);
    $code = strtoupper(substr(md5(uniqid((string)mt_rand(), true)), 0, 6));
    $goal = intval($data['goal'] ?? 25);
    if ($goal < 0) $goal = 0;
    $duration = intval($data['duration'] ?? 25);
    if ($duration < 5) $duration = 5;
    if ($duration > 120) $duration = 120;
    $motive = normalizeMotive($data['motive'] ?? 'bootcamp');

    $state = [
        'code' => $code,
        'status' => 'waiting',
        'phase' => 'READING',
        'goal' => $goal,
        'duration' => $duration,
        'motive' => $motive,
        'players' => [],
        'removedInactive' => [],
        'currentCard' => null,
        'qIndex' => 0,
        'roundId' => 0,
        'cardStarted' => null,
        'pausedRemaining' => null,
        'startedAt' => null,
        'finishedAt' => null,
        'answers' => [],
        'lastStats' => null,
        'created' => date('Y-m-d H:i:s')
    ];
    file_put_contents(roomFile($dir, $code), json_encode($state, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX);
    echo json_encode(['ok' => true, 'room' => $code, 'state' => sanitizeStateForClient($state, 'presenter')]);
    exit;
}

if (!$room) {
    echo json_encode(['ok' => false, 'error' => 'Código de sala requerido']);
    exit;
}

$file = roomFile($dir, $room);

if ($action === 'state') {
    $effectiveRole = ($role === 'presenter' && checkTutorAuth($data)) ? 'presenter' : 'player';
    $res = withRoomLock($file, function(&$state) {
        return ['save' => false];
    });
    if (!$res['ok']) { echo json_encode(['ok' => false, 'error' => $res['error']]); exit; }
    echo json_encode(['ok' => true, 'state' => sanitizeStateForClient($res['state'], $effectiveRole)]);
    exit;
}

if ($action === 'join') {
    $name = trim(preg_replace('/\s+/', ' ', $data['name'] ?? ''));
    $name = mb_substr($name, 0, 24);
    $emoji = $data['emoji'] ?? '🛡️';
    $reqPid = strval($data['playerId'] ?? '');
    $reqToken = strval($data['playerToken'] ?? '');

    if (mb_strlen($name) < 2) {
        echo json_encode(['ok' => false, 'error' => 'El nombre debe tener al menos 2 caracteres']);
        exit;
    }

    $res = withRoomLock($file, function(&$state) use ($name, $emoji, $reqPid, $reqToken) {
        if ($state['status'] === 'finished') {
            return ['save' => false, 'payload' => ['error' => 'Esta partida ya terminó']];
        }
        $now = microtime(true);
        $nameLower = mb_strtolower($name, 'UTF-8');

        foreach ($state['players'] as $eid => $ep) {
            if (mb_strtolower($ep['name'] ?? '', 'UTF-8') === $nameLower) {
                $existingToken = strval($ep['sessionToken'] ?? '');
                if ($reqPid === $eid && $existingToken !== '' && hash_equals($existingToken, $reqToken)) {
                    $state['players'][$eid]['emoji'] = $emoji;
                    $state['players'][$eid]['lastSeen'] = $now;
                    $state['players'][$eid]['missedRounds'] = 0;
                    return ['save' => true, 'payload' => ['playerId' => $eid, 'playerToken' => $existingToken]];
                }
                $lastSeen = floatval($ep['lastSeen'] ?? $now);
                if (($now - $lastSeen) > 45.0) {
                    unset($state['players'][$eid], $state['answers'][$eid]);
                    break;
                }
                return ['save' => false, 'payload' => ['error' => 'Ese nombre ya tiene una sesión activa en esta sala (sesión única).']];
            }
        }

        if (count($state['players']) >= 50) {
            return ['save' => false, 'payload' => ['error' => 'Sala llena (máximo 50 jugadores)']];
        }

        if ($reqPid !== '' && isset($state['players'][$reqPid])) {
            $oldTok = strval($state['players'][$reqPid]['sessionToken'] ?? '');
            if ($oldTok !== '' && hash_equals($oldTok, $reqToken)) {
                unset($state['players'][$reqPid], $state['answers'][$reqPid]);
            }
        }

        $id = uniqid('p');
        $token = bin2hex(random_bytes(16));
        $state['players'][$id] = [
            'id' => $id,
            'sessionToken' => $token,
            'name' => $name,
            'emoji' => $emoji,
            'pos' => 0,
            'score' => 0,
            'streak' => 0,
            'correctCount' => 0,
            'answeredCount' => 0,
            'missedRounds' => 0,
            'lastSeen' => $now,
            'lastAdvance' => 0,
            'lastCorrect' => null,
            'lastTime' => null
        ];
        return ['save' => true, 'payload' => ['playerId' => $id, 'playerToken' => $token]];
    });

    if (!$res['ok']) { echo json_encode(['ok' => false, 'error' => $res['error']]); exit; }
    if (!empty($res['payload']['error'])) { echo json_encode(['ok' => false, 'error' => $res['payload']['error']]); exit; }

    echo json_encode([
        'ok' => true,
        'playerId' => $res['payload']['playerId'],
        'playerToken' => $res['payload']['playerToken'],
        'state' => sanitizeStateForClient($res['state'], 'player')
    ]);
    exit;
}

if ($action === 'keepalive') {
    $pid = strval($data['playerId'] ?? '');
    $reqToken = strval($data['playerToken'] ?? '');
    $res = withRoomLock($file, function(&$state) use ($pid, $reqToken) {
        if (!isset($state['players'][$pid])) {
            $removed = $state['removedInactive'][$pid] ?? null;
            return ['save' => false, 'payload' => ['error' => $removed ? 'Desconectado por inactividad' : 'Jugador no encontrado', 'removed' => $removed]];
        }
        $existingToken = strval($state['players'][$pid]['sessionToken'] ?? '');
        if ($existingToken !== '' && !hash_equals($existingToken, $reqToken)) {
            return ['save' => false, 'payload' => ['error' => 'Sesión inválida o abierta en otro dispositivo']];
        }
        $state['players'][$pid]['lastSeen'] = microtime(true);
        return ['save' => true];
    });
    if (!$res['ok']) { echo json_encode(['ok' => false, 'error' => $res['error']]); exit; }
    if (!empty($res['payload']['error'])) { echo json_encode(['ok' => false, 'error' => $res['payload']['error'], 'removed' => $res['payload']['removed'] ?? null]); exit; }
    echo json_encode(['ok' => true, 'serverNow' => microtime(true)]);
    exit;
}

if ($action === 'leave') {
    $pid = strval($data['playerId'] ?? '');
    $reqToken = strval($data['playerToken'] ?? '');
    $res = withRoomLock($file, function(&$state) use ($pid, $reqToken) {
        if (isset($state['players'][$pid])) {
            $existingToken = strval($state['players'][$pid]['sessionToken'] ?? '');
            if ($existingToken === '' || hash_equals($existingToken, $reqToken)) {
                unset($state['players'][$pid], $state['answers'][$pid]);
                return ['save' => true];
            }
        }
        return ['save' => false];
    });
    echo json_encode(['ok' => true]);
    exit;
}

if ($action === 'config') {
    requireTutorAuth($data);
    $goal = isset($data['goal']) ? max(0, intval($data['goal'])) : null;
    $duration = isset($data['duration']) ? max(5, min(120, intval($data['duration']))) : null;
    $motive = isset($data['motive']) ? normalizeMotive($data['motive']) : null;

    $res = withRoomLock($file, function(&$state) use ($goal, $duration, $motive) {
        if ($goal !== null) $state['goal'] = $goal;
        if ($duration !== null) $state['duration'] = $duration;
        if ($motive !== null) $state['motive'] = $motive;
        return ['save' => true];
    });
    if (!$res['ok']) { echo json_encode($res); exit; }
    echo json_encode(['ok' => true, 'state' => sanitizeStateForClient($res['state'], 'presenter')]);
    exit;
}

if ($action === 'start') {
    requireTutorAuth($data);
    $res = withRoomLock($file, function(&$state) {
        $state['status'] = 'playing';
        $state['phase'] = 'READING';
        $state['startedAt'] = time();
        $state['finishedAt'] = null;
        $state['answers'] = [];
        return ['save' => true];
    });
    if (!$res['ok']) { echo json_encode($res); exit; }
    echo json_encode(['ok' => true, 'state' => sanitizeStateForClient($res['state'], 'presenter')]);
    exit;
}

if ($action === 'setCard') {
    requireTutorAuth($data);
    $card = $data['card'] ?? null;
    $duration = isset($data['duration']) ? max(5, min(120, intval($data['duration']))) : null;
    $qIndex = isset($data['qIndex']) ? max(1, intval($data['qIndex'])) : null;
    if (!$card || empty($card['q'])) {
        echo json_encode(['ok' => false, 'error' => 'Tarjeta inválida']);
        exit;
    }

    $res = withRoomLock($file, function(&$state) use ($card, $duration, $qIndex) {
        if ($duration !== null) $state['duration'] = $duration;
        $state['status'] = 'playing';
        $state['phase'] = 'READING';
        $state['currentCard'] = $card;
        $state['roundId'] = intval($state['roundId'] ?? 0) + 1;
        $state['qIndex'] = $qIndex !== null ? $qIndex : $state['roundId'];
        if (empty($state['startedAt'])) $state['startedAt'] = time();
        $state['cardStarted'] = null;
        $state['pausedRemaining'] = null;
        $state['answers'] = [];
        $state['lastStats'] = null;

        foreach ($state['players'] as &$p) {
            $p['lastAdvance'] = 0;
            $p['lastCorrect'] = null;
            $p['lastTime'] = null;
        }
        return ['save' => true];
    });
    if (!$res['ok']) { echo json_encode($res); exit; }
    echo json_encode(['ok' => true, 'state' => sanitizeStateForClient($res['state'], 'presenter')]);
    exit;
}

if ($action === 'startAnswering') {
    requireTutorAuth($data);
    $duration = isset($data['duration']) ? max(5, min(120, intval($data['duration']))) : null;

    $res = withRoomLock($file, function(&$state) use ($duration) {
        if (empty($state['currentCard']) || in_array($state['status'] ?? '', ['resolved', 'finished'], true)) {
            return ['save' => false, 'payload' => ['error' => 'No hay pregunta activa en fase de lectura']];
        }
        if ($duration !== null) $state['duration'] = $duration;
        $state['status'] = 'playing';
        $state['phase'] = 'ANSWERING';
        $state['cardStarted'] = microtime(true);
        $state['pausedRemaining'] = null;
        return ['save' => true];
    });
    if (!$res['ok']) { echo json_encode($res); exit; }
    if (!empty($res['payload']['error'])) { echo json_encode(['ok' => false, 'error' => $res['payload']['error']]); exit; }
    echo json_encode(['ok' => true, 'state' => sanitizeStateForClient($res['state'], 'presenter')]);
    exit;
}

if ($action === 'answer') {
    $pid = $data['playerId'] ?? '';
    $reqToken = strval($data['playerToken'] ?? '');
    $choice = intval($data['choice'] ?? -1);
    $choiceText = isset($data['choiceText']) ? trim(strval($data['choiceText'])) : '';

    $res = withRoomLock($file, function(&$state) use ($pid, $reqToken, $choice, $choiceText) {
        if (!isset($state['players'][$pid])) {
            return ['save' => false, 'payload' => ['error' => 'Jugador no encontrado']];
        }
        $existingToken = strval($state['players'][$pid]['sessionToken'] ?? '');
        if ($existingToken !== '' && !hash_equals($existingToken, $reqToken)) {
            return ['save' => false, 'payload' => ['error' => 'Sesión inválida o iniciada en otro dispositivo']];
        }
        if ($state['status'] !== 'playing' || empty($state['currentCard'])) {
            return ['save' => false, 'payload' => ['error' => 'La ronda no está activa']];
        }
        $phase = resolvePhase($state);
        if ($phase !== 'ANSWERING') {
            return ['save' => false, 'payload' => ['error' => 'Espera a que el tutor inicie el tiempo de respuesta']];
        }
        if (isset($state['answers'][$pid])) {
            return ['save' => false, 'payload' => ['error' => 'Ya respondiste esta pregunta']];
        }

        // Resolve canonical choice index by text when provided to protect against shuffled positions
        $resolvedChoice = $choice;
        $opts = $state['currentCard']['opts'] ?? [];
        if ($choiceText !== '' && is_array($opts)) {
            $matchedIdx = array_search($choiceText, $opts, true);
            if ($matchedIdx !== false) {
                $resolvedChoice = intval($matchedIdx);
            }
        }
        if ($resolvedChoice < 0 || $resolvedChoice >= count($opts)) {
            return ['save' => false, 'payload' => ['error' => 'Opción de respuesta inválida']];
        }

        $duration = floatval($state['duration'] ?? 25);
        $elapsed = microtime(true) - floatval($state['cardStarted'] ?? microtime(true));
        if ($elapsed > $duration + 2.0) {
            return ['save' => false, 'payload' => ['error' => 'Tiempo agotado']];
        }

        $clampedElapsed = max(0.1, min($duration, round($elapsed, 2)));
        $state['answers'][$pid] = [
            'choice' => $resolvedChoice,
            'time' => $clampedElapsed
        ];
        $state['players'][$pid]['lastSeen'] = microtime(true);
        $state['players'][$pid]['missedRounds'] = 0;
        return ['save' => true, 'payload' => ['elapsed' => $clampedElapsed]];
    });

    if (!$res['ok']) { echo json_encode($res); exit; }
    if (!empty($res['payload']['error'])) { echo json_encode(['ok' => false, 'error' => $res['payload']['error']]); exit; }
    echo json_encode(['ok' => true, 'elapsed' => $res['payload']['elapsed']]);
    exit;
}

if ($action === 'resolve') {
    requireTutorAuth($data);
    $fallbackCorrect = intval($data['correct'] ?? -1);

    $res = withRoomLock($file, function(&$state) use ($fallbackCorrect) {
        if (in_array($state['status'], ['resolved', 'finished'], true)) {
            return ['save' => false];
        }

        $correct = isset($state['currentCard']['correct']) ? intval($state['currentCard']['correct']) : $fallbackCorrect;
        $numOpts = count($state['currentCard']['opts'] ?? [0, 1, 2, 3]);
        $counts = array_fill(0, max(4, $numOpts), 0);
        $duration = floatval($state['duration'] ?? 25);
        $goal = intval($state['goal'] ?? 0);

        $fastLimit = min(12.0, round($duration * 0.25, 1));
        $midLimit = min(30.0, round($duration * 0.60, 1));

        foreach ($state['answers'] as $ans) {
            $c = intval($ans['choice']);
            if ($c >= 0 && $c < count($counts)) {
                $counts[$c]++;
            }
        }

        if (!isset($state['removedInactive']) || !is_array($state['removedInactive'])) {
            $state['removedInactive'] = [];
        }
        $toRemove = [];

        foreach ($state['players'] as $pid => &$player) {
            if (!isset($state['answers'][$pid])) {
                $player['lastAdvance'] = 0;
                $player['lastCorrect'] = null;
                $player['lastTime'] = null;
                $player['streak'] = 0;
                $missed = intval($player['missedRounds'] ?? 0) + 1;
                $player['missedRounds'] = $missed;
                if ($missed >= 4) {
                    $toRemove[$pid] = $player['name'] ?? '';
                }
                continue;
            }

            $player['missedRounds'] = 0;
            $ans = $state['answers'][$pid];
            $player['answeredCount'] = intval($player['answeredCount'] ?? 0) + 1;
            $player['lastTime'] = $ans['time'];

            if (intval($ans['choice']) === $correct) {
                if ($ans['time'] <= $fastLimit) $advance = 3;
                elseif ($ans['time'] <= $midLimit) $advance = 2;
                else $advance = 1;

                $newPos = $player['pos'] + $advance;
                if ($goal > 0) $newPos = min($goal, $newPos);

                $player['pos'] = $newPos;
                $player['score'] += $advance;
                $player['streak'] = intval($player['streak'] ?? 0) + 1;
                $player['correctCount'] = intval($player['correctCount'] ?? 0) + 1;
                $player['lastAdvance'] = $advance;
                $player['lastCorrect'] = true;
            } else {
                $player['streak'] = 0;
                $player['lastAdvance'] = 0;
                $player['lastCorrect'] = false;
            }
        }
        unset($player);

        foreach ($toRemove as $rpid => $rname) {
            unset($state['players'][$rpid], $state['answers'][$rpid]);
            if (!isset($state['removedInactive'][$rpid])) {
                $state['removedInactive'][$rpid] = [
                    'name' => $rname,
                    'reason' => 'inactive',
                    'rounds' => 4,
                    'at' => time()
                ];
            }
        }
        if (count($state['removedInactive']) > 30) {
            $state['removedInactive'] = array_slice($state['removedInactive'], -30, null, true);
        }

        $state['status'] = 'resolved';
        $state['phase'] = 'REVEAL';
        $state['pausedRemaining'] = null;
        $state['lastStats'] = $counts;
        return ['save' => true];
    });

    if (!$res['ok']) { echo json_encode($res); exit; }
    echo json_encode(['ok' => true, 'state' => sanitizeStateForClient($res['state'], 'presenter')]);
    exit;
}

if ($action === 'pause') {
    requireTutorAuth($data);
    $res = withRoomLock($file, function(&$state) {
        $duration = floatval($state['duration'] ?? 25);
        $phase = resolvePhase($state);
        if ($state['status'] === 'playing' && $phase === 'ANSWERING' && !empty($state['cardStarted'])) {
            $rem = getRemaining($state);
            $state['pausedRemaining'] = $rem;
            $state['status'] = 'paused';
            return ['save' => true];
        } elseif ($state['status'] === 'paused') {
            $rem = floatval($state['pausedRemaining'] ?? $duration);
            $elapsed = max(0.0, $duration - $rem);
            $state['cardStarted'] = microtime(true) - $elapsed;
            $state['pausedRemaining'] = null;
            $state['status'] = 'playing';
            $state['phase'] = 'ANSWERING';
            return ['save' => true];
        }
        return ['save' => false];
    });

    if (!$res['ok']) { echo json_encode($res); exit; }
    echo json_encode(['ok' => true, 'state' => sanitizeStateForClient($res['state'], 'presenter')]);
    exit;
}

if ($action === 'finish') {
    requireTutorAuth($data);
    $res = withRoomLock($file, function(&$state) {
        $state['status'] = 'finished';
        $state['phase'] = 'REVEAL';
        $state['finishedAt'] = time();
        $state['pausedRemaining'] = null;
        return ['save' => true];
    });
    if (!$res['ok']) { echo json_encode($res); exit; }
    echo json_encode(['ok' => true, 'state' => sanitizeStateForClient($res['state'], 'presenter')]);
    exit;
}

if ($action === 'reset') {
    requireTutorAuth($data);
    $res = withRoomLock($file, function(&$state) {
        foreach ($state['players'] as &$p) {
            $p['pos'] = 0;
            $p['score'] = 0;
            $p['streak'] = 0;
            $p['correctCount'] = 0;
            $p['answeredCount'] = 0;
            $p['missedRounds'] = 0;
            $p['lastAdvance'] = 0;
            $p['lastCorrect'] = null;
            $p['lastTime'] = null;
        }
        unset($p);

        $state['status'] = 'waiting';
        $state['phase'] = 'READING';
        $state['qIndex'] = 0;
        $state['answers'] = [];
        $state['removedInactive'] = [];
        $state['currentCard'] = null;
        $state['roundId'] = 0;
        $state['cardStarted'] = null;
        $state['pausedRemaining'] = null;
        $state['startedAt'] = null;
        $state['finishedAt'] = null;
        $state['lastStats'] = null;
        return ['save' => true];
    });
    if (!$res['ok']) { echo json_encode($res); exit; }
    echo json_encode(['ok' => true, 'state' => sanitizeStateForClient($res['state'], 'presenter')]);
    exit;
}

if ($action === 'kick') {
    requireTutorAuth($data);
    $pid = $data['playerId'] ?? '';
    $res = withRoomLock($file, function(&$state) use ($pid) {
        if (isset($state['players'][$pid])) {
            unset($state['players'][$pid], $state['answers'][$pid]);
            return ['save' => true];
        }
        return ['save' => false];
    });
    if (!$res['ok']) { echo json_encode($res); exit; }
    echo json_encode(['ok' => true, 'state' => sanitizeStateForClient($res['state'], 'presenter')]);
    exit;
}

echo json_encode(['ok' => false, 'error' => 'Acción no válida']);
