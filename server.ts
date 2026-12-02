import express from 'express';
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = process.cwd();
const USERS_FILE = path.join(ROOT_DIR, 'users.csv');
const SCORES_FILE = path.join(ROOT_DIR, 'scores.csv');
const ACTIVE_FILE = path.join(ROOT_DIR, 'active_now.json');
const ACTIVE_TTL_SEC = 90;

const USERS_HEADER = ['id', 'alias', 'email', 'registered_at'];
const SCORES_HEADER = ['alias', 'activity', 'points', 'attempts', 'recorded_at', 'duration_sec'];

// Simple per-file mutex queue to serialize CSV/JSON read-modify-write safely
const queues = new Map<string, Promise<unknown>>();
function withFileLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = queues.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  queues.set(key, next.catch(() => {}));
  return next;
}

function nowCdmx(): string {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hh = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day} ${hh}:${map.minute}:${map.second}`;
}

function todayCdmx(): string {
  return nowCdmx().slice(0, 10);
}

function sanitizeCsvCell(value: string): string {
  const clean = value.replace(/[\r\n]+/g, ' ').trim();
  if (clean.length > 0 && /^[=+\-@\t\r]/.test(clean)) {
    return `'${clean}`;
  }
  return clean;
}

function unsanitizeCsvDisplay(value: string): string {
  if (value.startsWith("'") && value.length > 1 && /^[=+\-@]/.test(value.slice(1))) {
    return value.slice(1);
  }
  return value;
}

function escapeCsvField(field: string | number): string {
  const str = String(field);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

async function ensureCsvFile(filePath: string, header: string[]): Promise<void> {
  if (!existsSync(filePath)) {
    await fs.writeFile(filePath, `${header.join(',')}\n`, 'utf8');
  } else {
    const stat = await fs.stat(filePath);
    if (stat.size === 0) {
      await fs.writeFile(filePath, `${header.join(',')}\n`, 'utf8');
    }
  }
}

async function readCsv(filePath: string, header: string[]): Promise<Record<string, string>[]> {
  await ensureCsvFile(filePath, header);
  const content = await fs.readFile(filePath, 'utf8');
  const lines = content.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length <= 1) return [];
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < header.length) continue;
    const row: Record<string, string> = {};
    for (let j = 0; j < header.length; j++) {
      row[header[j]] = cols[j] ?? '';
    }
    rows.push(row);
  }
  return rows;
}

async function appendCsvRow(filePath: string, header: string[], values: (string | number)[]): Promise<void> {
  await ensureCsvFile(filePath, header);
  const line = `${values.map(escapeCsvField).join(',')}\n`;
  await fs.appendFile(filePath, line, 'utf8');
}

interface ActiveEntry {
  alias: string;
  activity: string;
  title: string;
  step: string;
  last_seen: number;
  updated_at: string;
}

async function readAndPruneActive(): Promise<Record<string, ActiveEntry>> {
  if (!existsSync(ACTIVE_FILE)) {
    await fs.writeFile(ACTIVE_FILE, '{}', 'utf8');
    return {};
  }
  try {
    const raw = await fs.readFile(ACTIVE_FILE, 'utf8');
    const parsed = JSON.parse(raw || '{}') as Record<string, ActiveEntry>;
    const nowSec = Math.floor(Date.now() / 1000);
    const cleaned: Record<string, ActiveEntry> = {};
    let changed = false;
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v.last_seen === 'number' && nowSec - v.last_seen <= ACTIVE_TTL_SEC) {
        cleaned[k] = v;
      } else {
        changed = true;
      }
    }
    if (changed) {
      await fs.writeFile(ACTIVE_FILE, JSON.stringify(cleaned, null, 2), 'utf8');
    }
    return cleaned;
  } catch {
    return {};
  }
}

