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
const SUPER_ADMIN_ALIAS = 'Tutor34';
const SUPER_ADMIN_EMAIL = 'tutor.cpfia34@infotec.mx';
const ADMIN_MAX_ATTEMPTS = 5;
const ADMIN_LOCKOUT_SEC = 300;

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
const TUTOR_KEY_FILE = path.join(DATA_DIR, 'tutor_key.hash');
const MARATON_PIN_FILE = path.join(DATA_DIR, 'maraton_pin.json');
const ADMIN_AUTH_FILE = path.join(DATA_DIR, 'admin_auth.json');
const ADMIN_RATE_LIMIT_FILE = path.join(DATA_DIR, 'admin_rate_limit.json');
const SEGUIMIENTO_HISTORY_FILE = path.join(DATA_DIR, 'seguimiento_history.json');
const MARATON_ROOM_FILE = path.join(DATA_DIR, 'maraton_room.json');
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

interface SessionEntry {
  token: string;
  expiresAt: number;
  isSuperAdmin: boolean;
  adminUnlocked: boolean;
  userAlias?: string;
}

const sessionStore = new Map<string, SessionEntry>();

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

function isRequestHttps(req: express.Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || proto === 'https';
}

function getOrCreateSession(req: express.Request, res: express.Response): { sid: string; entry: SessionEntry } {
  const now = Date.now();
  for (const [k, v] of sessionStore.entries()) {
    if (v.expiresAt < now) sessionStore.delete(k);
  }
  const cookies = parseCookies(req.headers.cookie);
  let sid = cookies['ND_CYBER_SESS'] || '';
  let entry = sid ? sessionStore.get(sid) : undefined;
  if (!sid || !entry || entry.expiresAt < now) {
    sid = crypto.randomBytes(24).toString('hex');
    entry = {
      token: crypto.randomBytes(24).toString('hex'),
      expiresAt: now + SESSION_TTL_MS,
      isSuperAdmin: false,
      adminUnlocked: false,
    };
    sessionStore.set(sid, entry);
  } else {
    entry.expiresAt = now + SESSION_TTL_MS;
  }
  const https = isRequestHttps(req);
  const cookieAttrs = https
    ? `ND_CYBER_SESS=${sid}; Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Max-Age=7200`
    : `ND_CYBER_SESS=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=7200`;
  res.setHeader('Set-Cookie', cookieAttrs);
  return { sid, entry };
}

function getExistingSessionEntry(req: express.Request): SessionEntry | null {
  const cookies = parseCookies(req.headers.cookie);
  const sid = cookies['ND_CYBER_SESS'];
  if (!sid) return null;
  const entry = sessionStore.get(sid);
  if (!entry || entry.expiresAt < Date.now()) return null;
  return entry;
}

