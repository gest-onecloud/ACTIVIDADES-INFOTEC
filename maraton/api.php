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

function getRemaining($state) {
    $status = $state['status'] ?? 'waiting';
    $duration = floatval($state['duration'] ?? 45);
    if ($status === 'playing' && !empty($state['cardStarted'])) {
        $elapsed = microtime(true) - floatval($state['cardStarted']);
        return max(0.0, round($duration - $elapsed, 2));
    }
    if ($status === 'paused' && isset($state['pausedRemaining']) && $state['pausedRemaining'] !== null) {
        return max(0.0, round(floatval($state['pausedRemaining']), 2));
    }
    return 0.0;
}

function sanitizeStateForClient($state, $role) {
    $copy = $state;
    $copy['motive'] = (($copy['motive'] ?? 'bootcamp') === 'curso6') ? 'curso6' : 'bootcamp';
    $status = $copy['status'] ?? 'waiting';

    if ($role !== 'presenter' && !in_array($status, ['resolved', 'finished'], true)) {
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
    $code = strtoupper(substr(md5(uniqid((string)mt_rand(), true)), 0, 6));
    $goal = intval($data['goal'] ?? 30);
    if ($goal < 0) $goal = 0;
    $duration = intval($data['duration'] ?? 45);
    if ($duration < 10) $duration = 10;
    if ($duration > 120) $duration = 120;
    $motive = (($data['motive'] ?? 'bootcamp') === 'curso6') ? 'curso6' : 'bootcamp';

    $state = [
        'code' => $code,
        'status' => 'waiting',
        'goal' => $goal,
        'duration' => $duration,
        'motive' => $motive,
        'players' => [],
        'currentCard' => null,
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
    $res = withRoomLock($file, function(&$state) {
        return ['save' => false];
    });
    if (!$res['ok']) { echo json_encode(['ok' => false, 'error' => $res['error']]); exit; }
    echo json_encode(['ok' => true, 'state' => sanitizeStateForClient($res['state'], $role)]);
    exit;
}

if ($action === 'join') {
    $name = trim(preg_replace('/\s+/', ' ', $data['name'] ?? ''));
    $name = mb_substr($name, 0, 24);
    $emoji = $data['emoji'] ?? '🛡️';

    if (mb_strlen($name) < 2) {
        echo json_encode(['ok' => false, 'error' => 'El nombre debe tener al menos 2 caracteres']);
        exit;
    }

    $res = withRoomLock($file, function(&$state) use ($name, $emoji) {
        if ($state['status'] === 'finished') {
            return ['save' => false, 'payload' => ['error' => 'Esta partida ya terminó']];
        }
        if (count($state['players']) >= 50) {
            return ['save' => false, 'payload' => ['error' => 'Sala llena (máximo 50 jugadores)']];
        }
        $id = uniqid('p');
        $state['players'][$id] = [
            'id' => $id,
            'name' => $name,
            'emoji' => $emoji,
            'pos' => 0,
            'score' => 0,
            'streak' => 0,
            'correctCount' => 0,
            'answeredCount' => 0,
            'lastAdvance' => 0,
            'lastCorrect' => null,
            'lastTime' => null
        ];
        return ['save' => true, 'payload' => ['playerId' => $id]];
    });

    if (!$res['ok']) { echo json_encode(['ok' => false, 'error' => $res['error']]); exit; }
    if (!empty($res['payload']['error'])) { echo json_encode(['ok' => false, 'error' => $res['payload']['error']]); exit; }

    echo json_encode([
        'ok' => true,
        'playerId' => $res['payload']['playerId'],
        'state' => sanitizeStateForClient($res['state'], 'player')
    ]);
    exit;
}

if ($action === 'config') {
    $goal = isset($data['goal']) ? max(0, intval($data['goal'])) : null;
    $duration = isset($data['duration']) ? max(10, min(120, intval($data['duration']))) : null;
    $motive = isset($data['motive']) ? (($data['motive'] === 'curso6') ? 'curso6' : 'bootcamp') : null;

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
    $res = withRoomLock($file, function(&$state) {
        $state['status'] = 'playing';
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
    $card = $data['card'] ?? null;
    $duration = isset($data['duration']) ? max(10, min(120, intval($data['duration']))) : null;
    if (!$card || empty($card['q'])) {
        echo json_encode(['ok' => false, 'error' => 'Tarjeta inválida']);
        exit;
    }

    $res = withRoomLock($file, function(&$state) use ($card, $duration) {
        if ($duration !== null) $state['duration'] = $duration;
        $state['status'] = 'playing';
        $state['currentCard'] = $card;
        $state['roundId'] = intval($state['roundId'] ?? 0) + 1;
        $state['cardStarted'] = microtime(true);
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

if ($action === 'answer') {
    $pid = $data['playerId'] ?? '';
    $choice = intval($data['choice'] ?? -1);

    $res = withRoomLock($file, function(&$state) use ($pid, $choice) {
        if (!isset($state['players'][$pid])) {
            return ['save' => false, 'payload' => ['error' => 'Jugador no encontrado']];
        }
        if ($state['status'] !== 'playing' || empty($state['currentCard'])) {
            return ['save' => false, 'payload' => ['error' => 'La ronda no está activa']];
        }
        if (isset($state['answers'][$pid])) {
            return ['save' => false, 'payload' => ['error' => 'Ya respondiste esta pregunta']];
        }

        $duration = floatval($state['duration'] ?? 45);
        $elapsed = microtime(true) - floatval($state['cardStarted'] ?? microtime(true));
        if ($elapsed > $duration + 2.0) {
            return ['save' => false, 'payload' => ['error' => 'Tiempo agotado']];
        }

        $clampedElapsed = max(0.1, min($duration, round($elapsed, 2)));
        $state['answers'][$pid] = [
            'choice' => $choice,
            'time' => $clampedElapsed
        ];
        return ['save' => true, 'payload' => ['elapsed' => $clampedElapsed]];
    });

    if (!$res['ok']) { echo json_encode($res); exit; }
    if (!empty($res['payload']['error'])) { echo json_encode(['ok' => false, 'error' => $res['payload']['error']]); exit; }
    echo json_encode(['ok' => true, 'elapsed' => $res['payload']['elapsed']]);
    exit;
}

if ($action === 'resolve') {
    $fallbackCorrect = intval($data['correct'] ?? -1);

    $res = withRoomLock($file, function(&$state) use ($fallbackCorrect) {
        if (in_array($state['status'], ['resolved', 'finished'], true)) {
            return ['save' => false];
        }

        $correct = isset($state['currentCard']['correct']) ? intval($state['currentCard']['correct']) : $fallbackCorrect;
        $numOpts = count($state['currentCard']['opts'] ?? [0, 1, 2, 3]);
        $counts = array_fill(0, max(4, $numOpts), 0);
        $duration = floatval($state['duration'] ?? 45);
        $goal = intval($state['goal'] ?? 0);

        $fastLimit = min(12.0, round($duration * 0.25, 1));
        $midLimit = min(30.0, round($duration * 0.60, 1));

        foreach ($state['answers'] as $ans) {
            $c = intval($ans['choice']);
            if ($c >= 0 && $c < count($counts)) {
                $counts[$c]++;
            }
        }

        foreach ($state['players'] as $pid => &$player) {
            if (!isset($state['answers'][$pid])) {
                $player['lastAdvance'] = 0;
                $player['lastCorrect'] = null;
                $player['lastTime'] = null;
                $player['streak'] = 0;
                continue;
            }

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

        $state['status'] = 'resolved';
        $state['pausedRemaining'] = null;
        $state['lastStats'] = $counts;
        return ['save' => true];
    });

    if (!$res['ok']) { echo json_encode($res); exit; }
    echo json_encode(['ok' => true, 'state' => sanitizeStateForClient($res['state'], 'presenter')]);
    exit;
}

if ($action === 'pause') {
    $res = withRoomLock($file, function(&$state) {
        $duration = floatval($state['duration'] ?? 45);
        if ($state['status'] === 'playing' && !empty($state['cardStarted'])) {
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
            return ['save' => true];
        }
        return ['save' => false];
    });

    if (!$res['ok']) { echo json_encode($res); exit; }
    echo json_encode(['ok' => true, 'state' => sanitizeStateForClient($res['state'], 'presenter')]);
    exit;
}

if ($action === 'finish') {
    $res = withRoomLock($file, function(&$state) {
        $state['status'] = 'finished';
        $state['finishedAt'] = time();
        $state['pausedRemaining'] = null;
        return ['save' => true];
    });
    if (!$res['ok']) { echo json_encode($res); exit; }
    echo json_encode(['ok' => true, 'state' => sanitizeStateForClient($res['state'], 'presenter')]);
    exit;
}

if ($action === 'reset') {
    $res = withRoomLock($file, function(&$state) {
        foreach ($state['players'] as &$p) {
            $p['pos'] = 0;
            $p['score'] = 0;
            $p['streak'] = 0;
            $p['correctCount'] = 0;
            $p['answeredCount'] = 0;
            $p['lastAdvance'] = 0;
            $p['lastCorrect'] = null;
            $p['lastTime'] = null;
        }
        unset($p);

        $state['status'] = 'waiting';
        $state['answers'] = [];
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