async function writeActive(data: Record<string, ActiveEntry>): Promise<void> {
  const tmp = `${ACTIVE_FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmp, ACTIVE_FILE);
}

interface ScoreRow {
  alias: string;
  activity: string;
  points: number;
  attempts: number;
  recorded_at: string;
  duration_sec: number;
}

function isValidEmail(email: string): boolean {
  return email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

async function handleSaveScoreApi(req: express.Request, res: express.Response): Promise<void> {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');

  const input: Record<string, unknown> = {
    ...(req.query as Record<string, unknown>),
    ...(typeof req.body === 'object' && req.body !== null ? (req.body as Record<string, unknown>) : {}),
  };
  const action = String(input.action ?? '').trim().toLowerCase();

  if (req.method === 'GET' && (action === 'list' || action === '')) {
    const [users, scoresRaw, activeMap] = await Promise.all([
      withFileLock('users', () => readCsv(USERS_FILE, USERS_HEADER)),
      withFileLock('scores', () => readCsv(SCORES_FILE, SCORES_HEADER)),
      withFileLock('active', () => readAndPruneActive()),
    ]);

    const today = todayCdmx();
    let todayCount = 0;
    const allSubmissions: ScoreRow[] = [];

    for (const row of scoresRaw) {
      const alias = unsanitizeCsvDisplay(row.alias ?? '');
      const activity = (row.activity ?? '').trim();
      const points = Math.max(0, Math.min(100, Math.round(Number(row.points) || 0)));
      const attempts = Math.max(1, Math.round(Number(row.attempts) || 1));
      const recorded_at = (row.recorded_at ?? '').trim();
      const duration_sec = Math.max(0, Math.round(Number(row.duration_sec) || 0));

      if (recorded_at.startsWith(today)) {
        todayCount++;
      }

      allSubmissions.push({ alias, activity, points, attempts, recorded_at, duration_sec });
    }

    const bestByUserAct = new Map<string, Map<string, ScoreRow>>();
    for (const sub of allSubmissions) {
      const uKey = sub.alias.toLowerCase();
      let userMap = bestByUserAct.get(uKey);
      if (!userMap) {
        userMap = new Map<string, ScoreRow>();
        bestByUserAct.set(uKey, userMap);
      }
      const cur = userMap.get(sub.activity);
      if (
        !cur ||
        sub.points > cur.points ||
        (sub.points === cur.points && sub.attempts < cur.attempts) ||
        (sub.points === cur.points && sub.attempts === cur.attempts && sub.duration_sec < cur.duration_sec)
      ) {
        userMap.set(sub.activity, sub);
      }
    }

    const scoresByActivity: Record<string, ScoreRow[]> = {};
    for (const userMap of bestByUserAct.values()) {
      for (const [actId, entry] of userMap.entries()) {
        if (!scoresByActivity[actId]) scoresByActivity[actId] = [];
        scoresByActivity[actId].push(entry);
      }
    }
    for (const list of Object.values(scoresByActivity)) {
      list.sort((a, b) => {
        if (a.points !== b.points) return b.points - a.points;
        if (a.attempts !== b.attempts) return a.attempts - b.attempts;
        if (a.duration_sec !== b.duration_sec) return a.duration_sec - b.duration_sec;
        return a.recorded_at.localeCompare(b.recorded_at);
      });
    }

    const userCanonical = new Map<string, string>();
    for (const u of users) {
      const alias = unsanitizeCsvDisplay(u.alias ?? '');
      if (alias) userCanonical.set(alias.toLowerCase(), alias);
    }
    for (const [uKey, userMap] of bestByUserAct.entries()) {
      if (!userCanonical.has(uKey)) {
        const first = userMap.values().next().value;
        if (first) userCanonical.set(uKey, first.alias);
      }
    }

    const persons = Array.from(userCanonical.entries()).map(([uKey, displayAlias]) => {
      const acts = bestByUserAct.get(uKey);
      let total_points = 0;
      let total_attempts = 0;
      let total_duration = 0;
      let last_at = '';
      const completed = acts ? acts.size : 0;
      if (acts) {
        for (const entry of acts.values()) {
          total_points += entry.points;
          total_attempts += entry.attempts;
          total_duration += entry.duration_sec;
          if (entry.recorded_at > last_at) last_at = entry.recorded_at;
        }
      }
      return {
        alias: displayAlias,
        total_points,
        completed,
        avg_points: completed > 0 ? Math.round((total_points / completed) * 10) / 10 : 0,
        total_attempts,
        total_duration,
        last_at,
      };
    });

    persons.sort((a, b) => {
      if (a.total_points !== b.total_points) return b.total_points - a.total_points;
      if (a.completed !== b.completed) return b.completed - a.completed;
      if (a.total_attempts !== b.total_attempts) return a.total_attempts - b.total_attempts;
      if (a.total_duration !== b.total_duration) return a.total_duration - b.total_duration;
      return a.alias.localeCompare(b.alias, 'es', { sensitivity: 'base' });
    });

    const recent = allSubmissions.slice(-40).reverse();
    const nowSec = Math.floor(Date.now() / 1000);
    const active = Object.values(activeMap)
      .map((entry) => ({
        alias: entry.alias,
        activity: entry.activity,
        title: entry.title,
        step: entry.step,
        seconds_ago: Math.max(0, nowSec - entry.last_seen),
        updated_at: entry.updated_at,
      }))
      .sort((a, b) => a.seconds_ago - b.seconds_ago);

    res.json({
      ok: true,
      persons,
      scores: scoresByActivity,
      recent,
      active,
      stats: {
        users: users.length,
        submissions: allSubmissions.length,
        today: todayCount,
        active_now: active.length,
      },
      server_time: nowCdmx(),
    });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Método no permitido.' });
    return;
  }

  if (action === 'register') {
    const alias = String(input.alias ?? '').trim();
    const email = String(input.email ?? '').trim();

    if (alias.length < 3 || alias.length > 32) {
      res.status(400).json({ ok: false, error: 'El alias debe tener entre 3 y 32 caracteres.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ ok: false, error: 'Ingresa un correo electrónico válido.' });
      return;
    }

    const result = await withFileLock('users', async () => {
      const users = await readCsv(USERS_FILE, USERS_HEADER);
      const aliasLower = alias.toLowerCase();
      const emailLower = email.toLowerCase();

      for (const u of users) {
        const uAlias = unsanitizeCsvDisplay(u.alias ?? '');
        const uEmail = unsanitizeCsvDisplay(u.email ?? '');
        if (uAlias.toLowerCase() === aliasLower) {
          return { status: 409, body: { ok: false, error: 'Ese alias ya está registrado. Elige otro o inicia sesión.' } };
        }
        if (uEmail.toLowerCase() === emailLower) {
          return { status: 409, body: { ok: false, error: 'Ese correo ya está registrado. Inicia sesión con tu cuenta.' } };
        }
      }

      const nextId = users.length + 1;
      const registeredAt = nowCdmx();
      await appendCsvRow(USERS_FILE, USERS_HEADER, [
        nextId,
        sanitizeCsvCell(alias),
        sanitizeCsvCell(emailLower),
        registeredAt,
      ]);

      return {
        status: 200,
        body: {
          ok: true,
          user: {
            id: nextId,
            alias,
            email: emailLower,
            registered_at: registeredAt,
          },
          server_time: registeredAt,
        },
      };
    });

    res.status(result.status).json(result.body);
    return;
  }

  if (action === 'login') {
    const alias = String(input.alias ?? '').trim();
    const email = String(input.email ?? '').trim();
    if (!alias || !email) {
      res.status(400).json({ ok: false, error: 'Ingresa tu alias y tu correo electrónico.' });
      return;
    }

    const users = await withFileLock('users', () => readCsv(USERS_FILE, USERS_HEADER));
    const aliasLower = alias.toLowerCase();
    const emailLower = email.toLowerCase();
    for (const u of users) {
      const uAlias = unsanitizeCsvDisplay(u.alias ?? '');
      const uEmail = unsanitizeCsvDisplay(u.email ?? '');
      if (uAlias.toLowerCase() === aliasLower && uEmail.toLowerCase() === emailLower) {
        res.json({
          ok: true,
          user: {
            id: Number(u.id),
            alias: uAlias,
            email: uEmail,
            registered_at: u.registered_at,
          },
          server_time: nowCdmx(),
        });
        return;
      }
    }
    res.status(401).json({ ok: false, error: 'Alias o correo no coinciden con una cuenta registrada.' });
    return;
  }

  if (action === 'heartbeat') {
    const alias = String(input.alias ?? '').trim();
    const activity = String(input.activity ?? '').trim();
    const title = String(input.title ?? '').trim();
    const step = String(input.step ?? '').trim();

    if (!alias || !activity) {
      res.status(400).json({ ok: false, error: 'Faltan parámetros de heartbeat.' });
      return;
    }

    const aliasClean = alias.replace(/[\r\n]+/g, ' ').slice(0, 32);
    const titleClean = title.replace(/[\r\n]+/g, ' ').slice(0, 90);
    const stepClean = step.replace(/[\r\n]+/g, ' ').slice(0, 60);
    const actClean = activity.replace(/[^a-zA-Z0-9_]/g, '');
    const key = aliasClean.toLowerCase();
    const nowStr = nowCdmx();
    const nowSec = Math.floor(Date.now() / 1000);

    const activeCount = await withFileLock('active', async () => {
      const activeMap = await readAndPruneActive();
      activeMap[key] = {
        alias: aliasClean,
        activity: actClean,
        title: titleClean,
        step: stepClean,
        last_seen: nowSec,
        updated_at: nowStr,
      };
      await writeActive(activeMap);
      return Object.keys(activeMap).length;
    });

    res.json({ ok: true, active_now: activeCount, server_time: nowStr });
    return;
  }

  // Default POST: save score
  const alias = String(input.alias ?? '').trim();
  const activity = String(input.activity ?? '').trim();
  const points = Math.max(0, Math.min(100, Math.round(Number(input.points) || 0)));
  const attempts = Math.max(1, Math.round(Number(input.attempts) || 1));
  const duration_sec = Math.max(0, Math.round(Number(input.duration_sec) || 0));

  if (!alias || !/^[a-z0-9_]{2,32}$/.test(activity)) {
    res.status(400).json({ ok: false, error: 'Alias o identificador de actividad inválido.' });
    return;
  }

  const users = await withFileLock('users', () => readCsv(USERS_FILE, USERS_HEADER));
  const aliasLower = alias.toLowerCase();
  let canonicalAlias: string | null = null;
  for (const u of users) {
    const uAlias = unsanitizeCsvDisplay(u.alias ?? '');
    if (uAlias.toLowerCase() === aliasLower) {
      canonicalAlias = uAlias;
      break;
    }
  }
  if (!canonicalAlias) {
    res.status(403).json({ ok: false, error: 'Cuenta no registrada. Regístrate antes de enviar puntaje.' });
    return;
  }

  const recorded_at = nowCdmx();
  await withFileLock('scores', () =>
    appendCsvRow(SCORES_FILE, SCORES_HEADER, [
      sanitizeCsvCell(canonicalAlias as string),
      sanitizeCsvCell(activity),
      points,
      attempts,
      recorded_at,
      duration_sec,
    ])
  );

  await withFileLock('active', async () => {
    const activeMap = await readAndPruneActive();
    delete activeMap[aliasLower];
    await writeActive(activeMap);
  });

  res.json({
    ok: true,
    alias: canonicalAlias,
    activity,
    points,
    attempts,
    duration_sec,
    recorded_at,
    server_time: recorded_at,
  });
}

async function startServer() {
  await Promise.all([
    ensureCsvFile(USERS_FILE, USERS_HEADER),
    ensureCsvFile(SCORES_FILE, SCORES_HEADER),
    readAndPruneActive(),
  ]);

  const app = express();
  app.use(express.json({ limit: '128kb' }));
  app.use(express.urlencoded({ extended: true, limit: '128kb' }));

  app.all('/save_score.php', (req, res) => {
    handleSaveScoreApi(req, res).catch((err) => {
      console.error('save_score error:', err);
      res.status(500).json({ ok: false, error: 'Error interno del servidor.' });
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'mpa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir, { extensions: ['html'] }));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Amenazas Cibernéticas server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