function getExistingSessionToken(req: express.Request): string | null {
  return getExistingSessionEntry(req)?.token ?? null;
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function computeEmailHmac(emailLower: string): string {
  return crypto.createHmac('sha256', APP_SECRET).update(emailLower, 'utf8').digest('hex');
}

function isSuperAdminEmailHmac(emailHmac: string): boolean {
  const adminHmac = computeEmailHmac(SUPER_ADMIN_EMAIL.toLowerCase());
  return Boolean(emailHmac) && timingSafeHexEqual(adminHmac, emailHmac);
}

function isSuperAdminAlias(alias: string): boolean {
  return alias.trim().toLowerCase() === SUPER_ADMIN_ALIAS.toLowerCase();
}

function checkSuperAdminReservation(alias: string, emailHmac: string): { mismatch: boolean; isSuperAdminPair: boolean } {
  const aliasIsAdmin = isSuperAdminAlias(alias);
  const emailIsAdmin = isSuperAdminEmailHmac(emailHmac);
  return {
    mismatch: aliasIsAdmin !== emailIsAdmin,
    isSuperAdminPair: aliasIsAdmin && emailIsAdmin,
  };
}

function rotateSessionEntry(req: express.Request, res: express.Response, entry: SessionEntry): SessionEntry {
  const cookies = parseCookies(req.headers.cookie);
  const oldSid = cookies['ND_CYBER_SESS'];
  if (oldSid) sessionStore.delete(oldSid);
  const newSid = crypto.randomBytes(24).toString('hex');
  const nextEntry: SessionEntry = {
    token: crypto.randomBytes(24).toString('hex'),
    expiresAt: Date.now() + SESSION_TTL_MS,
    isSuperAdmin: entry.isSuperAdmin,
    adminUnlocked: entry.adminUnlocked,
    userAlias: entry.userAlias,
  };
  sessionStore.set(newSid, nextEntry);
  const https = isRequestHttps(req);
  const cookieAttrs = https
    ? `ND_CYBER_SESS=${newSid}; Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Max-Age=7200`
    : `ND_CYBER_SESS=${newSid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=7200`;
  res.setHeader('Set-Cookie', cookieAttrs);
  return nextEntry;
}

function readAdminAuth(): { alg?: string; salt?: string; hash?: string; created_at?: string; updated_at?: string } | null {
  if (!existsSync(ADMIN_AUTH_FILE)) return null;
  try {
    const raw = readFileSync(ADMIN_AUTH_FILE, 'utf8').trim();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { alg?: string; salt?: string; hash?: string };
    if (parsed && parsed.alg === 'scrypt' && parsed.salt && parsed.hash) return parsed;
  } catch {}
  return null;
}

function verifyAdminPassword(candidate: string): boolean {
  const auth = readAdminAuth();
  if (!auth || !auth.salt || !auth.hash) return false;
  const derived = crypto.scryptSync(candidate, auth.salt, 64).toString('hex');
  return timingSafeHexEqual(derived, auth.hash);
}

async function withAdminRateLimit<T>(fn: (state: { attempts: number; locked_until: number }, nowSec: number) => T): Promise<T> {
  return withFileLock('admin_rate_limit', async () => {
    let state = { attempts: 0, locked_until: 0 };
    if (existsSync(ADMIN_RATE_LIMIT_FILE)) {
      try {
        const parsed = JSON.parse(await fs.readFile(ADMIN_RATE_LIMIT_FILE, 'utf8')) as { attempts?: number; locked_until?: number };
        if (parsed && typeof parsed === 'object') {
          state = { attempts: Number(parsed.attempts || 0), locked_until: Number(parsed.locked_until || 0) };
        }
      } catch {}
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (state.locked_until > 0 && state.locked_until <= nowSec) {
      state = { attempts: 0, locked_until: 0 };
    }
    const result = fn(state, nowSec);
    writeFileSync(ADMIN_RATE_LIMIT_FILE, JSON.stringify(state), { encoding: 'utf8', mode: 0o600 });
    try { chmodSync(ADMIN_RATE_LIMIT_FILE, 0o600); } catch {}
    return result;
  });
}

async function ensureSuperAdminUserRow(): Promise<{ id: number; alias: string; registered_at: string }> {
  return withFileLock('users', async () => {
    const users = await readCsv(USERS_FILE, USERS_HEADER);
    const emailLower = SUPER_ADMIN_EMAIL.toLowerCase();
    const emailHmac = computeEmailHmac(emailLower);
    for (const u of users) {
      if (u.email_hmac && timingSafeHexEqual(u.email_hmac, emailHmac)) {
        return { id: Number(u.id), alias: SUPER_ADMIN_ALIAS, registered_at: u.registered_at || nowCdmx() };
      }
    }
    const nextId = users.length + 1;
    const registeredAt = nowCdmx();
    const emailEnc = encryptEmailGcm(emailLower);
    await appendCsvRow(USERS_FILE, USERS_HEADER, [
      nextId,
      sanitizeCsvCell(SUPER_ADMIN_ALIAS),
      emailHmac,
      emailEnc,
      registeredAt,
    ]);
    return { id: nextId, alias: SUPER_ADMIN_ALIAS, registered_at: registeredAt };
  });
}

function encryptEmailGcm(emailLower: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', APP_SECRET, iv);
  const encrypted = Buffer.concat([cipher.update(emailLower, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64');
}

function getEnvTutorKey(): string {
  return String(process.env.MARATON_TUTOR_KEY || '').trim();
}

function readMaratonPinData(): { alg?: string; salt?: string; hash?: string; pin_hash?: string; updated_at?: string; updated_by?: string } | null {
  if (!existsSync(MARATON_PIN_FILE)) return null;
  try {
    const raw = readFileSync(MARATON_PIN_FILE, 'utf8').trim();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { alg?: string; salt?: string; hash?: string; pin_hash?: string; updated_at?: string; updated_by?: string };
    if (parsed && typeof parsed === 'object' && ((parsed.alg === 'scrypt' && parsed.salt && parsed.hash) || parsed.pin_hash)) {
      return parsed;
    }
  } catch {}
  return null;
}

function getTutorKeyStatus(): { configured: boolean; via_env: boolean; via_pin_file?: boolean; updated_at?: string } {
  const pinData = readMaratonPinData();
  if (pinData) {
    return { configured: true, via_env: false, via_pin_file: true, updated_at: pinData.updated_at || '' };
  }
  if (getEnvTutorKey() !== '') {
    return { configured: true, via_env: true, via_pin_file: false, updated_at: '' };
  }
  if (existsSync(TUTOR_KEY_FILE)) {
    const raw = readFileSync(TUTOR_KEY_FILE, 'utf8').trim();
    if (raw !== '') return { configured: true, via_env: false, via_pin_file: false, updated_at: '' };
  }
  return { configured: false, via_env: false, via_pin_file: false, updated_at: '' };
}

function timingSafeStrEqual(a: string, b: string): boolean {
  const bufA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const bufB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashTutorKeyScrypt(key: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(key, salt, 64).toString('hex');
  return JSON.stringify({ alg: 'scrypt', salt, hash });
}

function verifyTutorKey(candidate: string): boolean {
  const cand = String(candidate || '').trim();
  if (!cand) return false;
  const pinData = readMaratonPinData();
  if (pinData) {
    if (pinData.alg === 'scrypt' && pinData.salt && pinData.hash) {
      const derived = crypto.scryptSync(cand, pinData.salt, 64).toString('hex');
      return timingSafeHexEqual(derived, pinData.hash);
    }
    return false;
  }
  const envKey = getEnvTutorKey();
  if (envKey !== '') {
    return timingSafeStrEqual(envKey, cand);
  }
  if (!existsSync(TUTOR_KEY_FILE)) return false;
  const raw = readFileSync(TUTOR_KEY_FILE, 'utf8').trim();
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw) as { alg?: string; salt?: string; hash?: string };
    if (parsed && parsed.alg === 'scrypt' && parsed.salt && parsed.hash) {
      const derived = crypto.scryptSync(cand, parsed.salt, 64).toString('hex');
      return timingSafeHexEqual(derived, parsed.hash);
    }
  } catch {
    // fallback non-JSON
  }
  return false;
}

interface MaratonRoomPublicSnapshot {
  room_code: string;
  room_status: string;
  motive: MaratonMotive;
  q_index: number;
  question_id: string;
  phase: 'READING' | 'ANSWERING' | 'REVEAL';
  answer_duration_sec: number;
  answer_started_at: number | null;
  active_count: number;
  current_card_public: {
    id: string;
    q: string;
    opts: string[];
    cat: string;
    diff: string;
    mod: string;
    correct?: number;
    why?: string;
  } | null;
  updated_at: string;
  remaining_sec?: number;
}

async function readMaratonRoomSnapshot(): Promise<MaratonRoomPublicSnapshot | null> {
  if (!existsSync(MARATON_ROOM_FILE)) return null;
  try {
    const raw = await fs.readFile(MARATON_ROOM_FILE, 'utf8');
    const parsed = JSON.parse(raw) as MaratonRoomPublicSnapshot;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

async function writeMaratonRoomSnapshot(room: MaratonRoomPublicSnapshot): Promise<void> {
  const tmp = `${MARATON_ROOM_FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(room, null, 2), 'utf8');
  await fs.rename(tmp, MARATON_ROOM_FILE);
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
        token: sess.entry.token,
        server_time: nowCdmx(),
      });
      return;
    }

    if (queryAction === 'admin_status' || queryAction === 'session_status') {
      const sess = getOrCreateSession(req, res);
      const sessAlias = String(sess.entry.userAlias || '');
      const isSuperAdmin = Boolean(sess.entry.isSuperAdmin) && isSuperAdminAlias(sessAlias);
      const configured = readAdminAuth() !== null;
      const unlocked = isSuperAdmin && Boolean(sess.entry.adminUnlocked);
      const scope = String(req.query.scope ?? '').trim().toLowerCase();
      const requestedAlias = String(req.query.alias ?? '').trim();

      if (scope === 'seguimiento' && (!isSuperAdmin || !unlocked)) {
        res.status(403).json({
          ok: false,
          is_super_admin: false,
          configured: false,
          unlocked: false,
          error: 'Acceso denegado: sesión válida de Super Administrador requerida.',
          code: 'FORBIDDEN',
        });
        return;
      }
      if (requestedAlias && isSuperAdminAlias(requestedAlias) && !isSuperAdmin) {
        res.status(403).json({
          ok: false,
          is_super_admin: false,
          configured: false,
          unlocked: false,
          error: 'Sesión no autorizada para Tutor34.',
          code: 'FORBIDDEN',
        });
        return;
      }

      res.json({
        ok: true,
        authenticated: Boolean(sessAlias),
        alias: sessAlias,
        is_super_admin: isSuperAdmin,
        configured: isSuperAdmin ? configured : false,
        unlocked,
        server_time: nowCdmx(),
      });
      return;
    }

    if (queryAction === 'maraton_tutor_status') {
      const st = getTutorKeyStatus();
      res.json({
        ok: true,
        configured: st.configured,
        via_env: st.via_env,
        via_pin_file: Boolean(st.via_pin_file),
        updated_at: st.updated_at || '',
        server_time: nowCdmx(),
      });
      return;
    }

    if (queryAction === 'maraton_poll') {
      const room = await withFileLock('maraton_room', () => readMaratonRoomSnapshot());
      const nowFloat = Date.now() / 1000;
      if (room) {
        const phase = String(room.phase || 'READING').toUpperCase();
        const dur = Math.max(5, Math.min(120, Math.round(Number(room.answer_duration_sec || 25))));
        const startedAt = typeof room.answer_started_at === 'number' ? room.answer_started_at : null;
        let rem = 0;
        if (phase === 'ANSWERING' && startedAt !== null && room.room_status === 'playing') {
          rem = Math.max(0, Math.round((dur - (nowFloat - startedAt)) * 100) / 100);
        }
        room.remaining_sec = rem;
        if (phase !== 'REVEAL' && room.room_status !== 'resolved' && room.room_status !== 'finished') {
          if (room.current_card_public) {
            delete room.current_card_public.correct;
            delete room.current_card_public.why;
          }
        }
      }
      res.json({
        ok: true,
        room,
        server_now: nowFloat,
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

    const aliasLower = alias.toLowerCase();
    const emailLower = email.toLowerCase();
    const emailHmac = computeEmailHmac(emailLower);
    const reservation = checkSuperAdminReservation(alias, emailHmac);
    if (reservation.mismatch) {
      res.status(403).json({
        ok: false,
        error: 'Cuenta reservada: el alias Tutor34 y el correo tutor.cpfia34@infotec.mx solo pueden utilizarse juntos.',
        code: 'RESERVED_ACCOUNT_MISMATCH',
      });
      return;
    }
    if (reservation.isSuperAdminPair) {
      const sessEntry = getExistingSessionEntry(req);
      if (sessEntry) {
        sessEntry.isSuperAdmin = false;
        sessEntry.adminUnlocked = false;
        delete sessEntry.userAlias;
      }
      const configured = readAdminAuth() !== null;
      res.json({
        ok: false,
        admin_flow: configured ? 'require_password' : 'setup_password',
        alias: SUPER_ADMIN_ALIAS,
        server_time: nowCdmx(),
      });
      return;
    }

    const result = await withFileLock('users', async () => {
      const users = await readCsv(USERS_FILE, USERS_HEADER);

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

      const sessEntry = getExistingSessionEntry(req);
      if (sessEntry) {
        sessEntry.isSuperAdmin = false;
        sessEntry.adminUnlocked = false;
        sessEntry.userAlias = alias;
      }

      return {
        status: 200,
        body: {
          ok: true,
          user: {
            id: nextId,
            alias,
            registered_at: registeredAt,
            is_super_admin: false,
          },
          is_super_admin: false,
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

    const aliasLower = alias.toLowerCase();
    const emailLower = email.toLowerCase();
    const emailHmac = computeEmailHmac(emailLower);
    const reservation = checkSuperAdminReservation(alias, emailHmac);
    if (reservation.mismatch) {
      res.status(403).json({
        ok: false,
        error: 'Cuenta reservada: el alias Tutor34 y el correo tutor.cpfia34@infotec.mx solo pueden utilizarse juntos.',
        code: 'RESERVED_ACCOUNT_MISMATCH',
      });
      return;
    }
    if (reservation.isSuperAdminPair) {
      const sessEntry = getExistingSessionEntry(req);
      if (sessEntry) {
        sessEntry.isSuperAdmin = false;
        sessEntry.adminUnlocked = false;
        delete sessEntry.userAlias;
      }
      const configured = readAdminAuth() !== null;
      res.json({
        ok: false,
        admin_flow: configured ? 'require_password' : 'setup_password',
        alias: SUPER_ADMIN_ALIAS,
        server_time: nowCdmx(),
      });
      return;
    }

    const users = await withFileLock('users', () => readCsv(USERS_FILE, USERS_HEADER));
    for (const u of users) {
      const uAlias = unsanitizeCsvDisplay(u.alias ?? '');
      if (uAlias.toLowerCase() === aliasLower && u.email_hmac && timingSafeHexEqual(u.email_hmac, emailHmac)) {
        const sessEntry = getExistingSessionEntry(req);
        if (sessEntry) {
          sessEntry.isSuperAdmin = false;
          sessEntry.adminUnlocked = false;
          sessEntry.userAlias = uAlias;
        }

        res.json({
          ok: true,
          user: {
            id: Number(u.id),
            alias: uAlias,
            registered_at: u.registered_at,
            is_super_admin: false,
          },
          is_super_admin: false,
          server_time: nowCdmx(),
        });
        return;
      }
    }
    res.status(401).json({ ok: false, error: 'Alias o correo no coinciden con una cuenta registrada.' });
    return;
  }

  if (action === 'admin_setup_login') {
    const alias = String(input.alias ?? '').trim();
    const email = String(input.email ?? '').trim().toLowerCase();
    const emailHmac = computeEmailHmac(email);
    const reservation = checkSuperAdminReservation(alias, emailHmac);
    if (!reservation.isSuperAdminPair) {
      res.status(403).json({ ok: false, error: 'Solo la cuenta Super Administrador autorizada puede configurar esta clave.' });
      return;
    }
    const password = String(input.password ?? '');
    const confirm = String(input.confirm_password ?? '');
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ ok: false, error: 'La contraseña debe tener entre 8 y 128 caracteres.' });
      return;
    }
    if (!timingSafeStrEqual(password, confirm)) {
      res.status(400).json({ ok: false, error: 'Las contraseñas no coinciden.' });
      return;
    }
    const setupRes = await withFileLock('admin_auth', async () => {
      if (readAdminAuth() !== null) {
        return { status: 409, body: { ok: false, error: 'La contraseña de Super Administrador ya fue configurada previamente.' } };
      }
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = crypto.scryptSync(password, salt, 64).toString('hex');
      const payload = { alg: 'scrypt', salt, hash, created_at: nowCdmx(), updated_at: nowCdmx() };
      writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
      try { chmodSync(ADMIN_AUTH_FILE, 0o600); } catch {}
      return null;
    });
    if (setupRes) {
      res.status(setupRes.status).json(setupRes.body);
      return;
    }

    const adminUser = await ensureSuperAdminUserRow();
    const sessEntry = getExistingSessionEntry(req);
    if (sessEntry) {
      sessEntry.isSuperAdmin = true;
      sessEntry.adminUnlocked = true;
      sessEntry.userAlias = SUPER_ADMIN_ALIAS;
      rotateSessionEntry(req, res, sessEntry);
    }
    res.json({
      ok: true,
      alias: SUPER_ADMIN_ALIAS,
      is_super_admin: true,
      user: { alias: SUPER_ADMIN_ALIAS },
      admin_configured: true,
      admin_unlocked: true,
      server_time: adminUser.registered_at,
    });
    return;
  }

  if (action === 'admin_verify_login') {
    const alias = String(input.alias ?? '').trim();
    const email = String(input.email ?? '').trim().toLowerCase();
    const emailHmac = computeEmailHmac(email);
    const reservation = checkSuperAdminReservation(alias, emailHmac);
    if (!reservation.isSuperAdminPair) {
      res.status(403).json({ ok: false, error: 'Solo la cuenta Super Administrador autorizada puede acceder.' });
      return;
    }
    const password = String(input.password ?? '');
    if (!password) {
      res.status(400).json({ ok: false, error: 'Ingresa tu contraseña de Super Administrador.' });
      return;
    }
    if (readAdminAuth() === null) {
      res.json({ ok: false, admin_flow: 'setup_password', error: 'Aún no se ha configurado la contraseña de Super Administrador.' });
      return;
    }

    const rlResult = await withAdminRateLimit((rlState, nowSec) => {
      if (rlState.locked_until > nowSec) {
        const remSec = rlState.locked_until - nowSec;
        const remMin = Math.ceil(remSec / 60);
        return { ok: false, status: 429, error: `Demasiados intentos fallidos. Espera ${remMin} minuto(s) (${remSec}s) antes de volver a intentarlo.` };
      }
      if (!verifyAdminPassword(password)) {
        rlState.attempts += 1;
        if (rlState.attempts >= ADMIN_MAX_ATTEMPTS) {
          rlState.locked_until = nowSec + ADMIN_LOCKOUT_SEC;
          return { ok: false, status: 429, error: 'Has superado el límite de 5 intentos fallidos. Acceso bloqueado durante 5 minutos.' };
        }
        const left = ADMIN_MAX_ATTEMPTS - rlState.attempts;
        return { ok: false, status: 401, error: `Contraseña de Super Administrador incorrecta. Te quedan ${left} intento(s).` };
      }
      rlState.attempts = 0;
      rlState.locked_until = 0;
      return { ok: true, status: 200, error: '' };
    });

    if (!rlResult.ok) {
      res.status(rlResult.status).json({ ok: false, error: rlResult.error });
      return;
    }

    await ensureSuperAdminUserRow();
    const sessEntry = getExistingSessionEntry(req);
    if (sessEntry) {
      sessEntry.isSuperAdmin = true;
      sessEntry.adminUnlocked = true;
      sessEntry.userAlias = SUPER_ADMIN_ALIAS;
      rotateSessionEntry(req, res, sessEntry);
    }
    res.json({
      ok: true,
      alias: SUPER_ADMIN_ALIAS,
      is_super_admin: true,
      user: { alias: SUPER_ADMIN_ALIAS },
      admin_configured: true,
      admin_unlocked: true,
      server_time: nowCdmx(),
    });
    return;
  }

  if (action === 'logout') {
    const sessEntry = getExistingSessionEntry(req);
    if (sessEntry) {
      sessEntry.isSuperAdmin = false;
      sessEntry.adminUnlocked = false;
      delete sessEntry.userAlias;
    }
    res.json({ ok: true, server_time: nowCdmx() });
    return;
  }

  if (action === 'admin_setup') {
    const sessEntry = getExistingSessionEntry(req);
    if (!sessEntry || !sessEntry.isSuperAdmin || !isSuperAdminAlias(String(sessEntry.userAlias || ''))) {
      res.status(403).json({ ok: false, error: 'Acceso denegado: exclusivo para Super Administrador.', code: 'FORBIDDEN' });
      return;
    }
    const password = String(input.password ?? '');
    const confirm = String(input.confirm_password ?? '');
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ ok: false, error: 'La contraseña debe tener entre 8 y 128 caracteres.' });
      return;
    }
    if (!timingSafeStrEqual(password, confirm)) {
      res.status(400).json({ ok: false, error: 'Las contraseñas no coinciden.' });
      return;
    }
    const setupRes = await withFileLock('admin_auth', async () => {
      if (readAdminAuth() !== null) {
        return { status: 409, body: { ok: false, error: 'La contraseña de Super Administrador ya fue configurada previamente.' } };
      }
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = crypto.scryptSync(password, salt, 64).toString('hex');
      const payload = {
        alg: 'scrypt',
        salt,
        hash,
        created_at: nowCdmx(),
        updated_at: nowCdmx(),
      };
      writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
      try { chmodSync(ADMIN_AUTH_FILE, 0o600); } catch {}
      sessEntry.adminUnlocked = true;
      return { status: 200, body: { ok: true, configured: true, unlocked: true, server_time: nowCdmx() } };
    });
    res.status(setupRes.status).json(setupRes.body);
    return;
  }

  if (action === 'admin_unlock') {
    const sessEntry = getExistingSessionEntry(req);
    if (!sessEntry || !sessEntry.isSuperAdmin || !isSuperAdminAlias(String(sessEntry.userAlias || ''))) {
      res.status(403).json({ ok: false, error: 'Acceso denegado: exclusivo para Super Administrador.', code: 'FORBIDDEN' });
      return;
    }
    const password = String(input.password ?? '');
    if (!password) {
      res.status(400).json({ ok: false, error: 'Ingresa tu contraseña de Super Administrador.' });
      return;
    }
    if (readAdminAuth() === null) {
      res.status(400).json({ ok: false, error: 'Aún no se ha configurado la contraseña de Super Administrador.', code: 'ADMIN_NOT_CONFIGURED' });
      return;
    }
    const rlResult = await withAdminRateLimit((rlState, nowSec) => {
      if (rlState.locked_until > nowSec) {
        const remSec = rlState.locked_until - nowSec;
        const remMin = Math.ceil(remSec / 60);
        return { ok: false, status: 429, error: `Demasiados intentos fallidos. Espera ${remMin} minuto(s) (${remSec}s) antes de volver a intentarlo.` };
      }
      if (!verifyAdminPassword(password)) {
        rlState.attempts += 1;
        if (rlState.attempts >= ADMIN_MAX_ATTEMPTS) {
          rlState.locked_until = nowSec + ADMIN_LOCKOUT_SEC;
          return { ok: false, status: 429, error: 'Has superado el límite de 5 intentos fallidos. Acceso bloqueado durante 5 minutos.' };
        }
        const left = ADMIN_MAX_ATTEMPTS - rlState.attempts;
        return { ok: false, status: 401, error: `Contraseña de Super Administrador incorrecta. Te quedan ${left} intento(s).` };
      }
      rlState.attempts = 0;
      rlState.locked_until = 0;
      return { ok: true, status: 200, error: '' };
    });
    if (!rlResult.ok) {
      res.status(rlResult.status).json({ ok: false, error: rlResult.error });
      return;
    }
    sessEntry.adminUnlocked = true;
    res.json({ ok: true, configured: true, unlocked: true, server_time: nowCdmx() });
    return;
  }

  if (action === 'admin_lock') {
    const sessEntry = getExistingSessionEntry(req);
    if (sessEntry) sessEntry.adminUnlocked = false;
    res.json({ ok: true, unlocked: false, server_time: nowCdmx() });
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

  if (action === 'reset_maraton_pin') {
    const alias = String(input.alias ?? SUPER_ADMIN_ALIAS).trim();
    const email = String(input.email ?? SUPER_ADMIN_EMAIL).trim().toLowerCase();
    const emailHmac = computeEmailHmac(email);
    const reservation = checkSuperAdminReservation(alias, emailHmac);
    if (!reservation.isSuperAdminPair) {
      res.status(403).json({
        ok: false,
        error: 'Solo la cuenta Super Administrador autorizada (Tutor34) puede restablecer el PIN del Maratón.',
        code: 'FORBIDDEN',
      });
      return;
    }

    const adminPassword = String(input.admin_password ?? '');
    if (!adminPassword) {
      res.status(400).json({ ok: false, error: 'Ingresa la contraseña de Super Administrador (Tutor34).' });
      return;
    }

    const newPin = String(input.new_pin ?? '').trim();
    const confirmPin = String(input.confirm_pin ?? '').trim();
    if (newPin.length < 4 || newPin.length > 64) {
      res.status(400).json({ ok: false, error: 'El nuevo PIN del Maratón debe tener entre 4 y 64 caracteres.' });
      return;
    }
    if (!timingSafeStrEqual(newPin, confirmPin)) {
      res.status(400).json({ ok: false, error: 'La confirmación del nuevo PIN no coincide.' });
      return;
    }

    if (readAdminAuth() === null) {
      res.status(400).json({
        ok: false,
        error: 'Aún no se ha configurado la contraseña de Super Administrador (Tutor34). Configúrala primero desde Inicio o Seguimiento.',
        code: 'ADMIN_NOT_CONFIGURED',
      });
      return;
    }

    const rlResult = await withAdminRateLimit((rlState, nowSec) => {
      if (rlState.locked_until > nowSec) {
        const remSec = rlState.locked_until - nowSec;
        const remMin = Math.ceil(remSec / 60);
        return { ok: false, status: 429, error: `Demasiados intentos fallidos. Espera ${remMin} minuto(s) (${remSec}s) antes de volver a intentarlo.` };
      }
      if (!verifyAdminPassword(adminPassword)) {
        rlState.attempts += 1;
        if (rlState.attempts >= ADMIN_MAX_ATTEMPTS) {
          rlState.locked_until = nowSec + ADMIN_LOCKOUT_SEC;
          return { ok: false, status: 429, error: 'Has superado el límite de 5 intentos fallidos. Acceso bloqueado durante 5 minutos.' };
        }
        const left = ADMIN_MAX_ATTEMPTS - rlState.attempts;
        return { ok: false, status: 401, error: `Contraseña de Super Administrador incorrecta. Te quedan ${left} intento(s).` };
      }
      rlState.attempts = 0;
      rlState.locked_until = 0;
      return { ok: true, status: 200, error: '' };
    });

    if (!rlResult.ok) {
      res.status(rlResult.status).json({ ok: false, error: rlResult.error });
      return;
    }

    const updatedAt = await withFileLock('maraton_pin', async () => {
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = crypto.scryptSync(newPin, salt, 64).toString('hex');
      const nowStr = nowCdmx();
      const payload = {
        alg: 'scrypt',
        salt,
        hash,
        updated_at: nowStr,
        updated_by: SUPER_ADMIN_ALIAS,
      };
      const tmp = `${MARATON_PIN_FILE}.tmp`;
      writeFileSync(tmp, `${JSON.stringify(payload, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
      await fs.rename(tmp, MARATON_PIN_FILE);
      try { chmodSync(MARATON_PIN_FILE, 0o600); } catch {}
      return nowStr;
    });

    res.json({
      ok: true,
      message: 'PIN actualizado correctamente',
      updated_at: updatedAt,
      server_time: updatedAt,
    });
    return;
  }

  if (action === 'maraton_tutor_claim') {
    const tutorKey = String(input.tutor_key ?? '').trim();
    if (tutorKey.length < 4 || tutorKey.length > 64) {
      res.status(400).json({ ok: false, error: 'El PIN de Tutor debe tener entre 4 y 64 caracteres.' });
      return;
    }
    const st = getTutorKeyStatus();
    if (st.configured) {
      if (verifyTutorKey(tutorKey)) {
        res.json({ ok: true, configured: true, verified: true, server_time: nowCdmx() });
        return;
      }
      res.status(409).json({ ok: false, error: 'Ya existe una clave de Tutor configurada. Ingresa la clave vigente.' });
      return;
    }
    const stored = hashTutorKeyScrypt(tutorKey);
    writeFileSync(TUTOR_KEY_FILE, `${stored}\n`, { encoding: 'utf8', mode: 0o600 });
    try { chmodSync(TUTOR_KEY_FILE, 0o600); } catch {}
    res.json({ ok: true, configured: true, claimed: true, server_time: nowCdmx() });
    return;
  }

  if (action === 'maraton_tutor') {
    const tutorKey = String(input.tutor_key ?? '').trim();
    const st = getTutorKeyStatus();
    if (!st.configured) {
      res.status(403).json({ ok: false, error: 'Configura primero el PIN de Tutor en el panel.' });
      return;
    }
    if (!verifyTutorKey(tutorKey)) {
      res.status(403).json({ ok: false, error: 'Clave o PIN de Tutor inválido.' });
      return;
    }

    const roomCode = String(input.room_code ?? '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    const statusCand = String(input.room_status ?? 'waiting').trim().toLowerCase();
    const roomStatus = ['waiting', 'playing', 'paused', 'resolved', 'finished'].includes(statusCand) ? statusCand : 'waiting';
    const motive = normalizeMaratonMotive(input.motive);
    const phaseCand = String(input.phase ?? 'READING').trim().toUpperCase();
    const phase: 'READING' | 'ANSWERING' | 'REVEAL' =
      phaseCand === 'ANSWERING' || phaseCand === 'REVEAL' ? phaseCand : 'READING';
    const qIndex = Math.max(0, Math.round(Number(input.q_index ?? 0) || 0));
    const questionId = String(input.question_id ?? '').replace(/[^a-zA-Z0-9_-]/g, '');
    const durSec = Math.max(5, Math.min(120, Math.round(Number(input.answer_duration_sec ?? 25) || 25)));
    const activeCount = Math.max(0, Math.round(Number(input.active_count ?? 0) || 0));

    const snapshot = await withFileLock('maraton_room', async () => {
      let answerStartedAt: number | null = null;
      if (phase === 'ANSWERING' && roomStatus === 'playing') {
        const prev = await readMaratonRoomSnapshot();
        if (
          prev &&
          prev.room_code === roomCode &&
          prev.q_index === qIndex &&
          prev.phase === 'ANSWERING' &&
          typeof prev.answer_started_at === 'number'
        ) {
          answerStartedAt = prev.answer_started_at;
        } else {
          answerStartedAt = Date.now() / 1000;
        }
      }

      const cardIn = input.current_card_public as Record<string, unknown> | null | undefined;
      let cardPublic: MaratonRoomPublicSnapshot['current_card_public'] = null;
      if (cardIn && typeof cardIn === 'object' && cardIn.q) {
        const optsClean = Array.isArray(cardIn.opts)
          ? cardIn.opts.slice(0, 4).map((o) => String(o ?? '').trim().slice(0, 260))
          : [];
        cardPublic = {
          id: String(cardIn.id ?? questionId).replace(/[^a-zA-Z0-9_-]/g, ''),
          q: String(cardIn.q ?? '').trim().slice(0, 500),
          opts: optsClean,
          cat: String(cardIn.cat ?? cardIn.mod ?? '').trim().slice(0, 80),
          diff: String(cardIn.diff ?? '').trim().slice(0, 24),
          mod: String(cardIn.mod ?? '').trim().slice(0, 80),
        };
        if (phase === 'REVEAL' || roomStatus === 'resolved' || roomStatus === 'finished') {
          if (cardIn.correct !== undefined) cardPublic.correct = Math.round(Number(cardIn.correct));
          if (cardIn.why !== undefined) cardPublic.why = String(cardIn.why ?? '').trim().slice(0, 500);
        }
      }

      const nextRoom: MaratonRoomPublicSnapshot = {
        room_code: roomCode,
        room_status: roomStatus,
        motive,
        q_index: qIndex,
        question_id: questionId,
        phase,
        answer_duration_sec: durSec,
        answer_started_at: answerStartedAt,
        active_count: activeCount,
        current_card_public: cardPublic,
        updated_at: nowCdmx(),
      };
      await writeMaratonRoomSnapshot(nextRoom);
      return nextRoom;
    });

    res.json({ ok: true, room: snapshot, server_time: snapshot.updated_at });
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
  sessionToken?: string;
  name: string;
  emoji: string;
  pos: number;
  score: number;
  streak: number;
  correctCount: number;
  answeredCount: number;
  missedRounds?: number;
  lastSeen?: number;
  lastAdvance: number;
  lastCorrect: boolean | null;
  lastTime: number | null;
}

interface MaratonCard {
  id?: string;
  q: string;
  opts: string[];
  correct: number;
  why?: string;
  mod?: string;
  cat?: string;
  diff?: string;
}

type MaratonMotive = 'bootcamp' | 'curso1' | 'curso2' | 'curso3' | 'curso5' | 'curso6';
type MaratonPhase = 'READING' | 'ANSWERING' | 'REVEAL';

function normalizeMaratonMotive(value: unknown): MaratonMotive {
  if (value === 'curso1' || value === 'curso2' || value === 'curso3' || value === 'curso5' || value === 'curso6') return value;
  return 'bootcamp';
}

interface MaratonState {
  code: string;
  status: 'waiting' | 'playing' | 'paused' | 'resolved' | 'finished';
  phase?: MaratonPhase;
  goal: number;
  duration: number;
  motive?: MaratonMotive;
  players: Record<string, MaratonPlayer>;
  removedInactive?: Record<string, { name: string; reason: string; rounds: number; at: number }>;
  currentCard: MaratonCard | null;
  qIndex?: number;
  roundId: number;
  cardStarted: number | null;
  pausedRemaining: number | null;
  startedAt: number | null;
  finishedAt: number | null;
  answers: Record<string, { choice: number; time: number }>;
  lastStats: number[] | null;
  created: string;
}

function resolveMaratonPhase(state: MaratonState): MaratonPhase {
  if (state.phase === 'READING' || state.phase === 'ANSWERING' || state.phase === 'REVEAL') {
    return state.phase;
  }
  const st = state.status || 'waiting';
  if (st === 'resolved' || st === 'finished') return 'REVEAL';
  if (state.cardStarted) return 'ANSWERING';
  return 'READING';
}

function getMaratonRemaining(state: MaratonState): number {
  const status = state.status || 'waiting';
  const phase = resolveMaratonPhase(state);
  const duration = Number(state.duration || 25);
  if (status === 'playing' && phase === 'ANSWERING' && state.cardStarted) {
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
  const phase = resolveMaratonPhase(copy);
  copy.phase = phase;
  if (copy.players) {
    for (const pl of Object.values(copy.players)) {
      delete pl.sessionToken;
    }
  }
  const revealSafe = phase === 'REVEAL' || status === 'resolved' || status === 'finished';
  if (role !== 'presenter' && !revealSafe) {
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

function checkMaratonTutorAuth(body: Record<string, unknown>): boolean {
  const st = getTutorKeyStatus();
  if (!st.configured) return true;
  return verifyTutorKey(String(body.tutorKey ?? ''));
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
    if (!checkMaratonTutorAuth(body)) {
      res.status(403).json({ ok: false, error: 'Clave o PIN de Tutor requerido o inválido.', code: 'TUTOR_AUTH_FAILED' });
      return;
    }
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    let goal = Math.round(Number(body.goal ?? 25));
    if (Number.isNaN(goal) || goal < 0) goal = 0;
    let duration = Math.round(Number(body.duration ?? 25));
    if (Number.isNaN(duration) || duration < 5) duration = 5;
    if (duration > 120) duration = 120;
    const motive = normalizeMaratonMotive(body.motive);

    const state: MaratonState = {
      code,
      status: 'waiting',
      phase: 'READING',
      goal,
      duration,
      motive,
      players: {},
      removedInactive: {},
      currentCard: null,
      qIndex: 0,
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

  const presenterProtectedActions = new Set(['config', 'start', 'setCard', 'startAnswering', 'resolve', 'pause', 'finish', 'reset', 'kick']);
  if (presenterProtectedActions.has(action) && !checkMaratonTutorAuth(body)) {
    res.status(403).json({ ok: false, error: 'Clave o PIN de Tutor requerido o inválido.', code: 'TUTOR_AUTH_FAILED' });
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
      const effectiveRole = role === 'presenter' && checkMaratonTutorAuth(body) ? 'presenter' : 'player';
      return { ok: true, state: sanitizeMaratonState(state, effectiveRole) };
    } else if (action === 'join') {
      const name = String(body.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
      const emoji = String(body.emoji ?? '🛡️').slice(0, 8);
      const reqPid = String(body.playerId ?? '');
      const reqToken = String(body.playerToken ?? '');
      if (name.length < 2) return { ok: false, error: 'El nombre debe tener al menos 2 caracteres' };
      if (state.status === 'finished') return { ok: false, error: 'Esta partida ya terminó' };

      const now = Date.now() / 1000;
      const nameLower = name.toLowerCase();
      for (const [eid, ep] of Object.entries(state.players)) {
        if ((ep.name || '').toLowerCase() === nameLower) {
          const existingToken = String(ep.sessionToken ?? '');
          if (reqPid === eid && existingToken && timingSafeHexEqual(existingToken, reqToken)) {
            ep.emoji = emoji;
            ep.lastSeen = now;
            ep.missedRounds = 0;
            save = true;
            payload = { playerId: eid, playerToken: existingToken };
            break;
          }
          const lastSeen = Number(ep.lastSeen ?? now);
          if (now - lastSeen > 45) {
            delete state.players[eid];
            delete state.answers[eid];
            break;
          }
          return { ok: false, error: 'Ese nombre ya tiene una sesión activa en esta sala (sesión única).' };
        }
      }

      if (!payload.playerId) {
        if (Object.keys(state.players).length >= 50) return { ok: false, error: 'Sala llena (máximo 50 jugadores)' };
        if (reqPid && state.players[reqPid]) {
          const oldTok = String(state.players[reqPid].sessionToken ?? '');
          if (oldTok && timingSafeHexEqual(oldTok, reqToken)) {
            delete state.players[reqPid];
            delete state.answers[reqPid];
          }
        }
        const id = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        const token = crypto.randomBytes(16).toString('hex');
        state.players[id] = {
          id,
          sessionToken: token,
          name,
          emoji,
          pos: 0,
          score: 0,
          streak: 0,
          correctCount: 0,
          answeredCount: 0,
          missedRounds: 0,
          lastSeen: now,
          lastAdvance: 0,
          lastCorrect: null,
          lastTime: null,
        };
        save = true;
        payload = { playerId: id, playerToken: token };
      }
    } else if (action === 'keepalive') {
      const pid = String(body.playerId ?? '');
      const reqToken = String(body.playerToken ?? '');
      if (!state.players[pid]) {
        const removed = state.removedInactive?.[pid] ?? null;
        return { ok: false, error: removed ? 'Desconectado por inactividad' : 'Jugador no encontrado', removed };
      }
      const existingToken = String(state.players[pid].sessionToken ?? '');
      if (existingToken && !timingSafeHexEqual(existingToken, reqToken)) {
        return { ok: false, error: 'Sesión inválida o abierta en otro dispositivo' };
      }
      state.players[pid].lastSeen = Date.now() / 1000;
      const tmp = `${filePath}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(state, null, 2), 'utf8');
      await fs.rename(tmp, filePath);
      return { ok: true, serverNow: state.players[pid].lastSeen };
    } else if (action === 'leave') {
      const pid = String(body.playerId ?? '');
      const reqToken = String(body.playerToken ?? '');
      if (state.players[pid]) {
        const existingToken = String(state.players[pid].sessionToken ?? '');
        if (!existingToken || timingSafeHexEqual(existingToken, reqToken)) {
          delete state.players[pid];
          delete state.answers[pid];
          save = true;
        }
      }
    } else if (action === 'config') {
      if (body.goal !== undefined) state.goal = Math.max(0, Math.round(Number(body.goal) || 0));
      if (body.duration !== undefined) state.duration = Math.max(5, Math.min(120, Math.round(Number(body.duration) || 25)));
      if (body.motive !== undefined) state.motive = normalizeMaratonMotive(body.motive);
      save = true;
    } else if (action === 'start') {
      state.status = 'playing';
      state.phase = 'READING';
      state.startedAt = Math.floor(Date.now() / 1000);
      state.finishedAt = null;
      state.answers = {};
      save = true;
    } else if (action === 'setCard') {
      const card = body.card as MaratonCard | undefined;
      if (!card || !card.q) return { ok: false, error: 'Tarjeta inválida' };
      if (body.duration !== undefined) state.duration = Math.max(5, Math.min(120, Math.round(Number(body.duration) || 25)));
      state.status = 'playing';
      state.phase = 'READING';
      state.currentCard = card;
      state.roundId = (state.roundId || 0) + 1;
      state.qIndex = body.qIndex !== undefined ? Math.max(1, Math.round(Number(body.qIndex))) : state.roundId;
      if (!state.startedAt) state.startedAt = Math.floor(Date.now() / 1000);
      state.cardStarted = null;
      state.pausedRemaining = null;
      state.answers = {};
      state.lastStats = null;
      for (const p of Object.values(state.players)) {
        p.lastAdvance = 0;
        p.lastCorrect = null;
        p.lastTime = null;
      }
      save = true;
    } else if (action === 'startAnswering') {
      if (!state.currentCard || state.status === 'resolved' || state.status === 'finished') {
        return { ok: false, error: 'No hay pregunta activa en fase de lectura' };
      }
      if (body.duration !== undefined) state.duration = Math.max(5, Math.min(120, Math.round(Number(body.duration) || 25)));
      state.status = 'playing';
      state.phase = 'ANSWERING';
      state.cardStarted = Date.now() / 1000;
      state.pausedRemaining = null;
      save = true;
    } else if (action === 'answer') {
      const pid = String(body.playerId ?? '');
      const reqToken = String(body.playerToken ?? '');
      const rawChoice = Math.round(Number(body.choice ?? -1));
      const choiceText = typeof body.choiceText === 'string' ? body.choiceText.trim() : '';
      if (!state.players[pid]) return { ok: false, error: 'Jugador no encontrado' };
      const existingToken = String(state.players[pid].sessionToken ?? '');
      if (existingToken && !timingSafeHexEqual(existingToken, reqToken)) {
        return { ok: false, error: 'Sesión inválida o iniciada en otro dispositivo' };
      }
      if (state.status !== 'playing' || !state.currentCard) return { ok: false, error: 'La ronda no está activa' };
      if (resolveMaratonPhase(state) !== 'ANSWERING') {
        return { ok: false, error: 'Espera a que el tutor inicie el tiempo de respuesta' };
      }
      if (state.answers[pid]) return { ok: false, error: 'Ya respondiste esta pregunta' };

      const opts = state.currentCard.opts || [];
      let resolvedChoice = rawChoice;
      if (choiceText && Array.isArray(opts)) {
        const matchedIdx = opts.indexOf(choiceText);
        if (matchedIdx !== -1) resolvedChoice = matchedIdx;
      }
      if (resolvedChoice < 0 || resolvedChoice >= opts.length) {
        return { ok: false, error: 'Opción de respuesta inválida' };
      }

      const duration = Number(state.duration || 25);
      const elapsed = Date.now() / 1000 - Number(state.cardStarted || Date.now() / 1000);
      if (elapsed > duration + 2) return { ok: false, error: 'Tiempo agotado' };
      const clampedElapsed = Math.max(0.1, Math.min(duration, Math.round(elapsed * 100) / 100));
      state.answers[pid] = { choice: resolvedChoice, time: clampedElapsed };
      state.players[pid].lastSeen = Date.now() / 1000;
      state.players[pid].missedRounds = 0;
      save = true;
      payload = { elapsed: clampedElapsed };
    } else if (action === 'resolve') {
      if (state.status !== 'resolved' && state.status !== 'finished') {
        const correct = state.currentCard?.correct !== undefined ? Number(state.currentCard.correct) : Number(body.correct ?? -1);
        const numOpts = Math.max(4, state.currentCard?.opts?.length ?? 4);
        const counts = new Array<number>(numOpts).fill(0);
        const duration = Number(state.duration || 25);
        const goal = Number(state.goal || 0);
        const fastLimit = Math.min(12, Math.round(duration * 0.25 * 10) / 10);
        const midLimit = Math.min(30, Math.round(duration * 0.6 * 10) / 10);

        for (const ans of Object.values(state.answers)) {
          if (ans.choice >= 0 && ans.choice < counts.length) counts[ans.choice]++;
        }
        if (!state.removedInactive) state.removedInactive = {};
        const toRemove: Array<[string, string]> = [];

        for (const [pid, player] of Object.entries(state.players)) {
          const ans = state.answers[pid];
          if (!ans) {
            player.lastAdvance = 0;
            player.lastCorrect = null;
            player.lastTime = null;
            player.streak = 0;
            const missed = (player.missedRounds || 0) + 1;
            player.missedRounds = missed;
            if (missed >= 4) {
              toRemove.push([pid, player.name]);
            }
            continue;
          }
          player.missedRounds = 0;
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
        for (const [rpid, rname] of toRemove) {
          delete state.players[rpid];
          delete state.answers[rpid];
          if (!state.removedInactive[rpid]) {
            state.removedInactive[rpid] = {
              name: rname,
              reason: 'inactive',
              rounds: 4,
              at: Math.floor(Date.now() / 1000),
            };
          }
        }
        const remKeys = Object.keys(state.removedInactive);
        if (remKeys.length > 30) {
          for (const oldKey of remKeys.slice(0, remKeys.length - 30)) {
            delete state.removedInactive[oldKey];
          }
        }
        state.status = 'resolved';
        state.phase = 'REVEAL';
        state.pausedRemaining = null;
        state.lastStats = counts;
        save = true;
      }
    } else if (action === 'pause') {
      const duration = Number(state.duration || 25);
      const phase = resolveMaratonPhase(state);
      if (state.status === 'playing' && phase === 'ANSWERING' && state.cardStarted) {
        state.pausedRemaining = getMaratonRemaining(state);
        state.status = 'paused';
        save = true;
      } else if (state.status === 'paused') {
        const rem = Number(state.pausedRemaining ?? duration);
        const elapsed = Math.max(0, duration - rem);
        state.cardStarted = Date.now() / 1000 - elapsed;
        state.pausedRemaining = null;
        state.status = 'playing';
        state.phase = 'ANSWERING';
        save = true;
      }
    } else if (action === 'finish') {
      state.status = 'finished';
      state.phase = 'REVEAL';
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
        p.missedRounds = 0;
        p.lastAdvance = 0;
        p.lastCorrect = null;
        p.lastTime = null;
      }
      state.status = 'waiting';
      state.phase = 'READING';
      state.qIndex = 0;
      state.answers = {};
      state.removedInactive = {};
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

const SEG_COURSE_SCHEDULE: Record<string, { start: string; end: string; name: string }> = {
  C1: { start: '2026-08-24', end: '2026-08-30', name: 'Introducción a Ciberseguridad' },
  C2: { start: '2026-08-31', end: '2026-09-20', name: 'Conceptos básicos de redes' },
  C3: { start: '2026-09-21', end: '2026-10-11', name: 'Dispositivos de Red y Configuración Inicial' },
  C4: { start: '2026-10-12', end: '2026-11-01', name: 'Seguridad de Terminales' },
  C5: { start: '2026-11-02', end: '2026-11-29', name: 'Defensa de la Red' },
  C6: { start: '2026-11-30', end: '2026-12-13', name: 'Administración de Amenazas Cibernéticas' },
  C7: { start: '2026-12-14', end: '2026-12-23', name: 'Examen Final (CS7)' },
};
const SEG_COURSE_KEYS = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7'];
const SEG_FINAL_CLOSE = '2026-12-23';

function segNormalizeCourseKey(raw: string): string {
  const u = raw.trim().toUpperCase();
  if (u === 'CS7' || u === 'C7') return 'C7';
  const m = u.match(/^CS?([1-7])$/);
  return m ? `C${m[1]}` : '';
}

function segNormalizeStatusCode(raw: string): { code: string; raw: string } {
  const v = raw
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!v || v === '-' || v === 'N/A') return { code: '-', raw: '' };
  if (v.includes('COMPLET') || v.includes('APROBAD') || v.includes('PASSED')) return { code: 'CC', raw: 'CURSO COMPLETADO' };
  if (v.includes('BAJA') || v.includes('DROPPED') || v.includes('WITHDRAWN') || v.includes('UNENROLLED') || v.includes('REMOVED')) {
    return { code: 'DB', raw: 'DADO DE BAJA' };
  }
  if (v.includes('INSCRIT') || v.includes('ENROLLED') || v.includes('ACTIVO') || v.includes('ACTIVE')) return { code: 'IC', raw: 'INSCRITO' };
  if (v.includes('INVITAD') || v.includes('INVITED') || v.includes('PENDIENTE') || v.includes('PENDING')) return { code: 'IV', raw: 'INVITADO' };
  return { code: '-', raw: raw.trim() };
}

function segNormalizeVerified(raw: string): string {
  const v = raw
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (v === 'SI' || v === 'YES' || v === 'TRUE' || v === '1') return 'SI';
  if (v === 'NO' || v === 'FALSE' || v === '0') return 'NO';
  return v;
}

function segNormalizeGrade(val: unknown): number | null {
  if (val === null || val === undefined || val === '' || val === '-' || val === 'N/A') return null;
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.round(Math.max(0, Math.min(100, val)) * 10) / 10;
  }
  const s = String(val).trim().replace(/%/g, '').replace(/,/g, '.');
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return Math.round(Math.max(0, Math.min(100, n)) * 10) / 10;
}

interface SegCourseEntry {
  code: string;
  status_raw: string;
  invitation_date: string;
  enrollment_date: string;
  class_grade: number | null;
  average: number | null;
  final_exam: number | null;
  modules: Record<string, number | null>;
  gradebook_completed?: boolean;
}

const SEG_CURRENT_RULES_VERSION = 2;

interface SegStudentWeek {
  email: string;
  name: string;
  academy_id: string;
  verified: string;
  courses: Record<string, SegCourseEntry>;
  status_operativo?: string;
  alert?: string;
  evaluated_count?: number;
  avg_grade?: number;
  concluidos_count?: number;
  global_sum_7?: number;
  global_avg_7?: number;
}

function segGetEffectiveCourseGrade(c?: SegCourseEntry | null): number | null {
  if (!c) return null;
  const clamp = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    return Math.round(Math.max(0, Math.min(100, n)) * 10) / 10;
  };
  const cg = clamp(c.class_grade);
  const av = clamp(c.average);
  const fe = clamp(c.final_exam);

  const modVals: number[] = [];
  let modMax: number | null = null;
  if (c.modules) {
    for (const mVal of Object.values(c.modules)) {
      const mn = clamp(mVal);
      if (mn !== null) {
        modVals.push(mn);
        if (modMax === null || mn > modMax) modMax = mn;
      }
    }
  }
  const modAvg = modVals.length > 0 ? Math.round((modVals.reduce((a, b) => a + b, 0) / modVals.length) * 10) / 10 : null;

  if (cg !== null && cg > 0) return cg;
  if (av !== null && av > 0) return av;
  if (fe !== null && fe > 0) return fe;
  if (modAvg !== null && modMax !== null && modMax > 0) return modAvg;
  if (cg !== null) return cg;
  if (av !== null) return av;
  if (fe !== null) return fe;
  if (modAvg !== null) return modAvg;
  return null;
}

function segClassifyStudentWeek(student: SegStudentWeek, cutoffDate: string) {
  const courses = student.courses || {};
  const verified = String(student.verified || '');
  let countCC = 0;
  let countIC = 0;
  let countIV = 0;
  let countDB = 0;
  let gradeSum = 0;
  let evaluatedCount = 0;
  let hasClassGradeGt0 = false;
  let hasPartialGt0 = false;
  let hasNonCCPositiveActivity = false;

  const dueCourses: string[] = [];
  const endedCourses: string[] = [];
  for (const cKey of SEG_COURSE_KEYS) {
    const win = SEG_COURSE_SCHEDULE[cKey];
    if (cutoffDate >= win.start) dueCourses.push(cKey);
    if (cutoffDate > win.end) endedCourses.push(cKey);
  }
  if (dueCourses.length === 0) dueCourses.push('C1');

  let icOnlyInCurrentOrFuture = true;

  for (const cKey of SEG_COURSE_KEYS) {
    const c = courses[cKey];
    if (!c) {
      continue;
    }
    const code = c.code || '-';
    if (code === 'CC') countCC++;
    else if (code === 'IC') countIC++;
    else if (code === 'IV') countIV++;
    else if (code === 'DB') countDB++;

    const cg = c.class_grade !== null && c.class_grade !== undefined && Number.isFinite(Number(c.class_grade))
      ? Math.round(Math.max(0, Math.min(100, Number(c.class_grade))) * 10) / 10
      : null;
    const av = c.average !== null && c.average !== undefined && Number.isFinite(Number(c.average))
      ? Math.round(Math.max(0, Math.min(100, Number(c.average))) * 10) / 10
      : null;
    const fe = c.final_exam !== null && c.final_exam !== undefined && Number.isFinite(Number(c.final_exam))
      ? Math.round(Math.max(0, Math.min(100, Number(c.final_exam))) * 10) / 10
      : null;

    let coursePositive = (cg !== null && cg > 0) || (av !== null && av > 0) || (fe !== null && fe > 0);
    if (cg !== null && cg > 0) hasClassGradeGt0 = true;
    if ((av !== null && av > 0) || (fe !== null && fe > 0)) hasPartialGt0 = true;
    const modules = c.modules || {};
    for (const mVal of Object.values(modules)) {
      const rawVal: unknown = mVal;
      if (rawVal !== null && rawVal !== undefined && rawVal !== '' && typeof rawVal !== 'boolean' && Number.isFinite(Number(rawVal)) && Number(rawVal) > 0) {
        hasPartialGt0 = true;
        coursePositive = true;
        break;
      }
    }
    if (coursePositive && code !== 'CC') {
      hasNonCCPositiveActivity = true;
    }

    const grade = segGetEffectiveCourseGrade(c);
    if (grade !== null) {
      gradeSum += grade;
      evaluatedCount++;
    }

    if (code === 'IC' && endedCourses.includes(cKey)) {
      icOnlyInCurrentOrFuture = false;
    }
  }

  const hasPositiveActivity = hasClassGradeGt0 || hasPartialGt0;
  const lastEnded = endedCourses.length > 0 ? endedCourses[endedCourses.length - 1] : null;
  const completedLatestEnded = Boolean(lastEnded && courses[lastEnded]?.code === 'CC');
  const avgGrade = evaluatedCount > 0 ? Math.round((gradeSum / evaluatedCount) * 10) / 10 : 0.0;
  const alert = avgGrade >= 70.0 ? 'En tiempo' : avgGrade >= 60.0 ? 'Rezagado' : 'Crítico';

  let status = 'Ausente';
  if (countDB > 0 && countCC === 0 && !hasPositiveActivity) {
    status = 'Baja temporal o definitiva';
  } else if (countCC === 0 && countIC === 0 && countIV > 0 && !hasPositiveActivity) {
    status = 'Ausente';
  } else if (countCC === 0 && countIC > 0 && !hasPositiveActivity) {
    status = verified === 'NO' || icOnlyInCurrentOrFuture ? 'Inscrito pendiente' : 'Inactivo';
  } else if (
    (cutoffDate > SEG_FINAL_CLOSE && countCC < SEG_COURSE_KEYS.length && (countCC > 0 || countIC > 0)) ||
    (countCC >= 1 && countIC === 0 && !hasNonCCPositiveActivity && !completedLatestEnded && endedCourses.length > 0 && countCC < endedCourses.length)
  ) {
    status = 'Inconcluso';
  } else if (countCC >= 1 || hasPositiveActivity) {
    status = 'Activo';
  } else if (countIC > 0) {
    status = 'Inactivo';
  }

  return {
    status_operativo: status,
    alert,
    evaluated_count: evaluatedCount,
    avg_grade: avgGrade,
  };
}

interface SegWeekData {
  week: number;
  cutoff_date: string;
  saved_at: string;
  files_meta: Array<{ filename: string; course: string; type: string; rows: number; uploaded_at: string }>;
  course_module_headers: Record<string, string[]>;
  students: Record<string, SegStudentWeek>;
  status_counts: Record<string, number>;
  course_counts: Record<string, Record<string, number | null>>;
  summary: Record<string, number>;
  rules_version?: number;
  integrity_migrated?: number;
  migrated_at?: string;
}

interface SegHistory {
  version: number;
  rules_version?: number;
  integrity_migrated?: number;
  roster: Record<
    string,
    {
      email: string;
      name: string;
      first_name: string;
      last_name: string;
      academy_id: string;
      verified: string;
      first_week: number;
      completion_weeks: Record<string, string>;
    }
  >;
  weeks: Record<string, SegWeekData>;
  updated_at: string;
}

function segPromoteGradebookCompletion(weekData: SegWeekData): void {
  const students = weekData.students || {};
  const numericModulesByCourse: Record<string, string[]> = {};
  for (const cKey of SEG_COURSE_KEYS) {
    const cols = new Set<string>();
    for (const st of Object.values(students)) {
      const mods = st?.courses?.[cKey]?.modules;
      if (!mods) continue;
      for (const [mName, mVal] of Object.entries(mods)) {
        const rawVal: unknown = mVal;
        if (rawVal !== null && rawVal !== undefined && rawVal !== '' && typeof rawVal !== 'boolean' && Number.isFinite(Number(rawVal))) {
          cols.add(mName);
        }
      }
    }
    numericModulesByCourse[cKey] = Array.from(cols);
  }

  for (const st of Object.values(students)) {
    if (!st.courses) st.courses = {};
    for (const cKey of SEG_COURSE_KEYS) {
      const c = st.courses[cKey];
      if (!c) continue;
      c.class_grade = segNormalizeGrade(c.class_grade);
      c.average = segNormalizeGrade(c.average);
      c.final_exam = segNormalizeGrade(c.final_exam);
      const cleanMods: Record<string, number | null> = {};
      if (c.modules && typeof c.modules === 'object') {
        for (const [mName, mVal] of Object.entries(c.modules)) {
          cleanMods[mName] = segNormalizeGrade(mVal);
        }
      }
      c.modules = cleanMods;
      if (c.class_grade === null && c.average !== null) {
        c.class_grade = c.average;
      }
      if (c.code === 'CC' || c.code === 'DB') continue;
      const fe = c.final_exam;
      const effectiveGrade = c.class_grade ?? c.average;
      const passedWithExam = fe !== null && fe >= 70 && effectiveGrade !== null && effectiveGrade >= 70;
      const reqMods = numericModulesByCourse[cKey] || [];
      let allModsCompleted = false;
      if (fe === null && effectiveGrade !== null && effectiveGrade >= 70 && reqMods.length > 0) {
        allModsCompleted = reqMods.every((mKey) => {
          const mv = c.modules?.[mKey];
          return mv !== null && mv !== undefined && Number.isFinite(Number(mv));
        });
      }
      if (c.gradebook_completed || passedWithExam || allModsCompleted) {
        c.code = 'CC';
        c.status_raw = 'CURSO COMPLETADO';
      } else if ((!c.code || c.code === '-') && segGetEffectiveCourseGrade(c) !== null) {
        c.code = 'IC';
        if (!c.status_raw) c.status_raw = 'INSCRITO';
      }
    }
  }
}

function segRecomputeWeekAggregates(weekData: SegWeekData): void {
  segPromoteGradebookCompletion(weekData);
  const statusCounts: Record<string, number> = {
    Activo: 0,
    'En riesgo / Rezagado': 0,
    Inactivo: 0,
    'Inscrito pendiente': 0,
    Ausente: 0,
    Inconcluso: 0,
    'Baja temporal o definitiva': 0,
  };
  const courseCounts: Record<string, Record<string, number | null>> = {};
  const gradeSums: Record<string, number> = {};
  const evalSums: Record<string, number> = {};
  for (const cKey of SEG_COURSE_KEYS) {
    courseCounts[cKey] = {
      CC: 0,
      IC: 0,
      IV: 0,
      DB: 0,
      assigned: 0,
      grade_cnt: 0,
      eval_cnt: 0,
      avg_global_grade: null,
      avg_eval_grade: null,
      avg_grade: null,
    };
    gradeSums[cKey] = 0;
    evalSums[cKey] = 0;
  }

  let activosEnTiempo = 0;
  let activosEnRiesgo = 0;
  const cutoffDate = weekData.cutoff_date || '2026-12-09';
  const students = weekData.students || {};
  if (!Array.isArray(weekData.files_meta)) weekData.files_meta = [];
  if (!weekData.course_module_headers || typeof weekData.course_module_headers !== 'object') weekData.course_module_headers = {};

  for (const st of Object.values(students)) {
    const metrics = segClassifyStudentWeek(st, cutoffDate);
    st.status_operativo = metrics.status_operativo;
    st.alert = metrics.alert;
    st.evaluated_count = metrics.evaluated_count;
    st.avg_grade = metrics.avg_grade;
    statusCounts[metrics.status_operativo] = (statusCounts[metrics.status_operativo] || 0) + 1;
    if (metrics.status_operativo === 'Activo') {
      if (metrics.alert === 'En tiempo') activosEnTiempo++;
      else activosEnRiesgo++;
    }

    let globalSum7 = 0;
    let concluidosCount = 0;
    for (const cKey of SEG_COURSE_KEYS) {
      const c = st.courses?.[cKey];
      if (!c) continue;
      const code = c.code || '-';
      if (code === 'CC' || code === 'IC' || code === 'IV' || code === 'DB') {
        courseCounts[cKey][code] = Number(courseCounts[cKey][code] || 0) + 1;
        courseCounts[cKey].assigned = Number(courseCounts[cKey].assigned || 0) + 1;
      }
      const gf = segGetEffectiveCourseGrade(c);
      if (code === 'CC' || (gf !== null && gf >= 70)) {
        concluidosCount++;
      }
      if (gf !== null) {
        globalSum7 += gf;
        gradeSums[cKey] += gf;
        courseCounts[cKey].grade_cnt = Number(courseCounts[cKey].grade_cnt || 0) + 1;
        if (gf > 0) {
          evalSums[cKey] += gf;
          courseCounts[cKey].eval_cnt = Number(courseCounts[cKey].eval_cnt || 0) + 1;
        }
      }
    }
    st.concluidos_count = concluidosCount;
    st.global_sum_7 = Math.round(globalSum7 * 10) / 10;
    st.global_avg_7 = Math.round((globalSum7 / SEG_COURSE_KEYS.length) * 10) / 10;
  }

  for (const cKey of SEG_COURSE_KEYS) {
    const cnt = Number(courseCounts[cKey].grade_cnt || 0);
    const evalCnt = Number(courseCounts[cKey].eval_cnt || 0);
    const avgGlobal = cnt > 0 ? Math.round((gradeSums[cKey] / cnt) * 10) / 10 : null;
    const avgEval = evalCnt > 0 ? Math.round((evalSums[cKey] / evalCnt) * 10) / 10 : null;
    courseCounts[cKey].avg_global_grade = avgGlobal;
    courseCounts[cKey].avg_eval_grade = avgEval;
    courseCounts[cKey].avg_grade = avgEval !== null ? avgEval : avgGlobal;
  }

  weekData.status_counts = statusCounts;
  weekData.course_counts = courseCounts;
  weekData.rules_version = SEG_CURRENT_RULES_VERSION;
  weekData.integrity_migrated = SEG_CURRENT_RULES_VERSION;
  weekData.migrated_at = nowCdmx();
  weekData.summary = {
    total_assigned: Object.keys(students).length,
    activos: statusCounts.Activo,
    activos_en_tiempo: activosEnTiempo,
    activos_en_riesgo: activosEnRiesgo,
    en_riesgo: activosEnRiesgo,
    inactivos: statusCounts.Inactivo,
    inconclusos: statusCounts.Inconcluso,
    ausentes: statusCounts.Ausente,
    con_baja: statusCounts['Baja temporal o definitiva'],
    inscritos_pendientes: statusCounts['Inscrito pendiente'],
  };
}

async function backupSegHistory(reason: string): Promise<string | null> {
  if (!existsSync(SEGUIMIENTO_HISTORY_FILE)) return null;
  try {
    const raw = await fs.readFile(SEGUIMIENTO_HISTORY_FILE, 'utf8');
    if (!raw.trim()) return null;
    const backupDir = path.join(DATA_DIR, 'backups');
    await fs.mkdir(backupDir, { recursive: true, mode: 0o750 });
    if (path.basename(DATA_DIR) === '_private_data') {
      const htaccessPath = path.join(backupDir, '.htaccess');
      if (!existsSync(htaccessPath)) {
        await fs.writeFile(
          htaccessPath,
          'Options -Indexes\n<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n',
          'utf8'
        );
      }
      const indexPhpPath = path.join(backupDir, 'index.php');
      if (!existsSync(indexPhpPath)) {
        await fs.writeFile(indexPhpPath, '<?php\nhttp_response_code(403);\nexit;\n', 'utf8');
      }
    }
    const safeReason = reason.replace(/[^a-zA-Z0-9_-]+/g, '') || 'op';
    const stamp = nowCdmx().replace(/[-: ]/g, (m) => (m === ' ' ? '_' : ''));
    let backupName = `seguimiento_history_${stamp}_${safeReason}.json`;
    let backupPath = path.join(backupDir, backupName);
    if (existsSync(backupPath)) {
      backupName = `seguimiento_history_${stamp}_${crypto.randomBytes(3).toString('hex')}_${safeReason}.json`;
      backupPath = path.join(backupDir, backupName);
    }
    await fs.writeFile(backupPath, raw, { encoding: 'utf8', mode: 0o600 });
    try {
      chmodSync(backupPath, 0o600);
    } catch {}

    const entries = await fs.readdir(backupDir);
    const matching = entries
      .filter((n) => /^seguimiento_history_.*\.json$/.test(n))
      .map((n) => path.join(backupDir, n));
    if (matching.length > 5) {
      const withStats = await Promise.all(
        matching.map(async (p) => {
          const st = await fs.stat(p);
          return { p, mtimeMs: st.mtimeMs };
        })
      );
      withStats.sort((a, b) => b.mtimeMs - a.mtimeMs || b.p.localeCompare(a.p));
      for (const oldItem of withStats.slice(5)) {
        await fs.unlink(oldItem.p).catch(() => {});
      }
    }
    return backupName;
  } catch {
    return null;
  }
}

function segRebuildRosterFromWeeks(history: SegHistory): void {
  const oldRoster = history.roster || {};
  const sortedWeeks: Record<string, SegWeekData> = {};
  for (const k of Object.keys(history.weeks || {}).sort((a, b) => Number(a) - Number(b))) {
    sortedWeeks[k] = history.weeks[k];
  }
  history.weeks = sortedWeeks;

  const newRoster: SegHistory['roster'] = {};
  for (const [wkKey, wkObj] of Object.entries(sortedWeeks)) {
    const wkNum = Number(wkKey);
    const wkLabel = `Sem ${wkNum}`;
    for (const [emailKey, stObj] of Object.entries(wkObj.students || {})) {
      const email = String(stObj.email || emailKey || '').trim().toLowerCase();
      if (!email) continue;
      const prev = oldRoster[email];
      if (!newRoster[email]) {
        newRoster[email] = {
          email,
          name: prev?.name || '',
          first_name: prev?.first_name || '',
          last_name: prev?.last_name || '',
          academy_id: prev?.academy_id || '',
          verified: prev?.verified || '',
          first_week: wkNum,
          completion_weeks: {},
        };
      } else {
        newRoster[email].first_week = Math.min(newRoster[email].first_week || wkNum, wkNum);
      }
      if (stObj.name) newRoster[email].name = stObj.name;
      if (stObj.academy_id) newRoster[email].academy_id = stObj.academy_id;
      const stVer = segNormalizeVerified(stObj.verified || '');
      if (stVer) newRoster[email].verified = stVer;
      if (!newRoster[email].name) newRoster[email].name = email;

      for (const cKey of SEG_COURSE_KEYS) {
        if (stObj.courses?.[cKey]?.code === 'CC' && !newRoster[email].completion_weeks[cKey]) {
          newRoster[email].completion_weeks[cKey] = wkLabel;
        }
      }
    }
  }
  history.roster = newRoster;
}

async function readSegHistory(): Promise<SegHistory> {
  if (!existsSync(SEGUIMIENTO_HISTORY_FILE)) {
    return {
      version: 1,
      rules_version: SEG_CURRENT_RULES_VERSION,
      integrity_migrated: SEG_CURRENT_RULES_VERSION,
      roster: {},
      weeks: {},
      updated_at: '',
    };
  }
  try {
    const raw = await fs.readFile(SEGUIMIENTO_HISTORY_FILE, 'utf8');
    const parsed = JSON.parse(raw) as SegHistory;
    return {
      version: parsed.version || 1,
      rules_version: parsed.rules_version,
      integrity_migrated: parsed.integrity_migrated,
      roster: parsed.roster || {},
      weeks: parsed.weeks || {},
      updated_at: parsed.updated_at || '',
    };
  } catch {
    return {
      version: 1,
      rules_version: SEG_CURRENT_RULES_VERSION,
      integrity_migrated: SEG_CURRENT_RULES_VERSION,
      roster: {},
      weeks: {},
      updated_at: '',
    };
  }
}

async function handleSeguimientoApi(req: express.Request, res: express.Response): Promise<void> {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const sessEntry = getExistingSessionEntry(req);
  if (!sessEntry || !sessEntry.isSuperAdmin || !isSuperAdminAlias(String(sessEntry.userAlias || ''))) {
    res.status(403).json({
      ok: false,
      error: 'Acceso denegado: este módulo es exclusivo para el Super Administrador.',
      code: 'FORBIDDEN',
    });
    return;
  }

  const queryAction = String(req.query.action ?? 'status').trim().toLowerCase();

  if (req.method === 'GET') {
    if (queryAction === 'pubkey') {
      const sess = getOrCreateSession(req, res);
      res.json({
        ok: true,
        pubkey: RSA_KEYS.publicPem,
        token: sess.entry.token,
        server_time: nowCdmx(),
      });
      return;
    }

    if (queryAction === 'status') {
      res.json({
        ok: true,
        is_super_admin: true,
        configured: readAdminAuth() !== null,
        unlocked: Boolean(sessEntry.adminUnlocked),
        server_time: nowCdmx(),
      });
      return;
    }

    if (!sessEntry.adminUnlocked) {
      res.status(403).json({
        ok: false,
        error: 'Debes desbloquear el panel con tu contraseña de Super Administrador.',
        code: 'ADMIN_LOCKED',
      });
      return;
    }

    if (queryAction === 'get_data') {
      const history = await withFileLock('seguimiento_history', () => readSegHistory());
      res.json({ ok: true, history, server_time: nowCdmx() });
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

  const rawBody = typeof req.body === 'object' && req.body !== null ? (req.body as Record<string, unknown>) : {};
  let input: Record<string, unknown>;
  let isEncryptedEnvelope = false;

  if (Array.isArray(rawBody.enc)) {
    isEncryptedEnvelope = true;
    const encChunks = rawBody.enc;
    if (encChunks.length === 0 || encChunks.length > MAX_ENC_CHUNKS) {
      res.status(400).json({ ok: false, error: 'Bloques RSA inválidos.' });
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
      const parsed = JSON.parse(Buffer.from(decryptedB64, 'base64').toString('utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        res.status(400).json({ ok: false, error: 'Carga útil descifrada inválida.' });
        return;
      }
      input = parsed as Record<string, unknown>;
    } catch {
      res.status(403).json({ ok: false, error: 'Llave pública desactualizada o bloque inválido.', code: 'RSA_DECRYPT_FAILED' });
      return;
    }
  } else {
    input = rawBody;
  }

  const reqToken = String(input.token ?? '');
  if (!sessEntry.token || !reqToken || !timingSafeHexEqual(sessEntry.token, reqToken)) {
    res.status(403).json({ ok: false, error: 'Token de seguridad expirado o inválido.', code: 'TOKEN_INVALID' });
    return;
  }
  const reqId = String(input.req_id ?? '');
  if (!(await checkAndRecordNonce(reqId))) {
    res.status(403).json({ ok: false, error: 'Identificador de solicitud duplicado o inválido.', code: 'NONCE_REPLAY' });
    return;
  }

  const action = String(input.action ?? '').trim().toLowerCase();

  if (action === 'admin_setup') {
    const password = String(input.password ?? '');
    const confirm = String(input.confirm_password ?? '');
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ ok: false, error: 'La contraseña debe tener entre 8 y 128 caracteres.' });
      return;
    }
    if (!timingSafeStrEqual(password, confirm)) {
      res.status(400).json({ ok: false, error: 'Las contraseñas no coinciden.' });
      return;
    }
    const setupRes = await withFileLock('admin_auth', async () => {
      if (readAdminAuth() !== null) {
        return { status: 409, body: { ok: false, error: 'La contraseña de Super Administrador ya fue configurada previamente.' } };
      }
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = crypto.scryptSync(password, salt, 64).toString('hex');
      const payload = { alg: 'scrypt', salt, hash, created_at: nowCdmx(), updated_at: nowCdmx() };
      writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
      try { chmodSync(ADMIN_AUTH_FILE, 0o600); } catch {}
      sessEntry.adminUnlocked = true;
      return { status: 200, body: { ok: true, configured: true, unlocked: true, server_time: nowCdmx() } };
    });
    res.status(setupRes.status).json(setupRes.body);
    return;
  }

  if (action === 'admin_unlock') {
    const password = String(input.password ?? '');
    if (!password) {
      res.status(400).json({ ok: false, error: 'Ingresa tu contraseña de Super Administrador.' });
      return;
    }
    if (readAdminAuth() === null) {
      res.status(400).json({ ok: false, error: 'Aún no se ha configurado la contraseña de Super Administrador.', code: 'ADMIN_NOT_CONFIGURED' });
      return;
    }
    if (!verifyAdminPassword(password)) {
      res.status(401).json({ ok: false, error: 'Contraseña de Super Administrador incorrecta.' });
      return;
    }
    sessEntry.adminUnlocked = true;
    res.json({ ok: true, configured: true, unlocked: true, server_time: nowCdmx() });
    return;
  }

  if (action === 'admin_lock') {
    sessEntry.adminUnlocked = false;
    res.json({ ok: true, unlocked: false, server_time: nowCdmx() });
    return;
  }

  if (!sessEntry.adminUnlocked) {
    res.status(403).json({
      ok: false,
      error: 'Debes desbloquear el panel con tu contraseña de Super Administrador.',
      code: 'ADMIN_LOCKED',
    });
    return;
  }

  if (action === 'save_week') {
    const weekNum = Math.round(Number(input.week || 0));
    if (weekNum < 1 || weekNum > 18) {
      res.status(400).json({ ok: false, error: 'Número de semana inválido (debe ser Sem 1 a Sem 18).' });
      return;
    }
    const cutoffDate = String(input.cutoff_date ?? '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cutoffDate)) {
      res.status(400).json({ ok: false, error: 'Fecha de corte inválida (formato yyyy-mm-dd).' });
      return;
    }
    const replaceCurrentWeek = Boolean(input.replace_current_week);
    const allowPastEdit = Boolean(input.allow_past_edit);
    const files = Array.isArray(input.files) ? (input.files as Array<Record<string, unknown>>) : [];
    if (files.length === 0) {
      res.status(400).json({ ok: false, error: 'No se recibieron archivos CSV procesados para guardar.' });
      return;
    }

    const result = await withFileLock('seguimiento_history', async () => {
      const history = await readSegHistory();
      let maxSavedWeek = 0;
      for (const wkKey of Object.keys(history.weeks)) {
        maxSavedWeek = Math.max(maxSavedWeek, Number(wkKey) || 0);
      }
      const weekKey = String(weekNum);
      if (weekNum < maxSavedWeek && history.weeks[weekKey] && !allowPastEdit) {
        return {
          status: 409,
          body: {
            ok: false,
            error: `La Semana ${weekNum} ya está congelada en el historial (Regla de Inmutabilidad). Activa la opción explícita de corrección si realmente deseas modificarla.`,
            code: 'WEEK_FROZEN',
          },
        };
      }

      const weekData: SegWeekData =
        !replaceCurrentWeek && history.weeks[weekKey]
          ? {
              ...history.weeks[weekKey],
              cutoff_date: cutoffDate,
              saved_at: nowCdmx(),
              students: history.weeks[weekKey].students || {},
              files_meta: history.weeks[weekKey].files_meta || [],
              course_module_headers: history.weeks[weekKey].course_module_headers || {},
            }
          : {
              week: weekNum,
              cutoff_date: cutoffDate,
              saved_at: nowCdmx(),
              files_meta: [],
              course_module_headers: {},
              students: {},
              status_counts: {},
              course_counts: {},
              summary: {},
            };

      for (const f of files) {
        const course = segNormalizeCourseKey(String(f.course ?? ''));
        const type = String(f.type ?? '').trim().toUpperCase();
        const filename = String(f.filename ?? 'archivo.csv').trim().slice(0, 120);
        const rows = Array.isArray(f.rows) ? (f.rows as Array<Record<string, unknown>>) : [];
        if (!course || (type !== 'ESTATUS' && type !== 'GRADEBOOK')) continue;

        if (type === 'GRADEBOOK' && Array.isArray(f.module_headers)) {
          weekData.course_module_headers[course] = f.module_headers
            .map((h) => String(h ?? '').trim())
            .filter(Boolean);
        }

        let processedCount = 0;
        for (const row of rows) {
          const email = String(row.email ?? '').trim().toLowerCase();
          if (!email || !email.includes('@')) continue;
          processedCount++;

          if (!history.roster[email]) {
            history.roster[email] = {
              email,
              name: '',
              first_name: '',
              last_name: '',
              academy_id: '',
              verified: '',
              first_week: weekNum,
              completion_weeks: {},
            };
          } else {
            history.roster[email].first_week = Math.min(history.roster[email].first_week || weekNum, weekNum);
          }

          const firstName = String(row.first_name ?? '').trim();
          const lastName = String(row.last_name ?? '').trim();
          let fullName = String(row.name ?? '').trim();
          if (!fullName && (firstName || lastName)) fullName = `${firstName} ${lastName}`.trim();
          const academyId = String(row.academy_id ?? '').trim();
          const verified = segNormalizeVerified(String(row.verified ?? ''));

          if (firstName) history.roster[email].first_name = firstName;
          if (lastName) history.roster[email].last_name = lastName;
          if (fullName) history.roster[email].name = fullName;
          if (academyId) history.roster[email].academy_id = academyId;
          if (verified) history.roster[email].verified = verified;

          if (!weekData.students[email]) {
            weekData.students[email] = {
              email,
              name: history.roster[email].name,
              academy_id: history.roster[email].academy_id,
              verified: history.roster[email].verified,
              courses: {},
            };
          }
          if (history.roster[email].name) weekData.students[email].name = history.roster[email].name;
          if (history.roster[email].academy_id) weekData.students[email].academy_id = history.roster[email].academy_id;
          if (history.roster[email].verified) weekData.students[email].verified = history.roster[email].verified;

          if (!weekData.students[email].courses[course]) {
            weekData.students[email].courses[course] = {
              code: '-',
              status_raw: '',
              invitation_date: '',
              enrollment_date: '',
              class_grade: null,
              average: null,
              final_exam: null,
              modules: {},
            };
          }

          const cEntry = weekData.students[email].courses[course];
          if (type === 'ESTATUS') {
            const normSt = segNormalizeStatusCode(String(row.status ?? ''));
            cEntry.code = normSt.code;
            cEntry.status_raw = normSt.raw;
            if (row.invitation_date) cEntry.invitation_date = String(row.invitation_date).trim();
            if (row.enrollment_date) cEntry.enrollment_date = String(row.enrollment_date).trim();
          } else {
            let classGrade = segNormalizeGrade(row.class_grade);
            const avgGrade = segNormalizeGrade(row.average);
            const finalExam = segNormalizeGrade(row.final_exam);
            const modulesIn = (typeof row.modules === 'object' && row.modules !== null ? row.modules : {}) as Record<string, unknown>;
            const cleanModules: Record<string, number | null> = {};
            for (const [mName, mVal] of Object.entries(modulesIn)) {
              cleanModules[mName] = segNormalizeGrade(mVal);
            }
            if (classGrade === null && avgGrade !== null) classGrade = avgGrade;
            cEntry.class_grade = classGrade;
            cEntry.average = avgGrade;
            cEntry.final_exam = finalExam;
            cEntry.modules = cleanModules;
            if (row.gradebook_completed) {
              cEntry.gradebook_completed = true;
            }
          }
        }

        weekData.files_meta.push({
          filename,
          course,
          type,
          rows: processedCount,
          uploaded_at: nowCdmx(),
        });
      }

      segRecomputeWeekAggregates(weekData);
      history.weeks[weekKey] = weekData;

      const sortedWeeks: Record<string, SegWeekData> = {};
      for (const k of Object.keys(history.weeks).sort((a, b) => Number(a) - Number(b))) {
        sortedWeeks[k] = history.weeks[k];
      }
      history.weeks = sortedWeeks;

      for (const r of Object.values(history.roster)) {
        r.completion_weeks = {};
      }
      for (const [wkKey, wkObj] of Object.entries(history.weeks)) {
        const wkLabel = `Sem ${Number(wkKey)}`;
        for (const [email, stObj] of Object.entries(wkObj.students || {})) {
          if (!history.roster[email]) continue;
          for (const cKey of SEG_COURSE_KEYS) {
            if (stObj.courses?.[cKey]?.code === 'CC' && !history.roster[email].completion_weeks[cKey]) {
              history.roster[email].completion_weeks[cKey] = wkLabel;
            }
          }
        }
      }

      history.updated_at = nowCdmx();
      const tmp = `${SEGUIMIENTO_HISTORY_FILE}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(history), 'utf8');
      await fs.rename(tmp, SEGUIMIENTO_HISTORY_FILE);

      return { status: 200, body: { ok: true, week: weekNum, history, server_time: nowCdmx() } };
    });

    res.status(result.status).json(result.body);
    return;
  }

  if (action === 'recalculate_all' || action === 'recalculate_weeks') {
    const result = await withFileLock('seguimiento_history', async () => {
      const history = await readSegHistory();
      const weekEntries = Object.entries(history.weeks || {});
      if (weekEntries.length === 0) {
        return { status: 400, body: { ok: false, error: 'Aún no hay semanas guardadas para recalcular.' } };
      }
      let recalculatedWeeks = 0;
      const updatedWeeks: number[] = [];
      for (const [wkKey, wkObj] of weekEntries) {
        if (!wkObj) continue;
        if (!wkObj.students) wkObj.students = {};
        if (!wkObj.week) wkObj.week = Number(wkKey);
        segRecomputeWeekAggregates(wkObj);
        recalculatedWeeks++;
        updatedWeeks.push(Number(wkKey));
      }

      const sortedWeeks: Record<string, SegWeekData> = {};
      for (const k of Object.keys(history.weeks).sort((a, b) => Number(a) - Number(b))) {
        sortedWeeks[k] = history.weeks[k];
      }
      history.weeks = sortedWeeks;
      updatedWeeks.sort((a, b) => a - b);

      for (const r of Object.values(history.roster || {})) {
        r.completion_weeks = {};
      }
      for (const [wkKey, wkObj] of Object.entries(history.weeks)) {
        const wkLabel = `Sem ${Number(wkKey)}`;
        for (const [email, stObj] of Object.entries(wkObj.students || {})) {
          if (!history.roster[email]) continue;
          for (const cKey of SEG_COURSE_KEYS) {
            if (stObj.courses?.[cKey]?.code === 'CC' && !history.roster[email].completion_weeks[cKey]) {
              history.roster[email].completion_weeks[cKey] = wkLabel;
            }
          }
        }
      }

      history.rules_version = SEG_CURRENT_RULES_VERSION;
      history.integrity_migrated = SEG_CURRENT_RULES_VERSION;
      history.updated_at = nowCdmx();
      const tmp = `${SEGUIMIENTO_HISTORY_FILE}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(history), 'utf8');
      await fs.rename(tmp, SEGUIMIENTO_HISTORY_FILE);

      return {
        status: 200,
        body: {
          ok: true,
          rules_version: SEG_CURRENT_RULES_VERSION,
          recalculated_weeks: recalculatedWeeks,
          updated_weeks: updatedWeeks,
          history,
          server_time: nowCdmx(),
        },
      };
    });

    res.status(result.status).json(result.body);
    return;
  }

  if (action === 'delete_week') {
    if (!isEncryptedEnvelope) {
      res.status(400).json({ ok: false, error: 'Esta operación administrativa requiere cifrado RSA-2048.' });
      return;
    }
    const weekNum = Math.round(Number(input.week || 0));
    if (weekNum < 1 || weekNum > 18) {
      res.status(400).json({ ok: false, error: 'Número de semana inválido (debe ser Sem 1 a Sem 18).' });
      return;
    }
    const weekKey = String(weekNum);

    const result = await withFileLock('seguimiento_history', async () => {
      const history = await readSegHistory();
      if (!history.weeks || !history.weeks[weekKey]) {
        return {
          status: 404,
          body: { ok: false, error: `La Semana ${weekNum} no existe en el historial guardado.` },
        };
      }
      const backupFile = await backupSegHistory(`del_sem${weekNum}`);
      delete history.weeks[weekKey];
      segRebuildRosterFromWeeks(history);
      history.rules_version = SEG_CURRENT_RULES_VERSION;
      history.integrity_migrated = SEG_CURRENT_RULES_VERSION;
      history.updated_at = nowCdmx();

      const tmp = `${SEGUIMIENTO_HISTORY_FILE}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(history), { encoding: 'utf8', mode: 0o600 });
      await fs.rename(tmp, SEGUIMIENTO_HISTORY_FILE);
      try { chmodSync(SEGUIMIENTO_HISTORY_FILE, 0o600); } catch {}

      return {
        status: 200,
        body: {
          ok: true,
          deleted_week: weekNum,
          backup_file: backupFile,
          history,
          server_time: nowCdmx(),
        },
      };
    });

    res.status(result.status).json(result.body);
    return;
  }

  if (action === 'delete_file_from_week') {
    if (!isEncryptedEnvelope) {
      res.status(400).json({ ok: false, error: 'Esta operación administrativa requiere cifrado RSA-2048.' });
      return;
    }
    const weekNum = Math.round(Number(input.week || 0));
    if (weekNum < 1 || weekNum > 18) {
      res.status(400).json({ ok: false, error: 'Número de semana inválido (debe ser Sem 1 a Sem 18).' });
      return;
    }
    const weekKey = String(weekNum);
    const reqIndex = input.file_index !== undefined && input.file_index !== null && Number.isFinite(Number(input.file_index))
      ? Math.round(Number(input.file_index))
      : -1;
    const reqFilename = String(input.filename ?? '').trim();
    const reqCourse = segNormalizeCourseKey(String(input.course ?? ''));
    const reqType = String(input.type ?? '').trim().toUpperCase();

    const result = await withFileLock('seguimiento_history', async () => {
      const history = await readSegHistory();
      const weekData = history.weeks?.[weekKey];
      if (!weekData) {
        return { status: 404, body: { ok: false, error: `La Semana ${weekNum} no existe en el historial guardado.` } };
      }
      const filesMeta = Array.isArray(weekData.files_meta) ? weekData.files_meta.slice() : [];
      if (filesMeta.length === 0) {
        return {
          status: 400,
          body: {
            ok: false,
            error: `La Semana ${weekNum} no tiene desglose individual de archivos CSV guardado. Usa 'Eliminar Semana' para rehacer el corte.`,
          },
        };
      }

      let targetIdx = -1;
      if (reqIndex >= 0 && reqIndex < filesMeta.length) {
        const cand = filesMeta[reqIndex];
        const candCourse = segNormalizeCourseKey(String(cand.course ?? ''));
        const candType = String(cand.type ?? '').trim().toUpperCase();
        const candName = String(cand.filename ?? '').trim();
        if (
          (!reqFilename || candName === reqFilename) &&
          (!reqCourse || candCourse === reqCourse) &&
          (!reqType || candType === reqType)
        ) {
          targetIdx = reqIndex;
        }
      }
      if (targetIdx < 0) {
        targetIdx = filesMeta.findIndex((cand) => {
          const candCourse = segNormalizeCourseKey(String(cand.course ?? ''));
          const candType = String(cand.type ?? '').trim().toUpperCase();
          const candName = String(cand.filename ?? '').trim();
          return (
            Boolean(reqFilename) &&
            candName === reqFilename &&
            (!reqCourse || candCourse === reqCourse) &&
            (!reqType || candType === reqType)
          );
        });
      }
      if (targetIdx < 0) {
        return { status: 404, body: { ok: false, error: 'No se encontró el archivo CSV indicado dentro de esa semana.' } };
      }

      const backupFile = await backupSegHistory(`delfile_sem${weekNum}`);
      const removedMeta = filesMeta[targetIdx];
      const remCourse = segNormalizeCourseKey(String(removedMeta.course ?? ''));
      const remType = String(removedMeta.type ?? '').trim().toUpperCase();
      filesMeta.splice(targetIdx, 1);
      weekData.files_meta = filesMeta;

      let hasOtherSameCourseAndType = false;
      let hasRemainingEstatusForCourse = false;
      let hasRemainingGradebookForCourse = false;
      for (const fm of filesMeta) {
        const fc = segNormalizeCourseKey(String(fm.course ?? ''));
        const ft = String(fm.type ?? '').trim().toUpperCase();
        if (fc !== remCourse) continue;
        if (ft === 'ESTATUS') hasRemainingEstatusForCourse = true;
        if (ft === 'GRADEBOOK') hasRemainingGradebookForCourse = true;
        if (ft === remType) hasOtherSameCourseAndType = true;
      }

      if (!hasOtherSameCourseAndType && remCourse) {
        if (remType === 'GRADEBOOK') {
          if (weekData.course_module_headers) {
            delete weekData.course_module_headers[remCourse];
          }
          for (const stObj of Object.values(weekData.students || {})) {
            if (!stObj.courses?.[remCourse]) continue;
            if (!hasRemainingEstatusForCourse) {
              delete stObj.courses[remCourse];
            } else {
              stObj.courses[remCourse].class_grade = null;
              stObj.courses[remCourse].average = null;
              stObj.courses[remCourse].final_exam = null;
              stObj.courses[remCourse].modules = {};
              delete stObj.courses[remCourse].gradebook_completed;
            }
          }
        } else if (remType === 'ESTATUS') {
          for (const stObj of Object.values(weekData.students || {})) {
            if (!stObj.courses?.[remCourse]) continue;
            if (!hasRemainingGradebookForCourse) {
              delete stObj.courses[remCourse];
            } else {
              stObj.courses[remCourse].code = '-';
              stObj.courses[remCourse].status_raw = '';
              stObj.courses[remCourse].invitation_date = '';
              stObj.courses[remCourse].enrollment_date = '';
            }
          }
        }
        for (const [em, stObj] of Object.entries(weekData.students || {})) {
          if (Object.keys(stObj.courses || {}).length === 0) {
            delete weekData.students[em];
          }
        }
      }

      let weekRemoved = false;
      if (weekData.files_meta.length === 0 || Object.keys(weekData.students || {}).length === 0) {
        delete history.weeks[weekKey];
        weekRemoved = true;
      } else {
        weekData.saved_at = nowCdmx();
        segRecomputeWeekAggregates(weekData);
        history.weeks[weekKey] = weekData;
      }

      segRebuildRosterFromWeeks(history);
      history.rules_version = SEG_CURRENT_RULES_VERSION;
      history.integrity_migrated = SEG_CURRENT_RULES_VERSION;
      history.updated_at = nowCdmx();

      const tmp = `${SEGUIMIENTO_HISTORY_FILE}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(history), { encoding: 'utf8', mode: 0o600 });
      await fs.rename(tmp, SEGUIMIENTO_HISTORY_FILE);
      try { chmodSync(SEGUIMIENTO_HISTORY_FILE, 0o600); } catch {}

      return {
        status: 200,
        body: {
          ok: true,
          week: weekNum,
          week_removed: weekRemoved,
          removed_file: removedMeta,
          backup_file: backupFile,
          history,
          server_time: nowCdmx(),
        },
      };
    });

    res.status(result.status).json(result.body);
    return;
  }

  if (action === 'reset_all_seguimiento') {
    if (!isEncryptedEnvelope) {
      res.status(400).json({ ok: false, error: 'El reinicio total requiere envío cifrado con RSA-2048.' });
      return;
    }
    const password = String(input.password ?? '');
    if (!password) {
      res.status(400).json({ ok: false, error: 'Ingresa tu contraseña de Super Administrador para confirmar el reinicio total.' });
      return;
    }
    if (readAdminAuth() === null) {
      res.status(400).json({ ok: false, error: 'No se encontró configuración de Super Administrador.' });
      return;
    }

    const rlResult = await withAdminRateLimit((rlState, nowSec) => {
      if (rlState.locked_until > nowSec) {
        const remSec = rlState.locked_until - nowSec;
        const remMin = Math.ceil(remSec / 60);
        return {
          ok: false,
          status: 429,
          error: `Demasiados intentos fallidos. Espera ${remMin} minuto(s) (${remSec}s) antes de volver a intentarlo.`,
        };
      }
      if (!verifyAdminPassword(password)) {
        rlState.attempts = (rlState.attempts || 0) + 1;
        if (rlState.attempts >= ADMIN_MAX_ATTEMPTS) {
          rlState.locked_until = nowSec + ADMIN_LOCKOUT_SEC;
          return {
            ok: false,
            status: 429,
            error: 'Has superado el límite de 5 intentos fallidos. Acceso bloqueado durante 5 minutos.',
          };
        }
        const left = ADMIN_MAX_ATTEMPTS - rlState.attempts;
        return {
          ok: false,
          status: 401,
          error: `Contraseña de Super Administrador incorrecta. Te quedan ${left} intento(s).`,
        };
      }
      rlState.attempts = 0;
      rlState.locked_until = 0;
      return { ok: true, status: 200, error: '' };
    });

    if (!rlResult.ok) {
      res.status(rlResult.status).json({ ok: false, error: rlResult.error });
      return;
    }

    const result = await withFileLock('seguimiento_history', async () => {
      const backupFile = await backupSegHistory('reset_all');
      const cleanHistory: SegHistory = {
        version: 1,
        rules_version: SEG_CURRENT_RULES_VERSION,
        integrity_migrated: SEG_CURRENT_RULES_VERSION,
        roster: {},
        weeks: {},
        updated_at: nowCdmx(),
      };
      const tmp = `${SEGUIMIENTO_HISTORY_FILE}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(cleanHistory), { encoding: 'utf8', mode: 0o600 });
      await fs.rename(tmp, SEGUIMIENTO_HISTORY_FILE);
      try { chmodSync(SEGUIMIENTO_HISTORY_FILE, 0o600); } catch {}
      return {
        status: 200,
        body: {
          ok: true,
          reset: true,
          backup_file: backupFile,
          history: cleanHistory,
          server_time: nowCdmx(),
        },
      };
    });

    res.status(result.status).json(result.body);
    return;
  }

  res.status(400).json({ ok: false, error: 'Acción POST no válida.' });
}

async function startServer() {
  await Promise.all([
    ensureCsvFile(USERS_FILE, USERS_HEADER),
    ensureCsvFile(SCORES_FILE, SCORES_HEADER),
    readAndPruneActive(),
  ]);

  const app = express();
  app.set('trust proxy', true);
  app.use('/seguimiento_api.php', express.json({ limit: '15mb' }));
  app.use(express.json({ limit: '128kb' }));
  app.use(express.urlencoded({ extended: true, limit: '128kb' }));

  // Block direct HTTP downloads of sensitive data, keys, dotfiles, and private directories
  app.use((req, res, next) => {
    const p = req.path;
    if (
      /^\/(_private_data|nd_private_data|seguimiento_data|maraton\/rooms)(\/|$)/i.test(p) ||
      /(^|\/)\.(?!well-known)/i.test(p) ||
      /\.(csv|pem|key|log|bak|env|sql|sqlite|db|hash)$/i.test(p) ||
      /^\/(active_now|used_nonces|maraton_room|maraton_pin|admin_auth|admin_rate_limit|seguimiento_history|metadata)\.json$/i.test(p) ||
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

  app.all('/seguimiento_api.php', (req, res) => {
    handleSeguimientoApi(req, res).catch((err) => {
      console.error('seguimiento_api error:', err);
      res.status(500).json({ ok: false, error: 'Error interno en el módulo de seguimiento.' });
    });
  });

  app.all('/maraton/api.php', (req, res) => {
    handleMaratonApi(req, res).catch((err) => {
      console.error('maraton api error:', err);
      res.status(500).json({ ok: false, error: 'Error interno en sala de maratón.' });
    });
  });

  app.use((req, _res, next) => {
    if (req.path === '/actividades' || req.path === '/actividades/') {
      const qIdx = req.url.indexOf('?');
      const qs = qIdx >= 0 ? req.url.slice(qIdx) : '';
      req.url = `/actividades.html${qs}`;
    } else if (req.path === '/seguimiento' || req.path === '/seguimiento/') {
      const qIdx = req.url.indexOf('?');
      const qs = qIdx >= 0 ? req.url.slice(qIdx) : '';
      req.url = `/seguimiento.html${qs}`;
    }
    next();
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
