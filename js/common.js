(function (global) {
  'use strict';

  const USER_KEY = 'nd_cyber_user_v1';
  const SCORES_KEY = 'nd_cyber_scores_v1';
  const SFX_KEY = 'nd_cyber_sfx_v1';
  const THEME_KEY = 'nd_cyber_theme_v1';
  const PREVIEW_USERS_KEY = 'nd_preview_users_v1';
  const PREVIEW_SCORES_KEY = 'nd_preview_scores_v1';
  const PREVIEW_MARATON_ROOM_KEY = 'nd_preview_maraton_room_v1';
  const PREVIEW_MARATON_PIN_KEY = 'nd_preview_maraton_pin_v1';
  const SUPER_ADMIN_ALIAS = 'Tutor34';
  const SUPER_ADMIN_EMAIL = 'tutor.cpfia34@infotec.mx';
  const PREVIEW_ADMIN_AUTH_KEY = 'nd_preview_admin_auth_v1';
  const PREVIEW_ADMIN_RL_KEY = 'nd_preview_admin_rl_v1';
  const PREVIEW_ADMIN_SESSION_KEY = 'nd_preview_admin_session_v1';
  const PREVIEW_ADMIN_UNLOCKED_KEY = 'nd_preview_admin_unlocked_v1';
  const PREVIEW_ADMIN_ALIAS_KEY = 'nd_preview_admin_alias_v1';
  const PREVIEW_ADMIN_MAX_ATTEMPTS = 5;
  const PREVIEW_ADMIN_LOCKOUT_MS = 300 * 1000;
  const API_URL = '/save_score.php';
  const JSENCRYPT_CDN = 'https://cdn.jsdelivr.net/npm/jsencrypt@3.5.4/bin/jsencrypt.min.js';
  const RSA_CHUNK_SIZE = 200;

  function randomInt(maxExclusive) {
    if (maxExclusive <= 1) return 0;
    try {
      if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
        const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
        const buf = new Uint32Array(1);
        let val;
        do {
          global.crypto.getRandomValues(buf);
          val = buf[0];
        } while (val >= limit);
        return val % maxExclusive;
      }
    } catch {}
    return Math.floor(Math.random() * maxExclusive);
  }

  function defaultOrderId(item, fallbackIdx) {
    if (item && typeof item === 'object') {
      if (item.id !== undefined && item.id !== null) return String(item.id);
      if (item.uid !== undefined && item.uid !== null) return String(item.uid);
      if (item.pairId !== undefined && item.pairId !== null) return String(item.pairId);
      if (item.q !== undefined) return String(item.q);
      if (item.term !== undefined) return String(item.term);
      if (item.prompt !== undefined) return String(item.prompt);
      if (item.left !== undefined) return String(item.left);
      if (item.label !== undefined) return String(item.label);
      if (item.text !== undefined) return String(item.text);
    }
    return item !== undefined && item !== null ? String(item) : String(fallbackIdx);
  }

  function sameIdSequence(items, prevIds, getIdFn) {
    if (!Array.isArray(prevIds) || prevIds.length !== items.length || items.length < 2) return false;
    for (let i = 0; i < items.length; i++) {
      if (getIdFn(items[i], i) !== String(prevIds[i])) return false;
    }
    return true;
  }

  function shuffleFisherYates(arr, prevOrderIds = null, getId = null) {
    if (!Array.isArray(arr)) return [];
    const copy = arr.slice();
    if (copy.length <= 1) return copy;

    const getIdFn = typeof getId === 'function' ? getId : defaultOrderId;
    const doShuffle = (list) => {
      for (let i = list.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        const tmp = list[i];
        list[i] = list[j];
        list[j] = tmp;
      }
    };

    doShuffle(copy);

    if (sameIdSequence(copy, prevOrderIds, getIdFn)) {
      for (let attempt = 0; attempt < 5; attempt++) {
        doShuffle(copy);
        if (!sameIdSequence(copy, prevOrderIds, getIdFn)) break;
      }
      if (sameIdSequence(copy, prevOrderIds, getIdFn)) {
        // Guaranteed swap of two elements with distinct IDs
        let swapped = false;
        for (let i = 0; i < copy.length - 1 && !swapped; i++) {
          for (let j = i + 1; j < copy.length; j++) {
            if (getIdFn(copy[i], i) !== getIdFn(copy[j], j)) {
              const tmp = copy[i];
              copy[i] = copy[j];
              copy[j] = tmp;
              swapped = true;
              break;
            }
          }
        }
      }
    }
    return copy;
  }

  function normalizeTheme(theme) {
    return theme === 'guinda' ? 'guinda' : 'verde';
  }

  function getTheme() {
    try {
      return normalizeTheme(localStorage.getItem(THEME_KEY));
    } catch {
      return 'verde';
    }
  }

  function applyThemeToDom(theme) {
    const t = normalizeTheme(theme);
    const root = document.documentElement;
    if (t === 'guinda') {
      root.setAttribute('data-theme', 'guinda');
    } else {
      root.removeAttribute('data-theme');
    }
    document.querySelectorAll('[data-nd-theme-val]').forEach((btn) => {
      const active = btn.getAttribute('data-nd-theme-val') === t;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function setTheme(theme) {
    const t = normalizeTheme(theme);
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch {}
    applyThemeToDom(t);
    try {
      global.dispatchEvent(new CustomEvent('nd:themechange', { detail: { theme: t } }));
    } catch {}
    return t;
  }

  function toggleTheme() {
    return setTheme(getTheme() === 'guinda' ? 'verde' : 'guinda');
  }

  // Apply persisted theme immediately when common.js loads
  applyThemeToDom(getTheme());

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function sanitizeStoredUser(user) {
    if (!user || !user.alias) return null;
    const alias = String(user.alias).trim();
    if (!alias) return null;
    return { alias };
  }

  function getUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.alias) {
        const clean = sanitizeStoredUser(parsed);
        if (!clean) return null;
        if (
          'email' in parsed ||
          'id' in parsed ||
          'registered_at' in parsed ||
          'is_super_admin' in parsed ||
          Object.keys(parsed).length !== 1 ||
          parsed.alias !== clean.alias
        ) {
          localStorage.setItem(USER_KEY, JSON.stringify(clean));
        }
        return clean;
      }
      return null;
    } catch {
      return null;
    }
  }

  function setUser(user) {
    const clean = sanitizeStoredUser(user);
    if (!clean) return;
    localStorage.setItem(USER_KEY, JSON.stringify(clean));
  }

  async function logout() {
    try {
      sessionStorage.removeItem(PREVIEW_ADMIN_SESSION_KEY);
      sessionStorage.removeItem(PREVIEW_ADMIN_UNLOCKED_KEY);
      sessionStorage.removeItem(PREVIEW_ADMIN_ALIAS_KEY);
    } catch {}
    try {
      await Promise.race([
        apiPost({ action: 'logout' }).catch(() => null),
        new Promise((resolve) => setTimeout(resolve, 250)),
      ]);
    } catch {}
    securityState.token = null;
    localStorage.removeItem(USER_KEY);
    global.location.href = '/index.html';
  }

  function requireUser() {
    const user = getUser();
    if (!user) {
      global.location.href = '/index.html?auth=required';
      return null;
    }
    return user;
  }

  function getLocalScores() {
    try {
      const raw = localStorage.getItem(SCORES_KEY);
      const parsed = JSON.parse(raw || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function setLocalScore(activityId, entry) {
    const map = getLocalScores();
    const prev = map[activityId];
    const nextPoints = Math.max(0, Math.min(100, Math.round(Number(entry.points) || 0)));
    const nextAttempts = Math.max(1, Math.round(Number(entry.attempts) || 1));
    const nextDuration = Math.max(0, Math.round(Number(entry.duration_sec) || 0));

    const isBetter =
      !prev ||
      nextPoints > prev.points ||
      (nextPoints === prev.points && nextAttempts < prev.attempts) ||
      (nextPoints === prev.points && nextAttempts === prev.attempts && nextDuration < prev.duration_sec);

    if (isBetter) {
      map[activityId] = {
        points: nextPoints,
        attempts: nextAttempts,
        duration_sec: nextDuration,
        recorded_at: entry.recorded_at || '',
      };
      localStorage.setItem(SCORES_KEY, JSON.stringify(map));
    }
    return map;
  }

  // =========================================================================
  // Seguridad en tránsito HTTP (RSA-2048 con JSEncrypt, sin crypto.subtle)
  // + Modo Preview Local automático si save_score.php no responde JSON válido
  // =========================================================================
  const securityState = {
    pubkey: null,
    token: null,
    previewMode: false,
    probed: false,
    inFlight: null,
  };

  let jsEncryptPromise = null;

  function ensureJSEncrypt() {
    if (typeof global.JSEncrypt === 'function') {
      return Promise.resolve(global.JSEncrypt);
    }
    if (jsEncryptPromise) return jsEncryptPromise;
    jsEncryptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = JSENCRYPT_CDN;
      script.async = true;
      script.onload = () => {
        if (typeof global.JSEncrypt === 'function') {
          resolve(global.JSEncrypt);
        } else {
          reject(new Error('No se pudo inicializar el módulo de cifrado RSA.'));
        }
      };
      script.onerror = () => {
        jsEncryptPromise = null;
        reject(new Error('No se pudo cargar la librería de cifrado RSA.'));
      };
      document.head.appendChild(script);
    });
    return jsEncryptPromise;
  }

  function generateReqId() {
    try {
      if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
        const bytes = new Uint8Array(16);
        global.crypto.getRandomValues(bytes);
        let hex = '';
        for (let i = 0; i < bytes.length; i++) {
          hex += bytes[i].toString(16).padStart(2, '0');
        }
        return hex;
      }
    } catch {}
    const randA = Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0');
    const randB = Math.floor(Math.random() * 0xffffffff).toString(16).padStart(8, '0');
    return `${Date.now().toString(16)}${randA}${randB}`;
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  }

  function renderPreviewNotice() {
    if (typeof document === 'undefined' || !document.body) return;
    if (document.getElementById('nd-preview-badge')) return;
    const badge = document.createElement('div');
    badge.id = 'nd-preview-badge';
    badge.setAttribute('role', 'status');
    badge.style.cssText =
      'position:fixed;bottom:12px;right:12px;z-index:950;display:flex;align-items:center;gap:8px;' +
      'padding:7px 12px;border-radius:10px;background:var(--dg2, #07291E);color:var(--cream, #F6F2EA);' +
      'border:1px solid var(--gold, #C9A227);box-shadow:0 8px 20px rgba(0,0,0,.22);' +
      'font-size:0.78rem;font-weight:700;font-family:system-ui,-apple-system,sans-serif;';
    badge.innerHTML =
      '<span>🧪 Modo Preview Local · Guardado temporal en navegador</span>' +
      '<button type="button" aria-label="Ocultar aviso" style="background:transparent;border:none;color:var(--gold,#C9A227);cursor:pointer;font-weight:900;font-size:0.95rem;padding:0 2px;line-height:1;">×</button>';
    const closeBtn = badge.querySelector('button');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => badge.remove());
    }
    document.body.appendChild(badge);
  }

  function enablePreviewMode() {
    securityState.previewMode = true;
    securityState.probed = true;
    securityState.pubkey = null;
    securityState.token = null;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', renderPreviewNotice, { once: true });
    } else {
      renderPreviewNotice();
    }
    return securityState;
  }

  function nowCdmxLocal() {
    try {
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
      const map = {};
      for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = p.value;
      }
      const hh = map.hour === '24' ? '00' : map.hour;
      return `${map.year}-${map.month}-${map.day} ${hh}:${map.minute}:${map.second}`;
    } catch {
      return new Date().toISOString().slice(0, 19).replace('T', ' ');
    }
  }

  function previewHashEmail(emailLower) {
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < emailLower.length; i++) {
      const ch = emailLower.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= ch + (i << 3);
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
  }

  function readPreviewJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : fallback;
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  }

  function previewCheckAdminReservation(alias, emailLower) {
    const aliasIsAdmin = String(alias || '').trim().toLowerCase() === SUPER_ADMIN_ALIAS.toLowerCase();
    const emailIsAdmin = String(emailLower || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
    if (aliasIsAdmin && !emailIsAdmin) {
      throw new Error('El alias Tutor34 está reservado exclusivamente para la cuenta oficial de Super Administrador.');
    }
    if (emailIsAdmin && !aliasIsAdmin) {
      throw new Error('El correo tutor.cpfia34@infotec.mx solo puede utilizarse con el alias reservado Tutor34.');
    }
    return aliasIsAdmin && emailIsAdmin;
  }

  function previewClearAdminSession() {
    try {
      sessionStorage.removeItem(PREVIEW_ADMIN_SESSION_KEY);
      sessionStorage.removeItem(PREVIEW_ADMIN_UNLOCKED_KEY);
      sessionStorage.removeItem(PREVIEW_ADMIN_ALIAS_KEY);
    } catch {}
  }

  function previewEnsureAdminUserRow(nowStr) {
    const users = readPreviewJson(PREVIEW_USERS_KEY, []);
    const emailHash = previewHashEmail(SUPER_ADMIN_EMAIL);
    const existing = users.find((u) => String(u.alias || '').toLowerCase() === SUPER_ADMIN_ALIAS.toLowerCase());
    if (!existing) {
      users.push({ id: users.length + 1, alias: SUPER_ADMIN_ALIAS, emailHash, registered_at: nowStr });
      localStorage.setItem(PREVIEW_USERS_KEY, JSON.stringify(users));
    }
  }

  function previewVerifyWithRateLimit(checkFn) {
    const rl = readPreviewJson(PREVIEW_ADMIN_RL_KEY, { count: 0, locked_until: 0 });
    const now = Date.now();
    if (rl.locked_until && rl.locked_until > now) {
      const waitSec = Math.max(1, Math.ceil((rl.locked_until - now) / 1000));
      const min = Math.floor(waitSec / 60);
      const sec = waitSec % 60;
      throw new Error(`Demasiados intentos fallidos. Espera ${min} min ${String(sec).padStart(2, '0')} s antes de volver a intentar.`);
    }
    if (rl.locked_until && rl.locked_until <= now) {
      rl.count = 0;
      rl.locked_until = 0;
    }
    if (!checkFn()) {
      rl.count = (Number(rl.count) || 0) + 1;
      if (rl.count >= PREVIEW_ADMIN_MAX_ATTEMPTS) {
        rl.locked_until = now + PREVIEW_ADMIN_LOCKOUT_MS;
        localStorage.setItem(PREVIEW_ADMIN_RL_KEY, JSON.stringify(rl));
        throw new Error('Demasiados intentos fallidos. Acceso de Super Administrador bloqueado durante 5 minutos.');
      }
      localStorage.setItem(PREVIEW_ADMIN_RL_KEY, JSON.stringify(rl));
      const remaining = PREVIEW_ADMIN_MAX_ATTEMPTS - rl.count;
      throw new Error(`Contraseña de Super Administrador incorrecta. Restan ${remaining} intento(s).`);
    }
    localStorage.removeItem(PREVIEW_ADMIN_RL_KEY);
  }

  function verifyPreviewAdminPassword(candidate) {
    if (sessionStorage.getItem(PREVIEW_ADMIN_SESSION_KEY) !== '1' || sessionStorage.getItem(PREVIEW_ADMIN_ALIAS_KEY) !== SUPER_ADMIN_ALIAS) {
      throw new Error('Acceso denegado: exclusivo para Super Administrador.');
    }
    const saved = localStorage.getItem(PREVIEW_ADMIN_AUTH_KEY) || '';
    if (!saved) {
      throw new Error('Aún no se ha configurado la contraseña de Super Administrador.');
    }
    previewVerifyWithRateLimit(() => previewHashEmail('nd_adm_' + String(candidate || '')) === saved);
    return true;
  }

  function previewApiPost(params) {
    const action = String(params.action || '').toLowerCase();
    const nowStr = nowCdmxLocal();

    if (action === 'register') {
      const alias = String(params.alias || '').trim();
      const emailLower = String(params.email || '').trim().toLowerCase();
      if (alias.length < 3 || alias.length > 32) {
        return Promise.reject(new Error('El alias debe tener entre 3 y 32 caracteres.'));
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailLower)) {
        return Promise.reject(new Error('Ingresa un correo electrónico válido.'));
      }
      let isAdminPair = false;
      try {
        isAdminPair = previewCheckAdminReservation(alias, emailLower);
      } catch (err) {
        return Promise.reject(err);
      }
      if (isAdminPair) {
        previewClearAdminSession();
        const configured = Boolean(localStorage.getItem(PREVIEW_ADMIN_AUTH_KEY));
        return Promise.resolve({
          ok: false,
          admin_flow: configured ? 'require_password' : 'setup_password',
          alias: SUPER_ADMIN_ALIAS,
          server_time: nowStr,
        });
      }

      const users = readPreviewJson(PREVIEW_USERS_KEY, []);
      const emailHash = previewHashEmail(emailLower);
      if (users.some((u) => String(u.alias || '').toLowerCase() === alias.toLowerCase())) {
        return Promise.reject(new Error('Ese alias ya está registrado en modo preview. Elige otro o inicia sesión.'));
      }
      if (users.some((u) => u.emailHash === emailHash)) {
        return Promise.reject(new Error('Ese correo ya está registrado en modo preview. Inicia sesión con tu cuenta.'));
      }
      const nextUser = { id: users.length + 1, alias, emailHash, registered_at: nowStr };
      users.push(nextUser);
      localStorage.setItem(PREVIEW_USERS_KEY, JSON.stringify(users));
      previewClearAdminSession();
      return Promise.resolve({
        ok: true,
        user: { alias: nextUser.alias },
        is_super_admin: false,
        server_time: nowStr,
      });
    }

    if (action === 'login') {
      const alias = String(params.alias || '').trim();
      const emailLower = String(params.email || '').trim().toLowerCase();
      let isAdminPair = false;
      try {
        isAdminPair = previewCheckAdminReservation(alias, emailLower);
      } catch (err) {
        return Promise.reject(err);
      }
      if (isAdminPair) {
        previewClearAdminSession();
        const configured = Boolean(localStorage.getItem(PREVIEW_ADMIN_AUTH_KEY));
        return Promise.resolve({
          ok: false,
          admin_flow: configured ? 'require_password' : 'setup_password',
          alias: SUPER_ADMIN_ALIAS,
          server_time: nowStr,
        });
      }

      const users = readPreviewJson(PREVIEW_USERS_KEY, []);
      const emailHash = previewHashEmail(emailLower);
      const found = users.find(
        (u) => String(u.alias || '').toLowerCase() === alias.toLowerCase() && u.emailHash === emailHash
      );
      if (!found) {
        return Promise.reject(new Error('Alias o correo no coinciden en modo preview.'));
      }
      previewClearAdminSession();
      return Promise.resolve({
        ok: true,
        user: { alias: found.alias },
        is_super_admin: false,
        server_time: nowStr,
      });
    }

    if (action === 'admin_setup_login') {
      const alias = String(params.alias || '').trim();
      const emailLower = String(params.email || '').trim().toLowerCase();
      try {
        if (!previewCheckAdminReservation(alias, emailLower)) {
          return Promise.reject(new Error('Acceso exclusivo para la cuenta de Super Administrador (Tutor34).'));
        }
      } catch (err) {
        return Promise.reject(err);
      }
      if (localStorage.getItem(PREVIEW_ADMIN_AUTH_KEY)) {
        return Promise.reject(new Error('La contraseña de Super Administrador ya fue configurada. Inicia sesión con tu contraseña.'));
      }
      const pw = String(params.password || '');
      const cfm = String(params.confirm_password || '');
      if (pw.length < 8) return Promise.reject(new Error('La contraseña debe tener al menos 8 caracteres.'));
      if (pw !== cfm) return Promise.reject(new Error('Las contraseñas no coinciden.'));

      localStorage.setItem(PREVIEW_ADMIN_AUTH_KEY, previewHashEmail('nd_adm_' + pw));
      localStorage.removeItem(PREVIEW_ADMIN_RL_KEY);
      previewEnsureAdminUserRow(nowStr);
      try {
        sessionStorage.setItem(PREVIEW_ADMIN_SESSION_KEY, '1');
        sessionStorage.setItem(PREVIEW_ADMIN_UNLOCKED_KEY, '1');
        sessionStorage.setItem(PREVIEW_ADMIN_ALIAS_KEY, SUPER_ADMIN_ALIAS);
      } catch {}
      return Promise.resolve({
        ok: true,
        alias: SUPER_ADMIN_ALIAS,
        is_super_admin: true,
        user: { alias: SUPER_ADMIN_ALIAS },
        configured: true,
        unlocked: true,
        preview: true,
        server_time: nowStr,
      });
    }

    if (action === 'admin_verify_login') {
      const alias = String(params.alias || '').trim();
      const emailLower = String(params.email || '').trim().toLowerCase();
      try {
        if (!previewCheckAdminReservation(alias, emailLower)) {
          return Promise.reject(new Error('Acceso exclusivo para la cuenta de Super Administrador (Tutor34).'));
        }
      } catch (err) {
        return Promise.reject(err);
      }
      const saved = localStorage.getItem(PREVIEW_ADMIN_AUTH_KEY) || '';
      if (!saved) {
        return Promise.reject(new Error('Aún no se ha configurado la contraseña de Super Administrador.'));
      }
      const pw = String(params.password || '');
      try {
        previewVerifyWithRateLimit(() => previewHashEmail('nd_adm_' + pw) === saved);
      } catch (err) {
        return Promise.reject(err);
      }
      previewEnsureAdminUserRow(nowStr);
      try {
        sessionStorage.setItem(PREVIEW_ADMIN_SESSION_KEY, '1');
        sessionStorage.setItem(PREVIEW_ADMIN_UNLOCKED_KEY, '1');
        sessionStorage.setItem(PREVIEW_ADMIN_ALIAS_KEY, SUPER_ADMIN_ALIAS);
      } catch {}
      return Promise.resolve({
        ok: true,
        alias: SUPER_ADMIN_ALIAS,
        is_super_admin: true,
        user: { alias: SUPER_ADMIN_ALIAS },
        configured: true,
        unlocked: true,
        preview: true,
        server_time: nowStr,
      });
    }

    if (action === 'logout') {
      previewClearAdminSession();
      return Promise.resolve({ ok: true, server_time: nowStr });
    }

    if (action === 'admin_setup') {
      if (sessionStorage.getItem(PREVIEW_ADMIN_SESSION_KEY) !== '1' || sessionStorage.getItem(PREVIEW_ADMIN_ALIAS_KEY) !== SUPER_ADMIN_ALIAS) {
        return Promise.reject(new Error('Acceso denegado: exclusivo para Super Administrador.'));
      }
      const pw = String(params.password || '');
      const cfm = String(params.confirm_password || '');
      if (pw.length < 8) return Promise.reject(new Error('La contraseña debe tener al menos 8 caracteres.'));
      if (pw !== cfm) return Promise.reject(new Error('Las contraseñas no coinciden.'));
      localStorage.setItem(PREVIEW_ADMIN_AUTH_KEY, previewHashEmail('nd_adm_' + pw));
      localStorage.removeItem(PREVIEW_ADMIN_RL_KEY);
      sessionStorage.setItem(PREVIEW_ADMIN_UNLOCKED_KEY, '1');
      return Promise.resolve({ ok: true, configured: true, unlocked: true, preview: true, server_time: nowStr });
    }

    if (action === 'admin_unlock') {
      if (sessionStorage.getItem(PREVIEW_ADMIN_SESSION_KEY) !== '1' || sessionStorage.getItem(PREVIEW_ADMIN_ALIAS_KEY) !== SUPER_ADMIN_ALIAS) {
        return Promise.reject(new Error('Acceso denegado: exclusivo para Super Administrador.'));
      }
      const saved = localStorage.getItem(PREVIEW_ADMIN_AUTH_KEY) || '';
      if (!saved) return Promise.reject(new Error('Aún no se ha configurado la contraseña de Super Administrador.'));
      try {
        previewVerifyWithRateLimit(() => previewHashEmail('nd_adm_' + String(params.password || '')) === saved);
      } catch (err) {
        return Promise.reject(err);
      }
      sessionStorage.setItem(PREVIEW_ADMIN_UNLOCKED_KEY, '1');
      return Promise.resolve({ ok: true, configured: true, unlocked: true, preview: true, server_time: nowStr });
    }

    if (action === 'admin_lock') {
      sessionStorage.removeItem(PREVIEW_ADMIN_UNLOCKED_KEY);
      return Promise.resolve({ ok: true, unlocked: false, preview: true, server_time: nowStr });
    }

    if (action === 'heartbeat') {
      return Promise.resolve({ ok: true, active_now: 1, server_time: nowStr });
    }

    if (action === 'reset_maraton_pin') {
      const alias = String(params.alias || SUPER_ADMIN_ALIAS).trim();
      const emailLower = String(params.email || SUPER_ADMIN_EMAIL).trim().toLowerCase();
      try {
        if (!previewCheckAdminReservation(alias, emailLower)) {
          return Promise.reject(new Error('Solo la cuenta Super Administrador autorizada (Tutor34) puede restablecer el PIN del Maratón.'));
        }
      } catch (err) {
        return Promise.reject(err);
      }
      const adminPw = String(params.admin_password || '');
      if (!adminPw) {
        return Promise.reject(new Error('Ingresa la contraseña de Super Administrador (Tutor34).'));
      }
      const newPin = String(params.new_pin || '').trim();
      const confirmPin = String(params.confirm_pin || '').trim();
      if (newPin.length < 4 || newPin.length > 64) {
        return Promise.reject(new Error('El nuevo PIN del Maratón debe tener entre 4 y 64 caracteres.'));
      }
      if (newPin !== confirmPin) {
        return Promise.reject(new Error('La confirmación del nuevo PIN no coincide.'));
      }
      const savedAdmin = localStorage.getItem(PREVIEW_ADMIN_AUTH_KEY) || '';
      if (!savedAdmin) {
        return Promise.reject(
          new Error('Aún no se ha configurado la contraseña de Super Administrador (Tutor34) en vista previa. Configúrala primero desde Inicio o Seguimiento.')
        );
      }
      try {
        previewVerifyWithRateLimit(() => previewHashEmail('nd_adm_' + adminPw) === savedAdmin);
      } catch (err) {
        return Promise.reject(err);
      }
      const pinObj = {
        hash: previewHashEmail('nd_mpin_' + newPin),
        updated_at: nowStr,
        updated_by: SUPER_ADMIN_ALIAS,
      };
      localStorage.setItem(PREVIEW_MARATON_PIN_KEY, JSON.stringify(pinObj));
      return Promise.resolve({
        ok: true,
        preview: true,
        message: 'PIN actualizado correctamente',
        updated_at: nowStr,
        server_time: nowStr,
      });
    }

    if (action === 'maraton_tutor_claim') {
      const candPin = String(params.tutor_key || '').trim();
      if (candPin.length < 4 || candPin.length > 64) {
        return Promise.reject(new Error('El PIN de Tutor debe tener entre 4 y 64 caracteres.'));
      }
      const savedPin = readPreviewJson(PREVIEW_MARATON_PIN_KEY, null);
      if (savedPin && savedPin.hash) {
        if (previewHashEmail('nd_mpin_' + candPin) === savedPin.hash) {
          return Promise.resolve({ ok: true, preview: true, configured: true, verified: true, server_time: nowStr });
        }
        return Promise.reject(new Error('Ya existe una clave de Tutor configurada. Ingresa la clave vigente.'));
      }
      localStorage.setItem(
        PREVIEW_MARATON_PIN_KEY,
        JSON.stringify({ hash: previewHashEmail('nd_mpin_' + candPin), updated_at: nowStr, updated_by: 'tutor' })
      );
      return Promise.resolve({ ok: true, preview: true, configured: true, claimed: true, server_time: nowStr });
    }

    if (action === 'maraton_tutor') {
      const prevRoom = readPreviewJson(PREVIEW_MARATON_ROOM_KEY, {});
      const nextRoom = Object.assign({}, prevRoom, {
        room_code: String(params.room_code || prevRoom.room_code || ''),
        room_status: String(params.room_status || prevRoom.room_status || 'waiting'),
        motive: String(params.motive || prevRoom.motive || 'bootcamp'),
        q_index: Number(params.q_index ?? prevRoom.q_index ?? 0),
        question_id: String(params.question_id ?? prevRoom.question_id ?? ''),
        phase: String(params.phase || prevRoom.phase || 'READING'),
        answer_duration_sec: Math.max(5, Math.min(120, Number(params.answer_duration_sec ?? prevRoom.answer_duration_sec ?? 25))),
        answer_started_at: params.answer_started_at !== undefined ? params.answer_started_at : (prevRoom.answer_started_at ?? null),
        active_count: Number(params.active_count ?? prevRoom.active_count ?? 0),
        updated_at: nowStr,
      });
      localStorage.setItem(PREVIEW_MARATON_ROOM_KEY, JSON.stringify(nextRoom));
      return Promise.resolve({ ok: true, preview: true, room: nextRoom, server_time: nowStr });
    }

    // Save score in preview mode
    const alias = String(params.alias || '').trim();
    const activity = String(params.activity || '').trim();
    const points = Math.max(0, Math.min(100, Math.round(Number(params.points) || 0)));
    const attempts = Math.max(1, Math.round(Number(params.attempts) || 1));
    const duration_sec = Math.max(0, Math.round(Number(params.duration_sec) || 0));
    const subs = readPreviewJson(PREVIEW_SCORES_KEY, []);
    const row = { alias, activity, points, attempts, recorded_at: nowStr, duration_sec };
    subs.push(row);
    localStorage.setItem(PREVIEW_SCORES_KEY, JSON.stringify(subs));
    return Promise.resolve({ ok: true, ...row, server_time: nowStr });
  }

  function previewFetchBoard() {
    const users = readPreviewJson(PREVIEW_USERS_KEY, []);
    const subs = readPreviewJson(PREVIEW_SCORES_KEY, []);
    const nowStr = nowCdmxLocal();
    const today = nowStr.slice(0, 10);
    let todayCount = 0;

    const bestByUserAct = {};
    for (const sub of subs) {
      if (String(sub.recorded_at || '').startsWith(today)) todayCount++;
      const uKey = String(sub.alias || '').toLowerCase();
      const aKey = String(sub.activity || '');
      if (!bestByUserAct[uKey]) bestByUserAct[uKey] = {};
      const cur = bestByUserAct[uKey][aKey];
      const better =
        !cur ||
        sub.points > cur.points ||
        (sub.points === cur.points && sub.attempts < cur.attempts) ||
        (sub.points === cur.points && sub.attempts === cur.attempts && sub.duration_sec < cur.duration_sec);
      if (better) bestByUserAct[uKey][aKey] = sub;
    }

    const scores = {};
    for (const acts of Object.values(bestByUserAct)) {
      for (const [actId, entry] of Object.entries(acts)) {
        if (!scores[actId]) scores[actId] = [];
        scores[actId].push(entry);
      }
    }
    for (const list of Object.values(scores)) {
      list.sort((a, b) => b.points - a.points || a.attempts - b.attempts || a.duration_sec - b.duration_sec);
    }

    const canonical = {};
    for (const u of users) {
      if (u.alias) canonical[String(u.alias).toLowerCase()] = u.alias;
    }
    const curUser = getUser();
    if (curUser && curUser.alias) {
      canonical[curUser.alias.toLowerCase()] = curUser.alias;
    }
    for (const [uKey, acts] of Object.entries(bestByUserAct)) {
      if (!canonical[uKey]) {
        const first = Object.values(acts)[0];
        if (first) canonical[uKey] = first.alias;
      }
    }

    const persons = Object.entries(canonical).map(([uKey, alias]) => {
      const acts = Object.values(bestByUserAct[uKey] || {});
      let total_points = 0;
      let total_attempts = 0;
      let total_duration = 0;
      let last_at = '';
      for (const e of acts) {
        total_points += e.points;
        total_attempts += e.attempts;
        total_duration += e.duration_sec;
        if (e.recorded_at > last_at) last_at = e.recorded_at;
      }
      const completed = acts.length;
      return {
        alias,
        total_points,
        completed,
        avg_points: completed > 0 ? Math.round((total_points / completed) * 10) / 10 : 0,
        total_attempts,
        total_duration,
        last_at,
      };
    });
    persons.sort((a, b) => b.total_points - a.total_points || b.completed - a.completed || a.alias.localeCompare(b.alias));

    return {
      ok: true,
      preview: true,
      persons,
      scores,
      recent: subs.slice(-40).reverse(),
      active: curUser ? [{ alias: curUser.alias, activity: 'preview', title: 'Modo Preview Local', step: 'Navegador', seconds_ago: 0, updated_at: nowStr }] : [],
      stats: {
        users: Object.keys(canonical).length,
        submissions: subs.length,
        today: todayCount,
        active_now: curUser ? 1 : 0,
      },
      server_time: nowStr,
    };
  }

  async function parseJsonResponseSafe(res) {
    const text = await res.text();
    try {
      return { parsed: JSON.parse(text), isJson: true };
    } catch {
      return { parsed: null, isJson: false };
    }
  }

  async function getSecurityContext(forceRefresh) {
    if (!forceRefresh && securityState.probed) {
      if (securityState.previewMode) return securityState;
      if (securityState.pubkey && securityState.token) return securityState;
    }
    if (!forceRefresh && securityState.inFlight) {
      return securityState.inFlight;
    }

    securityState.inFlight = (async () => {
      try {
        const res = await fetch(`${API_URL}?action=pubkey&_=${Date.now()}`, {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
        });
        const { parsed, isJson } = await parseJsonResponseSafe(res);
        if (
          res.ok &&
          isJson &&
          parsed &&
          parsed.ok === true &&
          typeof parsed.pubkey === 'string' &&
          parsed.pubkey.includes('BEGIN PUBLIC KEY') &&
          typeof parsed.token === 'string' &&
          parsed.token.length >= 16
        ) {
          securityState.pubkey = parsed.pubkey;
          securityState.token = parsed.token;
          securityState.previewMode = false;
          securityState.probed = true;
          return securityState;
        }
        return enablePreviewMode();
      } catch {
        return enablePreviewMode();
      } finally {
        securityState.inFlight = null;
      }
    })();

    return securityState.inFlight;
  }

  async function encryptPayloadChunks(payloadObj, pubkeyPem) {
    const JSEncryptCtor = await ensureJSEncrypt();
    const rsa = new JSEncryptCtor({ default_key_size: 2048 });
    rsa.setPublicKey(pubkeyPem);

    const b64Payload = utf8ToBase64(JSON.stringify(payloadObj));
    const chunks = [];
    for (let i = 0; i < b64Payload.length; i += RSA_CHUNK_SIZE) {
      const part = b64Payload.slice(i, i + RSA_CHUNK_SIZE);
      const encrypted = rsa.encrypt(part);
      if (!encrypted) {
        throw new Error('No se pudo cifrar el paquete de seguridad.');
      }
      chunks.push(encrypted);
    }
    return chunks;
  }

  async function apiPost(params) {
    const initialCtx = await getSecurityContext(false);
    if (initialCtx.previewMode) {
      return previewApiPost(params);
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      const ctx = attempt === 0 ? initialCtx : await getSecurityContext(true);
      if (ctx.previewMode) {
        return previewApiPost(params);
      }

      const envelopePayload = Object.assign({}, params, {
        token: ctx.token,
        req_id: generateReqId(),
      });

      const encChunks = await encryptPayloadChunks(envelopePayload, ctx.pubkey);

      let res;
      try {
        res = await fetch(API_URL, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enc: encChunks }),
        });
      } catch {
        if (attempt === 0) {
          enablePreviewMode();
          return previewApiPost(params);
        }
        throw new Error('Error de red al enviar la solicitud.');
      }

      const { parsed, isJson } = await parseJsonResponseSafe(res);
      if (!isJson || !parsed) {
        enablePreviewMode();
        return previewApiPost(params);
      }

      if (res.status === 403 && attempt === 0 && parsed.code !== 'FORBIDDEN' && parsed.code !== 'RESERVED_ACCOUNT_MISMATCH') {
        // Refresca token y llave pública una vez automáticamente y reintenta con nuevo req_id
        securityState.token = null;
        securityState.pubkey = null;
        continue;
      }

      if (res.ok && parsed.ok === false && parsed.admin_flow) {
        return parsed;
      }

      if (!res.ok || !parsed.ok) {
        throw new Error(parsed.error || 'Error de comunicación con el servidor.');
      }

      if (params && (params.action === 'admin_setup_login' || params.action === 'admin_verify_login' || params.action === 'logout')) {
        securityState.token = null;
      }
      return parsed;
    }

    throw new Error('No se pudo validar la sesión de seguridad. Recarga la página.');
  }

  async function register(alias, email) {
    const data = await apiPost({ action: 'register', alias, email });
    if (data && data.ok === true && data.user) {
      setUser(data.user);
    }
    return data;
  }

  async function login(alias, email) {
    const data = await apiPost({ action: 'login', alias, email });
    if (data && data.ok === true && data.user) {
      setUser(data.user);
    }
    return data;
  }

  async function adminSetupLogin(alias, email, password, confirmPassword) {
    const data = await apiPost({
      action: 'admin_setup_login',
      alias,
      email,
      password,
      confirm_password: confirmPassword,
    });
    if (data && data.ok === true && data.user) {
      setUser(data.user);
    }
    return data;
  }

  async function adminVerifyLogin(alias, email, password) {
    const data = await apiPost({
      action: 'admin_verify_login',
      alias,
      email,
      password,
    });
    if (data && data.ok === true && data.user) {
      setUser(data.user);
    }
    return data;
  }

  async function checkAdminSession(scope, aliasOverride) {
    const curUser = getUser();
    const requestedAlias = aliasOverride !== undefined ? String(aliasOverride || '').trim() : (curUser ? curUser.alias : '');
    const ctx = await getSecurityContext(false);
    if (ctx.previewMode) {
      let isAdmin = false;
      let configured = false;
      let unlocked = false;
      try {
        isAdmin =
          sessionStorage.getItem(PREVIEW_ADMIN_SESSION_KEY) === '1' &&
          sessionStorage.getItem(PREVIEW_ADMIN_ALIAS_KEY) === SUPER_ADMIN_ALIAS;
        configured = Boolean(localStorage.getItem(PREVIEW_ADMIN_AUTH_KEY));
        unlocked = isAdmin && sessionStorage.getItem(PREVIEW_ADMIN_UNLOCKED_KEY) === '1';
      } catch {}

      if (scope === 'seguimiento' && (!isAdmin || !unlocked)) {
        return { ok: false, forbidden: true, code: 'FORBIDDEN', is_super_admin: false, configured, unlocked: false, preview: true };
      }
      if (requestedAlias && requestedAlias.toLowerCase() === SUPER_ADMIN_ALIAS.toLowerCase() && !isAdmin) {
        return { ok: false, forbidden: true, code: 'FORBIDDEN', is_super_admin: false, configured, unlocked: false, preview: true };
      }
      return {
        ok: true,
        forbidden: false,
        alias: isAdmin ? SUPER_ADMIN_ALIAS : requestedAlias,
        is_super_admin: isAdmin,
        configured,
        unlocked,
        preview: true,
      };
    }

    try {
      const qs = new URLSearchParams({ action: 'session_status', _: String(Date.now()) });
      if (scope) qs.set('scope', String(scope));
      if (requestedAlias) qs.set('alias', requestedAlias);

      const res = await fetch(`${API_URL}?${qs.toString()}`, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const { parsed, isJson } = await parseJsonResponseSafe(res);
      if (res.status === 403) {
        return {
          ok: false,
          forbidden: true,
          code: (parsed && parsed.code) || 'FORBIDDEN',
          is_super_admin: false,
          configured: false,
          unlocked: false,
          error: (parsed && parsed.error) || 'Sesión no autorizada.',
        };
      }
      if (!res.ok || !isJson || !parsed) {
        return { ok: false, forbidden: false, is_super_admin: false, configured: false, unlocked: false };
      }
      return Object.assign({ forbidden: false }, parsed);
    } catch {
      return { ok: false, forbidden: false, is_super_admin: false, configured: false, unlocked: false };
    }
  }

  function heartbeat(activity, title, step) {
    const user = getUser();
    if (!user || !activity) return Promise.resolve(null);
    return apiPost({
      action: 'heartbeat',
      alias: user.alias,
      activity,
      title: title || activity,
      step: step || '',
    }).catch(() => null);
  }

  // Strict double-submit prevention per activity session
  const submitState = {
    inFlight: false,
    submittedKey: null,
    lastResponse: null,
  };

  function resetSubmitLock() {
    submitState.inFlight = false;
    submitState.submittedKey = null;
    submitState.lastResponse = null;
  }

  async function saveScore(activity, points, attempts, durationSec, sessionToken) {
    const user = getUser();
    if (!user) throw new Error('Sesión no iniciada.');
    const token = sessionToken || `${activity}_${attempts}_${durationSec}`;
    if (submitState.submittedKey === token && submitState.lastResponse) {
      return submitState.lastResponse;
    }
    if (submitState.inFlight) {
      throw new Error('Envío en progreso, espera un momento...');
    }
    submitState.inFlight = true;
    try {
      const normalizedPoints = Math.max(0, Math.min(100, Math.round(Number(points) || 0)));
      const normalizedAttempts = Math.max(1, Math.round(Number(attempts) || 1));
      const normalizedDuration = Math.max(0, Math.round(Number(durationSec) || 0));

      const data = await apiPost({
        alias: user.alias,
        activity,
        points: normalizedPoints,
        attempts: normalizedAttempts,
        duration_sec: normalizedDuration,
      });

      submitState.submittedKey = token;
      submitState.lastResponse = data;
      setLocalScore(activity, data);
      return data;
    } finally {
      submitState.inFlight = false;
    }
  }

  async function fetchBoard() {
    if (securityState.previewMode) {
      return previewFetchBoard();
    }
    try {
      const res = await fetch(`${API_URL}?action=list&_=${Date.now()}`, {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const { parsed, isJson } = await parseJsonResponseSafe(res);
      if (!isJson || !parsed) {
        enablePreviewMode();
        return previewFetchBoard();
      }
      if (!res.ok || !parsed.ok) {
        throw new Error(parsed.error || 'No se pudo consultar el tablero.');
      }
      return parsed;
    } catch (err) {
      if (err && err.name === 'TypeError') {
        enablePreviewMode();
        return previewFetchBoard();
      }
      throw err;
    }
  }

  async function maratonTutorStatus() {
    const previewStatus = () => {
      const savedPin = readPreviewJson(PREVIEW_MARATON_PIN_KEY, null);
      return {
        ok: true,
        preview: true,
        configured: Boolean(savedPin && savedPin.hash),
        via_env: false,
        updated_at: (savedPin && savedPin.updated_at) || '',
      };
    };
    if (securityState.previewMode) {
      return previewStatus();
    }
    try {
      const res = await fetch(`${API_URL}?action=maraton_tutor_status&_=${Date.now()}`, {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const { parsed, isJson } = await parseJsonResponseSafe(res);
      if (!isJson || !parsed) {
        enablePreviewMode();
        return previewStatus();
      }
      return parsed;
    } catch {
      enablePreviewMode();
      return previewStatus();
    }
  }

  async function maratonTutorClaim(tutorKey) {
    return apiPost({
      action: 'maraton_tutor_claim',
      tutor_key: String(tutorKey || ''),
    });
  }

  async function maratonResetPin(opts) {
    const o = opts || {};
    return apiPost({
      action: 'reset_maraton_pin',
      alias: String(o.alias || SUPER_ADMIN_ALIAS),
      email: String(o.email || SUPER_ADMIN_EMAIL),
      admin_password: String(o.adminPassword ?? o.admin_password ?? ''),
      new_pin: String(o.newPin ?? o.new_pin ?? ''),
      confirm_pin: String(o.confirmPin ?? o.confirm_pin ?? ''),
    });
  }

  async function maratonTutorUpdate(tutorKey, payload) {
    return apiPost(
      Object.assign({}, payload || {}, {
        action: 'maraton_tutor',
        tutor_key: String(tutorKey || ''),
      })
    );
  }

  async function maratonPoll() {
    if (securityState.previewMode) {
      const room = readPreviewJson(PREVIEW_MARATON_ROOM_KEY, null);
      return { ok: true, preview: true, room, server_now: Date.now() / 1000, server_time: nowCdmxLocal() };
    }
    try {
      const res = await fetch(`${API_URL}?action=maraton_poll&_=${Date.now()}`, {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const { parsed, isJson } = await parseJsonResponseSafe(res);
      if (!isJson || !parsed) {
        enablePreviewMode();
        const room = readPreviewJson(PREVIEW_MARATON_ROOM_KEY, null);
        return { ok: true, preview: true, room, server_now: Date.now() / 1000, server_time: nowCdmxLocal() };
      }
      return parsed;
    } catch {
      const room = readPreviewJson(PREVIEW_MARATON_ROOM_KEY, null);
      return { ok: true, preview: true, room, server_now: Date.now() / 1000, server_time: nowCdmxLocal() };
    }
  }

  // Web Audio API Synthesizer (no external MP3 files)
  const SFX = (function () {
    let ctx = null;
    let enabled = localStorage.getItem(SFX_KEY) !== 'off';

    function ensureCtx() {
      if (!enabled) return null;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!ctx) ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }

    function tone(freq, dur, type, vol, delay) {
      const c = ensureCtx();
      if (!c) return;
      const start = c.currentTime + (delay || 0);
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(vol || 0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(start);
      osc.stop(start + dur + 0.01);
    }

    return {
      isEnabled() {
        return enabled;
      },
      toggle() {
        enabled = !enabled;
        localStorage.setItem(SFX_KEY, enabled ? 'on' : 'off');
        if (enabled) this.click();
        return enabled;
      },
      click() {
        tone(540, 0.055, 'triangle', 0.06, 0);
      },
      flip() {
        tone(380, 0.06, 'sine', 0.05, 0);
        tone(580, 0.07, 'sine', 0.05, 0.04);
      },
      correct(combo) {
        const boost = Math.min(Number(combo) || 1, 6) * 38;
        tone(520 + boost, 0.09, 'triangle', 0.08, 0);
        tone(740 + boost, 0.14, 'triangle', 0.08, 0.06);
      },
      wrong() {
        tone(220, 0.14, 'sawtooth', 0.06, 0);
        tone(175, 0.18, 'sawtooth', 0.06, 0.09);
      },
      powerup() {
        tone(523.25, 0.08, 'sine', 0.08, 0);
        tone(659.25, 0.08, 'sine', 0.08, 0.07);
        tone(783.99, 0.09, 'sine', 0.08, 0.14);
        tone(1046.5, 0.16, 'triangle', 0.09, 0.21);
      },
      tick() {
        tone(880, 0.035, 'square', 0.03, 0);
      },
      timeout() {
        tone(330, 0.18, 'sawtooth', 0.08, 0);
        tone(262, 0.22, 'sawtooth', 0.08, 0.16);
        tone(196, 0.34, 'sawtooth', 0.08, 0.34);
      },
      victory() {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, idx) => tone(n, 0.18, 'triangle', 0.09, idx * 0.09));
      },
      notify() {
        tone(660, 0.09, 'sine', 0.06, 0);
        tone(880, 0.14, 'sine', 0.07, 0.08);
      },
    };
  })();

  // DualTimer: countdown display + exact elapsed duration_sec (paused until first interaction)
  class DualTimer {
    constructor(totalSec, options) {
      this.totalSec = Math.max(5, Number(totalSec) || 180);
      this.remaining = this.totalSec;
      this.elapsed = 0;
      this.options = options || {};
      this.intervalId = null;
      this.running = false;
      this.startedAt = 0;
      this.render();
    }

    hasStarted() {
      return this.startedAt > 0;
    }

    start() {
      if (this.running) return;
      this.running = true;
      if (!this.startedAt) {
        this.startedAt = Date.now() - this.elapsed * 1000;
      } else {
        this.startedAt = Date.now() - this.elapsed * 1000;
      }
      this.render();
      this.intervalId = global.setInterval(() => {
        if (!this.running) return;
        this.elapsed = Math.floor((Date.now() - this.startedAt) / 1000);
        this.remaining = Math.max(0, this.totalSec - this.elapsed);
        this.render();

        if (this.remaining > 0 && this.remaining <= 10) {
          SFX.tick();
        }
        if (this.remaining === 0) {
          this.stop();
          SFX.timeout();
          if (typeof this.options.onTimeout === 'function') {
            this.options.onTimeout(this.getElapsedSec());
          }
        }
      }, 1000);
    }

    stop() {
      if (this.running && this.startedAt) {
        this.elapsed = Math.max(this.elapsed, Math.floor((Date.now() - this.startedAt) / 1000));
      }
      this.running = false;
      if (this.intervalId) {
        clearInterval(this.intervalId);
        this.intervalId = null;
      }
      this.render();
    }

    getElapsedSec() {
      if (!this.startedAt) {
        return 0;
      }
      if (this.running) {
        return Math.max(1, Math.floor((Date.now() - this.startedAt) / 1000));
      }
      return Math.max(1, this.elapsed);
    }

    render() {
      const el = this.options.textEl;
      const box = this.options.boxEl;
      const labelEl = this.options.labelEl;
      const waitingForInteraction = !this.startedAt && !this.running && this.elapsed === 0;

      if (labelEl) {
        labelEl.textContent = waitingForInteraction
          ? (this.options.pausedLabel || 'Tiempo · ⏸️ Inicia al interactuar')
          : (this.options.activeLabel || 'Tiempo');
      }
      if (el) {
        el.textContent = formatDuration(this.remaining);
      }
      if (box) {
        box.classList.remove('timer-warn', 'timer-danger', 'timer-paused');
        if (waitingForInteraction) {
          box.classList.add('timer-paused');
        } else if (this.remaining <= 20) {
          box.classList.add('timer-danger');
        } else if (this.remaining <= 60) {
          box.classList.add('timer-warn');
        }
      }
    }
  }

  function confetti() {
    if (global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = document.createElement('canvas');
    canvas.style.position = 'fixed';
    canvas.style.inset = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '9999';
    canvas.width = global.innerWidth;
    canvas.height = global.innerHeight;
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    const colors = getTheme() === 'guinda'
      ? ['#C9A227', '#691C32', '#9F2241', '#F6F2EA', '#F59E0B']
      : ['#C9A227', '#16513F', '#4ADE80', '#F6F2EA', '#F59E0B'];
    const particles = Array.from({ length: 110 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * 140,
      vx: (Math.random() - 0.5) * 5,
      vy: 2.5 + Math.random() * 4.5,
      size: 6 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.2,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    let frame = 0;
    function tick() {
      frame++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.08;
        p.rot += p.vrot;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      }
      if (frame < 160) {
        requestAnimationFrame(tick);
      } else {
        canvas.remove();
      }
    }
    requestAnimationFrame(tick);
  }

  function boot(activityId) {
    const user = requireUser();
    if (!user) return;
    const catalog = global.ND_ACTIVITIES || {};
    const spec = catalog[activityId];
    if (!spec) {
      const mount = document.getElementById('engine-root');
      if (mount) {
        mount.innerHTML = `<div class="card engine-card"><div class="alert alert-error">Actividad no encontrada: ${esc(activityId)}</div><a href="/actividades.html" class="btn btn-primary">← Actividades</a></div>`;
      }
      return;
    }
    resetSubmitLock();
    if (global.ND_ENGINES && typeof global.ND_ENGINES.mount === 'function') {
      global.ND_ENGINES.mount(spec, user);
    }
  }

  function renderSoundToggle(target) {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) return null;
    const sync = () => {
      el.textContent = SFX.isEnabled() ? '🔊 Audio: On' : '🔇 Audio: Off';
      el.setAttribute('aria-pressed', SFX.isEnabled() ? 'true' : 'false');
    };
    sync();
    el.addEventListener('click', () => {
      SFX.toggle();
      sync();
      document.querySelectorAll('[data-nd-sound-toggle]').forEach((btn) => {
        btn.textContent = SFX.isEnabled() ? '🔊 Audio: On' : '🔇 Audio: Off';
        btn.setAttribute('aria-pressed', SFX.isEnabled() ? 'true' : 'false');
      });
    });
    el.setAttribute('data-nd-sound-toggle', '1');
    return el;
  }

  function imgFallback(imgEl, emoji) {
    if (!imgEl || imgEl.dataset.fallbackApplied) return;
    imgEl.dataset.fallbackApplied = '1';
    const box = document.createElement('div');
    box.className = 'mod-thumb-fallback';
    box.setAttribute('aria-hidden', 'true');
    box.textContent = emoji || '🛡️';
    if (imgEl.parentNode) {
      imgEl.parentNode.replaceChild(box, imgEl);
    }
  }

  function renderThemeSelector(target) {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) return null;
    el.className = 'theme-switcher';
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', 'Selector de tema institucional');
    el.innerHTML = `
      <button type="button" class="theme-opt" data-nd-theme-val="verde" title="Tema Verde institucional">
        <span class="theme-swatch theme-swatch-verde" aria-hidden="true"></span>
        <span>Verde</span>
      </button>
      <button type="button" class="theme-opt" data-nd-theme-val="guinda" title="Tema Guinda institucional">
        <span class="theme-swatch theme-swatch-guinda" aria-hidden="true"></span>
        <span>Guinda</span>
      </button>
    `;
    el.querySelectorAll('[data-nd-theme-val]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-nd-theme-val');
        if (getTheme() !== next) {
          SFX.click();
          setTheme(next);
        }
      });
    });
    applyThemeToDom(getTheme());
    return el;
  }

  // Scrub any legacy plaintext email from localStorage immediately on script load
  getUser();

  global.shuffleFisherYates = shuffleFisherYates;
  global.ND = {
    STORAGE_KEY: USER_KEY,
    THEME_KEY,
    esc,
    formatDuration,
    shuffleFisherYates,
    getUser,
    setUser,
    requireUser,
    logout,
    register,
    login,
    adminSetupLogin,
    adminVerifyLogin,
    checkAdminSession,
    apiPost,
    getSecurityContext,
    generateReqId,
    heartbeat,
    getLocalScores,
    setLocalScore,
    saveScore,
    resetSubmitLock,
    fetchBoard,
    maratonTutorStatus,
    maratonTutorClaim,
    maratonResetPin,
    maratonTutorUpdate,
    maratonPoll,
    isPreviewMode: () => securityState.previewMode,
    verifyPreviewAdminPassword,
    renderSoundToggle,
    getTheme,
    setTheme,
    toggleTheme,
    renderThemeSelector,
    imgFallback,
    SFX,
    DualTimer,
    confetti,
    boot,
  };
})(window);
