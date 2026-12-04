import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { existsSync, mkdirSync, writeFileSync, unlinkSync, chmodSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = process.cwd();
const REQUIRE_ENCRYPTION = true;
const ACTIVE_TTL_SEC = 90;
const NONCE_TTL_SEC = 600;
const SESSION_TTL_MS = 7200 * 1000;
const MAX_ENC_CHUNKS = 64;

const USERS_HEADER = ['id', 'alias', 'email_hmac', 'email_enc', 'registered_at'];
const SCORES_HEADER = ['alias', 'activity', 'points', 'attempts', 'recorded_at', 'duration_sec'];

function resolvePrivateDataDir(): string {
  const outsideDir = path.resolve(ROOT_DIR, '..', 'nd_private_data');
  try {
    mkdirSync(outsideDir, { recursive: true, mode: 0o750 });
    const probe = path.join(outsideDir, `.rw_probe_${process.pid}`);
    writeFileSync(probe, '1');
    unlinkSync(probe);
    return outsideDir;
  } catch {
    const localDir = path.join(ROOT_DIR, '_private_data');
    mkdirSync(localDir, { recursive: true, mode: 0o750 });
    const htaccessPath = path.join(localDir, '.htaccess');
    if (!existsSync(htaccessPath)) {
      writeFileSync(
        htaccessPath,
        'Options -Indexes\n<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n',
        'utf8'
      );
    }
    const indexPhpPath = path.join(localDir, 'index.php');
    if (!existsSync(indexPhpPath)) {
      writeFileSync(indexPhpPath, '<?php\nhttp_response_code(403);\nexit;\n', 'utf8');
    }
    return localDir;
  }
}

const DATA_DIR = resolvePrivateDataDir();
const USERS_FILE = path.join(DATA_DIR, 'users.csv');
const SCORES_FILE = path.join(DATA_DIR, 'scores.csv');
const ACTIVE_FILE = path.join(DATA_DIR, 'active_now.json');
const NONCE_FILE = path.join(DATA_DIR, 'used_nonces.json');
const SECRET_KEY_FILE = path.join(DATA_DIR, 'secret.key');
const RSA_PRIV_FILE = path.join(DATA_DIR, 'rsa_private.pem');
const RSA_PUB_FILE = path.join(DATA_DIR, 'rsa_public.pem');

function ensureAppSecret(): Buffer {
  if (existsSync(SECRET_KEY_FILE)) {
    const raw = readFileSync(SECRET_KEY_FILE, 'utf8');
    const trimmed = raw.trim();
    if (/^[a-f0-9]{64}$/i.test(trimmed)) {
      return Buffer.from(trimmed, 'hex');
    }
    if (trimmed.length > 0) {
      return crypto.createHash('sha256').update(raw).digest();
    }
  }
  const secretHex = crypto.randomBytes(32).toString('hex');
  writeFileSync(SECRET_KEY_FILE, `${secretHex}\n`, { encoding: 'utf8', mode: 0o600 });
  try { chmodSync(SECRET_KEY_FILE, 0o600); } catch {}
  return Buffer.from(secretHex, 'hex');
}

function ensureRsaKeypair(): { privatePem: string; publicPem: string } {
  if (existsSync(RSA_PRIV_FILE) && existsSync(RSA_PUB_FILE)) {
    const privatePem = readFileSync(RSA_PRIV_FILE, 'utf8');
    const publicPem = readFileSync(RSA_PUB_FILE, 'utf8');
    if (privatePem.includes('PRIVATE KEY') && publicPem.includes('BEGIN PUBLIC KEY')) {
      return { privatePem, publicPem };
    }
  }
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  writeFileSync(RSA_PRIV_FILE, privateKey, { encoding: 'utf8', mode: 0o600 });
  writeFileSync(RSA_PUB_FILE, publicKey, { encoding: 'utf8', mode: 0o644 });
  try { chmodSync(RSA_PRIV_FILE, 0o600); } catch {}
  return { privatePem: privateKey, publicPem: publicKey };
}

const APP_SECRET = ensureAppSecret();
const RSA_KEYS = ensureRsaKeypair();

const sessionStore = new Map<string, { token: string; expiresAt: number }>();

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    out[key] = decodeURIComponent(val);
  }
  return out;
}

function getOrCreateSession(req: express.Request, res: express.Response): { sid: string; token: string } {
  const now = Date.now();
  for (const [k, v] of sessionStore.entries()) {
    if (v.expiresAt < now) sessionStore.delete(k);
  }
  const cookies = parseCookies(req.headers.cookie);
  let sid = cookies['ND_CYBER_SESS'] || '';
  let entry = sid ? sessionStore.get(sid) : undefined;
  if (!sid || !entry || entry.expiresAt < now) {
    sid = crypto.randomBytes(24).toString('hex');
    entry = { token: crypto.randomBytes(24).toString('hex'), expiresAt: now + SESSION_TTL_MS };
    sessionStore.set(sid, entry);
  } else {
    entry.expiresAt = now + SESSION_TTL_MS;
  }
  res.setHeader('Set-Cookie', `ND_CYBER_SESS=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=7200`);
  return { sid, token: entry.token };
}

function getExistingSessionToken(req: express.Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  const sid = cookies['ND_CYBER_SESS'];
  if (!sid) return null;
  const entry = sessionStore.get(sid);
  if (!entry || entry.expiresAt < Date.now()) return null;
  return entry.token;
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function computeEmailHmac(emailLower: string): string {
  return crypto.createHmac('sha256', APP_SECRET).update(emailLower, 'utf8').digest('hex');
}

function encryptEmailGcm(emailLower: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', APP_SECRET, iv);
  const encrypted = Buffer.concat([cipher.update(emailLower, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64');
}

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

async function checkAndRecordNonce(reqId: string): Promise<boolean> {
  if (!/^[a-fA-F0-9_-]{16,64}$/.test(reqId)) {
    return false;
  }
  return withFileLock('nonces', async () => {
    let map: Record<string, number> = {};
    if (existsSync(NONCE_FILE)) {
      try {
        map = JSON.parse(await fs.readFile(NONCE_FILE, 'utf8')) as Record<string, number>;
      } catch {
        map = {};
      }
    }
    const nowSec = Math.floor(Date.now() / 1000);
    for (const [k, ts] of Object.entries(map)) {
      if (nowSec - Number(ts) > NONCE_TTL_SEC) {
        delete map[k];
      }
    }
    if (map[reqId] !== undefined) {
      return false;
    }
    map[reqId] = nowSec;
    const tmp = `${NONCE_FILE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(map), 'utf8');
    await fs.rename(tmp, NONCE_FILE);
    return true;
  });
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

function verifySameOrigin(req: express.Request): boolean {
  const host = String(req.headers.host || '').toLowerCase();
  if (!host) return true;
  const headerUrl = String(req.headers.origin || req.headers.referer || '');
  if (!headerUrl) return true;
  try {
    const parsed = new URL(headerUrl);
    return parsed.host.toLowerCase() === host || parsed.hostname.toLowerCase() === host;
  } catch {
    return false;
  }
}

async function handleSaveScoreApi(req: express.Request, res: express.Response): Promise<void> {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const rawBody = typeof req.body === 'object' && req.body !== null ? (req.body as Record<string, unknown>) : {};
  const queryAction = String(req.query.action ?? '').trim().toLowerCase();

  if (req.method === 'GET') {
    if (queryAction === 'pubkey') {
      const sess = getOrCreateSession(req, res);
      res.json({
        ok: true,
        pubkey: RSA_KEYS.publicPem,
        token: sess.token,
        server_time: nowCdmx(),
      });
      return;
    }

    if (queryAction === 'list' || queryAction === '') {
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

    res.status(400).json({ ok: false, error: 'Acción GET no válida.' });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Método no permitido.' });
    return;
  }

  if (!verifySameOrigin(req)) {
    res.status(403).json({ ok: false, error: 'Origen de solicitud no autorizado.' });
    return;
  }

  let input: Record<string, unknown>;
  if (REQUIRE_ENCRYPTION) {
    const encChunks = rawBody.enc;
    if (!Array.isArray(encChunks) || encChunks.length === 0 || encChunks.length > MAX_ENC_CHUNKS) {
      res.status(400).json({ ok: false, error: 'Esta API requiere envío cifrado RSA.' });
      return;
    }

    let decryptedB64 = '';
    try {
      for (const chunk of encChunks) {
        if (typeof chunk !== 'string' || !chunk) {
          res.status(400).json({ ok: false, error: 'Bloque cifrado inválido.' });
          return;
        }
        const cipherBuf = Buffer.from(chunk, 'base64');
        const plainBuf = crypto.privateDecrypt(
          { key: RSA_KEYS.privatePem, padding: crypto.constants.RSA_PKCS1_PADDING },
          cipherBuf
        );
        decryptedB64 += plainBuf.toString('utf8');
      }
    } catch {
      res.status(403).json({ ok: false, error: 'Llave pública desactualizada o bloque inválido.', code: 'RSA_DECRYPT_FAILED' });
      return;
    }

    try {
      const jsonStr = Buffer.from(decryptedB64, 'base64').toString('utf8');
      const parsed = JSON.parse(jsonStr);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        res.status(400).json({ ok: false, error: 'Carga útil descifrada inválida.' });
        return;
      }
      input = parsed as Record<string, unknown>;
    } catch {
      res.status(400).json({ ok: false, error: 'Carga útil descifrada inválida.' });
      return;
    }

    const sessionToken = getExistingSessionToken(req);
    const reqToken = String(input.token ?? '');
    if (!sessionToken || !reqToken || !timingSafeHexEqual(sessionToken, reqToken)) {
      res.status(403).json({ ok: false, error: 'Token de seguridad expirado o inválido.', code: 'TOKEN_INVALID' });
      return;
    }

    const reqId = String(input.req_id ?? '');
    if (!(await checkAndRecordNonce(reqId))) {
      res.status(403).json({ ok: false, error: 'Identificador de solicitud duplicado o inválido.', code: 'NONCE_REPLAY' });
      return;
    }
  } else {
    input = rawBody;
  }

  const action = String(input.action ?? '').trim().toLowerCase();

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
      const emailHmac = computeEmailHmac(emailLower);

      for (const u of users) {
        const uAlias = unsanitizeCsvDisplay(u.alias ?? '');
        if (uAlias.toLowerCase() === aliasLower) {
          return { status: 409, body: { ok: false, error: 'Ese alias ya está registrado. Elige otro o inicia sesión.' } };
        }
        if (u.email_hmac && timingSafeHexEqual(u.email_hmac, emailHmac)) {
          return { status: 409, body: { ok: false, error: 'Ese correo ya está registrado. Inicia sesión con tu cuenta.' } };
        }
      }

      const nextId = users.length + 1;
      const registeredAt = nowCdmx();
      const emailEnc = encryptEmailGcm(emailLower);
      await appendCsvRow(USERS_FILE, USERS_HEADER, [
        nextId,
        sanitizeCsvCell(alias),
        emailHmac,
        emailEnc,
        registeredAt,
      ]);

      return {
        status: 200,
        body: {
          ok: true,
          user: {
            id: nextId,
            alias,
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
    const emailHmac = computeEmailHmac(emailLower);
    for (const u of users) {
      const uAlias = unsanitizeCsvDisplay(u.alias ?? '');
      if (uAlias.toLowerCase() === aliasLower && u.email_hmac && timingSafeHexEqual(u.email_hmac, emailHmac)) {
        res.json({
          ok: true,
          user: {
            id: Number(u.id),
            alias: uAlias,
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

const MARATON_ROOMS_DIR = path.join(ROOT_DIR, 'maraton', 'rooms');

interface MaratonPlayer {
  id: string;
  name: string;
  emoji: string;
  pos: number;
  score: number;
  streak: number;
  correctCount: number;
  answeredCount: number;
  lastAdvance: number;
  lastCorrect: boolean | null;
  lastTime: number | null;
}

interface MaratonCard {
  q: string;
  opts: string[];
  correct: number;
  why?: string;
  mod?: string;
}

type MaratonMotive = 'bootcamp' | 'curso6';

function normalizeMaratonMotive(value: unknown): MaratonMotive {
  return value === 'curso6' ? 'curso6' : 'bootcamp';
}

interface MaratonState {
  code: string;
  status: 'waiting' | 'playing' | 'paused' | 'resolved' | 'finished';
  goal: number;
  duration: number;
  motive?: MaratonMotive;
  players: Record<string, MaratonPlayer>;
  currentCard: MaratonCard | null;
  roundId: number;
  cardStarted: number | null;
  pausedRemaining: number | null;
  startedAt: number | null;
  finishedAt: number | null;
  answers: Record<string, { choice: number; time: number }>;
  lastStats: number[] | null;
  created: string;
}

function getMaratonRemaining(state: MaratonState): number {
  const status = state.status || 'waiting';
  const duration = Number(state.duration || 45);
  if (status === 'playing' && state.cardStarted) {
    const elapsed = Date.now() / 1000 - state.cardStarted;
    return Math.max(0, Math.round((duration - elapsed) * 100) / 100);
  }
  if (status === 'paused' && state.pausedRemaining !== null && state.pausedRemaining !== undefined) {
    return Math.max(0, Math.round(Number(state.pausedRemaining) * 100) / 100);
  }
  return 0;
}

function sanitizeMaratonState(state: MaratonState, role: string) {
  const copy = JSON.parse(JSON.stringify(state)) as MaratonState & {
    answeredIds?: string[];
    remaining?: number;
    serverNow?: number;
  };
  copy.motive = normalizeMaratonMotive(copy.motive);
  const status = copy.status || 'waiting';
  if (role !== 'presenter' && status !== 'resolved' && status !== 'finished') {
    if (copy.currentCard) {
      delete (copy.currentCard as Partial<MaratonCard>).correct;
      delete (copy.currentCard as Partial<MaratonCard>).why;
    }
  }
  copy.answeredIds = Object.keys(copy.answers || {});
  if (role !== 'presenter' && status === 'playing') {
    copy.answers = {};
  }
  copy.remaining = getMaratonRemaining(state);
  copy.serverNow = Date.now() / 1000;
  return copy;
}

function resolveRoomPath(room: string): string | null {
  const clean = room.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16);
  if (!clean) return null;
  const resolved = path.resolve(MARATON_ROOMS_DIR, `${clean}.json`);
  if (!resolved.startsWith(MARATON_ROOMS_DIR + path.sep)) return null;
  return resolved;
}

async function handleMaratonApi(req: express.Request, res: express.Response): Promise<void> {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  await fs.mkdir(MARATON_ROOMS_DIR, { recursive: true });

  const body = (typeof req.body === 'object' && req.body !== null ? req.body : {}) as Record<string, unknown>;
  const action = String(body.action ?? req.query.action ?? '');
  const room = String(body.room ?? req.query.room ?? '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const role = String(body.role ?? req.query.role ?? 'player');

  if (action === 'create') {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    let goal = Math.round(Number(body.goal ?? 25));
    if (Number.isNaN(goal) || goal < 0) goal = 0;
    let duration = Math.round(Number(body.duration ?? 45));
    if (Number.isNaN(duration) || duration < 10) duration = 10;
    if (duration > 120) duration = 120;
    const motive = normalizeMaratonMotive(body.motive);

    const state: MaratonState = {
      code,
      status: 'waiting',
      goal,
      duration,
      motive,
      players: {},
      currentCard: null,
      roundId: 0,
      cardStarted: null,
      pausedRemaining: null,
      startedAt: null,
      finishedAt: null,
      answers: {},
      lastStats: null,
      created: nowCdmx(),
    };
    const filePath = resolveRoomPath(code);
    if (!filePath) {
      res.status(400).json({ ok: false, error: 'Sala inválida' });
      return;
    }
    await fs.writeFile(filePath, JSON.stringify(state, null, 2), 'utf8');
    res.json({ ok: true, room: code, state: sanitizeMaratonState(state, 'presenter') });
    return;
  }

  const filePath = resolveRoomPath(room);
  if (!room || !filePath) {
    res.json({ ok: false, error: 'Código de sala requerido' });
    return;
  }

  const out = await withFileLock(`room_${room}`, async () => {
    if (!existsSync(filePath)) {
      return { ok: false, error: 'Sala no existe' };
    }
    const raw = await fs.readFile(filePath, 'utf8');
    const state = JSON.parse(raw) as MaratonState;
    let save = false;
    let payload: Record<string, unknown> = {};

    if (action === 'state') {
      return { ok: true, state: sanitizeMaratonState(state, role) };
    } else if (action === 'join') {
      const name = String(body.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
      const emoji = String(body.emoji ?? '🛡️').slice(0, 8);
      if (name.length < 2) return { ok: false, error: 'El nombre debe tener al menos 2 caracteres' };
      if (state.status === 'finished') return { ok: false, error: 'Esta partida ya terminó' };
      if (Object.keys(state.players).length >= 50) return { ok: false, error: 'Sala llena (máximo 50 jugadores)' };
      const id = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      state.players[id] = {
        id,
        name,
        emoji,
        pos: 0,
        score: 0,
        streak: 0,
        correctCount: 0,
        answeredCount: 0,
        lastAdvance: 0,
        lastCorrect: null,
        lastTime: null,
      };
      save = true;
      payload = { playerId: id };
    } else if (action === 'config') {
      if (body.goal !== undefined) state.goal = Math.max(0, Math.round(Number(body.goal) || 0));
      if (body.duration !== undefined) state.duration = Math.max(10, Math.min(120, Math.round(Number(body.duration) || 45)));
      if (body.motive !== undefined) state.motive = normalizeMaratonMotive(body.motive);
      save = true;
    } else if (action === 'start') {
      state.status = 'playing';
      state.startedAt = Math.floor(Date.now() / 1000);
      state.finishedAt = null;
      state.answers = {};
      save = true;
    } else if (action === 'setCard') {
      const card = body.card as MaratonCard | undefined;
      if (!card || !card.q) return { ok: false, error: 'Tarjeta inválida' };
      if (body.duration !== undefined) state.duration = Math.max(10, Math.min(120, Math.round(Number(body.duration) || 45)));
      state.status = 'playing';
      state.currentCard = card;
      state.roundId = (state.roundId || 0) + 1;
      state.cardStarted = Date.now() / 1000;
      state.pausedRemaining = null;
      state.answers = {};
      state.lastStats = null;
      for (const p of Object.values(state.players)) {
        p.lastAdvance = 0;
        p.lastCorrect = null;
        p.lastTime = null;
      }
      save = true;
    } else if (action === 'answer') {
      const pid = String(body.playerId ?? '');
      const choice = Math.round(Number(body.choice ?? -1));
      if (!state.players[pid]) return { ok: false, error: 'Jugador no encontrado' };
      if (state.status !== 'playing' || !state.currentCard) return { ok: false, error: 'La ronda no está activa' };
      if (state.answers[pid]) return { ok: false, error: 'Ya respondiste esta pregunta' };
      const duration = Number(state.duration || 45);
      const elapsed = Date.now() / 1000 - Number(state.cardStarted || Date.now() / 1000);
      if (elapsed > duration + 2) return { ok: false, error: 'Tiempo agotado' };
      const clampedElapsed = Math.max(0.1, Math.min(duration, Math.round(elapsed * 100) / 100));
      state.answers[pid] = { choice, time: clampedElapsed };
      save = true;
      payload = { elapsed: clampedElapsed };
    } else if (action === 'resolve') {
      if (state.status !== 'resolved' && state.status !== 'finished') {
        const correct = state.currentCard?.correct !== undefined ? Number(state.currentCard.correct) : Number(body.correct ?? -1);
        const numOpts = Math.max(4, state.currentCard?.opts?.length ?? 4);
        const counts = new Array<number>(numOpts).fill(0);
        const duration = Number(state.duration || 45);
        const goal = Number(state.goal || 0);
        const fastLimit = Math.min(12, Math.round(duration * 0.25 * 10) / 10);
        const midLimit = Math.min(30, Math.round(duration * 0.6 * 10) / 10);

        for (const ans of Object.values(state.answers)) {
          if (ans.choice >= 0 && ans.choice < counts.length) counts[ans.choice]++;
        }
        for (const [pid, player] of Object.entries(state.players)) {
          const ans = state.answers[pid];
          if (!ans) {
            player.lastAdvance = 0;
            player.lastCorrect = null;
            player.lastTime = null;
            player.streak = 0;
            continue;
          }
          player.answeredCount = (player.answeredCount || 0) + 1;
          player.lastTime = ans.time;
          if (ans.choice === correct) {
            const advance = ans.time <= fastLimit ? 3 : ans.time <= midLimit ? 2 : 1;
            let newPos = player.pos + advance;
            if (goal > 0) newPos = Math.min(goal, newPos);
            player.pos = newPos;
            player.score += advance;
            player.streak = (player.streak || 0) + 1;
            player.correctCount = (player.correctCount || 0) + 1;
            player.lastAdvance = advance;
            player.lastCorrect = true;
          } else {
            player.streak = 0;
            player.lastAdvance = 0;
            player.lastCorrect = false;
          }
        }
        state.status = 'resolved';
        state.pausedRemaining = null;
        state.lastStats = counts;
        save = true;
      }
    } else if (action === 'pause') {
      const duration = Number(state.duration || 45);
      if (state.status === 'playing' && state.cardStarted) {
        state.pausedRemaining = getMaratonRemaining(state);
        state.status = 'paused';
        save = true;
      } else if (state.status === 'paused') {
        const rem = Number(state.pausedRemaining ?? duration);
        const elapsed = Math.max(0, duration - rem);
        state.cardStarted = Date.now() / 1000 - elapsed;
        state.pausedRemaining = null;
        state.status = 'playing';
        save = true;
      }
    } else if (action === 'finish') {
      state.status = 'finished';
      state.finishedAt = Math.floor(Date.now() / 1000);
      state.pausedRemaining = null;
      save = true;
    } else if (action === 'reset') {
      for (const p of Object.values(state.players)) {
        p.pos = 0;
        p.score = 0;
        p.streak = 0;
        p.correctCount = 0;
        p.answeredCount = 0;
        p.lastAdvance = 0;
        p.lastCorrect = null;
        p.lastTime = null;
      }
      state.status = 'waiting';
      state.answers = {};
      state.currentCard = null;
      state.roundId = 0;
      state.cardStarted = null;
      state.pausedRemaining = null;
      state.startedAt = null;
      state.finishedAt = null;
      state.lastStats = null;
      save = true;
    } else if (action === 'kick') {
      const pid = String(body.playerId ?? '');
      if (state.players[pid]) {
        delete state.players[pid];
        delete state.answers[pid];
        save = true;
      }
    } else {
      return { ok: false, error: 'Acción no válida' };
    }

    if (save) {
      const tmp = `${filePath}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(state, null, 2), 'utf8');
      await fs.rename(tmp, filePath);
    }

    return {
      ok: true,
      ...payload,
      state: sanitizeMaratonState(state, action === 'join' || action === 'answer' ? 'player' : 'presenter'),
    };
  });

  res.json(out);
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

  // Block direct HTTP downloads of sensitive data, keys, dotfiles, and private directories
  app.use((req, res, next) => {
    const p = req.path;
    if (
      /^\/(_private_data|nd_private_data|maraton\/rooms)(\/|$)/i.test(p) ||
      /(^|\/)\.(?!well-known)/i.test(p) ||
      /\.(csv|pem|key|log|bak|env|sql|sqlite|db)$/i.test(p) ||
      /^\/(active_now|used_nonces|metadata)\.json$/i.test(p) ||
      /^\/maraton\/rooms\/.*\.json$/i.test(p)
    ) {
      res.status(403).type('text/plain').send('Forbidden');
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  app.all('/save_score.php', (req, res) => {
    handleSaveScoreApi(req, res).catch((err) => {
      console.error('save_score error:', err);
      res.status(500).json({ ok: false, error: 'Error interno del servidor.' });
    });
  });

  app.all('/maraton/api.php', (req, res) => {
    handleMaratonApi(req, res).catch((err) => {
      console.error('maraton api error:', err);
      res.status(500).json({ ok: false, error: 'Error interno en sala de maratón.' });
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
