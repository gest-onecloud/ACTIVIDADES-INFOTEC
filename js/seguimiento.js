(function (global) {
  'use strict';

  const ND = global.ND;
  if (!ND) return;

  const SEG_API = '/seguimiento_api.php';
  const PREVIEW_HISTORY_KEY = 'nd_preview_seg_history_v1';
  const RSA_CHUNK_SIZE = 200;
  const CURRENT_RULES_VERSION = 2;

  const COURSE_KEYS = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7'];
  const COURSE_KEYS_NO_C7 = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'];
  const COURSE_INFO = {
    C1: { code: 'C1', fileTag: 'CS1', short: 'C1', name: 'Introducción a Ciberseguridad', start: '2026-08-24', end: '2026-08-30', weeksLabel: '24 Ago – 30 Ago 2026' },
    C2: { code: 'C2', fileTag: 'CS2', short: 'C2', name: 'Conceptos básicos de redes', start: '2026-08-31', end: '2026-09-20', weeksLabel: '31 Ago – 20 Sep 2026' },
    C3: { code: 'C3', fileTag: 'CS3', short: 'C3', name: 'Dispositivos de Red y Configuración Inicial', start: '2026-09-21', end: '2026-10-11', weeksLabel: '21 Sep – 11 Oct 2026' },
    C4: { code: 'C4', fileTag: 'CS4', short: 'C4', name: 'Seguridad de Terminales', start: '2026-10-12', end: '2026-11-01', weeksLabel: '12 Oct – 01 Nov 2026' },
    C5: { code: 'C5', fileTag: 'CS5', short: 'C5', name: 'Defensa de la Red', start: '2026-11-02', end: '2026-11-29', weeksLabel: '02 Nov – 29 Nov 2026' },
    C6: { code: 'C6', fileTag: 'CS6', short: 'C6', name: 'Administración de Amenazas Cibernéticas', start: '2026-11-30', end: '2026-12-13', weeksLabel: '30 Nov – 13 Dic 2026' },
    C7: { code: 'C7', fileTag: 'CS7', short: 'CS7', name: 'Examen Final (CS7)', start: '2026-12-14', end: '2026-12-23', weeksLabel: '14 Dic – 23 Dic 2026' },
  };
  const PROGRAM_FINAL_CLOSE = '2026-12-23';

  const WEEKS_CALENDAR = [
    { week: 1, label: 'Sem 1', start: '2026-08-24', end: '2026-08-28', rangeLabel: 'Lun 24 – Vie 28 Ago' },
    { week: 2, label: 'Sem 2', start: '2026-08-29', end: '2026-09-04', rangeLabel: 'Sáb 29 Ago – Vie 04 Sep' },
    { week: 3, label: 'Sem 3', start: '2026-09-05', end: '2026-09-11', rangeLabel: 'Sáb 05 – Vie 11 Sep' },
    { week: 4, label: 'Sem 4', start: '2026-09-12', end: '2026-09-18', rangeLabel: 'Sáb 12 – Vie 18 Sep' },
    { week: 5, label: 'Sem 5', start: '2026-09-19', end: '2026-09-25', rangeLabel: 'Sáb 19 – Vie 25 Sep' },
    { week: 6, label: 'Sem 6', start: '2026-09-26', end: '2026-10-02', rangeLabel: 'Sáb 26 Sep – Vie 02 Oct' },
    { week: 7, label: 'Sem 7', start: '2026-10-03', end: '2026-10-09', rangeLabel: 'Sáb 03 – Vie 09 Oct' },
    { week: 8, label: 'Sem 8', start: '2026-10-10', end: '2026-10-16', rangeLabel: 'Sáb 10 – Vie 16 Oct' },
    { week: 9, label: 'Sem 9', start: '2026-10-17', end: '2026-10-23', rangeLabel: 'Sáb 17 – Vie 23 Oct' },
    { week: 10, label: 'Sem 10', start: '2026-10-24', end: '2026-10-30', rangeLabel: 'Sáb 24 – Vie 30 Oct' },
    { week: 11, label: 'Sem 11', start: '2026-10-31', end: '2026-11-06', rangeLabel: 'Sáb 31 Oct – Vie 06 Nov' },
    { week: 12, label: 'Sem 12', start: '2026-11-07', end: '2026-11-13', rangeLabel: 'Sáb 07 – Vie 13 Nov' },
    { week: 13, label: 'Sem 13', start: '2026-11-14', end: '2026-11-20', rangeLabel: 'Sáb 14 – Vie 20 Nov' },
    { week: 14, label: 'Sem 14', start: '2026-11-21', end: '2026-11-27', rangeLabel: 'Sáb 21 – Vie 27 Nov' },
    { week: 15, label: 'Sem 15', start: '2026-11-28', end: '2026-12-04', rangeLabel: 'Sáb 28 Nov – Vie 04 Dic' },
    { week: 16, label: 'Sem 16', start: '2026-12-05', end: '2026-12-11', rangeLabel: 'Sáb 05 – Vie 11 Dic' },
    { week: 17, label: 'Sem 17', start: '2026-12-12', end: '2026-12-18', rangeLabel: 'Sáb 12 – Vie 18 Dic' },
    { week: 18, label: 'Sem 18', start: '2026-12-19', end: '2026-12-25', rangeLabel: 'Sáb 19 – Mié 23 Dic (Cierre)' },
  ];

  const STATUS_LIST = [
    { key: 'Concluido', label: 'Concluido', color: '#0D9488', cls: 'st-concluido' },
    { key: 'Activo', label: 'Activo', color: '#16A34A', cls: 'st-activo' },
    { key: 'Desertaron', label: 'Desertaron', color: '#BE185D', cls: 'st-desertor' },
    { key: 'En riesgo / Rezagado', label: 'En riesgo / Rezagado', color: '#D97706', cls: 'st-riesgo' },
    { key: 'Inactivo', label: 'Inactivo', color: '#64748B', cls: 'st-inactivo' },
    { key: 'Inscrito pendiente', label: 'Inscrito pendiente', color: '#2563EB', cls: 'st-pendiente' },
    { key: 'Ausente', label: 'Ausente', color: '#EA580C', cls: 'st-ausente' },
    { key: 'Inconcluso', label: 'Inconcluso', color: '#7C3AED', cls: 'st-inconcluso' },
    { key: 'Baja temporal o definitiva', label: 'Baja temporal o definitiva', color: '#DC2626', cls: 'st-baja' },
  ];

  const RULES_CONFIG_KEY = 'nd_seg_rules_config_v1';
  const DEFAULT_RULES_CONFIG = {
    desertionWeeksThreshold: 3,
    includeProlongedInactive: false,
  };

  function normalizeRulesConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const thrRaw = Number(src.desertionWeeksThreshold);
    const threshold = Number.isFinite(thrRaw) ? Math.min(12, Math.max(2, Math.round(thrRaw))) : DEFAULT_RULES_CONFIG.desertionWeeksThreshold;
    return {
      desertionWeeksThreshold: threshold,
      includeProlongedInactive: Boolean(src.includeProlongedInactive),
    };
  }

  function loadRulesConfig() {
    try {
      const raw = localStorage.getItem(RULES_CONFIG_KEY);
      if (!raw) return Object.assign({}, DEFAULT_RULES_CONFIG);
      return normalizeRulesConfig(JSON.parse(raw));
    } catch {
      return Object.assign({}, DEFAULT_RULES_CONFIG);
    }
  }

  function saveRulesConfig(nextCfg) {
    const normalized = normalizeRulesConfig(nextCfg);
    try {
      localStorage.setItem(RULES_CONFIG_KEY, JSON.stringify(normalized));
    } catch {}
    return normalized;
  }

  const state = {
    previewMode: false,
    pubkey: null,
    token: null,
    history: { version: 1, roster: {}, weeks: {}, updated_at: '' },
    activeTab: 'ejecutivo',
    activeWeek: 0,
    userSelectedWeek: false,
    includeC7: true,
    rulesConfig: loadRulesConfig(),
    _autoRecalcAttempted: false,
    uploadQueue: [],
    // View-specific filters, column filters, sort & pagination
    maestro: { q: '', status: 'all', alert: 'all', verified: 'all', colFilters: {}, sort: null, page: 1, pageSize: 50 },
    matriz: { q: '', code: 'all', weekSlice: 'all', colFilters: {}, sort: null, page: 1, pageSize: 50 },
    gradebooks: { course: 'C1', traffic: 'all', q: '', colFilters: {}, sort: null, page: 1, pageSize: 50 },
    recuperados: { q: '', week: 'all', prevStatus: 'all', colFilters: {}, sort: null, page: 1, pageSize: 50 },
    ranking: { scope: 'general', minFilter: 'all', q: '', projector: false, page: 1, pageSize: 'all' },
  };

  function isIncludeC7() {
    return state.includeC7 !== false;
  }

  function getActiveCourseKeys(includeC7Override) {
    const inc = includeC7Override === undefined ? isIncludeC7() : Boolean(includeC7Override);
    return inc ? COURSE_KEYS : COURSE_KEYS_NO_C7;
  }

  function syncCalcModeControls() {
    const inc = isIncludeC7();
    document.querySelectorAll('.seg-mode-toggle').forEach((group) => {
      group.querySelectorAll('[data-c7-mode]').forEach((btn) => {
        const mode = btn.getAttribute('data-c7-mode');
        const active = (mode === 'with' && inc) || (mode === 'without' && !inc);
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    });
  }

  function setCalcModeIncludeC7(includeC7) {
    const next = Boolean(includeC7);
    if (state.includeC7 === next) return;
    state.includeC7 = next;
    state.maestro.page = 1;
    state.ranking.page = 1;
    closeColumnPopover();
    syncCalcModeControls();
    renderActiveView();
    if (kpiOverlayEl && !kpiOverlayEl.hidden && kpiModalState.key) {
      openKpiDetailModal(kpiModalState.key, { preserveSearch: true });
    }
  }

  function renderCalcModeToggleHtml(id) {
    const inc = isIncludeC7();
    return `
      <div id="${ND.esc(id)}" class="seg-mode-toggle" role="group" aria-label="Modo de cálculo de promedios y ranking">
        <button type="button" class="seg-mode-btn${inc ? ' is-active' : ''}" data-c7-mode="with" aria-pressed="${inc ? 'true' : 'false'}" title="Calcular promedios globales sobre 7 cursos (C1–C6 + Examen Final CS7)">📊 Con Examen (C1–C7)</button>
        <button type="button" class="seg-mode-btn${!inc ? ' is-active' : ''}" data-c7-mode="without" aria-pressed="${!inc ? 'true' : 'false'}" title="Calcular promedios globales sobre 6 cursos (C1–C6), excluyendo CS7 del promedio y del ranking">📊 Sin Examen (C1–C6)</button>
      </div>
    `;
  }

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  function showMsg(el, text, type) {
    if (!el) return;
    if (!text) {
      el.innerHTML = '';
      return;
    }
    const cls = type === 'ok' ? 'alert-success' : type === 'warn' ? 'alert-warn' : 'alert-error';
    el.innerHTML = `<div class="alert ${cls}" style="margin:0;">${ND.esc(text)}</div>`;
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
  }

  async function parseJsonSafe(res) {
    const rawText = await res.text();
    try {
      return { parsed: JSON.parse(rawText), isJson: true, rawText };
    } catch {
      return { parsed: null, isJson: false, rawText };
    }
  }

  function isStaticPreviewFallback(res, rawText) {
    if (res && res.status === 404) return true;
    const trimmed = String(rawText || '').trimStart();
    return trimmed.startsWith('<?php') || trimmed.startsWith('<?=');
  }

  function formatNonJsonServerError(res, rawText, fallback) {
    const status = res?.status ? `HTTP ${res.status}` : 'Error de red';
    const plain = String(rawText || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);
    return plain ? `${fallback} (${status}: ${plain})` : `${fallback} (${status})`;
  }

  async function fetchSegSecurityContext(forceRefresh) {
    if (!forceRefresh && state.pubkey && state.token) {
      return { pubkey: state.pubkey, token: state.token };
    }
    const res = await fetch(`${SEG_API}?action=pubkey&_=${Date.now()}`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const { parsed, isJson, rawText } = await parseJsonSafe(res);
    if (!isJson || !parsed) {
      if (isStaticPreviewFallback(res, rawText)) {
        state.previewMode = true;
        return null;
      }
      const err = new Error(formatNonJsonServerError(res, rawText, 'No se pudo obtener el contexto de seguridad.'));
      err.status = res.status;
      throw err;
    }
    if (!res.ok || !parsed.ok) {
      const err = new Error(parsed.error || `No se pudo obtener el contexto de seguridad (HTTP ${res.status}).`);
      err.status = res.status;
      throw err;
    }
    state.pubkey = parsed.pubkey;
    state.token = parsed.token;
    return { pubkey: state.pubkey, token: state.token };
  }

  function runSegEncryptedPreviewFallback(payload) {
    const act = String(payload?.action || '').toLowerCase();
    if (act === 'delete_week') return previewDeleteWeek(payload);
    if (act === 'delete_file_from_week') return previewDeleteFileFromWeek(payload);
    if (act === 'reset_all_seguimiento') return previewResetAllSeguimiento(payload);
    return ND.apiPost(payload);
  }

  async function segPostEncrypted(payload) {
    if (state.previewMode || ND.isPreviewMode()) {
      return runSegEncryptedPreviewFallback(payload);
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctx = await fetchSegSecurityContext(attempt > 0);
      if (!ctx) return runSegEncryptedPreviewFallback(payload);

      if (typeof global.JSEncrypt !== 'function') {
        throw new Error('La librería JSEncrypt RSA-2048 no está disponible.');
      }
      const rsa = new global.JSEncrypt({ default_key_size: 2048 });
      rsa.setPublicKey(ctx.pubkey);

      const envelope = Object.assign({}, payload, {
        token: ctx.token,
        req_id: ND.generateReqId(),
      });
      const b64 = utf8ToBase64(JSON.stringify(envelope));
      const encChunks = [];
      for (let i = 0; i < b64.length; i += RSA_CHUNK_SIZE) {
        const encrypted = rsa.encrypt(b64.slice(i, i + RSA_CHUNK_SIZE));
        if (!encrypted) throw new Error('Error al cifrar los datos con RSA-2048.');
        encChunks.push(encrypted);
      }

      const res = await fetch(SEG_API, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enc: encChunks }),
      });
      const { parsed, isJson, rawText } = await parseJsonSafe(res);
      if (!isJson || !parsed) {
        if (isStaticPreviewFallback(res, rawText)) {
          state.previewMode = true;
          return runSegEncryptedPreviewFallback(payload);
        }
        const err = new Error(formatNonJsonServerError(res, rawText, 'Respuesta inválida del servidor.'));
        err.status = res.status;
        throw err;
      }
      if (res.status === 403 && attempt === 0 && (parsed.code === 'TOKEN_INVALID' || parsed.code === 'RSA_DECRYPT_FAILED' || parsed.code === 'NONCE_REPLAY')) {
        state.token = null;
        state.pubkey = null;
        continue;
      }
      if (!res.ok || !parsed.ok) {
        const err = new Error(parsed.error || `Solicitud rechazada (HTTP ${res.status}).`);
        err.status = res.status;
        err.code = parsed.code;
        throw err;
      }
      return parsed;
    }
    throw new Error('No se pudo completar la operación segura.');
  }

  async function segPostJson(payload) {
    const runPreviewFallback = () =>
      payload && (payload.action === 'recalculate_all' || payload.action === 'recalculate_weeks')
        ? previewRecalculateWeeks()
        : previewSaveWeek(payload);

    if (state.previewMode || ND.isPreviewMode()) {
      return runPreviewFallback();
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctx = await fetchSegSecurityContext(attempt > 0);
      if (!ctx) return runPreviewFallback();

      const body = Object.assign({}, payload, {
        token: ctx.token,
        req_id: ND.generateReqId(),
      });
      const res = await fetch(SEG_API, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const { parsed, isJson, rawText } = await parseJsonSafe(res);
      if (!isJson || !parsed) {
        if (isStaticPreviewFallback(res, rawText)) {
          state.previewMode = true;
          return runPreviewFallback();
        }
        const err = new Error(formatNonJsonServerError(res, rawText, 'El servidor devolvió una respuesta no válida.'));
        err.status = res.status;
        throw err;
      }
      if (res.status === 403 && attempt === 0 && (parsed.code === 'TOKEN_INVALID' || parsed.code === 'NONCE_REPLAY')) {
        state.token = null;
        continue;
      }
      if (!res.ok || !parsed.ok) {
        const err = new Error(parsed.error || `Error del servidor (HTTP ${res.status}).`);
        err.status = res.status;
        err.code = parsed.code;
        throw err;
      }
      return parsed;
    }
    throw new Error('No se pudo validar el envío.');
  }

  // =========================================================================
  // Preview Mode Fallback Engine (exact parity with PHP/Node business logic)
  // =========================================================================
  function readPreviewHistory() {
    try {
      const raw = localStorage.getItem(PREVIEW_HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === 'object') {
        return {
          version: parsed.version || 1,
          rules_version: parsed.rules_version || 0,
          integrity_migrated: parsed.integrity_migrated || 0,
          roster: parsed.roster || {},
          weeks: parsed.weeks || {},
          updated_at: parsed.updated_at || '',
        };
      }
    } catch {}
    return { version: 1, roster: {}, weeks: {}, updated_at: '' };
  }

  function normalizeCourseKey(raw) {
    const u = String(raw || '').trim().toUpperCase();
    if (u === 'CS7' || u === 'C7') return 'C7';
    const m = u.match(/^CS?([1-7])$/);
    return m ? `C${m[1]}` : '';
  }

  function normalizeStatusCode(raw) {
    const v = String(raw || '')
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
    return { code: '-', raw: String(raw || '').trim() };
  }

  function normalizeVerified(raw) {
    const v = String(raw || '')
      .trim()
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (v === 'SI' || v === 'YES' || v === 'TRUE' || v === '1') return 'SI';
    if (v === 'NO' || v === 'FALSE' || v === '0') return 'NO';
    return v;
  }

  function normalizeGrade(val) {
    if (val === null || val === undefined || val === '' || val === '-' || val === 'N/A') return null;
    if (typeof val === 'number' && Number.isFinite(val)) {
      return Math.round(Math.max(0, Math.min(100, val)) * 10) / 10;
    }
    const rawStr = String(val).trim();
    const fracMatch = rawStr.match(/^(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)$/);
    if (fracMatch) {
      const a = Number(fracMatch[1].replace(',', '.'));
      const b = Number(fracMatch[2].replace(',', '.'));
      if (Number.isFinite(a) && Number.isFinite(b) && b > 0) {
        return Math.round(Math.max(0, Math.min(100, (a / b) * 100)) * 10) / 10;
      }
    }
    const s = rawStr.replace(/%/g, '').replace(/,/g, '.');
    if (!s) return null;
    const n = Number(s);
    if (!Number.isFinite(n)) return null;
    return Math.round(Math.max(0, Math.min(100, n)) * 10) / 10;
  }

  function getEffectiveCourseGrade(c) {
    if (!c) return null;
    const clamp = (v) => {
      if (v === null || v === undefined || v === '') return null;
      const n = Number(v);
      if (!Number.isFinite(n)) return null;
      return Math.round(Math.max(0, Math.min(100, n)) * 10) / 10;
    };
    const cg = clamp(c.class_grade);
    const av = clamp(c.average);
    const fe = clamp(c.final_exam);

    const modVals = [];
    let modMax = null;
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

  function toFiniteNumeric(v) {
    if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function buildStudentProgressSignature(st, activeKeys) {
    const courses = st?.courses || {};
    const parts = [];
    let hasPositive = false;
    for (const ck of activeKeys) {
      const c = courses[ck];
      if (!c) {
        parts.push('0');
        continue;
      }
      const code = c.code || '-';
      const cg = toFiniteNumeric(c.class_grade);
      const av = toFiniteNumeric(c.average);
      const fe = toFiniteNumeric(c.final_exam);
      let modPosCnt = 0;
      let modPosSum = 0;
      if (c.modules && typeof c.modules === 'object') {
        for (const mVal of Object.values(c.modules)) {
          const mNum = toFiniteNumeric(mVal);
          if (mNum !== null && mNum > 0) {
            modPosCnt++;
            modPosSum += mNum;
          }
        }
      }
      const courseHasProgress =
        code === 'CC' ||
        (cg !== null && cg > 0) ||
        (av !== null && av > 0) ||
        (fe !== null && fe > 0) ||
        modPosCnt > 0;
      if (!courseHasProgress) {
        parts.push('0');
        continue;
      }
      hasPositive = true;
      const cgKey = cg !== null && cg > 0 ? Math.round(cg * 10) : 0;
      const avKey = av !== null && av > 0 ? Math.round(av * 10) : 0;
      const feKey = fe !== null && fe > 0 ? Math.round(fe * 10) : 0;
      const modKey = modPosCnt > 0 ? `${modPosCnt}:${Math.round(modPosSum * 10)}` : '0';
      parts.push(`${code === 'CC' ? 'CC' : 'ACT'}/${cgKey}/${avKey}/${feKey}/${modKey}`);
    }
    return { sig: parts.join('|'), hasPositive };
  }

  function buildDesertionTracker(maxWeekNum, includeC7, rulesConfigOverride) {
    const rules = normalizeRulesConfig(rulesConfigOverride || state.rulesConfig);
    const activeKeys = getActiveCourseKeys(includeC7);
    const saved = getSavedWeekNumbers().filter((w) => !maxWeekNum || w <= Number(maxWeekNum));
    const trackerMap = {};
    const byWeek = {};

    for (let wkIdx = 0; wkIdx < saved.length; wkIdx++) {
      const wNum = saved[wkIdx];
      const wkObj = state.history.weeks?.[String(wNum)];
      const students = wkObj?.students || {};
      const wkMap = {};

      for (const [email, st] of Object.entries(students)) {
        const { sig, hasPositive } = buildStudentProgressSignature(st, activeKeys);
        let rec = trackerMap[email];
        if (!rec) {
          rec = {
            firstWeekNum: wNum,
            firstIdx: wkIdx,
            prevSig: sig,
            hadPositive: hasPositive,
            lastProgressWeekNum: hasPositive ? wNum : null,
            lastProgressIdx: hasPositive ? wkIdx : null,
          };
          trackerMap[email] = rec;
        } else {
          if (hasPositive && sig !== rec.prevSig) {
            rec.lastProgressWeekNum = wNum;
            rec.lastProgressIdx = wkIdx;
          }
          if (hasPositive) rec.hadPositive = true;
          rec.prevSig = sig;
        }

        const stagnantWeeks =
          wkIdx === 0
            ? 0
            : rec.lastProgressWeekNum !== null
            ? Math.max(wkIdx - rec.lastProgressIdx, wNum - rec.lastProgressWeekNum)
            : Math.max(wkIdx - rec.firstIdx, wNum - rec.firstWeekNum);

        const eligibleByRule = rec.hadPositive || rules.includeProlongedInactive;
        const isDeserted = wkIdx > 0 && stagnantWeeks >= rules.desertionWeeksThreshold && eligibleByRule;
        wkMap[email] = {
          stagnantWeeks,
          hadPositive: rec.hadPositive,
          isDeserted,
          threshold: rules.desertionWeeksThreshold,
        };
      }
      byWeek[String(wNum)] = wkMap;
    }

    return byWeek;
  }

  function classifyStudentWeekClient(st, cutoffDate, options) {
    const opts = options || {};
    const includeC7 = opts.includeC7 === undefined ? true : Boolean(opts.includeC7);
    const activeKeys = getActiveCourseKeys(includeC7);
    const metaCursos = activeKeys.length;
    const courses = st.courses || {};
    const verified = String(st.verified || '');
    let countCC = 0;
    let countIC = 0;
    let countIV = 0;
    let countDB = 0;
    let concluidosCount = 0;
    let gradeSum = 0;
    let evaluatedCount = 0;
    let hasClassGradeGt0 = false;
    let hasPartialGt0 = false;

    const dueCourses = [];
    const endedCourses = [];
    for (const cKey of COURSE_KEYS) {
      const win = COURSE_INFO[cKey];
      if (cutoffDate >= win.start) dueCourses.push(cKey);
      if (cutoffDate > win.end) endedCourses.push(cKey);
    }
    if (dueCourses.length === 0) dueCourses.push('C1');

    let icOnlyInCurrentOrFuture = true;

    for (const cKey of COURSE_KEYS) {
      const c = courses[cKey];
      if (!c) {
        continue;
      }
      const code = c.code || '-';
      if (code === 'CC') countCC++;
      else if (code === 'IC') countIC++;
      else if (code === 'IV') countIV++;
      else if (code === 'DB') countDB++;

      const cgNum = toFiniteNumeric(c.class_grade);
      const avNum = toFiniteNumeric(c.average);
      const feNum = toFiniteNumeric(c.final_exam);
      const cg = cgNum !== null ? Math.round(Math.max(0, Math.min(100, cgNum)) * 10) / 10 : null;
      const av = avNum !== null ? Math.round(Math.max(0, Math.min(100, avNum)) * 10) / 10 : null;
      const fe = feNum !== null ? Math.round(Math.max(0, Math.min(100, feNum)) * 10) / 10 : null;

      if (cg !== null && cg > 0) hasClassGradeGt0 = true;
      if ((av !== null && av > 0) || (fe !== null && fe > 0)) hasPartialGt0 = true;
      const modules = c.modules || {};
      for (const mVal of Object.values(modules)) {
        const mNum = toFiniteNumeric(mVal);
        if (mNum !== null && mNum > 0) {
          hasPartialGt0 = true;
          break;
        }
      }

      if (includeC7 || cKey !== 'C7') {
        const grade = getEffectiveCourseGrade(c);
        if (grade !== null) {
          gradeSum += grade;
          evaluatedCount++;
        }
        if (code === 'CC' || (grade !== null && grade >= 70)) {
          concluidosCount++;
        }
      }
      if (code === 'IC' && endedCourses.includes(cKey)) icOnlyInCurrentOrFuture = false;
    }

    const hasPositiveActivity = hasClassGradeGt0 || hasPartialGt0;
    const avgGrade = evaluatedCount > 0 ? Math.round((gradeSum / evaluatedCount) * 10) / 10 : 0.0;
    const alert = avgGrade >= 70.0 ? 'En tiempo' : avgGrade >= 60.0 ? 'Rezagado' : 'Crítico';
    const desertionInfo = opts.desertionInfo || null;

    let status = 'Ausente';
    if (concluidosCount === metaCursos) {
      status = 'Concluido';
    } else if (countDB > 0) {
      status = 'Baja temporal o definitiva';
    } else if (countCC === 0 && countIC === 0 && countIV > 0 && !hasPositiveActivity) {
      status = 'Ausente';
    } else if (
      desertionInfo &&
      desertionInfo.isDeserted &&
      (desertionInfo.hadPositive || (countIC > 0 && verified !== 'NO' && !icOnlyInCurrentOrFuture))
    ) {
      status = 'Desertaron';
    } else if (countCC === 0 && countIC > 0 && !hasPositiveActivity) {
      status = verified === 'NO' || icOnlyInCurrentOrFuture ? 'Inscrito pendiente' : 'Inactivo';
    } else if (countCC >= 1 || hasPositiveActivity) {
      status = 'Activo';
    } else if (countIC > 0) {
      status = 'Inactivo';
    }
    return {
      status_operativo: status,
      alert,
      evaluated_count: evaluatedCount,
      concluidos_count: concluidosCount,
      meta_cursos: metaCursos,
      avg_grade: avgGrade,
      has_cc: countCC > 0,
      has_class_grade_gt0: hasClassGradeGt0,
      has_partial_gt0: hasPartialGt0,
      is_deserted: status === 'Desertaron',
      desertion_stagnant_weeks: desertionInfo ? desertionInfo.stagnantWeeks : 0,
    };
  }

  function getCourseNumericModulesMapClient(weekData) {
    const students = weekData?.students || {};
    const numericModulesByCourse = {};
    for (const cKey of COURSE_KEYS) {
      const cols = new Set();
      for (const st of Object.values(students)) {
        const mods = st?.courses?.[cKey]?.modules;
        if (!mods) continue;
        for (const [mName, mVal] of Object.entries(mods)) {
          if (toFiniteNumeric(mVal) !== null) {
            cols.add(mName);
          }
        }
      }
      numericModulesByCourse[cKey] = Array.from(cols);
    }
    return numericModulesByCourse;
  }

  function shouldPromoteCourseToCC(c, reqMods) {
    if (!c) return { needsBackfill: false, promote: false, backfilledCg: null };
    const cgRaw = toFiniteNumeric(c.class_grade);
    const avRaw = toFiniteNumeric(c.average);
    const cg = cgRaw !== null ? Math.round(Math.max(0, Math.min(100, cgRaw)) * 10) / 10 : null;
    const av = avRaw !== null ? Math.round(Math.max(0, Math.min(100, avRaw)) * 10) / 10 : null;
    const needsBackfill = cg === null && av !== null;
    const effectiveCg = needsBackfill ? av : cg;
    if (c.code === 'CC' || c.code === 'DB') {
      return { needsBackfill, promote: false, backfilledCg: effectiveCg };
    }
    const feRaw = toFiniteNumeric(c.final_exam);
    const fe = feRaw !== null ? Math.round(Math.max(0, Math.min(100, feRaw)) * 10) / 10 : null;
    const effectiveGrade = effectiveCg ?? av;
    const passedWithExam = fe !== null && fe >= 70 && effectiveGrade !== null && effectiveGrade >= 70;
    let allModsCompleted = false;
    if (fe === null && effectiveGrade !== null && effectiveGrade >= 70 && Array.isArray(reqMods) && reqMods.length > 0) {
      allModsCompleted = reqMods.every((mKey) => toFiniteNumeric(c.modules?.[mKey]) !== null);
    }
    const promote = Boolean(c.gradebook_completed || passedWithExam || allModsCompleted);
    return { needsBackfill, promote, backfilledCg: effectiveCg };
  }

  function promoteGradebookCompletionClient(weekData) {
    const students = weekData?.students || {};
    const numericModulesByCourse = getCourseNumericModulesMapClient(weekData);
    for (const [emailKey, st] of Object.entries(students)) {
      if (!st || typeof st !== 'object') continue;
      if (!st.email) st.email = emailKey;
      if (!st.courses || typeof st.courses !== 'object') st.courses = {};
      for (const cKey of COURSE_KEYS) {
        const c = st.courses[cKey];
        if (!c || typeof c !== 'object') continue;
        c.class_grade = normalizeGrade(c.class_grade);
        c.average = normalizeGrade(c.average);
        c.final_exam = normalizeGrade(c.final_exam);
        const cleanMods = {};
        if (c.modules && typeof c.modules === 'object') {
          for (const [mName, mVal] of Object.entries(c.modules)) {
            cleanMods[mName] = normalizeGrade(mVal);
          }
        }
        c.modules = cleanMods;
        const evalRes = shouldPromoteCourseToCC(c, numericModulesByCourse[cKey] || []);
        if (evalRes.needsBackfill) {
          c.class_grade = evalRes.backfilledCg;
        }
        if (evalRes.promote) {
          c.code = 'CC';
          c.status_raw = 'CURSO COMPLETADO';
        } else if ((!c.code || c.code === '-') && getEffectiveCourseGrade(c) !== null) {
          c.code = 'IC';
          if (!c.status_raw) c.status_raw = 'INSCRITO';
        }
      }
    }
  }

  function recomputeWeekAggregatesClient(weekData) {
    promoteGradebookCompletionClient(weekData);
    const cutoffDate = weekData.cutoff_date || '2026-12-09';
    const statusCounts = {};
    STATUS_LIST.forEach((s) => (statusCounts[s.key] = 0));
    const courseCounts = {};
    COURSE_KEYS.forEach((ck) => {
      courseCounts[ck] = {
        CC: 0,
        IC: 0,
        IV: 0,
        DB: 0,
        assigned: 0,
        grade_sum: 0,
        grade_cnt: 0,
        eval_sum: 0,
        eval_cnt: 0,
        avg_global_grade: null,
        avg_eval_grade: null,
        avg_grade: null,
      };
    });

    let activosEnTiempo = 0;
    let activosEnRiesgo = 0;
    const students = weekData.students || {};
    if (!Array.isArray(weekData.files_meta)) weekData.files_meta = [];
    if (!weekData.course_module_headers || typeof weekData.course_module_headers !== 'object') {
      weekData.course_module_headers = {};
    }
    for (const st of Object.values(students)) {
      const m = classifyStudentWeekClient(st, cutoffDate);
      st.status_operativo = m.status_operativo;
      st.alert = m.alert;
      st.evaluated_count = m.evaluated_count;
      st.avg_grade = m.avg_grade;
      statusCounts[m.status_operativo] = (statusCounts[m.status_operativo] || 0) + 1;
      if (m.status_operativo === 'Activo') {
        if (m.alert === 'En tiempo') activosEnTiempo++;
        else activosEnRiesgo++;
      }
      let globalSum7 = 0;
      let concluidosCount = 0;
      for (const ck of COURSE_KEYS) {
        const c = st.courses?.[ck];
        if (!c) continue;
        if (['CC', 'IC', 'IV', 'DB'].includes(c.code)) {
          courseCounts[ck][c.code]++;
          courseCounts[ck].assigned++;
        }
        const gf = getEffectiveCourseGrade(c);
        if (c.code === 'CC' || (gf !== null && gf >= 70)) {
          concluidosCount++;
        }
        if (gf !== null) {
          globalSum7 += gf;
          courseCounts[ck].grade_sum += gf;
          courseCounts[ck].grade_cnt++;
          if (gf > 0) {
            courseCounts[ck].eval_sum += gf;
            courseCounts[ck].eval_cnt++;
          }
        }
      }
      st.concluidos_count = concluidosCount;
      st.global_sum_7 = Math.round(globalSum7 * 10) / 10;
      st.global_avg_7 = Math.round((globalSum7 / COURSE_KEYS.length) * 10) / 10;
    }
    for (const ck of COURSE_KEYS) {
      const cc = courseCounts[ck];
      const avgGlobal = cc.grade_cnt > 0 ? Math.round((cc.grade_sum / cc.grade_cnt) * 10) / 10 : null;
      const avgEval = cc.eval_cnt > 0 ? Math.round((cc.eval_sum / cc.eval_cnt) * 10) / 10 : null;
      cc.avg_global_grade = avgGlobal;
      cc.avg_eval_grade = avgEval;
      cc.avg_grade = avgEval !== null ? avgEval : avgGlobal;
      delete cc.grade_sum;
      delete cc.eval_sum;
    }
    weekData.status_counts = statusCounts;
    weekData.course_counts = courseCounts;
    weekData.rules_version = CURRENT_RULES_VERSION;
    weekData.integrity_migrated = CURRENT_RULES_VERSION;
    weekData.migrated_at = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const totalAssigned = Object.keys(students).length;
    const concluidosCnt = statusCounts['Concluido'] || 0;
    weekData.summary = {
      total_assigned: totalAssigned,
      concluidos: concluidosCnt,
      activos: statusCounts['Activo'] || 0,
      activos_en_tiempo: activosEnTiempo,
      activos_en_riesgo: activosEnRiesgo,
      en_riesgo: activosEnRiesgo,
      inactivos: statusCounts['Inactivo'] || 0,
      inconclusos: Math.max(0, totalAssigned - concluidosCnt),
      ausentes: statusCounts['Ausente'] || 0,
      con_baja: statusCounts['Baja temporal o definitiva'] || 0,
      inscritos_pendientes: statusCounts['Inscrito pendiente'] || 0,
    };
  }

  function previewSaveWeek(payload) {
    const weekNum = Number(payload.week || 0);
    const cutoffDate = String(payload.cutoff_date || '');
    const history = readPreviewHistory();
    let maxSavedWeek = 0;
    for (const k of Object.keys(history.weeks)) maxSavedWeek = Math.max(maxSavedWeek, Number(k) || 0);
    const wkKey = String(weekNum);
    if (weekNum < maxSavedWeek && history.weeks[wkKey] && !payload.allow_past_edit) {
      return Promise.reject(
        new Error(`La Semana ${weekNum} ya está congelada en el historial (Regla de Inmutabilidad). Activa la corrección explícita para editarla.`)
      );
    }

    const weekData =
      !payload.replace_current_week && history.weeks[wkKey]
        ? Object.assign({}, history.weeks[wkKey], { cutoff_date: cutoffDate, saved_at: new Date().toISOString().slice(0, 19).replace('T', ' ') })
        : {
            week: weekNum,
            cutoff_date: cutoffDate,
            saved_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
            files_meta: [],
            course_module_headers: {},
            students: {},
            status_counts: {},
            course_counts: {},
            summary: {},
          };

    for (const f of payload.files || []) {
      const course = normalizeCourseKey(f.course);
      const type = String(f.type || '').toUpperCase();
      if (!course || (type !== 'ESTATUS' && type !== 'GRADEBOOK')) continue;
      if (type === 'GRADEBOOK' && Array.isArray(f.module_headers)) {
        weekData.course_module_headers[course] = f.module_headers.slice();
      }
      let cnt = 0;
      for (const row of f.rows || []) {
        const email = String(row.email || '').trim().toLowerCase();
        if (!email || !email.includes('@')) continue;
        cnt++;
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
        const r = history.roster[email];
        if (row.first_name) r.first_name = row.first_name;
        if (row.last_name) r.last_name = row.last_name;
        if (row.name) r.name = row.name;
        else if (!r.name && (row.first_name || row.last_name)) r.name = `${row.first_name || ''} ${row.last_name || ''}`.trim();
        if (row.academy_id) r.academy_id = row.academy_id;
        if (row.verified) r.verified = normalizeVerified(row.verified);

        if (!weekData.students[email]) {
          weekData.students[email] = { email, name: r.name, academy_id: r.academy_id, verified: r.verified, courses: {} };
        }
        if (r.name) weekData.students[email].name = r.name;
        if (r.academy_id) weekData.students[email].academy_id = r.academy_id;
        if (r.verified) weekData.students[email].verified = r.verified;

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
          const st = normalizeStatusCode(row.status);
          cEntry.code = st.code;
          cEntry.status_raw = st.raw;
          if (row.invitation_date) cEntry.invitation_date = row.invitation_date;
          if (row.enrollment_date) cEntry.enrollment_date = row.enrollment_date;
        } else {
          let cg = normalizeGrade(row.class_grade);
          const av = normalizeGrade(row.average);
          if (cg === null && av !== null) cg = av;
          cEntry.class_grade = cg;
          cEntry.average = av;
          cEntry.final_exam = normalizeGrade(row.final_exam);
          if (row.gradebook_completed) {
            cEntry.gradebook_completed = true;
          }
          cEntry.modules = {};
          for (const [k, v] of Object.entries(row.modules || {})) {
            cEntry.modules[k] = normalizeGrade(v);
          }
        }
      }
      weekData.files_meta.push({ filename: f.filename, course, type, rows: cnt, uploaded_at: weekData.saved_at });
    }

    recomputeWeekAggregatesClient(weekData);

    history.weeks[wkKey] = weekData;
    const sorted = {};
    Object.keys(history.weeks)
      .sort((a, b) => Number(a) - Number(b))
      .forEach((k) => (sorted[k] = history.weeks[k]));
    history.weeks = sorted;

    Object.values(history.roster).forEach((r) => (r.completion_weeks = {}));
    for (const [k, wkObj] of Object.entries(history.weeks)) {
      const wkLabel = `Sem ${Number(k)}`;
      for (const [em, st] of Object.entries(wkObj.students || {})) {
        if (!history.roster[em]) continue;
        for (const ck of COURSE_KEYS) {
          if (st.courses?.[ck]?.code === 'CC' && !history.roster[em].completion_weeks[ck]) {
            history.roster[em].completion_weeks[ck] = wkLabel;
          }
        }
      }
    }
    history.updated_at = weekData.saved_at;
    localStorage.setItem(PREVIEW_HISTORY_KEY, JSON.stringify(history));
    return Promise.resolve({ ok: true, week: weekNum, history, preview: true });
  }

  function previewRecalculateWeeks() {
    const history = readPreviewHistory();
    const weekEntries = Object.entries(history.weeks || {});
    if (weekEntries.length === 0) {
      return Promise.reject(new Error('Aún no hay semanas guardadas para recalcular.'));
    }
    let recalculatedWeeks = 0;
    const updatedWeeks = [];
    for (const [wkKey, wkObj] of weekEntries) {
      if (!wkObj) continue;
      if (!wkObj.students) wkObj.students = {};
      if (!wkObj.week) wkObj.week = Number(wkKey);
      recomputeWeekAggregatesClient(wkObj);
      recalculatedWeeks++;
      updatedWeeks.push(Number(wkKey));
    }
    const sorted = {};
    Object.keys(history.weeks)
      .sort((a, b) => Number(a) - Number(b))
      .forEach((k) => (sorted[k] = history.weeks[k]));
    history.weeks = sorted;
    updatedWeeks.sort((a, b) => a - b);

    Object.values(history.roster || {}).forEach((r) => (r.completion_weeks = {}));
    for (const [k, wkObj] of Object.entries(history.weeks)) {
      const wkLabel = `Sem ${Number(k)}`;
      for (const [em, st] of Object.entries(wkObj.students || {})) {
        if (!history.roster[em]) continue;
        for (const ck of COURSE_KEYS) {
          if (st.courses?.[ck]?.code === 'CC' && !history.roster[em].completion_weeks[ck]) {
            history.roster[em].completion_weeks[ck] = wkLabel;
          }
        }
      }
    }
    history.rules_version = CURRENT_RULES_VERSION;
    history.integrity_migrated = CURRENT_RULES_VERSION;
    history.updated_at = new Date().toISOString().slice(0, 19).replace('T', ' ');
    localStorage.setItem(PREVIEW_HISTORY_KEY, JSON.stringify(history));
    return Promise.resolve({
      ok: true,
      rules_version: CURRENT_RULES_VERSION,
      recalculated_weeks: recalculatedWeeks,
      updated_weeks: updatedWeeks,
      history,
      preview: true,
    });
  }

  function rebuildRosterFromWeeksPreview(history) {
    const oldRoster = history.roster || {};
    const sorted = {};
    Object.keys(history.weeks || {})
      .sort((a, b) => Number(a) - Number(b))
      .forEach((k) => {
        sorted[k] = history.weeks[k];
      });
    history.weeks = sorted;

    const newRoster = {};
    for (const [k, wkObj] of Object.entries(sorted)) {
      const wkNum = Number(k);
      const wkLabel = `Sem ${wkNum}`;
      for (const [emKey, stObj] of Object.entries(wkObj.students || {})) {
        const email = String(stObj.email || emKey || '').trim().toLowerCase();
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
        const stVer = normalizeVerified(stObj.verified || '');
        if (stVer) newRoster[email].verified = stVer;
        if (!newRoster[email].name) newRoster[email].name = email;

        for (const ck of COURSE_KEYS) {
          if (stObj.courses?.[ck]?.code === 'CC' && !newRoster[email].completion_weeks[ck]) {
            newRoster[email].completion_weeks[ck] = wkLabel;
          }
        }
      }
    }
    history.roster = newRoster;
  }

  function previewDeleteWeek(payload) {
    const weekNum = Math.round(Number(payload?.week || 0));
    const wkKey = String(weekNum);
    const history = readPreviewHistory();
    if (weekNum < 1 || weekNum > 18 || !history.weeks?.[wkKey]) {
      return Promise.reject(new Error(`La Semana ${weekNum} no existe en el historial guardado.`));
    }
    delete history.weeks[wkKey];
    rebuildRosterFromWeeksPreview(history);
    history.rules_version = CURRENT_RULES_VERSION;
    history.integrity_migrated = CURRENT_RULES_VERSION;
    history.updated_at = new Date().toISOString().slice(0, 19).replace('T', ' ');
    localStorage.setItem(PREVIEW_HISTORY_KEY, JSON.stringify(history));
    return Promise.resolve({
      ok: true,
      deleted_week: weekNum,
      backup_file: null,
      history,
      preview: true,
    });
  }

  function previewDeleteFileFromWeek(payload) {
    const weekNum = Math.round(Number(payload?.week || 0));
    const wkKey = String(weekNum);
    const history = readPreviewHistory();
    const weekData = history.weeks?.[wkKey];
    if (!weekData) {
      return Promise.reject(new Error(`La Semana ${weekNum} no existe en el historial guardado.`));
    }
    const filesMeta = Array.isArray(weekData.files_meta) ? weekData.files_meta.slice() : [];
    if (filesMeta.length === 0) {
      return Promise.reject(
        new Error(`La Semana ${weekNum} no tiene desglose individual de archivos CSV guardado. Usa 'Eliminar Semana' para rehacer el corte.`)
      );
    }

    const reqIndex = payload?.file_index !== undefined && payload?.file_index !== null ? Math.round(Number(payload.file_index)) : -1;
    const reqFilename = String(payload?.filename || '').trim();
    const reqCourse = normalizeCourseKey(payload?.course || '');
    const reqType = String(payload?.type || '').trim().toUpperCase();

    let targetIdx = -1;
    if (reqIndex >= 0 && reqIndex < filesMeta.length) {
      const cand = filesMeta[reqIndex];
      if (
        (!reqFilename || String(cand.filename || '').trim() === reqFilename) &&
        (!reqCourse || normalizeCourseKey(cand.course) === reqCourse) &&
        (!reqType || String(cand.type || '').trim().toUpperCase() === reqType)
      ) {
        targetIdx = reqIndex;
      }
    }
    if (targetIdx < 0) {
      targetIdx = filesMeta.findIndex(
        (cand) =>
          reqFilename &&
          String(cand.filename || '').trim() === reqFilename &&
          (!reqCourse || normalizeCourseKey(cand.course) === reqCourse) &&
          (!reqType || String(cand.type || '').trim().toUpperCase() === reqType)
      );
    }
    if (targetIdx < 0) {
      return Promise.reject(new Error('No se encontró el archivo CSV indicado dentro de esa semana.'));
    }

    const removedMeta = filesMeta[targetIdx];
    const remCourse = normalizeCourseKey(removedMeta.course);
    const remType = String(removedMeta.type || '').trim().toUpperCase();
    filesMeta.splice(targetIdx, 1);
    weekData.files_meta = filesMeta;

    let hasOtherSameCourseAndType = false;
    let hasRemainingEstatus = false;
    let hasRemainingGradebook = false;
    for (const fm of filesMeta) {
      if (normalizeCourseKey(fm.course) !== remCourse) continue;
      const ft = String(fm.type || '').trim().toUpperCase();
      if (ft === 'ESTATUS') hasRemainingEstatus = true;
      if (ft === 'GRADEBOOK') hasRemainingGradebook = true;
      if (ft === remType) hasOtherSameCourseAndType = true;
    }

    if (!hasOtherSameCourseAndType && remCourse) {
      if (remType === 'GRADEBOOK') {
        if (weekData.course_module_headers) delete weekData.course_module_headers[remCourse];
        for (const stObj of Object.values(weekData.students || {})) {
          if (!stObj.courses?.[remCourse]) continue;
          if (!hasRemainingEstatus) {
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
          if (!hasRemainingGradebook) {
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
      delete history.weeks[wkKey];
      weekRemoved = true;
    } else {
      weekData.saved_at = new Date().toISOString().slice(0, 19).replace('T', ' ');
      recomputeWeekAggregatesClient(weekData);
      history.weeks[wkKey] = weekData;
    }

    rebuildRosterFromWeeksPreview(history);
    history.rules_version = CURRENT_RULES_VERSION;
    history.integrity_migrated = CURRENT_RULES_VERSION;
    history.updated_at = new Date().toISOString().slice(0, 19).replace('T', ' ');
    localStorage.setItem(PREVIEW_HISTORY_KEY, JSON.stringify(history));
    return Promise.resolve({
      ok: true,
      week: weekNum,
      week_removed: weekRemoved,
      removed_file: removedMeta,
      backup_file: null,
      history,
      preview: true,
    });
  }

  function previewResetAllSeguimiento(payload) {
    const pw = String(payload?.password || '');
    if (!pw) {
      return Promise.reject(new Error('Ingresa tu contraseña de Super Administrador para confirmar el reinicio total.'));
    }
    try {
      if (typeof ND.verifyPreviewAdminPassword === 'function') {
        ND.verifyPreviewAdminPassword(pw);
      }
    } catch (err) {
      return Promise.reject(err);
    }
    const cleanHistory = {
      version: 1,
      rules_version: CURRENT_RULES_VERSION,
      integrity_migrated: CURRENT_RULES_VERSION,
      roster: {},
      weeks: {},
      updated_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
    };
    localStorage.setItem(PREVIEW_HISTORY_KEY, JSON.stringify(cleanHistory));
    return Promise.resolve({
      ok: true,
      reset: true,
      backup_file: null,
      history: cleanHistory,
      preview: true,
    });
  }

  // =========================================================================
  // Auth Gate & Session Verification
  // =========================================================================
  async function checkGate(options) {
    const opts = options || {};
    const titleEl = $('gate-title');
    const descEl = $('gate-desc');
    const msgEl = $('gate-msg');
    const setupForm = $('gate-setup-form');
    const unlockForm = $('gate-unlock-form');
    const deniedBox = $('gate-denied-actions');
    const gateBox = $('seg-gate');
    const workspace = $('seg-workspace');
    const lockBtn = $('btn-seg-lock');

    setupForm.hidden = true;
    unlockForm.hidden = true;
    deniedBox.hidden = true;
    deniedBox.style.display = 'none';
    showMsg(msgEl, '', 'ok');

    const curUser = ND.getUser();
    if (!curUser || !curUser.alias) {
      window.location.replace('/index.html?auth=required');
      return;
    }

    const scopeCheck = opts.allowLockedUnlock ? 'seguimiento_unlock' : 'seguimiento';
    const sessionGate = await ND.checkAdminSession(scopeCheck, curUser.alias);
    if (!sessionGate || sessionGate.forbidden || !sessionGate.is_super_admin) {
      if (curUser.alias.toLowerCase() === 'tutor34') {
        try {
          localStorage.removeItem(ND.STORAGE_KEY);
        } catch {}
      }
      window.location.replace('/index.html?auth=required');
      return;
    }

    let statusData = null;
    try {
      const res = await fetch(`${SEG_API}?action=status&_=${Date.now()}`, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const { parsed, isJson, rawText } = await parseJsonSafe(res);
      if (!isJson || !parsed) {
        if (isStaticPreviewFallback(res, rawText)) {
          state.previewMode = true;
          await ND.getSecurityContext(false);
          statusData = await ND.checkAdminSession(scopeCheck, curUser.alias);
        } else {
          workspace.hidden = true;
          lockBtn.hidden = true;
          gateBox.hidden = false;
          showMsg(msgEl, formatNonJsonServerError(res, rawText, 'Error al verificar el estado del panel.'), 'error');
          return;
        }
      } else if (res.status === 403 && parsed.code === 'FORBIDDEN') {
        if (curUser.alias.toLowerCase() === 'tutor34') {
          try {
            localStorage.removeItem(ND.STORAGE_KEY);
          } catch {}
        }
        window.location.replace('/index.html?auth=required');
        return;
      } else {
        statusData = parsed;
      }
    } catch {
      state.previewMode = true;
      await ND.getSecurityContext(false);
      statusData = await ND.checkAdminSession(scopeCheck, curUser.alias);
    }

    if (!statusData || !statusData.is_super_admin) {
      if (curUser.alias.toLowerCase() === 'tutor34') {
        try {
          localStorage.removeItem(ND.STORAGE_KEY);
        } catch {}
      }
      window.location.replace('/index.html?auth=required');
      return;
    }

    if (!statusData.configured) {
      workspace.hidden = true;
      lockBtn.hidden = true;
      gateBox.hidden = false;
      titleEl.textContent = 'Configurar contraseña de Super Administrador';
      descEl.textContent = 'Es tu primer ingreso al Concentrado Maestro. Crea una contraseña segura (mínimo 8 caracteres) protegida con RSA-2048.';
      setupForm.hidden = false;
      $('inp-setup-pw').focus();
      return;
    }

    if (!statusData.unlocked) {
      workspace.hidden = true;
      lockBtn.hidden = true;
      gateBox.hidden = false;
      titleEl.textContent = 'Panel protegido · Desbloquear acceso';
      descEl.textContent = 'Ingresa tu contraseña de Super Administrador para descifrar y visualizar el historial de Ciberseguridad Grupo 5.';
      unlockForm.hidden = false;
      $('inp-unlock-pw').focus();
      return;
    }

    gateBox.hidden = true;
    workspace.hidden = false;
    lockBtn.hidden = false;
    await loadHistory();
  }

  async function fetchHistoryIntoState() {
    if (state.previewMode || ND.isPreviewMode()) {
      state.history = readPreviewHistory();
      return true;
    }
    const res = await fetch(`${SEG_API}?action=get_data&_=${Date.now()}`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const { parsed, isJson, rawText } = await parseJsonSafe(res);
    if (!isJson || !parsed) {
      if (isStaticPreviewFallback(res, rawText)) {
        state.previewMode = true;
        state.history = readPreviewHistory();
        return true;
      }
      throw new Error(formatNonJsonServerError(res, rawText, 'Error al leer el historial desde el servidor.'));
    }
    if (!res.ok || !parsed.ok) {
      if (parsed.code === 'ADMIN_LOCKED' || parsed.code === 'FORBIDDEN') {
        await checkGate();
        return false;
      }
      throw new Error(parsed.error || `Error al cargar historial (HTTP ${res.status}).`);
    }
    state.history = parsed.history || { version: 1, roster: {}, weeks: {}, updated_at: '' };
    return true;
  }

  async function loadHistory() {
    const loaded = await fetchHistoryIntoState();
    if (!loaded) return;

    syncWeekSelectors({ forceLatest: !state.userSelectedWeek });
    renderActiveView();

    const pendingInfo = getPendingRecalcInfo();
    if (pendingInfo.pendingWeeks.length > 0 && !state._autoRecalcAttempted) {
      state._autoRecalcAttempted = true;
      try {
        await applyWeeksRecalculation({ autoTriggered: true });
      } catch (err) {
        showMsg(
          $('seg-global-msg'),
          `❌ Error al migrar automáticamente los cortes guardados: ${err?.message || 'Error desconocido.'}`,
          'error'
        );
      }
    }
  }

  // =========================================================================
  // RFC-4180 CSV Parser & Cisco NetAcad Normalization
  // =========================================================================
  function stripAccents(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function normHeader(h) {
    return stripAccents(h).trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function detectDelimiter(text) {
    const sampleLines = text
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0)
      .slice(0, 6);
    let commas = 0;
    let semis = 0;
    for (const line of sampleLines) {
      let inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') inQ = !inQ;
        else if (!inQ) {
          if (ch === ',') commas++;
          else if (ch === ';') semis++;
        }
      }
    }
    return semis > commas ? ';' : ',';
  }

  function parseCsvMatrix(rawText) {
    const text = String(rawText || '').replace(/^\uFEFF/, '');
    const delim = detectDelimiter(text);
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delim) {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') i++;
        row.push(field);
        if (row.some((c) => c.trim() !== '')) rows.push(row);
        row = [];
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        if (row.some((c) => c.trim() !== '')) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
    }
    return rows;
  }

  async function readFileTextSmart(file) {
    const buf = await file.arrayBuffer();
    try {
      const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(buf);
      return utf8;
    } catch {
      return new TextDecoder('iso-8859-1').decode(buf);
    }
  }

  function inferMetaFromFilename(filename) {
    const m = String(filename || '').trim().match(/^CS([1-7])_(\d+)_(ESTATUS|GRADEBOOK)_(\d{8})\.csv$/i);
    if (!m) {
      // Try looser match if user had slightly different filename
      const courseM = String(filename || '').match(/CS?([1-7])/i);
      const typeM = String(filename || '').match(/(ESTATUS|STATUS|GRADEBOOK|CALIFIC)/i);
      const dateM = String(filename || '').match(/(\d{2})(\d{2})(20\d{2})/);
      return {
        course: courseM ? `C${courseM[1]}` : 'C1',
        group: '5',
        type: typeM ? (typeM[1].toUpperCase().startsWith('G') || typeM[1].toUpperCase().startsWith('C') ? 'GRADEBOOK' : 'ESTATUS') : '',
        dateIso: dateM ? `${dateM[3]}-${dateM[2]}-${dateM[1]}` : '',
        matchedStrict: false,
      };
    }
    const dd = m[4].slice(0, 2);
    const mm = m[4].slice(2, 4);
    const yyyy = m[4].slice(4, 8);
    return {
      course: `C${m[1]}`,
      group: m[2],
      type: m[3].toUpperCase(),
      dateIso: `${yyyy}-${mm}-${dd}`,
      matchedStrict: true,
    };
  }

  function findWeekForDate(dateIso) {
    if (!dateIso) return null;
    for (const w of WEEKS_CALENDAR) {
      if (dateIso >= w.start && dateIso <= w.end) return w.week;
    }
    if (dateIso < WEEKS_CALENDAR[0].start) return 1;
    if (dateIso > WEEKS_CALENDAR[WEEKS_CALENDAR.length - 1].end) return 18;
    return null;
  }

  function parseCsvFileObject(fileName, rawText) {
    const matrix = parseCsvMatrix(rawText);
    if (matrix.length < 2) {
      throw new Error(`El archivo "${fileName}" no contiene filas de datos válidas.`);
    }

    // Locate header row (handles Cisco NetAcad metadata banner rows above header if present)
    let headerIdx = 0;
    for (let i = 0; i < Math.min(matrix.length, 6); i++) {
      const joined = matrix[i].map(normHeader).join('|');
      if (joined.includes('correo') || joined.includes('email') || joined.includes('e-mail')) {
        headerIdx = i;
        break;
      }
    }

    const rawHeaders = matrix[headerIdx].map((h) => String(h || '').trim());
    const normHeaders = rawHeaders.map(normHeader);
    const meta = inferMetaFromFilename(fileName);

    const sampleRows = matrix.slice(headerIdx + 1, Math.min(matrix.length, headerIdx + 60));
    const isBooleanFlagVal = (raw) => {
      const v = stripAccents(String(raw || '')).trim().toLowerCase();
      return (
        v === 'yes' ||
        v === 'no' ||
        v === 'si' ||
        v === 'true' ||
        v === 'false' ||
        v === 'verificado' ||
        v === 'no verificado' ||
        v === 'completado' ||
        v === 'completed' ||
        v === 'incomplete' ||
        v === 'incompleto' ||
        v === 'passed' ||
        v === 'failed' ||
        v === 'aprobado' ||
        v === 'reprobado'
      );
    };
    const isNumericLikeVal = (raw) => {
      const v = String(raw || '').trim();
      return /^\d+(?:[.,]\d+)?\s*%?$/.test(v) || /^\d+(?:[.,]\d+)?\s*\/\s*\d+(?:[.,]\d+)?$/.test(v);
    };
    const booleanOnlyCols = new Set();
    for (let i = 0; i < normHeaders.length; i++) {
      let nonEmpty = 0;
      let boolCnt = 0;
      let numCnt = 0;
      for (const sr of sampleRows) {
        const cell = String(sr[i] || '').trim();
        if (!cell || cell === '-' || cell === '—' || cell.toLowerCase() === 'n/a' || cell.toLowerCase() === 'na') continue;
        nonEmpty++;
        if (isBooleanFlagVal(cell)) boolCnt++;
        if (isNumericLikeVal(cell)) numCnt++;
      }
      if (nonEmpty > 0 && boolCnt === nonEmpty && numCnt === 0) {
        booleanOnlyCols.add(i);
      }
    }

    const isPositiveFlag = (raw) => {
      const v = stripAccents(String(raw || '')).trim().toLowerCase();
      return (
        v === 'yes' ||
        v === 'si' ||
        v === 'true' ||
        v === '1' ||
        v === 'cc' ||
        v === 'completed' ||
        v === 'completado' ||
        v === 'curso completado' ||
        v === 'aprobado' ||
        v === 'passed' ||
        v === 'finalizado' ||
        v === 'complete'
      );
    };

    const findCol = (candidates, options = {}) => {
      const exclude = options.exclude || null;
      const skipBooleanCols = Boolean(options.skipBooleanCols);
      const exactOnly = Boolean(options.exactOnly);
      const excludeHeaderTerms = Array.isArray(options.excludeHeaderTerms) ? options.excludeHeaderTerms : null;

      const isEligible = (idx) => {
        if (exclude && exclude.has(idx)) return false;
        if (skipBooleanCols && booleanOnlyCols.has(idx)) return false;
        if (excludeHeaderTerms) {
          const h = normHeaders[idx];
          for (const term of excludeHeaderTerms) {
            if (h.includes(term)) return false;
          }
        }
        return true;
      };

      for (const cand of candidates) {
        for (let i = 0; i < normHeaders.length; i++) {
          if (!isEligible(i)) continue;
          if (normHeaders[i] === cand) return i;
        }
      }
      if (!exactOnly) {
        for (const cand of candidates) {
          for (let i = 0; i < normHeaders.length; i++) {
            if (!isEligible(i)) continue;
            if (normHeaders[i].includes(cand)) return i;
          }
        }
      }
      return -1;
    };

    const emailIdx = findCol(['correo electronico', 'correo', 'email', 'e-mail', 'student email', 'learner email']);
    if (emailIdx === -1) {
      throw new Error(`No se encontró columna de correo electrónico en "${fileName}".`);
    }

    const picked = new Set([emailIdx]);
    const statusColIdx = findCol(['estado', 'estatus', 'status'], { exclude: picked });
    if (statusColIdx !== -1) picked.add(statusColIdx);

    const classGradeIdx = findCol(
      [
        'class grade %',
        'class grade (%)',
        'class grade',
        'calificacion final del curso',
        'calificacion del curso',
        'calificacion total',
        'nota final',
        'porcentaje final',
        'grade %',
      ],
      { exclude: picked, skipBooleanCols: true }
    );
    if (classGradeIdx !== -1) picked.add(classGradeIdx);

    let avgIdx = findCol(
      ['evaluacion (average)', 'evaluation (average)', 'evaluacion promedio', 'evaluation average', 'average', 'promedio'],
      { exclude: picked, skipBooleanCols: true }
    );
    if (avgIdx === -1) {
      avgIdx = findCol(['evaluacion', 'evaluation'], { exclude: picked, skipBooleanCols: true, exactOnly: true });
    }
    if (avgIdx !== -1) picked.add(avgIdx);

    const finalExamIdx = findCol(
      ['examen final del curso', 'curso examen final', 'course final exam', 'examen final', 'final exam', 'final assessment', 'evaluacion final'],
      { exclude: picked, skipBooleanCols: true }
    );
    if (finalExamIdx !== -1) picked.add(finalExamIdx);

    let detectedType = meta.type;
    if (!detectedType) {
      if (classGradeIdx !== -1 || avgIdx !== -1 || finalExamIdx !== -1) detectedType = 'GRADEBOOK';
      else if (statusColIdx !== -1) detectedType = 'ESTATUS';
      else detectedType = 'ESTATUS';
    }

    const nameIdx = findCol(['aprendiz', 'nombre completo', 'alumno', 'student', 'learner', 'full name'], { exclude: picked });
    if (nameIdx !== -1) picked.add(nameIdx);
    const firstNameIdx = findCol(['nombre', 'first name', 'firstname'], { exclude: picked });
    if (firstNameIdx !== -1) picked.add(firstNameIdx);
    const lastNameIdx = findCol(['apellido', 'apellidos', 'last name', 'lastname', 'surname'], { exclude: picked });
    if (lastNameIdx !== -1) picked.add(lastNameIdx);
    const idIdx = findCol(['id de academy', 'id academy', 'academy id', 'sis id', 'student id', 'id'], { exclude: picked });
    if (idIdx !== -1) picked.add(idIdx);
    const verifiedIdx = findCol(['verificado', 'verified', 'cuenta verificada'], { exclude: picked });
    if (verifiedIdx !== -1) picked.add(verifiedIdx);
    const invDateIdx = findCol(['fecha de invitacion', 'invitation date'], { exclude: picked });
    if (invDateIdx !== -1) picked.add(invDateIdx);
    const enrDateIdx = findCol(['fecha de inscripcion', 'enrollment date'], { exclude: picked });
    if (enrDateIdx !== -1) picked.add(enrDateIdx);

    const completedColIdx = findCol(
      ['curso completado', 'course completed', 'course completion', 'completado', 'completed', 'curso aprobado', 'aprobado', 'finalizado'],
      {
        exclude: picked,
        excludeHeaderTerms: ['encuesta', 'survey', 'feedback', 'examen', 'exam', 'quiz', 'modulo', 'module', 'verif'],
      }
    );
    if (completedColIdx !== -1) picked.add(completedColIdx);

    const moduleCols = [];
    if (detectedType === 'GRADEBOOK') {
      for (let i = 0; i < rawHeaders.length; i++) {
        if (picked.has(i) || booleanOnlyCols.has(i)) continue;
        const nh = normHeaders[i];
        if (!nh || nh === 'rol' || nh === 'role' || nh === 'grupo' || nh === 'group' || nh === 'seccion' || nh === 'section') continue;
        moduleCols.push({ idx: i, label: rawHeaders[i] });
      }
    }

    const parsedRows = [];
    for (let r = headerIdx + 1; r < matrix.length; r++) {
      const cols = matrix[r];
      const email = String(cols[emailIdx] || '').trim().toLowerCase();
      if (!email || !email.includes('@')) continue;

      let firstName = firstNameIdx !== -1 && firstNameIdx !== nameIdx ? String(cols[firstNameIdx] || '').trim() : '';
      const lastName = lastNameIdx !== -1 ? String(cols[lastNameIdx] || '').trim() : '';
      let fullName = nameIdx !== -1 ? String(cols[nameIdx] || '').trim() : '';
      if (!fullName && (firstName || lastName)) {
        fullName = `${firstName} ${lastName}`.trim();
      }
      if (!fullName && firstNameIdx !== -1) {
        fullName = String(cols[firstNameIdx] || '').trim();
        firstName = fullName;
      }

      const academyId = idIdx !== -1 ? String(cols[idIdx] || '').trim() : '';

      if (detectedType === 'ESTATUS') {
        const verified = verifiedIdx !== -1 ? normalizeVerified(cols[verifiedIdx] || '') : '';
        const statusRaw = statusColIdx !== -1 ? String(cols[statusColIdx] || '').trim() : '';
        parsedRows.push({
          email,
          name: fullName,
          first_name: firstName,
          last_name: lastName,
          academy_id: academyId,
          verified,
          status: statusRaw,
          invitation_date: invDateIdx !== -1 ? String(cols[invDateIdx] || '').trim() : '',
          enrollment_date: enrDateIdx !== -1 ? String(cols[enrDateIdx] || '').trim() : '',
        });
      } else {
        const modulesObj = {};
        for (const mc of moduleCols) {
          modulesObj[mc.label] = normalizeGrade(cols[mc.idx]);
        }
        const verified = verifiedIdx !== -1 ? normalizeVerified(cols[verifiedIdx] || '') : '';
        const gbCompleted = completedColIdx !== -1 && isPositiveFlag(cols[completedColIdx] || '');
        parsedRows.push({
          email,
          name: fullName,
          first_name: firstName,
          last_name: lastName,
          academy_id: academyId,
          verified,
          class_grade: classGradeIdx !== -1 ? normalizeGrade(cols[classGradeIdx]) : null,
          average: avgIdx !== -1 ? normalizeGrade(cols[avgIdx]) : null,
          final_exam: finalExamIdx !== -1 ? normalizeGrade(cols[finalExamIdx]) : null,
          gradebook_completed: gbCompleted,
          modules: modulesObj,
        });
      }
    }

    return {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      filename: fileName,
      course: meta.course,
      type: detectedType,
      dateIso: meta.dateIso,
      matchedStrict: meta.matchedStrict,
      module_headers: moduleCols.map((m) => m.label),
      rows: parsedRows,
    };
  }

  // =========================================================================
  // Upload Queue UI
  // =========================================================================
  function initUploaderSelectors() {
    const upWeek = $('up-week');
    upWeek.innerHTML = WEEKS_CALENDAR.map(
      (w) => `<option value="${w.week}">${w.label} · ${w.rangeLabel}</option>`
    ).join('');
    upWeek.value = '1';
    $('up-cutoff').value = WEEKS_CALENDAR[0].end;

    upWeek.addEventListener('change', () => {
      const wk = WEEKS_CALENDAR.find((w) => w.week === Number(upWeek.value));
      if (wk) $('up-cutoff').value = wk.end;
      updatePastWeekLockGuard();
    });
  }

  function getMaxSavedWeek() {
    const keys = Object.keys(state.history.weeks || {}).map(Number).filter((n) => n >= 1);
    return keys.length > 0 ? Math.max(...keys) : 0;
  }

  function updatePastWeekLockGuard() {
    const selectedWk = Number($('up-week').value || 1);
    const maxWk = getMaxSavedWeek();
    const wrap = $('up-past-lock-wrap');
    const isFrozen = selectedWk < maxWk && Boolean(state.history.weeks?.[String(selectedWk)]);
    wrap.hidden = !isFrozen;
    wrap.style.display = isFrozen ? 'flex' : 'none';
    if (!isFrozen) $('up-allow-past').checked = false;
  }

  function renderUploadQueue() {
    const wrap = $('up-queue-wrap');
    const tbody = $('up-queue-body');
    const saveBtn = $('btn-save-week');
    if (state.uploadQueue.length === 0) {
      wrap.hidden = true;
      tbody.innerHTML = '';
      saveBtn.disabled = true;
      return;
    }
    wrap.hidden = false;
    saveBtn.disabled = false;

    tbody.innerHTML = state.uploadQueue
      .map((item, idx) => {
        const cOpts = COURSE_KEYS.map(
          (ck) => `<option value="${ck}" ${item.course === ck ? 'selected' : ''}>${COURSE_INFO[ck].short} (${COURSE_INFO[ck].fileTag})</option>`
        ).join('');
        const tOpts = ['ESTATUS', 'GRADEBOOK']
          .map((t) => `<option value="${t}" ${item.type === t ? 'selected' : ''}>${t}</option>`)
          .join('');
        const detail =
          item.type === 'GRADEBOOK'
            ? `${item.module_headers.length} cols evaluación${item.dateIso ? ` · Fecha ${item.dateIso}` : ''}`
            : `Estatus NetAcad${item.dateIso ? ` · Fecha ${item.dateIso}` : ''}`;

        return `
          <tr>
            <td><strong>${ND.esc(item.filename)}</strong></td>
            <td><select class="seg-select" data-q-course="${idx}">${cOpts}</select></td>
            <td><select class="seg-select" data-q-type="${idx}">${tOpts}</select></td>
            <td class="tabular-nums">${item.rows.length} alumnos</td>
            <td style="color:#475569;">${ND.esc(detail)}</td>
            <td><button type="button" class="seg-btn" data-q-del="${idx}" style="height:28px;padding:0 10px;">Quitar</button></td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('[data-q-course]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const i = Number(sel.getAttribute('data-q-course'));
        if (state.uploadQueue[i]) state.uploadQueue[i].course = sel.value;
      });
    });
    tbody.querySelectorAll('[data-q-type]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const i = Number(sel.getAttribute('data-q-type'));
        if (state.uploadQueue[i]) state.uploadQueue[i].type = sel.value;
      });
    });
    tbody.querySelectorAll('[data-q-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = Number(btn.getAttribute('data-q-del'));
        state.uploadQueue.splice(i, 1);
        renderUploadQueue();
      });
    });
  }

  async function handleFilesAdded(fileList) {
    const msgEl = $('upload-msg');
    showMsg(msgEl, '', 'ok');
    const files = Array.from(fileList || []).filter((f) => f.name.toLowerCase().endsWith('.csv') || f.type.includes('csv'));
    if (files.length === 0) {
      showMsg(msgEl, 'Selecciona únicamente archivos .csv exportados de Cisco NetAcad.', 'warn');
      return;
    }

    let firstDate = '';
    const errors = [];
    for (const file of files) {
      try {
        const rawText = await readFileTextSmart(file);
        const parsed = parseCsvFileObject(file.name, rawText);
        if (parsed.rows.length === 0) {
          errors.push(`${file.name}: 0 filas válidas con correo.`);
          continue;
        }
        // Replace duplicate filename in queue
        state.uploadQueue = state.uploadQueue.filter((q) => q.filename !== parsed.filename);
        state.uploadQueue.push(parsed);
        if (!firstDate && parsed.dateIso) firstDate = parsed.dateIso;
      } catch (err) {
        errors.push(err.message || `Error leyendo ${file.name}`);
      }
    }

    if (firstDate) {
      $('up-cutoff').value = firstDate;
      const inferredWk = findWeekForDate(firstDate);
      if (inferredWk) {
        $('up-week').value = String(inferredWk);
        updatePastWeekLockGuard();
      }
    }

    renderUploadQueue();
    if (errors.length > 0) {
      showMsg(msgEl, errors.join(' | '), 'error');
    } else {
      showMsg(msgEl, `Se procesaron ${state.uploadQueue.length} archivo(s) CSV listos para guardar.`, 'ok');
    }
  }

  // =========================================================================
  // Helper computations across saved weeks
  // =========================================================================
  function getSavedWeekNumbers() {
    return Object.keys(state.history.weeks || {})
      .map(Number)
      .filter((n) => n >= 1 && n <= 18)
      .sort((a, b) => a - b);
  }

  function syncWeekSelectors(options) {
    const opts = options || {};
    const sel = $('sel-active-week');
    const saved = getSavedWeekNumbers();
    if (saved.length === 0) {
      sel.innerHTML = '<option value="0">Sin semanas cargadas</option>';
      state.activeWeek = 0;
      const maxWk = 0;
      $('up-week').value = String(maxWk + 1);
      const nextWkMeta = WEEKS_CALENDAR.find((w) => w.week === 1);
      if (nextWkMeta) $('up-cutoff').value = nextWkMeta.end;
    } else {
      sel.innerHTML = saved
        .map((wNum) => {
          const wk = state.history.weeks[String(wNum)];
          return `<option value="${wNum}">Sem ${wNum} (${ND.esc(wk.cutoff_date || '')})</option>`;
        })
        .join('');
      const shouldSelectLatest = Boolean(opts.forceLatest) || !state.userSelectedWeek || !saved.includes(state.activeWeek);
      if (shouldSelectLatest) {
        state.activeWeek = saved[saved.length - 1];
      }
      sel.value = String(state.activeWeek);

      const nextSuggested = Math.min(18, saved[saved.length - 1] + 1);
      if (state.uploadQueue.length === 0) {
        $('up-week').value = String(nextSuggested);
        const wkMeta = WEEKS_CALENDAR.find((w) => w.week === nextSuggested);
        if (wkMeta) $('up-cutoff').value = wkMeta.end;
      }
    }
    updatePastWeekLockGuard();
  }

  function getActiveWeekObj() {
    if (!state.activeWeek) return null;
    return state.history.weeks?.[String(state.activeWeek)] || null;
  }

  function getStatusMeta(statusStr) {
    return STATUS_LIST.find((s) => s.key === statusStr) || { key: statusStr || 'Sin dato', label: statusStr || 'Sin dato', color: '#64748B', cls: 'st-inactivo' };
  }

  function getAlertClass(alertStr) {
    if (alertStr === 'En tiempo') return 'al-entiempo';
    if (alertStr === 'Rezagado') return 'al-rezagado';
    return 'al-critico';
  }

  function getTrafficClass(grade) {
    if (grade === null || grade === undefined || !Number.isFinite(Number(grade))) return '';
    const g = Number(grade);
    if (g >= 70) return 'gr-green';
    if (g > 0) return 'gr-amber';
    return 'gr-red';
  }

  function getMasterSortedStudents(weekObj, options) {
    const opts = options || {};
    const includeC7 = opts.includeC7 === undefined ? isIncludeC7() : Boolean(opts.includeC7);
    const roster = state.history.roster || {};
    const studentsMap = weekObj?.students || {};
    const emails = opts.snapshotOnly
      ? new Set(Object.keys(studentsMap))
      : new Set([...Object.keys(roster), ...Object.keys(studentsMap)]);
    const numericModulesByCourse = weekObj ? getCourseNumericModulesMapClient(weekObj) : {};
    const cutoffDate = weekObj?.cutoff_date || WEEKS_CALENDAR[0].end;
    const wkNum = Number(weekObj?.week || 0);
    const wkLabel = wkNum ? `Sem ${wkNum}` : '';
    const desertionByWeek = wkNum
      ? opts.desertionTracker || buildDesertionTracker(wkNum, includeC7, opts.rulesConfig || state.rulesConfig)
      : {};
    const wkDesertionMap = wkNum ? desertionByWeek[String(wkNum)] || {} : {};
    const list = [];
    for (const email of emails) {
      const r = roster[email] || {};
      const st = studentsMap[email] || null;
      const evalCourses = {};
      const compWeeks = opts.snapshotOnly ? {} : Object.assign({}, r.completion_weeks || {});

      if (st && st.courses) {
        for (const ck of COURSE_KEYS) {
          const origC = st.courses[ck];
          if (!origC) continue;
          const evalRes = shouldPromoteCourseToCC(origC, numericModulesByCourse[ck] || []);
          const promoteCode = evalRes.promote ? 'CC' : (!origC.code || origC.code === '-') && getEffectiveCourseGrade(origC) !== null ? 'IC' : origC.code;
          evalCourses[ck] =
            evalRes.needsBackfill || evalRes.promote || promoteCode !== origC.code
              ? Object.assign({}, origC, {
                  class_grade: evalRes.needsBackfill ? evalRes.backfilledCg : origC.class_grade,
                  code: promoteCode,
                  status_raw: evalRes.promote ? 'CURSO COMPLETADO' : promoteCode === 'IC' && !origC.status_raw ? 'INSCRITO' : origC.status_raw,
                })
              : origC;
          if (evalCourses[ck].code === 'CC' && wkLabel && !compWeeks[ck]) {
            compWeeks[ck] = wkLabel;
          }
        }
      }

      const desertionInfo = wkDesertionMap[email] || null;
      const liveMetrics = st
        ? classifyStudentWeekClient(
            {
              verified: opts.snapshotOnly ? st.verified || '' : st.verified || r.verified || '',
              courses: evalCourses,
            },
            cutoffDate,
            { includeC7, desertionInfo }
          )
        : null;

      const globalStats = computeGlobalProgramStats({ courses: evalCourses }, includeC7);
      const isDeserted = Boolean(liveMetrics && liveMetrics.status_operativo === 'Desertaron');
      const stagnantWeeks = liveMetrics ? Number(liveMetrics.desertion_stagnant_weeks || 0) : 0;

      list.push({
        email,
        name: st?.name || r.name || email,
        academy_id: st?.academy_id || r.academy_id || '',
        verified: opts.snapshotOnly ? st?.verified || '' : st?.verified || r.verified || '',
        status_operativo: liveMetrics ? liveMetrics.status_operativo : 'Ausente',
        alert: liveMetrics ? liveMetrics.alert : 'Crítico',
        evaluated_count: liveMetrics ? liveMetrics.evaluated_count : 0,
        avg_grade: liveMetrics ? liveMetrics.avg_grade : 0,
        global_sum: globalStats.sumaTotal,
        global_avg: globalStats.promGlobal,
        global_sum_7: globalStats.sumaTotal,
        global_avg_7: globalStats.promGlobal,
        calc_divisor: globalStats.divisor,
        max_pts: globalStats.maxPts,
        concluidos_count: globalStats.concluidosCount,
        started_count: globalStats.startedCount,
        c7_concluded: globalStats.c7Concluded,
        is_deserted: isDeserted,
        desertion_stagnant_weeks: stagnantWeeks,
        desertion_label: isDeserted ? `Sí (${stagnantWeeks} sem)` : 'No',
        courses: evalCourses,
        completion_weeks: compWeeks,
      });
    }
    list.sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
    return list;
  }

  function getRecoveryPromTrafficClass(grade) {
    if (grade === null || grade === undefined || !Number.isFinite(Number(grade))) return 'gr-red';
    const g = Number(grade);
    if (g >= 70) return 'gr-green';
    if (g >= 60) return 'gr-amber';
    return 'gr-red';
  }

  function computeRecoveries(options) {
    const opts = options || {};
    const includeC7 = opts.includeC7 === undefined ? isIncludeC7() : Boolean(opts.includeC7);
    const divisor = includeC7 ? COURSE_KEYS.length : COURSE_KEYS_NO_C7.length;
    const saved = getSavedWeekNumbers();
    const events = [];
    const byWeek = [];
    if (saved.length < 2) {
      return { events, byWeek };
    }

    const activeWk = Number(state.activeWeek || saved[saved.length - 1] || 0);
    const normByWeekCache = {};
    const getNormMap = (wkNum) => {
      const k = String(wkNum);
      if (!normByWeekCache[k]) {
        const wkObj = state.history.weeks?.[k];
        const map = {};
        if (wkObj) {
          for (const st of getMasterSortedStudents(wkObj, { snapshotOnly: true, includeC7 })) {
            map[st.email] = st;
          }
        }
        normByWeekCache[k] = map;
      }
      return normByWeekCache[k];
    };

    for (let i = 1; i < saved.length; i++) {
      const prevWk = saved[i - 1];
      const currWk = saved[i];
      const prevObj = state.history.weeks[String(prevWk)];
      const currObj = state.history.weeks[String(currWk)];
      const prevStudents = prevObj?.students || {};
      const currStudents = currObj?.students || {};

      let weekRecCount = 0;
      let nonActivePrevCount = 0;

      for (const [email, prevSt] of Object.entries(prevStudents)) {
        const prevStatus = prevSt.status_operativo || '';
        if (prevStatus && prevStatus !== 'Activo' && prevStatus !== 'Concluido') {
          nonActivePrevCount++;
          const currSt = currStudents[email];
          if (currSt && (currSt.status_operativo === 'Activo' || currSt.status_operativo === 'Concluido')) {
            weekRecCount++;
            const refSt =
              (activeWk && activeWk >= currWk ? getNormMap(activeWk)[email] : null) ||
              getNormMap(currWk)[email] ||
              getNormMap(activeWk)[email] ||
              null;
            const courses = refSt?.courses || currSt.courses || {};
            const gs = refSt
              ? { concluidosCount: Number(refSt.concluidos_count || 0), promGlobal: Number(refSt.global_avg || 0) }
              : computeGlobalProgramStats({ courses }, includeC7);
            const courseGrades = {};
            for (const ck of COURSE_KEYS) {
              courseGrades[ck] = getEffectiveCourseGrade(courses[ck]);
            }
            events.push({
              email,
              name: refSt?.name || currSt.name || prevSt.name || state.history.roster?.[email]?.name || email,
              weekNum: currWk,
              weekLabel: `Sem ${currWk}`,
              cutoffDate: currObj.cutoff_date || '',
              prevWeekLabel: `Sem ${prevWk}`,
              prevStatus,
              currStatus: refSt?.status_operativo || currSt.status_operativo || 'Activo',
              concluidos_count: gs.concluidosCount,
              divisor,
              prom_global: gs.promGlobal,
              courses,
              courseGrades,
            });
          }
        }
      }
      byWeek.push({
        weekNum: currWk,
        weekLabel: `Sem ${currWk}`,
        prevWeekLabel: `Sem ${prevWk}`,
        cutoffDate: currObj.cutoff_date || '',
        nonActivePrevCount,
        recoveredCount: weekRecCount,
        ratePct: nonActivePrevCount > 0 ? Math.round((weekRecCount / nonActivePrevCount) * 1000) / 10 : 0,
      });
    }
    events.sort((a, b) => b.weekNum - a.weekNum || a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
    return { events, byWeek };
  }

  function renderPaginationHtml(totalItems, page, pageSize, prefix) {
    const isAll = pageSize === 'all' || Number(pageSize) <= 0;
    const effectiveSize = isAll ? Math.max(1, totalItems) : Number(pageSize);
    const totalPages = isAll ? 1 : Math.max(1, Math.ceil(totalItems / effectiveSize));
    const safePage = isAll ? 1 : Math.min(Math.max(1, page), totalPages);
    const startIdx = totalItems === 0 ? 0 : (safePage - 1) * effectiveSize + 1;
    const endIdx = isAll ? totalItems : Math.min(totalItems, safePage * effectiveSize);
    return `
      <div class="seg-pager">
        <div>Mostrando <strong class="tabular-nums">${startIdx}–${endIdx}</strong> de <strong class="tabular-nums">${totalItems}</strong> registros${isAll && totalItems > 0 ? ' (Todos visibles)' : ''}</div>
        <div style="display:flex;align-items:center;gap:6px;">
          <button type="button" class="seg-btn" data-page-act="${prefix}:prev" ${safePage <= 1 ? 'disabled' : ''}>← Anterior</button>
          <span class="tabular-nums">Página <strong>${safePage}</strong> / ${totalPages}</span>
          <button type="button" class="seg-btn" data-page-act="${prefix}:next" ${safePage >= totalPages ? 'disabled' : ''}>Siguiente →</button>
        </div>
      </div>
    `;
  }

  function renderEmptyState() {
    return `
      <div class="seg-empty">
        <h3>Aún no hay cortes semanales guardados</h3>
        <p style="max-width:560px;margin:0 auto 16px;">
          Haz clic en <strong>+ Cargar Semana</strong> para subir uno o varios archivos CSV de Cisco NetAcad
          (<code>CS1_5_ESTATUS_...</code>, <code>CS4_5_GRADEBOOK_...</code>) y generar automáticamente el Concentrado Maestro.
        </p>
        <button type="button" id="btn-empty-open-upload" class="seg-btn seg-btn-primary">+ Cargar primera semana</button>
      </div>
    `;
  }

  // =========================================================================
  // SVG Donut Chart Builder & Audit Engine
  // =========================================================================
  function buildDonutSvg(segments, total) {
    const size = 210;
    const cx = size / 2;
    const cy = size / 2;
    const r = 74;
    const strokeW = 30;
    const circ = 2 * Math.PI * r;

    if (!total) {
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Sin datos de distribución">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#E2E8F0" stroke-width="${strokeW}"></circle>
          <text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="14" font-weight="700" fill="#64748B">0 alumnos</text>
        </svg>
      `;
    }

    const positiveSegs = (segments || []).filter((s) => Number(s.count || 0) > 0);
    let offset = 0;
    const arcs = [];
    for (const seg of positiveSegs) {
      const val = Number(seg.count || 0);
      const frac = val / total;
      const len = frac * circ;
      const gap = positiveSegs.length > 1 ? 1.5 : 0;
      const keyAttr = seg.key ? ` data-kpi-key="${ND.esc(seg.key)}" style="cursor:pointer;"` : '';
      arcs.push(
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${seg.color}" stroke-width="${strokeW}" ` +
          `stroke-dasharray="${Math.max(0.5, len - gap).toFixed(2)} ${circ.toFixed(2)}" ` +
          `stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"${keyAttr}>` +
          `<title>${ND.esc(seg.label)}: ${val} (${(frac * 100).toFixed(1)}%) — Haz clic para ver lista</title></circle>`
      );
      offset += len;
    }

    return `
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Distribución de estatus de alumnos">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#F1F5F9" stroke-width="${strokeW}"></circle>
        ${arcs.join('')}
        <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="24" font-weight="800" fill="#0F172A">${total}</text>
        <text x="${cx}" y="${cy + 15}" text-anchor="middle" font-size="11" font-weight="700" fill="#475569">Asignados</text>
      </svg>
    `;
  }

  function computeWeekAuditData(weekObj, options) {
    const opts = options || {};
    const includeC7 = opts.includeC7 === undefined ? isIncludeC7() : Boolean(opts.includeC7);
    const divisor = includeC7 ? COURSE_KEYS.length : COURSE_KEYS_NO_C7.length;
    const studentsMap = weekObj?.students || {};
    const studentsEntries = Object.entries(studentsMap);
    const cutoffDate = weekObj?.cutoff_date || WEEKS_CALENDAR[0].end;
    const wkNum = Number(weekObj?.week || 0);
    const rulesConfig = opts.rulesConfig || state.rulesConfig;
    const desertionByWeek = wkNum
      ? opts.desertionTracker || buildDesertionTracker(wkNum, includeC7, rulesConfig)
      : {};
    const wkDesertionMap = wkNum ? desertionByWeek[String(wkNum)] || {} : {};
    const statusCounts = {
      Concluido: 0,
      Activo: 0,
      Desertaron: 0,
      Inactivo: 0,
      'Inscrito pendiente': 0,
      Ausente: 0,
      'Baja temporal o definitiva': 0,
    };

    let activosEnTiempo = 0;
    let activosEnRiesgo = 0;
    let originClassGrade = 0;
    let originCCOnly = 0;
    let originPartialOnly = 0;
    let withCC = 0;
    let withClassGradeGt0 = 0;
    let withPartialGt0 = 0;
    let globalSumAcc = 0;
    let concluidosAlumnos = 0;
    let inconclusosAlumnos = 0;
    let inconclusosConAvance = 0;
    let inconclusosSinAvance = 0;

    const numericModulesByCourse = getCourseNumericModulesMapClient(weekObj);
    let pendingPromotions = 0;
    let missingBackfill = 0;

    const courseStats = {};
    for (const ck of COURSE_KEYS) {
      courseStats[ck] = { CC: 0, IC: 0, IV: 0, DB: 0, evalCnt: 0, evalSum: 0, globalCnt: 0, globalSum: 0, evalAvg: null, globalAvg: null };
    }

    for (const [email, st] of studentsEntries) {
      const evalCourses = {};
      for (const ck of COURSE_KEYS) {
        const origC = st.courses?.[ck];
        if (!origC) continue;
        const evalRes = shouldPromoteCourseToCC(origC, numericModulesByCourse[ck] || []);
        if (evalRes.needsBackfill) missingBackfill++;
        if (evalRes.promote) pendingPromotions++;
        const promoteCode = evalRes.promote ? 'CC' : (!origC.code || origC.code === '-') && getEffectiveCourseGrade(origC) !== null ? 'IC' : origC.code;
        if (promoteCode !== origC.code && !evalRes.promote) pendingPromotions++;
        evalCourses[ck] =
          evalRes.needsBackfill || evalRes.promote || promoteCode !== origC.code
            ? Object.assign({}, origC, {
                class_grade: evalRes.needsBackfill ? evalRes.backfilledCg : origC.class_grade,
                code: promoteCode,
                status_raw: evalRes.promote ? 'CURSO COMPLETADO' : promoteCode === 'IC' && !origC.status_raw ? 'INSCRITO' : origC.status_raw,
              })
            : origC;
      }

      const m = classifyStudentWeekClient(
        Object.assign({}, st, { courses: evalCourses }),
        cutoffDate,
        { includeC7, desertionInfo: wkDesertionMap[email] || null }
      );
      const gs = computeGlobalProgramStats({ courses: evalCourses }, includeC7);
      globalSumAcc += gs.promGlobal;

      if (gs.concluidosCount === divisor) {
        concluidosAlumnos++;
      } else {
        inconclusosAlumnos++;
        if (gs.concluidosCount >= 1) inconclusosConAvance++;
        else inconclusosSinAvance++;
      }

      statusCounts[m.status_operativo] = (statusCounts[m.status_operativo] || 0) + 1;
      if (m.has_cc) withCC++;
      if (m.has_class_grade_gt0) withClassGradeGt0++;
      if (m.has_partial_gt0) withPartialGt0++;

      if (m.status_operativo === 'Activo') {
        if (m.alert === 'En tiempo') activosEnTiempo++;
        else activosEnRiesgo++;

        if (m.has_class_grade_gt0) originClassGrade++;
        else if (m.has_cc) originCCOnly++;
        else if (m.has_partial_gt0) originPartialOnly++;
      }

      for (const ck of COURSE_KEYS) {
        const c = evalCourses[ck];
        if (!c) continue;
        const code = c.code || '-';
        if (code === 'CC' || code === 'IC' || code === 'IV' || code === 'DB') {
          courseStats[ck][code]++;
        }
        const gf = getEffectiveCourseGrade(c);
        if (gf !== null) {
          courseStats[ck].globalSum += gf;
          courseStats[ck].globalCnt++;
          if (gf > 0) {
            courseStats[ck].evalSum += gf;
            courseStats[ck].evalCnt++;
          }
        }
      }
    }

    for (const ck of COURSE_KEYS) {
      const cs = courseStats[ck];
      cs.evalAvg = cs.evalCnt > 0 ? Math.round((cs.evalSum / cs.evalCnt) * 10) / 10 : null;
      cs.globalAvg = cs.globalCnt > 0 ? Math.round((cs.globalSum / cs.globalCnt) * 10) / 10 : null;
    }

    const total = studentsEntries.length;
    const savedSummary = weekObj?.summary || {};
    const savedCounts = weekObj?.status_counts || {};
    const savedHasLegacy = Number(savedCounts['En riesgo / Rezagado'] || 0) > 0;
    const isRulesMigrated =
      Number(weekObj?.rules_version || 0) >= CURRENT_RULES_VERSION ||
      Number(weekObj?.integrity_migrated || 0) >= CURRENT_RULES_VERSION;
    const needsRecalc =
      total > 0 &&
      (!isRulesMigrated ||
        savedHasLegacy ||
        savedSummary.activos_en_tiempo === undefined);

    return {
      total,
      includeC7,
      divisor,
      cutoffDate,
      statusCounts,
      concluidosAlumnos,
      inconclusosAlumnos,
      inconclusosConAvance,
      inconclusosSinAvance,
      activosTotal: statusCounts.Activo,
      desertaron: statusCounts.Desertaron,
      activosEnTiempo,
      activosEnRiesgo,
      avgGlobalMean: total > 0 ? Math.round((globalSumAcc / total) * 10) / 10 : 0,
      concluidosTotal: concluidosAlumnos,
      inactivos: statusCounts.Inactivo,
      inscritosPendientes: statusCounts['Inscrito pendiente'],
      ausentes: statusCounts.Ausente,
      inconclusos: inconclusosAlumnos,
      conBaja: statusCounts['Baja temporal o definitiva'],
      originClassGrade,
      originCCOnly,
      originPartialOnly,
      withCC,
      withClassGradeGt0,
      withPartialGt0,
      courseStats,
      savedSummary,
      savedCounts,
      pendingPromotions,
      missingBackfill,
      needsRecalc,
    };
  }

  // =========================================================================
  // VISTA 1: Tablero Ejecutivo (Resumen Semanal)
  // =========================================================================
  function renderVistaEjecutivo(container) {
    const weekObj = getActiveWeekObj();
    if (!weekObj) {
      container.innerHTML = renderEmptyState();
      const emptyBtn = $('btn-empty-open-upload');
      if (emptyBtn) emptyBtn.addEventListener('click', () => ($('seg-uploader').hidden = false));
      return;
    }

    const includeC7 = isIncludeC7();
    const divisor = includeC7 ? COURSE_KEYS.length : COURSE_KEYS_NO_C7.length;
    const modeLabel = includeC7 ? 'Con Examen (C1–C7)' : 'Sin Examen (C1–C6)';
    const savedWeeks = getSavedWeekNumbers();
    const maxSavedWeek = savedWeeks.length ? savedWeeks[savedWeeks.length - 1] : Number(weekObj.week || 0);
    const sharedDesertionTracker = buildDesertionTracker(maxSavedWeek, includeC7, state.rulesConfig);
    const audit = computeWeekAuditData(weekObj, { includeC7, desertionTracker: sharedDesertionTracker });
    const total = audit.total;
    const cutoffDate = audit.cutoffDate;
    const conclPct = total ? ((audit.concluidosAlumnos / total) * 100).toFixed(1) : '0.0';
    const inconcPct = total ? ((audit.inconclusosAlumnos / total) * 100).toFixed(1) : '0.0';
    const desThreshold = state.rulesConfig.desertionWeeksThreshold;

    const kpisHtml = `
      <div class="seg-kpi-section">
        <div class="seg-kpi-section-head">
          <h3 class="seg-kpi-section-title">Avance de Conclusión · ${ND.esc(modeLabel)}</h3>
          <span class="seg-kpi-section-note tabular-nums">Concluidos (${audit.concluidosAlumnos}) + Inconclusos (${audit.inconclusosAlumnos}) = <strong>${total}</strong> asignados</span>
        </div>
        <div class="seg-kpis-3">
          <button type="button" class="seg-kpi" data-kpi-key="all" title="Haz clic para ver los ${total} estudiantes asignados">
            <div>
              <div class="seg-kpi-lbl">Total de estudiantes asignados</div>
              <div class="seg-kpi-val tabular-nums">${total}</div>
              <div class="seg-kpi-sub">Corte Sem ${state.activeWeek} · Prom. Global (${divisor}): <strong class="tabular-nums">${audit.avgGlobalMean.toFixed(1)}%</strong></div>
            </div>
            <div class="seg-kpi-hint"><span>👁️ Ver lista</span><span>→</span></div>
          </button>
          <button type="button" class="seg-kpi kpi-teal" data-kpi-key="Concluido" style="border-color:#99F6E4;background:#F0FDFA;" title="Haz clic para ver los ${audit.concluidosAlumnos} estudiantes con ${divisor}/${divisor} concluidos">
            <div>
              <div class="seg-kpi-lbl" style="color:#0F766E;">🎓 Total de estudiantes concluidos</div>
              <div class="seg-kpi-val tabular-nums">${audit.concluidosAlumnos}</div>
              <div class="seg-kpi-sub"><strong class="tabular-nums">${conclPct}%</strong> del padrón · Meta: ${divisor}/${divisor} (${ND.esc(modeLabel)})</div>
            </div>
            <div class="seg-kpi-hint"><span>👁️ Ver lista</span><span>→</span></div>
          </button>
          <button type="button" class="seg-kpi kpi-violet" data-kpi-key="Inconcluso" style="border-color:#DDD6FE;" title="Haz clic para ver los ${audit.inconclusosAlumnos} estudiantes inconclusos (&lt;${divisor} cursos)">
            <div>
              <div class="seg-kpi-lbl" style="color:#5B21B6;">⏳ Total de estudiantes inconclusos</div>
              <div class="seg-kpi-val tabular-nums">${audit.inconclusosAlumnos}</div>
              <div class="seg-kpi-sub">Con avance parcial: <strong class="tabular-nums">${audit.inconclusosConAvance}</strong> · Sin avance / Otros: <strong class="tabular-nums">${audit.inconclusosSinAvance}</strong></div>
            </div>
            <div class="seg-kpi-hint"><span>👁️ Ver lista</span><span>→</span></div>
          </button>
        </div>
      </div>

      <div class="seg-kpi-section">
        <div class="seg-kpi-section-head">
          <h3 class="seg-kpi-section-title">Estatus Operativo · Desglose Mutuamente Excluyente</h3>
          <span class="seg-kpi-section-note tabular-nums">Concluidos + Estatus Operativo = <strong>${total}</strong> (100% del padrón) · Criterio deserción: ≥ ${desThreshold} sem sin avance</span>
        </div>
        <div class="seg-kpis" style="grid-template-columns:repeat(auto-fit,minmax(195px,1fr));margin-bottom:0;">
          <button type="button" class="seg-kpi kpi-green" data-kpi-key="Activo" title="Haz clic para ver los ${audit.activosTotal} estudiantes activos en progreso (&lt;${divisor} concluidos)">
            <div>
              <div class="seg-kpi-lbl">Total de estudiantes activos</div>
              <div class="seg-kpi-val tabular-nums">${audit.activosTotal}</div>
              <div class="seg-kpi-sub">En tiempo (≥70%): <strong class="tabular-nums">${audit.activosEnTiempo}</strong> · En riesgo (&lt;70%): <strong class="tabular-nums">${audit.activosEnRiesgo}</strong></div>
            </div>
            <div class="seg-kpi-hint"><span>👁️ Ver lista</span><span>→</span></div>
          </button>
          <button type="button" class="seg-kpi kpi-desert" data-kpi-key="Desertaron" style="border-color:#FBCFE8;background:#FDF2F8;" title="Haz clic para ver los ${audit.desertaron} estudiantes que desertaron (≥${desThreshold} semanas sin avance)">
            <div>
              <div class="seg-kpi-lbl" style="color:#9D174D;">🚪 Total de estudiantes que desertaron</div>
              <div class="seg-kpi-val tabular-nums">${audit.desertaron}</div>
              <div class="seg-kpi-sub">≥${desThreshold} sem sin avance · ${total ? ((audit.desertaron / total) * 100).toFixed(1) : '0.0'}% del padrón</div>
            </div>
            <div class="seg-kpi-hint"><span>👁️ Ver lista</span><span>→</span></div>
          </button>
          <button type="button" class="seg-kpi kpi-amber" data-kpi-key="Inactivo" title="Haz clic para ver los ${audit.inactivos} estudiantes inactivos">
            <div>
              <div class="seg-kpi-lbl">Total de estudiantes inactivos</div>
              <div class="seg-kpi-val tabular-nums">${audit.inactivos}</div>
              <div class="seg-kpi-sub">0 CC y 0.0% en todo · ${total ? ((audit.inactivos / total) * 100).toFixed(1) : '0.0'}%</div>
            </div>
            <div class="seg-kpi-hint"><span>👁️ Ver lista</span><span>→</span></div>
          </button>
          <button type="button" class="seg-kpi kpi-amber" data-kpi-key="Ausente" title="Haz clic para ver los ${audit.ausentes} estudiantes ausentes">
            <div>
              <div class="seg-kpi-lbl">Total de estudiantes ausentes</div>
              <div class="seg-kpi-val tabular-nums" style="color:#C2410C;">${audit.ausentes}</div>
              <div class="seg-kpi-sub">Solo invitados sin acceso</div>
            </div>
            <div class="seg-kpi-hint"><span>👁️ Ver lista</span><span>→</span></div>
          </button>
          <button type="button" class="seg-kpi kpi-red" data-kpi-key="Baja temporal o definitiva" title="Haz clic para ver los ${audit.conBaja} estudiantes con baja formal">
            <div>
              <div class="seg-kpi-lbl">Total de estudiantes con baja</div>
              <div class="seg-kpi-val tabular-nums">${audit.conBaja}</div>
              <div class="seg-kpi-sub">Baja temporal/definitiva (ESTATUS)</div>
            </div>
            <div class="seg-kpi-hint"><span>👁️ Ver lista</span><span>→</span></div>
          </button>
          <button type="button" class="seg-kpi kpi-blue" data-kpi-key="Inscrito pendiente" title="Haz clic para ver los ${audit.inscritosPendientes} inscritos pendientes">
            <div>
              <div class="seg-kpi-lbl">Inscritos pendientes</div>
              <div class="seg-kpi-val tabular-nums">${audit.inscritosPendientes}</div>
              <div class="seg-kpi-sub">Sin verificación/actividad</div>
            </div>
            <div class="seg-kpi-hint"><span>👁️ Ver lista</span><span>→</span></div>
          </button>
        </div>
      </div>
    `;

    const donutSegments = [
      { key: 'Concluido', label: `Concluido (${divisor}/${divisor})`, color: '#0D9488', count: audit.concluidosAlumnos },
      { key: 'Activo', label: `Activo (en progreso <${divisor})`, color: '#16A34A', count: audit.activosTotal },
      { key: 'Desertaron', label: 'Desertaron', color: '#BE185D', count: audit.desertaron },
      { key: 'Inactivo', label: 'Inactivo', color: '#64748B', count: audit.inactivos },
      { key: 'Inscrito pendiente', label: 'Inscrito pendiente', color: '#2563EB', count: audit.inscritosPendientes },
      { key: 'Ausente', label: 'Ausente', color: '#EA580C', count: audit.ausentes },
      { key: 'Baja temporal o definitiva', label: 'Baja temporal o definitiva', color: '#DC2626', count: audit.conBaja },
    ];

    const legendHtml = donutSegments
      .map((seg) => {
        const cnt = Number(seg.count || 0);
        const pct = total > 0 ? ((cnt / total) * 100).toFixed(1) : '0.0';
        return `
          <button type="button" class="seg-legend-row" data-kpi-key="${ND.esc(seg.key)}" title="Haz clic para ver los ${cnt} alumnos de ${ND.esc(seg.label)}">
            <div class="seg-legend-left">
              <span class="seg-swatch" style="background:${seg.color};"></span>
              <span>${ND.esc(seg.label)}</span>
            </div>
            <div class="tabular-nums"><strong>${cnt}</strong> <span style="color:#64748B;">(${pct}%)</span></div>
          </button>
        `;
      })
      .join('');

    const cronoRows = COURSE_KEYS.map((ck) => {
      const c = COURSE_INFO[ck];
      const cs = audit.courseStats[ck] || {};
      const isExcludedC7 = !includeC7 && ck === 'C7';
      let dynamicState = 'En curso';
      let badgeCls = 'al-entiempo';
      if (cutoffDate < c.start) {
        dynamicState = 'Próximo';
        badgeCls = 'st-pendiente';
      } else if (cutoffDate <= c.end) {
        dynamicState = 'En curso';
        badgeCls = 'al-entiempo';
      } else if (cutoffDate <= PROGRAM_FINAL_CLOSE) {
        dynamicState = 'Periodo extendido';
        badgeCls = 'al-rezagado';
      } else {
        dynamicState = 'Finalizado';
        badgeCls = 'st-inactivo';
      }
      const avgCell =
        cs.evalAvg !== null && cs.evalAvg !== undefined
          ? `<strong>${cs.evalAvg.toFixed(1)}%</strong><div style="font-size:0.7rem;color:#64748B;">${cs.evalCnt} eval. · Global: ${cs.globalAvg !== null ? cs.globalAvg.toFixed(1) : '0.0'}%</div>`
          : cs.globalAvg !== null && cs.globalAvg !== undefined
          ? `0.0%<div style="font-size:0.7rem;color:#64748B;">0 eval. &gt;0% · Global: ${cs.globalAvg.toFixed(1)}%</div>`
          : '—';

      const exclBadge = isExcludedC7 ? '<span class="seg-c7-excl-badge">Excluido del promedio</span>' : '';

      return `
        <tr class="${isExcludedC7 ? 'seg-row-c7-excluded' : ''}">
          <td><strong>${ND.esc(c.short)}</strong> · ${ND.esc(c.name)}${exclBadge}</td>
          <td class="tabular-nums">${ND.esc(c.weeksLabel)}</td>
          <td><span class="st-cell ${badgeCls}">${dynamicState}</span></td>
          <td class="tabular-nums">${Number(cs.CC || 0)}</td>
          <td class="tabular-nums">${Number(cs.IC || 0)}</td>
          <td class="tabular-nums">${avgCell}</td>
        </tr>
      `;
    }).join('');

    const histRows = savedWeeks
      .map((wNum) => {
        const w = state.history.weeks[String(wNum)];
        const wAudit = computeWeekAuditData(w, { includeC7, desertionTracker: sharedDesertionTracker });
        const tot = wAudit.total;
        const filesCount = Array.isArray(w.files_meta) ? w.files_meta.length : 0;
        const isCur = wNum === state.activeWeek;
        return `
          <tr ${isCur ? 'style="background:#F0FDF4;"' : ''}>
            <td><strong>Sem ${wNum}</strong> ${isCur ? '(Corte actual)' : ''}</td>
            <td class="tabular-nums">${ND.esc(w.cutoff_date || '')}</td>
            <td class="tabular-nums"><strong>${tot}</strong></td>
            <td class="tabular-nums" style="color:#166534;font-weight:700;">${wAudit.activosTotal}</td>
            <td class="tabular-nums" style="color:#B45309;">${wAudit.activosEnRiesgo}</td>
            <td class="tabular-nums">${wAudit.inactivos}</td>
            <td class="tabular-nums" style="color:#0F766E;font-weight:700;">${wAudit.concluidosAlumnos}</td>
            <td class="tabular-nums" style="color:#6D28D9;font-weight:700;">${wAudit.inconclusosAlumnos}</td>
            <td class="tabular-nums" style="color:#BE185D;font-weight:700;">${wAudit.desertaron}</td>
            <td class="tabular-nums">${wAudit.ausentes}</td>
            <td class="tabular-nums">${wAudit.conBaja}</td>
            <td class="tabular-nums">${wAudit.inscritosPendientes}</td>
            <td class="tabular-nums">${filesCount} CSV(s)</td>
          </tr>
        `;
      })
      .join('');

    container.innerHTML = `
      ${kpisHtml}
      <div class="seg-exec-grid">
        <section class="seg-panel">
          <div class="seg-panel-head">
            <div>
              <h2 class="seg-panel-title">Distribución actual · Semana ${state.activeWeek}</h2>
              <span style="font-size:0.76rem;color:#64748B;">Estatus operativos (100% padrón) · Modo: <strong>${ND.esc(modeLabel)}</strong></span>
            </div>
            <button type="button" id="btn-audit-activos" class="seg-btn" style="height:30px;padding:0 10px;font-size:0.78rem;">🔍 Auditar Activos vs Inactivos</button>
          </div>
          <div class="seg-donut-wrap">
            ${buildDonutSvg(donutSegments, total)}
            <div class="seg-donut-legend">${legendHtml}</div>
          </div>
          <div class="seg-comp-bar-wrap">
            <div class="seg-comp-bar-head">
              <span>Avance de conclusión (${divisor}/${divisor})</span>
              <span class="tabular-nums">${audit.concluidosAlumnos} concluidos (${conclPct}%) · ${audit.inconclusosAlumnos} inconclusos (${inconcPct}%)</span>
            </div>
            <div class="seg-comp-bar-track" role="img" aria-label="Proporción de estudiantes concluidos vs inconclusos">
              <div class="seg-comp-bar-fill" style="width:${conclPct}%;"></div>
            </div>
            <div class="seg-comp-bar-legend">
              <button type="button" class="seg-comp-bar-btn" data-kpi-key="Concluido" title="Ver lista de estudiantes concluidos">
                <span class="seg-swatch" style="background:#0D9488;"></span>
                <span><strong>Concluidos (${divisor}/${divisor}):</strong> ${audit.concluidosAlumnos} (${conclPct}%)</span>
              </button>
              <button type="button" class="seg-comp-bar-btn" data-kpi-key="Inconcluso" title="Ver lista de estudiantes inconclusos">
                <span class="seg-swatch" style="background:#7C3AED;"></span>
                <span><strong>Inconclusos (&lt;${divisor}):</strong> ${audit.inconclusosAlumnos} (${inconcPct}%)</span>
              </button>
            </div>
          </div>
        </section>

        <section class="seg-panel">
          <div class="seg-panel-head">
            <h2 class="seg-panel-title">Cronograma Oficial 2026 (24 Ago – 23 Dic)</h2>
            <span style="font-size:0.78rem;color:#64748B;">Evaluado al corte ${ND.esc(cutoffDate)} · ${ND.esc(modeLabel)}</span>
          </div>
          <div class="seg-table-scroll" style="max-height:340px;">
            <table class="seg-table">
              <thead>
                <tr>
                  <th>Curso</th>
                  <th>Periodo oficial</th>
                  <th>Estado dinámico</th>
                  <th>CC</th>
                  <th>IC</th>
                  <th title="Promedio calculado estrictamente sobre alumnos con calificación > 0% en el curso">Prom. evaluados %</th>
                </tr>
              </thead>
              <tbody>${cronoRows}</tbody>
            </table>
          </div>
        </section>
      </div>

      <section class="seg-panel">
        <div class="seg-panel-head">
          <h2 class="seg-panel-title">Conteo Histórico Semanal (Sem 1 – Sem 18 · Snapshots Inmutables)</h2>
          <span style="font-size:0.78rem;color:#64748B;">Incluye los 8 indicadores obligatorios + Inscritos pendientes · Modo: <strong>${ND.esc(modeLabel)}</strong></span>
        </div>
        <div class="seg-table-scroll">
          <table class="seg-table">
            <thead>
              <tr>
                <th>Semana</th>
                <th>Fecha corte</th>
                <th>Asignados</th>
                <th>Activos (&lt;${divisor})</th>
                <th title="Subconjunto dentro de Activos en progreso con promedio general menor a 70%">En riesgo (&lt;70%)</th>
                <th>Inactivos</th>
                <th>Concluidos (${divisor}/${divisor})</th>
                <th>Inconclusos</th>
                <th>Desertaron</th>
                <th>Ausentes</th>
                <th>Con Baja</th>
                <th>Insc. pend.</th>
                <th>Archivos</th>
              </tr>
            </thead>
            <tbody>${histRows}</tbody>
          </table>
        </div>
      </section>
    `;

    const auditBtn = $('btn-audit-activos');
    if (auditBtn) {
      auditBtn.addEventListener('click', () => openAuditModal(weekObj, audit));
    }

    container.querySelectorAll('[data-kpi-key]').forEach((trigger) => {
      trigger.addEventListener('click', () => {
        const kpiKey = trigger.getAttribute('data-kpi-key');
        if (kpiKey) openKpiDetailModal(kpiKey);
      });
    });
  }

  // =========================================================================
  // Motor Reutilizable de Filtros Avanzados y Ordenamiento Tipo Excel
  // =========================================================================
  const MAX_POPOVER_ITEMS = 150;
  let popoverEl = null;
  let popoverCtx = null;
  let popoverGlobalBound = false;

  function ensurePopoverGlobalListeners() {
    if (popoverGlobalBound) return;
    popoverGlobalBound = true;
    document.addEventListener('mousedown', (e) => {
      if (!popoverEl || popoverEl.hidden) return;
      if (popoverEl.contains(e.target)) return;
      if (e.target && e.target.closest && e.target.closest('.th-filter-btn')) return;
      closeColumnPopover();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeColumnPopover();
        closeExportModal();
        closeAuditModal();
        closeRecalcModal();
        closeKpiDetailModal();
        closeManageWeeksModal();
        closeCalibrateRulesModal();
        closeMaratonPinModal();
      }
    });
    global.addEventListener('resize', () => {
      closeColumnPopover();
    });
  }

  function closeColumnPopover() {
    if (popoverEl) {
      popoverEl.hidden = true;
      popoverEl.innerHTML = '';
    }
    popoverCtx = null;
  }

  function getConditionLabel(cond) {
    if (!cond || !cond.op || cond.op === 'none') return '';
    if (cond.op === 'gte') return `≥ ${cond.v1}`;
    if (cond.op === 'lt') return `< ${cond.v1}`;
    if (cond.op === 'eq') return `= ${cond.v1}`;
    if (cond.op === 'between') return `entre ${cond.v1 || '−∞'} y ${cond.v2 || '+∞'}`;
    if (cond.op === 'only_numeric') return 'solo numéricas';
    if (cond.op === 'only_codes') return 'solo códigos';
    return '';
  }

  function isConditionActive(cond) {
    if (!cond || !cond.op || cond.op === 'none') return false;
    if (cond.op === 'only_numeric' || cond.op === 'only_codes') return true;
    if (cond.op === 'between') {
      const has1 = cond.v1 !== '' && Number.isFinite(Number(cond.v1));
      const has2 = cond.v2 !== '' && Number.isFinite(Number(cond.v2));
      return has1 || has2;
    }
    return cond.v1 !== '' && Number.isFinite(Number(cond.v1));
  }

  function matchesCondition(row, col, cond) {
    if (!isConditionActive(cond)) return true;
    const n = col.getNum ? col.getNum(row) : null;
    if (cond.op === 'only_numeric') return n !== null;
    if (cond.op === 'only_codes') {
      const code = col.getCode ? col.getCode(row) : '';
      return n === null && (code === 'CC' || code === 'IC' || code === 'IV' || code === 'DB');
    }
    if (n === null) return false;
    const v1 = cond.v1 !== '' ? Number(cond.v1) : NaN;
    const v2 = cond.v2 !== '' ? Number(cond.v2) : NaN;
    if (cond.op === 'gte') return Number.isFinite(v1) ? n >= v1 : true;
    if (cond.op === 'lt') return Number.isFinite(v1) ? n < v1 : true;
    if (cond.op === 'eq') return Number.isFinite(v1) ? Math.abs(n - v1) < 0.05 : true;
    if (cond.op === 'between') {
      if (Number.isFinite(v1) && n < v1) return false;
      if (Number.isFinite(v2) && n > v2) return false;
      return true;
    }
    return true;
  }

  function isColumnFilterActive(cf) {
    if (!cf) return false;
    const hasValues = cf.values instanceof Set;
    const hasCond = isConditionActive(cf.cond);
    return hasValues || hasCond;
  }

  function compareRowsByColumn(rowA, rowB, col, dir) {
    const sign = dir === 'desc' ? -1 : 1;
    if (col.kind === 'numeric') {
      const nA = col.getNum ? col.getNum(rowA) : null;
      const nB = col.getNum ? col.getNum(rowB) : null;
      if (nA === null && nB === null) return 0;
      if (nA === null) return 1;
      if (nB === null) return -1;
      if (nA !== nB) return (nA - nB) * sign;
      return 0;
    }
    if (col.kind === 'grade') {
      const nA = col.getNum ? col.getNum(rowA) : null;
      const nB = col.getNum ? col.getNum(rowB) : null;
      const cA = col.getCode ? String(col.getCode(rowA) || '') : '';
      const cB = col.getCode ? String(col.getCode(rowB) || '') : '';
      const bA = nA !== null ? 0 : cA && cA !== '-' && cA !== '—' ? 1 : 2;
      const bB = nB !== null ? 0 : cB && cB !== '-' && cB !== '—' ? 1 : 2;
      if (bA !== bB) return bA - bB;
      if (bA === 0 && nA !== nB) return (nA - nB) * sign;
      if (bA === 1) return cA.localeCompare(cB, 'es', { sensitivity: 'base', numeric: true }) * sign;
      return 0;
    }
    const sA = String(col.getDisplay(rowA) ?? '').trim();
    const sB = String(col.getDisplay(rowB) ?? '').trim();
    const emptyA = !sA || sA === '—' || sA === '-';
    const emptyB = !sB || sB === '—' || sB === '-';
    if (emptyA && emptyB) return 0;
    if (emptyA) return 1;
    if (emptyB) return -1;
    return sA.localeCompare(sB, 'es', { sensitivity: 'base', numeric: true }) * sign;
  }

  function applyColumnFiltersAndSort(baseRows, viewKey, colMap, options) {
    const opts = options || {};
    const viewState = state[viewKey];
    const colFilters = viewState.colFilters || {};
    const activeEntries = Object.entries(colFilters).filter(
      ([k, cf]) => k !== opts.excludeKey && colMap[k] && isColumnFilterActive(cf)
    );

    let result = baseRows;
    if (!opts.ignoreColFilters && activeEntries.length > 0) {
      result = baseRows.filter((row) => {
        for (const [k, cf] of activeEntries) {
          const col = colMap[k];
          if (cf.values instanceof Set) {
            const val = String(col.getDisplay(row) ?? '—');
            if (!cf.values.has(val)) return false;
          }
          if (isConditionActive(cf.cond) && !matchesCondition(row, col, cf.cond)) {
            return false;
          }
        }
        return true;
      });
    }

    if (!opts.skipSort && viewState.sort && colMap[viewState.sort.key]) {
      const sortCol = colMap[viewState.sort.key];
      const dir = viewState.sort.dir === 'desc' ? 'desc' : 'asc';
      result = result.slice().sort((a, b) => {
        const cmp = compareRowsByColumn(a, b, sortCol, dir);
        if (cmp !== 0) return cmp;
        return String(a.name || '').localeCompare(String(b.name || ''), 'es', { sensitivity: 'base' });
      });
    }
    return result;
  }

  function collectUniqueValues(baseRows, viewKey, colMap, colKey) {
    const col = colMap[colKey];
    if (!col) return [];
    const crossFiltered = applyColumnFiltersAndSort(baseRows, viewKey, colMap, { excludeKey: colKey, skipSort: true });
    const counts = new Map();
    for (const row of crossFiltered) {
      const v = String(col.getDisplay(row) ?? '—');
      counts.set(v, (counts.get(v) || 0) + 1);
    }
    const items = Array.from(counts.entries()).map(([val, count]) => ({ val, count }));
    items.sort((a, b) => {
      if (col.kind === 'numeric' || col.kind === 'grade') {
        const numA = parseSortableDisplayValue(a.val);
        const numB = parseSortableDisplayValue(b.val);
        if (numA !== null && numB !== null) return numB - numA;
        if (numA !== null) return -1;
        if (numB !== null) return 1;
      }
      const eA = a.val === '—' || a.val === '-' || a.val === '';
      const eB = b.val === '—' || b.val === '-' || b.val === '';
      if (eA && !eB) return 1;
      if (!eA && eB) return -1;
      return a.val.localeCompare(b.val, 'es', { sensitivity: 'base', numeric: true });
    });
    return items;
  }

  function parseSortableDisplayValue(val) {
    if (!val || val === '—' || val === '-') return null;
    const m = String(val).match(/^(-?\d+(?:\.\d+)?)%?$/);
    return m ? Number(m[1]) : null;
  }

  function renderFilterTh(col, viewKey, extraAttrs, thClass) {
    const viewState = state[viewKey];
    const cf = viewState.colFilters?.[col.key];
    const isFiltered = isColumnFilterActive(cf);
    const isSorted = viewState.sort && viewState.sort.key === col.key;
    const sortDir = isSorted ? viewState.sort.dir : '';
    const icon = isSorted ? (sortDir === 'asc' ? '▲' : '▼') : isFiltered ? '⏷' : '▾';
    const btnCls = `th-filter-btn${isFiltered ? ' is-filtered' : ''}${isSorted ? ' is-sorted' : ''}`;
    const clsAttr = thClass ? ` class="${thClass}"` : '';
    const attrStr = extraAttrs ? ` ${extraAttrs}` : '';
    const subHtml = col.subHtml ? col.subHtml : '';
    return `<th${clsAttr}${attrStr} title="${ND.esc(col.title || col.label)}">
      <div class="th-cell-wrap">
        <span class="th-label">${ND.esc(col.shortLabel || col.label)}${subHtml}</span>
        <button type="button" class="${btnCls}" data-col-filter="${ND.esc(col.key)}" aria-label="Filtrar u ordenar ${ND.esc(col.label)}" aria-haspopup="dialog">${icon}</button>
      </div>
    </th>`;
  }

  function positionPopover(btnEl, popEl) {
    popEl.hidden = false;
    popEl.style.visibility = 'hidden';
    const rect = btnEl.getBoundingClientRect();
    const popW = popEl.offsetWidth || 300;
    const popH = popEl.offsetHeight || 340;
    const vw = global.innerWidth || document.documentElement.clientWidth;
    const vh = global.innerHeight || document.documentElement.clientHeight;

    let left = rect.left;
    if (left + popW > vw - 8) {
      left = Math.max(8, rect.right - popW);
    }
    if (left < 8) left = 8;

    let top = rect.bottom + 4;
    if (top + popH > vh - 8) {
      const above = rect.top - popH - 4;
      top = above >= 8 ? above : Math.max(8, vh - popH - 8);
    }
    popEl.style.left = `${Math.round(left)}px`;
    popEl.style.top = `${Math.round(top)}px`;
    popEl.style.visibility = 'visible';
  }

  function renderPopoverChecklist() {
    if (!popoverCtx || !popoverEl) return;
    const listEl = $('seg-pop-list');
    const noteEl = $('seg-pop-cap-note');
    if (!listEl) return;
    const q = popoverCtx.search.trim().toLowerCase();
    const matched = q
      ? popoverCtx.allValues.filter((it) => it.val.toLowerCase().includes(q))
      : popoverCtx.allValues;

    popoverCtx.matchedValues = matched;
    const visible = matched.slice(0, MAX_POPOVER_ITEMS);

    if (visible.length === 0) {
      listEl.innerHTML = '<div style="padding:12px 6px;text-align:center;color:#64748B;">Sin valores coincidentes</div>';
    } else {
      listEl.innerHTML = visible
        .map((it, idx) => {
          const checked = popoverCtx.draftSelected.has(it.val);
          return `<label class="seg-pop-item" title="${ND.esc(it.val)}">
            <span class="seg-pop-item-left">
              <input type="checkbox" data-pop-idx="${idx}" ${checked ? 'checked' : ''} />
              <span class="seg-pop-item-text">${ND.esc(it.val)}</span>
            </span>
            <span class="seg-pop-item-cnt tabular-nums">(${it.count})</span>
          </label>`;
        })
        .join('');
    }

    if (noteEl) {
      if (matched.length > MAX_POPOVER_ITEMS) {
        noteEl.hidden = false;
        noteEl.textContent = `Mostrando ${MAX_POPOVER_ITEMS} de ${matched.length} valores. Usa el buscador para refinar.`;
      } else {
        noteEl.hidden = true;
      }
    }

    listEl.querySelectorAll('input[data-pop-idx]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const idx = Number(cb.getAttribute('data-pop-idx'));
        const item = visible[idx];
        if (!item) return;
        if (cb.checked) popoverCtx.draftSelected.add(item.val);
        else popoverCtx.draftSelected.delete(item.val);
      });
    });
  }

  function openColumnPopover(btnEl, viewKey, colKey, colMap, baseRows, rerenderFn) {
    ensurePopoverGlobalListeners();
    if (popoverCtx && popoverCtx.viewKey === viewKey && popoverCtx.colKey === colKey && popoverEl && !popoverEl.hidden) {
      closeColumnPopover();
      return;
    }

    const col = colMap[colKey];
    if (!col) return;
    if (!popoverEl) {
      popoverEl = document.createElement('div');
      popoverEl.id = 'seg-col-popover';
      popoverEl.className = 'seg-col-popover';
      popoverEl.setAttribute('role', 'dialog');
      popoverEl.setAttribute('aria-label', 'Filtro y orden de columna');
      popoverEl.hidden = true;
      document.body.appendChild(popoverEl);
    }

    const allValues = collectUniqueValues(baseRows, viewKey, colMap, colKey);
    const existing = state[viewKey].colFilters?.[colKey] || {};
    const draftSelected =
      existing.values instanceof Set
        ? new Set(Array.from(existing.values).filter((v) => allValues.some((it) => it.val === v)))
        : new Set(allValues.map((it) => it.val));
    const draftCond = existing.cond
      ? { op: existing.cond.op || 'none', v1: existing.cond.v1 ?? '', v2: existing.cond.v2 ?? '' }
      : { op: 'none', v1: '', v2: '' };

    popoverCtx = {
      viewKey,
      colKey,
      btnEl,
      col,
      allValues,
      matchedValues: allValues,
      draftSelected,
      draftCond,
      search: '',
      rerenderFn,
    };

    const isNumKind = col.kind === 'numeric' || col.kind === 'grade';
    const curSort = state[viewKey].sort;
    const ascActive = curSort && curSort.key === colKey && curSort.dir === 'asc';
    const descActive = curSort && curSort.key === colKey && curSort.dir === 'desc';

    const condHtml = isNumKind
      ? `<div class="seg-pop-sec">
          <div style="font-size:0.73rem;font-weight:700;color:#475569;margin-bottom:5px;">Filtro numérico / por condición</div>
          <div class="seg-pop-cond-row">
            <select id="seg-pop-cond-op">
              <option value="none" ${draftCond.op === 'none' ? 'selected' : ''}>Ninguno</option>
              <option value="gte" ${draftCond.op === 'gte' ? 'selected' : ''}>≥ Mayor o igual</option>
              <option value="lt" ${draftCond.op === 'lt' ? 'selected' : ''}>&lt; Menor que</option>
              <option value="eq" ${draftCond.op === 'eq' ? 'selected' : ''}>= Igual a</option>
              <option value="between" ${draftCond.op === 'between' ? 'selected' : ''}>Entre [mín] y [máx]</option>
              <option value="only_numeric" ${draftCond.op === 'only_numeric' ? 'selected' : ''}>Solo calificaciones numéricas</option>
              ${col.kind === 'grade' ? `<option value="only_codes" ${draftCond.op === 'only_codes' ? 'selected' : ''}>Solo códigos IC/IV/CC/DB</option>` : ''}
            </select>
            <div id="seg-pop-cond-inputs" class="seg-pop-cond-inputs" hidden>
              <input type="number" step="any" id="seg-pop-v1" placeholder="Valor / Mín" value="${ND.esc(draftCond.v1)}" />
              <input type="number" step="any" id="seg-pop-v2" placeholder="Máx" value="${ND.esc(draftCond.v2)}" />
            </div>
          </div>
        </div>`
      : '';

    popoverEl.innerHTML = `
      <div class="seg-pop-head">
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${ND.esc(col.label)}</span>
        <button type="button" id="seg-pop-close" class="seg-pop-close" aria-label="Cerrar filtro">×</button>
      </div>
      <div class="seg-pop-sec">
        <div class="seg-pop-sort">
          <button type="button" class="seg-pop-sort-btn ${ascActive ? 'active' : ''}" data-pop-sort="asc">
            ${isNumKind ? '⬆️ Menor a Mayor' : '⬆️ Ordenar A → Z'}
          </button>
          <button type="button" class="seg-pop-sort-btn ${descActive ? 'active' : ''}" data-pop-sort="desc">
            ${isNumKind ? '⬇️ Mayor a Menor' : '⬇️ Ordenar Z → A'}
          </button>
        </div>
      </div>
      ${condHtml}
      <div class="seg-pop-sec">
        <input type="search" id="seg-pop-search" class="seg-pop-search" placeholder="Buscar en esta columna..." autocomplete="off" />
        <div class="seg-pop-bulk">
          <button type="button" id="seg-pop-sel-all" class="seg-pop-link-btn">Seleccionar todo</button>
          <button type="button" id="seg-pop-unsel-all" class="seg-pop-link-btn">Deseleccionar todo</button>
        </div>
      </div>
      <div id="seg-pop-list" class="seg-pop-list"></div>
      <div id="seg-pop-cap-note" class="seg-pop-cap-note" hidden></div>
      <div class="seg-pop-foot">
        <button type="button" id="seg-pop-clear" class="seg-btn" style="height:30px;padding:0 10px;font-size:0.76rem;">Limpiar columna</button>
        <button type="button" id="seg-pop-apply" class="seg-btn seg-btn-primary" style="height:30px;padding:0 12px;font-size:0.76rem;">Aplicar</button>
      </div>
    `;

    const syncCondInputs = () => {
      const opSel = $('seg-pop-cond-op');
      const box = $('seg-pop-cond-inputs');
      const v1El = $('seg-pop-v1');
      const v2El = $('seg-pop-v2');
      if (!opSel || !box) return;
      const op = opSel.value;
      popoverCtx.draftCond.op = op;
      if (op === 'gte' || op === 'lt' || op === 'eq') {
        box.hidden = false;
        box.style.gridTemplateColumns = '1fr';
        v1El.placeholder = 'Valor';
        v2El.hidden = true;
      } else if (op === 'between') {
        box.hidden = false;
        box.style.gridTemplateColumns = '1fr 1fr';
        v1El.placeholder = 'Mín';
        v2El.hidden = false;
      } else {
        box.hidden = true;
      }
    };
    syncCondInputs();

    renderPopoverChecklist();
    positionPopover(btnEl, popoverEl);

    $('seg-pop-close').addEventListener('click', closeColumnPopover);

    popoverEl.querySelectorAll('[data-pop-sort]').forEach((sb) => {
      sb.addEventListener('click', () => {
        const dir = sb.getAttribute('data-pop-sort');
        const cur = state[viewKey].sort;
        if (cur && cur.key === colKey && cur.dir === dir) {
          state[viewKey].sort = null;
        } else {
          state[viewKey].sort = { key: colKey, dir };
        }
        state[viewKey].page = 1;
        closeColumnPopover();
        rerenderFn();
      });
    });

    const condOpEl = $('seg-pop-cond-op');
    if (condOpEl) {
      condOpEl.addEventListener('change', () => {
        syncCondInputs();
        positionPopover(btnEl, popoverEl);
      });
      $('seg-pop-v1').addEventListener('input', (e) => {
        popoverCtx.draftCond.v1 = e.target.value;
      });
      $('seg-pop-v2').addEventListener('input', (e) => {
        popoverCtx.draftCond.v2 = e.target.value;
      });
    }

    const searchEl = $('seg-pop-search');
    searchEl.addEventListener('input', (e) => {
      popoverCtx.search = e.target.value;
      renderPopoverChecklist();
    });
    searchEl.focus();

    $('seg-pop-sel-all').addEventListener('click', () => {
      for (const it of popoverCtx.matchedValues || []) {
        popoverCtx.draftSelected.add(it.val);
      }
      renderPopoverChecklist();
    });

    $('seg-pop-unsel-all').addEventListener('click', () => {
      for (const it of popoverCtx.matchedValues || []) {
        popoverCtx.draftSelected.delete(it.val);
      }
      renderPopoverChecklist();
    });

    $('seg-pop-clear').addEventListener('click', () => {
      delete state[viewKey].colFilters[colKey];
      if (state[viewKey].sort && state[viewKey].sort.key === colKey) {
        state[viewKey].sort = null;
      }
      state[viewKey].page = 1;
      closeColumnPopover();
      rerenderFn();
    });

    $('seg-pop-apply').addEventListener('click', () => {
      const nextFilter = {};
      if (popoverCtx.draftSelected.size < popoverCtx.allValues.length) {
        nextFilter.values = new Set(popoverCtx.draftSelected);
      }
      if (isConditionActive(popoverCtx.draftCond)) {
        nextFilter.cond = {
          op: popoverCtx.draftCond.op,
          v1: popoverCtx.draftCond.v1,
          v2: popoverCtx.draftCond.v2,
        };
      }
      if (isColumnFilterActive(nextFilter)) {
        state[viewKey].colFilters[colKey] = nextFilter;
      } else {
        delete state[viewKey].colFilters[colKey];
      }
      state[viewKey].page = 1;
      closeColumnPopover();
      rerenderFn();
    });
  }

  function getActiveQuickChips(viewKey) {
    const chips = [];
    const vs = state[viewKey];
    if (vs.q && vs.q.trim() !== '') {
      chips.push({ id: `quick:q`, label: `Buscar: "${vs.q.trim()}"`, isSort: false });
    }
    if (viewKey === 'maestro') {
      if (vs.status !== 'all') {
        const statusLbl =
          vs.status === 'Inconcluso_all'
            ? 'Inconclusos (Todos)'
            : vs.status === 'Inconcluso_avance'
            ? 'Inconclusos (Con avance parcial)'
            : vs.status === 'Inconcluso_sin_avance'
            ? 'Inconclusos (Sin avance)'
            : vs.status;
        chips.push({ id: 'quick:status', label: `Estatus: ${statusLbl}`, isSort: false });
      }
      if (vs.alert !== 'all') chips.push({ id: 'quick:alert', label: `Alerta: ${vs.alert}`, isSort: false });
      if (vs.verified !== 'all') chips.push({ id: 'quick:verified', label: `Verificado: ${vs.verified}`, isSort: false });
    } else if (viewKey === 'matriz') {
      if (vs.code !== 'all') chips.push({ id: 'quick:code', label: `Código: ${vs.code}`, isSort: false });
    } else if (viewKey === 'gradebooks') {
      if (vs.traffic !== 'all') {
        const lbl = vs.traffic === 'green' ? 'Verde (>=70%)' : vs.traffic === 'amber' ? 'Ámbar' : vs.traffic === 'red' ? 'Rojo (0%)' : 'Sin calif.';
        chips.push({ id: 'quick:traffic', label: `Semáforo: ${lbl}`, isSort: false });
      }
    } else if (viewKey === 'recuperados') {
      if (vs.week !== 'all') chips.push({ id: 'quick:week', label: `Semana: Sem ${vs.week}`, isSort: false });
      if (vs.prevStatus && vs.prevStatus !== 'all') chips.push({ id: 'quick:prevStatus', label: `Estatus Anterior: ${vs.prevStatus}`, isSort: false });
    }
    return chips;
  }

  function getActiveFilterChips(viewKey, colMap) {
    const chips = getActiveQuickChips(viewKey);
    const vs = state[viewKey];
    if (vs.sort && colMap[vs.sort.key]) {
      const arrow = vs.sort.dir === 'desc' ? '↓' : '↑';
      chips.push({
        id: `sort:${vs.sort.key}`,
        label: `Orden: ${colMap[vs.sort.key].label} (${arrow})`,
        isSort: true,
      });
    }
    for (const [k, cf] of Object.entries(vs.colFilters || {})) {
      const col = colMap[k];
      if (!col || !isColumnFilterActive(cf)) continue;
      const parts = [];
      if (isConditionActive(cf.cond)) {
        parts.push(getConditionLabel(cf.cond));
      }
      if (cf.values instanceof Set) {
        if (cf.values.size === 0) parts.push('ninguno');
        else if (cf.values.size <= 2) parts.push(Array.from(cf.values).join(', '));
        else parts.push(`${cf.values.size} sel.`);
      }
      chips.push({
        id: `col:${k}`,
        label: `${col.label}: ${parts.join(' + ')}`,
        isSort: false,
      });
    }
    return chips;
  }

  function hasAnyActiveFilter(viewKey) {
    const vs = state[viewKey];
    if (!vs) return false;
    if (getActiveQuickChips(viewKey).length > 0) return true;
    if (vs.sort) return true;
    return Object.values(vs.colFilters || {}).some(isColumnFilterActive);
  }

  function clearAllFilters(viewKey) {
    const vs = state[viewKey];
    if (!vs) return;
    vs.q = '';
    vs.colFilters = {};
    vs.sort = null;
    vs.page = 1;
    if (viewKey === 'maestro') {
      vs.status = 'all';
      vs.alert = 'all';
      vs.verified = 'all';
    } else if (viewKey === 'matriz') {
      vs.code = 'all';
    } else if (viewKey === 'gradebooks') {
      vs.traffic = 'all';
    } else if (viewKey === 'recuperados') {
      vs.week = 'all';
      vs.prevStatus = 'all';
    }
  }

  function renderActiveFiltersBarHtml(viewKey, shownCount, totalAllCount, colMap, noun) {
    const chips = getActiveFilterChips(viewKey, colMap);
    const hasActive = chips.length > 0;
    const chipsHtml = hasActive
      ? chips
          .map(
            (ch) =>
              `<button type="button" class="seg-filter-chip${ch.isSort ? ' is-sort-chip' : ''}" data-rm-chip="${ND.esc(ch.id)}" title="Quitar criterio">✕ ${ND.esc(ch.label)}</button>`
          )
          .join('')
      : '<span style="color:#64748B;">Sin filtros activos en columnas · Haz clic en ▾ en cualquier encabezado para filtrar u ordenar</span>';

    return `
      <div class="seg-active-filters-bar${hasActive ? ' has-active' : ''}">
        <div class="seg-filter-count tabular-nums">
          Mostrando <strong>${shownCount}</strong> de <strong>${totalAllCount}</strong> ${ND.esc(noun || 'alumnos')}
        </div>
        <div class="seg-filter-chips">${chipsHtml}</div>
        <button type="button" class="seg-btn" data-clear-all-filters="1" ${hasActive ? '' : 'disabled'} style="height:30px;padding:0 11px;font-size:0.77rem;">
          🧹 Limpiar filtros
        </button>
      </div>
    `;
  }

  function bindTableFiltersAndChips(container, viewKey, colMap, baseRows, rerenderFn) {
    container.querySelectorAll('.th-filter-btn[data-col-filter]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const colKey = btn.getAttribute('data-col-filter');
        openColumnPopover(btn, viewKey, colKey, colMap, baseRows, rerenderFn);
      });
    });

    container.querySelectorAll('[data-rm-chip]').forEach((chipBtn) => {
      chipBtn.addEventListener('click', () => {
        const id = chipBtn.getAttribute('data-rm-chip') || '';
        const [kind, key] = id.split(':');
        if (kind === 'sort') {
          state[viewKey].sort = null;
        } else if (kind === 'col') {
          delete state[viewKey].colFilters[key];
        } else if (kind === 'quick') {
          if (key === 'q') state[viewKey].q = '';
          else if (key in state[viewKey]) state[viewKey][key] = 'all';
        }
        state[viewKey].page = 1;
        closeColumnPopover();
        rerenderFn();
      });
    });

    const clearBtn = container.querySelector('[data-clear-all-filters]');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        clearAllFilters(viewKey);
        closeColumnPopover();
        rerenderFn();
      });
    }

    container.querySelectorAll('.seg-table-scroll').forEach((sc) => {
      sc.addEventListener('scroll', () => {
        if (popoverEl && !popoverEl.hidden) closeColumnPopover();
      });
    });
  }

  // =========================================================================
  // VISTA 2: Seguimiento de Alumnos (Concentrado Maestro)
  // =========================================================================
  function getStatusAbbr(stOp) {
    if (stOp === 'Concluido') return 'C';
    if (stOp === 'Activo') return 'A';
    if (stOp === 'Desertaron') return 'D';
    if (stOp === 'En riesgo / Rezagado') return 'R';
    if (stOp === 'Inactivo') return 'I';
    if (stOp === 'Inscrito pendiente') return 'P';
    if (stOp === 'Ausente') return 'Au';
    if (stOp === 'Inconcluso') return 'In';
    return 'B';
  }

  function formatEvolucionSummary(email, desertionTracker) {
    const parts = [];
    for (const w of WEEKS_CALENDAR) {
      const wkObj = state.history.weeks?.[String(w.week)];
      if (!wkObj) continue;
      const wkSt = wkObj.students?.[email];
      if (!wkSt) {
        parts.push(`S${w.week}:0`);
        continue;
      }
      const desInfo = desertionTracker?.[String(w.week)]?.[email] || null;
      const stOp = desInfo?.isDeserted && wkSt.status_operativo !== 'Concluido' && wkSt.status_operativo !== 'Baja temporal o definitiva' && wkSt.status_operativo !== 'Ausente'
        ? 'Desertaron'
        : wkSt.status_operativo || 'Ausente';
      parts.push(`S${w.week}:${getStatusAbbr(stOp)}`);
    }
    return parts.length > 0 ? parts.join(' · ') : 'Sin cortes';
  }

  function buildMaestroColumnMap(desertionTracker) {
    const includeC7 = isIncludeC7();
    const divisor = includeC7 ? COURSE_KEYS.length : COURSE_KEYS_NO_C7.length;
    const cols = [
      { key: 'name', label: 'Nombre Completo', kind: 'text', thClass: 'seg-sticky-col-1', getDisplay: (st) => st.name || '—' },
      { key: 'email', label: 'Correo Electrónico', kind: 'text', thClass: 'seg-sticky-col-2', getDisplay: (st) => st.email || '—' },
      { key: 'academy_id', label: 'ID Academy', kind: 'text', getDisplay: (st) => st.academy_id || '—' },
      { key: 'verified', label: 'Verif.', kind: 'text', getDisplay: (st) => st.verified || '—' },
      { key: 'status_operativo', label: 'Estatus Operativo', kind: 'text', getDisplay: (st) => st.status_operativo || '—' },
      { key: 'desertion', label: 'Deserción', kind: 'text', getDisplay: (st) => st.desertion_label || 'No' },
      { key: 'alert', label: 'Alerta Automática', kind: 'text', getDisplay: (st) => st.alert || '—' },
      {
        key: 'evaluated_count',
        label: 'Eval.',
        subHtml: `<span class="seg-th-sub${!includeC7 ? ' is-no-c7' : ''}">Concl. /${divisor}</span>`,
        kind: 'numeric',
        getDisplay: (st) => String(st.evaluated_count ?? 0),
        getNum: (st) => (Number.isFinite(Number(st.evaluated_count)) ? Number(st.evaluated_count) : null),
      },
      {
        key: 'avg_grade',
        label: 'Prom. Gral %',
        subHtml: `<span class="seg-th-sub${!includeC7 ? ' is-no-c7' : ''}">${includeC7 ? 'Con C7' : 'Sin C7'}</span>`,
        title: includeC7
          ? 'Prom. Gral % calculado Con Examen Final (C1–C7)'
          : 'Prom. Gral % calculado Sin Examen Final (C1–C6)',
        kind: 'numeric',
        getDisplay: (st) => `${Number(st.avg_grade || 0).toFixed(1)}%`,
        getNum: (st) => (Number.isFinite(Number(st.avg_grade)) ? Number(st.avg_grade) : 0),
      },
    ];

    for (const ck of COURSE_KEYS) {
      const isExcludedC7 = !includeC7 && ck === 'C7';
      cols.push({
        key: `course_${ck}`,
        label: COURSE_INFO[ck].short,
        subHtml: isExcludedC7 ? '<span class="seg-c7-excl-tag">Excluido del promedio</span>' : '',
        thClass: isExcludedC7 ? 'seg-col-c7-excluded' : '',
        title: isExcludedC7 ? `${COURSE_INFO[ck].name} · Excluido del promedio actual (Sin Examen C1–C6)` : COURSE_INFO[ck].name,
        kind: 'grade',
        getDisplay: (st) => {
          const c = st.courses?.[ck];
          const g = getEffectiveCourseGrade(c);
          const code = c?.code || '-';
          return g !== null ? `${Number(g).toFixed(1)}%` : code !== '-' ? code : '—';
        },
        getNum: (st) => getEffectiveCourseGrade(st.courses?.[ck]),
        getCode: (st) => st.courses?.[ck]?.code || '-',
      });
    }

    cols.push({
      key: 'evolucion',
      label: 'Evolución Sem 1 – Sem 18',
      kind: 'text',
      getDisplay: (st) => formatEvolucionSummary(st.email, desertionTracker),
    });

    for (const ck of COURSE_KEYS) {
      const isExcludedC7 = !includeC7 && ck === 'C7';
      cols.push({
        key: `comp_${ck}`,
        label: `Term. ${COURSE_INFO[ck].short}`,
        thClass: isExcludedC7 ? 'seg-col-c7-excluded' : '',
        kind: 'text',
        getDisplay: (st) => st.completion_weeks?.[ck] || '—',
      });
    }

    const colMap = {};
    for (const c of cols) colMap[c.key] = c;
    return { cols, colMap };
  }

  function getBaseMaestroRows(weekObj, options) {
    const opts = options || {};
    const includeC7 = opts.includeC7 === undefined ? isIncludeC7() : Boolean(opts.includeC7);
    const divisor = includeC7 ? COURSE_KEYS.length : COURSE_KEYS_NO_C7.length;
    const all = getMasterSortedStudents(weekObj, opts);
    const f = state.maestro;
    const q = f.q.trim().toLowerCase();
    const base = all.filter((st) => {
      if (q && !st.name.toLowerCase().includes(q) && !st.email.toLowerCase().includes(q) && !st.academy_id.toLowerCase().includes(q)) {
        return false;
      }
      if (f.status !== 'all') {
        if (f.status === 'Inconcluso_all') {
          if (st.concluidos_count >= divisor) return false;
        } else if (f.status === 'Inconcluso_avance') {
          if (st.concluidos_count >= divisor || st.concluidos_count < 1) return false;
        } else if (f.status === 'Inconcluso_sin_avance') {
          if (st.concluidos_count !== 0) return false;
        } else if (st.status_operativo !== f.status) {
          return false;
        }
      }
      if (f.alert !== 'all' && st.alert !== f.alert) return false;
      if (f.verified !== 'all') {
        const v = st.verified || '-';
        if (f.verified === 'SI' && v !== 'SI') return false;
        if (f.verified === 'NO' && v !== 'NO') return false;
      }
      return true;
    });
    return { all, base };
  }

  function getFilteredMaestroRows(weekObj, options) {
    const opts = options || {};
    const { colMap } = buildMaestroColumnMap(opts.desertionTracker);
    const { base } = getBaseMaestroRows(weekObj, opts);
    return applyColumnFiltersAndSort(base, 'maestro', colMap, opts);
  }

  function renderVistaMaestro(container) {
    const weekObj = getActiveWeekObj();
    if (!weekObj) {
      container.innerHTML = renderEmptyState();
      return;
    }

    const includeC7 = isIncludeC7();
    const divisor = includeC7 ? COURSE_KEYS.length : COURSE_KEYS_NO_C7.length;
    const maxPts = divisor * 100;
    const savedWeeks = getSavedWeekNumbers();
    const maxSavedWeek = savedWeeks.length ? savedWeeks[savedWeeks.length - 1] : Number(weekObj.week || 0);
    const desertionTracker = buildDesertionTracker(maxSavedWeek, includeC7, state.rulesConfig);
    const { cols, colMap } = buildMaestroColumnMap(desertionTracker);
    const { all, base } = getBaseMaestroRows(weekObj, { includeC7, desertionTracker });
    const filtered = applyColumnFiltersAndSort(base, 'maestro', colMap);
    const pageSize = state.maestro.pageSize;
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    state.maestro.page = Math.min(Math.max(1, state.maestro.page), totalPages);
    const start = (state.maestro.page - 1) * pageSize;
    const slice = filtered.slice(start, start + pageSize);

    const maestroStatusChoices = [
      { value: 'all', label: 'Todos los estatus' },
      { value: 'Concluido', label: `Concluido (${divisor}/${divisor})` },
      { value: 'Inconcluso_all', label: `Inconclusos: Todos (<${divisor})` },
      { value: 'Inconcluso_avance', label: `Inconclusos: Con avance parcial (1–${divisor - 1})` },
      { value: 'Inconcluso_sin_avance', label: `Inconclusos: Sin avance (0/${divisor})` },
      { value: 'Activo', label: `Activo (<${divisor})` },
      { value: 'Desertaron', label: 'Desertaron' },
      { value: 'Inactivo', label: 'Inactivo' },
      { value: 'Inscrito pendiente', label: 'Inscrito pendiente' },
      { value: 'Ausente', label: 'Ausente' },
      { value: 'Baja temporal o definitiva', label: 'Baja temporal o definitiva' },
    ];
    const statusOpts = maestroStatusChoices
      .map((s) => `<option value="${ND.esc(s.value)}" ${state.maestro.status === s.value ? 'selected' : ''}>${ND.esc(s.label)}</option>`)
      .join('');

    const rowsHtml = slice
      .map((st) => {
        const stMeta = getStatusMeta(st.status_operativo);
        const alCls = getAlertClass(st.alert);

        const courseGradeCells = COURSE_KEYS.map((ck) => {
          const c = st.courses?.[ck];
          const g = getEffectiveCourseGrade(c);
          const code = c?.code || '-';
          const gText = g !== null ? `${Number(g).toFixed(1)}%` : code !== '-' ? code : '—';
          const isExcludedC7 = !includeC7 && ck === 'C7';
          const cls = isExcludedC7 ? 'seg-col-c7-excluded' : g !== null ? getTrafficClass(g) : code === 'CC' ? 'mx-CC' : '';
          const titleAttr = isExcludedC7 ? ' title="CS7 · Excluido del promedio actual (Sin Examen C1–C6)"' : '';
          const exclSub = isExcludedC7 ? '<span class="seg-c7-excl-inline">Excl. prom.</span>' : '';
          return `<td class="tabular-nums ${cls}" style="text-align:center;"${titleAttr}><div>${ND.esc(gText)}</div>${exclSub}</td>`;
        }).join('');

        const weekChips = WEEKS_CALENDAR.map((w) => {
          const wkObj = state.history.weeks?.[String(w.week)];
          const wkSt = wkObj?.students?.[st.email];
          if (!wkObj) {
            return `<span class="seg-wk-chip" style="background:#F8FAFC;color:#94A3B8;" title="Sem ${w.week}: sin corte">-</span>`;
          }
          if (!wkSt) {
            return `<span class="seg-wk-chip" style="background:#F1F5F9;color:#64748B;" title="Sem ${w.week}: sin registro">0</span>`;
          }
          const desInfo = desertionTracker?.[String(w.week)]?.[st.email] || null;
          let stOp = wkSt.status_operativo || 'Ausente';
          if (stOp === 'Activo' && Number(wkSt.concluidos_count || 0) === divisor) stOp = 'Concluido';
          if (desInfo?.isDeserted && stOp !== 'Concluido' && stOp !== 'Baja temporal o definitiva' && stOp !== 'Ausente') {
            stOp = 'Desertaron';
          }
          const meta = getStatusMeta(stOp);
          const abbr = getStatusAbbr(stOp);
          return `<span class="seg-wk-chip" style="background:${meta.color};color:#FFFFFF;" title="Sem ${w.week}: ${ND.esc(stOp)} (${Number(wkSt.avg_grade || 0).toFixed(1)}%)">${abbr}</span>`;
        }).join('');

        const compCells = COURSE_KEYS.map((ck) => {
          const wk = st.completion_weeks?.[ck] || '—';
          const isExcludedC7 = !includeC7 && ck === 'C7';
          const cls = isExcludedC7 ? ' seg-col-c7-excluded' : '';
          return `<td class="tabular-nums${cls}" style="text-align:center;${!isExcludedC7 && wk !== '—' ? 'color:#166534;font-weight:700;' : 'color:#94A3B8;'}">${ND.esc(wk)}</td>`;
        }).join('');

        const promTitle = `Prom. Cursados (${includeC7 ? 'Con C7' : 'Sin C7'}): ${Number(st.avg_grade || 0).toFixed(1)}% · Prom. Global (${divisor}): ${Number(st.global_avg || 0).toFixed(1)}% (${formatPts(st.global_sum || 0)} / ${maxPts} pts)`;
        const desertBadge = st.is_deserted
          ? `<span class="st-cell st-desertor" title="${st.desertion_stagnant_weeks} semana(s) consecutiva(s) sin avance">${ND.esc(st.desertion_label)}</span>`
          : `<span style="color:#64748B;font-size:0.78rem;">No</span>`;

        return `
          <tr>
            <td class="seg-sticky-col-1" title="${ND.esc(st.name)}"><strong>${ND.esc(st.name)}</strong></td>
            <td class="seg-sticky-col-2" title="${ND.esc(st.email)}">${ND.esc(st.email)}</td>
            <td class="tabular-nums">${ND.esc(st.academy_id || '—')}</td>
            <td style="text-align:center;">${ND.esc(st.verified || '—')}</td>
            <td><span class="st-cell ${stMeta.cls}">${ND.esc(st.status_operativo)}</span></td>
            <td style="text-align:center;">${desertBadge}</td>
            <td><span class="st-cell ${alCls}">${ND.esc(st.alert)}</span></td>
            <td class="tabular-nums" style="text-align:center;">
              <div>${st.evaluated_count}</div>
              <div class="seg-maestro-sub">Concl: ${st.concluidos_count}/${divisor}</div>
            </td>
            <td class="tabular-nums ${getTrafficClass(st.avg_grade)}" style="text-align:center;" title="${ND.esc(promTitle)}">
              <div>${Number(st.avg_grade || 0).toFixed(1)}%</div>
              <div class="seg-maestro-sub">Global (${divisor}): ${Number(st.global_avg || 0).toFixed(1)}%</div>
            </td>
            ${courseGradeCells}
            <td><div class="seg-week-strip">${weekChips}</div></td>
            ${compCells}
          </tr>
        `;
      })
      .join('');

    const thHtml = cols.map((col) => renderFilterTh(col, 'maestro', '', col.thClass || '')).join('');
    const activeBarHtml = renderActiveFiltersBarHtml('maestro', filtered.length, all.length, colMap, 'alumnos');

    container.innerHTML = `
      <div class="seg-filter-bar">
        <div class="seg-filter-group">
          <input type="search" id="ms-q" class="seg-input seg-input-search" placeholder="Buscar alumno, correo o ID..." value="${ND.esc(state.maestro.q)}" />
          <select id="ms-status" class="seg-select">${statusOpts}</select>
          <select id="ms-alert" class="seg-select">
            <option value="all">Todas las alertas</option>
            <option value="En tiempo" ${state.maestro.alert === 'En tiempo' ? 'selected' : ''}>En tiempo (>=70%)</option>
            <option value="Rezagado" ${state.maestro.alert === 'Rezagado' ? 'selected' : ''}>Rezagado (60–69.9%)</option>
            <option value="Crítico" ${state.maestro.alert === 'Crítico' ? 'selected' : ''}>Crítico (&lt;60%)</option>
          </select>
          <select id="ms-verified" class="seg-select">
            <option value="all">Verificado: Todos</option>
            <option value="SI" ${state.maestro.verified === 'SI' ? 'selected' : ''}>Verificado: SÍ</option>
            <option value="NO" ${state.maestro.verified === 'NO' ? 'selected' : ''}>Verificado: NO</option>
          </select>
        </div>
        <div class="seg-filter-group">
          <span style="font-size:0.78rem;color:#64748B;">Corte Sem ${state.activeWeek} · ${savedWeeks.length} semana(s) guardadas</span>
        </div>
      </div>

      ${activeBarHtml}

      <div class="seg-legend-bar">
        <span><strong>Chips Sem 1–Sem 18:</strong></span>
        <span><strong>C</strong> Concluido</span>
        <span><strong>A</strong> Activo</span>
        <span><strong>D</strong> Desertaron</span>
        <span><strong>I</strong> Inactivo</span>
        <span><strong>P</strong> Insc. pend.</span>
        <span><strong>Au</strong> Ausente</span>
        <span><strong>B</strong> Baja</span>
      </div>

      <div class="seg-table-scroll">
        <table class="seg-table">
          <thead>
            <tr>${thHtml}</tr>
          </thead>
          <tbody>
            ${rowsHtml || `<tr><td colspan="${cols.length}" style="text-align:center;padding:28px;color:#64748B;">No hay alumnos que coincidan con los filtros seleccionados.</td></tr>`}
          </tbody>
        </table>
      </div>
      ${renderPaginationHtml(filtered.length, state.maestro.page, pageSize, 'maestro')}
    `;

    const rerender = () => renderVistaMaestro(container);
    $('ms-q').addEventListener('input', (e) => {
      state.maestro.q = e.target.value;
      state.maestro.page = 1;
      rerender();
      const inputEl = $('ms-q');
      if (inputEl) {
        inputEl.focus();
        inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
      }
    });
    $('ms-status').addEventListener('change', (e) => {
      state.maestro.status = e.target.value;
      state.maestro.page = 1;
      rerender();
    });
    $('ms-alert').addEventListener('change', (e) => {
      state.maestro.alert = e.target.value;
      state.maestro.page = 1;
      rerender();
    });
    $('ms-verified').addEventListener('change', (e) => {
      state.maestro.verified = e.target.value;
      state.maestro.page = 1;
      rerender();
    });
    bindTableFiltersAndChips(container, 'maestro', colMap, base, rerender);
    bindPagination(container, 'maestro', rerender);
  }

  // =========================================================================
  // VISTA 3: Histórico de Estatus (Matriz Compacta)
  // =========================================================================
  function getMatrizVisibleWeeks() {
    const slice = state.matriz.weekSlice;
    if (slice === '1-6') return WEEKS_CALENDAR.slice(0, 6).map((w) => w.week);
    if (slice === '7-12') return WEEKS_CALENDAR.slice(6, 12).map((w) => w.week);
    if (slice === '13-18') return WEEKS_CALENDAR.slice(12, 18).map((w) => w.week);
    if (slice === 'saved') {
      const saved = getSavedWeekNumbers();
      return saved.length > 0 ? saved : [1];
    }
    return WEEKS_CALENDAR.map((w) => w.week);
  }

  function buildMatrizColumnMap(visibleWeeks) {
    const cols = [
      { key: 'name', label: 'Nombre Completo', kind: 'text', thClass: 'seg-sticky-col-1', getDisplay: (st) => st.name || '—' },
      { key: 'email', label: 'Correo Electrónico', kind: 'text', thClass: 'seg-sticky-col-2', getDisplay: (st) => st.email || '—' },
    ];
    for (const wNum of visibleWeeks) {
      for (const ck of COURSE_KEYS) {
        cols.push({
          key: `wk_${wNum}_${ck}`,
          label: `Sem ${wNum} · ${COURSE_INFO[ck].short}`,
          shortLabel: COURSE_INFO[ck].short,
          kind: 'text',
          weekNum: wNum,
          courseKey: ck,
          getDisplay: (st) => state.history.weeks?.[String(wNum)]?.students?.[st.email]?.courses?.[ck]?.code || '-',
        });
      }
    }
    const colMap = {};
    for (const c of cols) colMap[c.key] = c;
    return { cols, colMap };
  }

  function getBaseMatrizRows() {
    const weekObj = getActiveWeekObj();
    const all = getMasterSortedStudents(weekObj);
    const q = state.matriz.q.trim().toLowerCase();
    const codeFilter = state.matriz.code;
    const saved = getSavedWeekNumbers();
    const lastWk = saved[saved.length - 1];

    const base = all.filter((st) => {
      if (q && !st.name.toLowerCase().includes(q) && !st.email.toLowerCase().includes(q)) return false;
      if (codeFilter !== 'all' && lastWk) {
        const wkSt = state.history.weeks[String(lastWk)]?.students?.[st.email];
        const hasCode = COURSE_KEYS.some((ck) => (wkSt?.courses?.[ck]?.code || '-') === codeFilter);
        if (!hasCode) return false;
      }
      return true;
    });
    return { all, base };
  }

  function getFilteredMatrizStudents(options) {
    const visibleWeeks = getMatrizVisibleWeeks();
    const { colMap } = buildMatrizColumnMap(visibleWeeks);
    const { base } = getBaseMatrizRows();
    return applyColumnFiltersAndSort(base, 'matriz', colMap, options);
  }

  function renderVistaMatriz(container) {
    const saved = getSavedWeekNumbers();
    if (saved.length === 0) {
      container.innerHTML = renderEmptyState();
      return;
    }

    const visibleWeeks = getMatrizVisibleWeeks();
    const { colMap } = buildMatrizColumnMap(visibleWeeks);
    const { all, base } = getBaseMatrizRows();
    const filtered = applyColumnFiltersAndSort(base, 'matriz', colMap);
    const pageSize = state.matriz.pageSize;
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    state.matriz.page = Math.min(Math.max(1, state.matriz.page), totalPages);
    const start = (state.matriz.page - 1) * pageSize;
    const slice = filtered.slice(start, start + pageSize);

    const groupHeaders = visibleWeeks
      .map((wNum) => {
        const hasWk = Boolean(state.history.weeks?.[String(wNum)]);
        return `<th colspan="7" style="text-align:center;border-left:2px solid #334155;">Estado Semana ${wNum}${hasWk ? '' : ' (Pend.)'}</th>`;
      })
      .join('');

    const subHeaders = visibleWeeks
      .map((wNum) =>
        COURSE_KEYS.map((ck) => {
          const col = colMap[`wk_${wNum}_${ck}`];
          const extra = `style="border-left:${ck === 'C1' ? '2px solid #334155' : 'none'};"`;
          return renderFilterTh(col, 'matriz', extra, '');
        }).join('')
      )
      .join('');

    const bodyRows = slice
      .map((st) => {
        const weekCells = visibleWeeks
          .map((wNum) => {
            const wkStudents = state.history.weeks?.[String(wNum)]?.students;
            const stEntry = wkStudents?.[st.email];
            return COURSE_KEYS.map((ck) => {
              const code = stEntry?.courses?.[ck]?.code || '-';
              const cls = code === 'CC' ? 'mx-CC' : code === 'IC' ? 'mx-IC' : code === 'IV' ? 'mx-IV' : code === 'DB' ? 'mx-DB' : 'mx-none';
              return `<td class="mx-cell ${cls}" style="border-left:${ck === 'C1' ? '2px solid #CBD5E1' : 'none'};">${ND.esc(code)}</td>`;
            }).join('');
          })
          .join('');

        return `
          <tr>
            <td class="seg-sticky-col-1" title="${ND.esc(st.name)}"><strong>${ND.esc(st.name)}</strong></td>
            <td class="seg-sticky-col-2" title="${ND.esc(st.email)}">${ND.esc(st.email)}</td>
            ${weekCells}
          </tr>
        `;
      })
      .join('');

    const activeBarHtml = renderActiveFiltersBarHtml('matriz', filtered.length, all.length, colMap, 'alumnos');

    container.innerHTML = `
      <div class="seg-filter-bar">
        <div class="seg-filter-group">
          <input type="search" id="mx-q" class="seg-input seg-input-search" placeholder="Buscar alumno o correo..." value="${ND.esc(state.matriz.q)}" />
          <select id="mx-code" class="seg-select">
            <option value="all">Todos los códigos (último corte)</option>
            <option value="CC" ${state.matriz.code === 'CC' ? 'selected' : ''}>Con CC (Curso Completado)</option>
            <option value="IC" ${state.matriz.code === 'IC' ? 'selected' : ''}>Con IC (Inscrito)</option>
            <option value="IV" ${state.matriz.code === 'IV' ? 'selected' : ''}>Con IV (Invitado)</option>
            <option value="DB" ${state.matriz.code === 'DB' ? 'selected' : ''}>Con DB (Dado de Baja)</option>
          </select>
          <select id="mx-slice" class="seg-select">
            <option value="all" ${state.matriz.weekSlice === 'all' ? 'selected' : ''}>Todas las semanas (Sem 1 – Sem 18)</option>
            <option value="saved" ${state.matriz.weekSlice === 'saved' ? 'selected' : ''}>Solo semanas con datos guardados</option>
            <option value="1-6" ${state.matriz.weekSlice === '1-6' ? 'selected' : ''}>Sem 1 – Sem 6</option>
            <option value="7-12" ${state.matriz.weekSlice === '7-12' ? 'selected' : ''}>Sem 7 – Sem 12</option>
            <option value="13-18" ${state.matriz.weekSlice === '13-18' ? 'selected' : ''}>Sem 13 – Sem 18</option>
          </select>
        </div>
      </div>

      ${activeBarHtml}

      <div class="seg-legend-bar">
        <span><strong>Código de colores:</strong></span>
        <span class="st-cell mx-IC">IC · Inscrito</span>
        <span class="st-cell mx-IV">IV · Invitado</span>
        <span class="st-cell mx-CC">CC · Completado</span>
        <span class="st-cell mx-DB">DB · Dado de Baja</span>
        <span class="st-cell" style="background:#F8FAFC;color:#64748B;">- · Sin registro</span>
      </div>

      <div class="seg-table-scroll">
        <table class="seg-table">
          <thead>
            <tr class="seg-head-row-1">
              ${renderFilterTh(colMap.name, 'matriz', 'rowspan="2"', 'seg-sticky-col-1')}
              ${renderFilterTh(colMap.email, 'matriz', 'rowspan="2"', 'seg-sticky-col-2')}
              ${groupHeaders}
            </tr>
            <tr class="seg-head-row-2">
              ${subHeaders}
            </tr>
          </thead>
          <tbody>
            ${bodyRows || '<tr><td colspan="20" style="text-align:center;padding:28px;color:#64748B;">Sin coincidencias en la matriz.</td></tr>'}
          </tbody>
        </table>
      </div>
      ${renderPaginationHtml(filtered.length, state.matriz.page, pageSize, 'matriz')}
    `;

    const rerender = () => renderVistaMatriz(container);
    $('mx-q').addEventListener('input', (e) => {
      state.matriz.q = e.target.value;
      state.matriz.page = 1;
      rerender();
      const inputEl = $('mx-q');
      if (inputEl) {
        inputEl.focus();
        inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
      }
    });
    $('mx-code').addEventListener('change', (e) => {
      state.matriz.code = e.target.value;
      state.matriz.page = 1;
      rerender();
    });
    $('mx-slice').addEventListener('change', (e) => {
      state.matriz.weekSlice = e.target.value;
      rerender();
    });
    bindTableFiltersAndChips(container, 'matriz', colMap, base, rerender);
    bindPagination(container, 'matriz', rerender);
  }

  // =========================================================================
  // VISTA 4: Gradebooks por Curso (C1 a C7)
  // =========================================================================
  function buildGradebookColumnMap(course, moduleHeaders) {
    const numDisp = (val) => (val !== null && val !== undefined && Number.isFinite(Number(val)) ? `${Number(val).toFixed(1)}%` : '—');
    const numVal = (val) => (val !== null && val !== undefined && Number.isFinite(Number(val)) ? Number(val) : null);

    const cols = [
      { key: 'name', label: 'Nombre Completo', kind: 'text', thClass: 'seg-sticky-col-1', getDisplay: (st) => st.name || '—' },
      { key: 'email', label: 'Correo Electrónico', kind: 'text', thClass: 'seg-sticky-col-2', getDisplay: (st) => st.email || '—' },
      {
        key: 'code',
        label: 'Estatus',
        kind: 'text',
        getDisplay: (st) => st.courses?.[course]?.code || '-',
      },
    ];

    moduleHeaders.forEach((mh, idx) => {
      cols.push({
        key: `mod_${idx}`,
        label: mh,
        shortLabel: mh.length > 26 ? `${mh.slice(0, 24)}…` : mh,
        title: mh,
        kind: 'numeric',
        getDisplay: (st) => numDisp(st.courses?.[course]?.modules?.[mh]),
        getNum: (st) => numVal(st.courses?.[course]?.modules?.[mh]),
      });
    });

    cols.push(
      {
        key: 'final_exam',
        label: 'Examen Final',
        kind: 'numeric',
        getDisplay: (st) => numDisp(st.courses?.[course]?.final_exam),
        getNum: (st) => numVal(st.courses?.[course]?.final_exam),
      },
      {
        key: 'average',
        label: 'Average',
        kind: 'numeric',
        getDisplay: (st) => numDisp(st.courses?.[course]?.average),
        getNum: (st) => numVal(st.courses?.[course]?.average),
      },
      {
        key: 'class_grade',
        label: `Class Grade % (Sem ${state.activeWeek})`,
        kind: 'numeric',
        getDisplay: (st) => numDisp(getEffectiveCourseGrade(st.courses?.[course])),
        getNum: (st) => numVal(getEffectiveCourseGrade(st.courses?.[course])),
      }
    );

    const savedWeeks = getSavedWeekNumbers();
    for (const w of WEEKS_CALENDAR) {
      const has = savedWeeks.includes(w.week);
      cols.push({
        key: `wk_${w.week}`,
        label: w.label,
        kind: 'numeric',
        extraStyle: `text-align:center;${has ? '' : 'opacity:0.55;'}`,
        getDisplay: (st) => {
          const wkC = state.history.weeks?.[String(w.week)]?.students?.[st.email]?.courses?.[course];
          return numDisp(getEffectiveCourseGrade(wkC));
        },
        getNum: (st) => {
          const wkC = state.history.weeks?.[String(w.week)]?.students?.[st.email]?.courses?.[course];
          return numVal(getEffectiveCourseGrade(wkC));
        },
      });
    }

    const colMap = {};
    for (const c of cols) colMap[c.key] = c;
    return { cols, colMap };
  }

  function getBaseGradebookRows(weekObj) {
    const course = state.gradebooks.course;
    const all = getMasterSortedStudents(weekObj);
    const q = state.gradebooks.q.trim().toLowerCase();
    const traffic = state.gradebooks.traffic;

    const base = all.filter((st) => {
      if (q && !st.name.toLowerCase().includes(q) && !st.email.toLowerCase().includes(q)) return false;
      const g = getEffectiveCourseGrade(st.courses?.[course]);
      if (traffic === 'green' && !(g !== null && g >= 70)) return false;
      if (traffic === 'amber' && !(g !== null && g > 0 && g < 70)) return false;
      if (traffic === 'red' && !(g !== null && g === 0)) return false;
      if (traffic === 'none' && g !== null) return false;
      return true;
    });
    return { all, base };
  }

  function getFilteredGradebookStudents(weekObj, options) {
    const course = state.gradebooks.course;
    const moduleHeaders = Array.isArray(weekObj.course_module_headers?.[course]) ? weekObj.course_module_headers[course] : [];
    const { colMap } = buildGradebookColumnMap(course, moduleHeaders);
    const { base } = getBaseGradebookRows(weekObj);
    return applyColumnFiltersAndSort(base, 'gradebooks', colMap, options);
  }

  function renderVistaGradebooks(container) {
    const weekObj = getActiveWeekObj();
    if (!weekObj) {
      container.innerHTML = renderEmptyState();
      return;
    }

    const course = state.gradebooks.course;
    const cMeta = COURSE_INFO[course];
    const moduleHeaders = Array.isArray(weekObj.course_module_headers?.[course]) ? weekObj.course_module_headers[course] : [];
    const { cols, colMap } = buildGradebookColumnMap(course, moduleHeaders);
    const { all, base } = getBaseGradebookRows(weekObj);
    const filtered = applyColumnFiltersAndSort(base, 'gradebooks', colMap);
    const pageSize = state.gradebooks.pageSize;
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    state.gradebooks.page = Math.min(Math.max(1, state.gradebooks.page), totalPages);
    const start = (state.gradebooks.page - 1) * pageSize;
    const slice = filtered.slice(start, start + pageSize);

    const courseBtns = COURSE_KEYS.map(
      (ck) =>
        `<button type="button" class="seg-course-btn ${course === ck ? 'active' : ''}" data-gb-course="${ck}">${COURSE_INFO[ck].short} · ${ND.esc(COURSE_INFO[ck].name)}</button>`
    ).join('');

    const thHtml = cols
      .map((col) => renderFilterTh(col, 'gradebooks', col.extraStyle ? `style="${col.extraStyle}"` : '', col.thClass || ''))
      .join('');

    const rowsHtml = slice
      .map((st) => {
        const c = st.courses?.[course] || {};
        const modTds = moduleHeaders
          .map((mh) => {
            const val = c.modules?.[mh];
            const cls = getTrafficClass(val);
            return `<td class="tabular-nums ${cls}" style="text-align:center;">${val !== null && val !== undefined ? `${Number(val).toFixed(1)}%` : '—'}</td>`;
          })
          .join('');

        const fe = c.final_exam;
        const avg = c.average;
        const cg = getEffectiveCourseGrade(c);

        const wkTds = WEEKS_CALENDAR.map((w) => {
          const wkSt = state.history.weeks?.[String(w.week)]?.students?.[st.email];
          const wkC = wkSt?.courses?.[course];
          const val = getEffectiveCourseGrade(wkC);
          if (val === null || val === undefined) {
            return `<td class="tabular-nums" style="text-align:center;color:#94A3B8;">—</td>`;
          }
          return `<td class="tabular-nums ${getTrafficClass(val)}" style="text-align:center;">${Number(val).toFixed(1)}%</td>`;
        }).join('');

        return `
          <tr>
            <td class="seg-sticky-col-1" title="${ND.esc(st.name)}"><strong>${ND.esc(st.name)}</strong></td>
            <td class="seg-sticky-col-2" title="${ND.esc(st.email)}">${ND.esc(st.email)}</td>
            <td class="mx-cell ${c.code && c.code !== '-' ? `mx-${c.code}` : 'mx-none'}">${ND.esc(c.code || '-')}</td>
            ${modTds}
            <td class="tabular-nums ${getTrafficClass(fe)}" style="text-align:center;">${fe !== null && fe !== undefined ? `${Number(fe).toFixed(1)}%` : '—'}</td>
            <td class="tabular-nums ${getTrafficClass(avg)}" style="text-align:center;">${avg !== null && avg !== undefined ? `${Number(avg).toFixed(1)}%` : '—'}</td>
            <td class="tabular-nums ${getTrafficClass(cg)}" style="text-align:center;">${cg !== null && cg !== undefined ? `${Number(cg).toFixed(1)}%` : '—'}</td>
            ${wkTds}
          </tr>
        `;
      })
      .join('');

    const activeBarHtml = renderActiveFiltersBarHtml('gradebooks', filtered.length, all.length, colMap, 'alumnos');

    container.innerHTML = `
      <div class="seg-course-pills">${courseBtns}</div>

      <div class="seg-filter-bar">
        <div class="seg-filter-group">
          <input type="search" id="gb-q" class="seg-input seg-input-search" placeholder="Buscar alumno en ${ND.esc(cMeta.short)}..." value="${ND.esc(state.gradebooks.q)}" />
          <select id="gb-traffic" class="seg-select">
            <option value="all">Semáforo: Todos</option>
            <option value="green" ${state.gradebooks.traffic === 'green' ? 'selected' : ''}>Verde (>= 70%)</option>
            <option value="amber" ${state.gradebooks.traffic === 'amber' ? 'selected' : ''}>Ámbar (0.1% – 69.9%)</option>
            <option value="red" ${state.gradebooks.traffic === 'red' ? 'selected' : ''}>Rojo (0%)</option>
            <option value="none" ${state.gradebooks.traffic === 'none' ? 'selected' : ''}>Sin calificación</option>
          </select>
        </div>
        <div class="seg-legend-bar" style="margin:0;">
          <span class="st-cell gr-green">&ge; 70% Aprobado</span>
          <span class="st-cell gr-amber">0.1 – 69.9% En riesgo</span>
          <span class="st-cell gr-red">0% Sin avance</span>
        </div>
      </div>

      ${activeBarHtml}

      <div class="seg-table-scroll">
        <table class="seg-table">
          <thead>
            <tr>${thHtml}</tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="26" style="text-align:center;padding:28px;color:#64748B;">Sin registros para este filtro en ' + ND.esc(cMeta.short) + '.</td></tr>'}
          </tbody>
        </table>
      </div>
      ${renderPaginationHtml(filtered.length, state.gradebooks.page, pageSize, 'gradebooks')}
    `;

    const rerender = () => renderVistaGradebooks(container);
    container.querySelectorAll('[data-gb-course]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.gradebooks.course = btn.getAttribute('data-gb-course');
        // Remove previous course's dynamic module filters/sort so no stale module filter stays active
        for (const k of Object.keys(state.gradebooks.colFilters || {})) {
          if (k.startsWith('mod_')) delete state.gradebooks.colFilters[k];
        }
        if (state.gradebooks.sort && state.gradebooks.sort.key.startsWith('mod_')) {
          state.gradebooks.sort = null;
        }
        state.gradebooks.page = 1;
        closeColumnPopover();
        rerender();
      });
    });
    $('gb-q').addEventListener('input', (e) => {
      state.gradebooks.q = e.target.value;
      state.gradebooks.page = 1;
      rerender();
      const inputEl = $('gb-q');
      if (inputEl) {
        inputEl.focus();
        inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
      }
    });
    $('gb-traffic').addEventListener('change', (e) => {
      state.gradebooks.traffic = e.target.value;
      state.gradebooks.page = 1;
      rerender();
    });
    bindTableFiltersAndChips(container, 'gradebooks', colMap, base, rerender);
    bindPagination(container, 'gradebooks', rerender);
  }

  // =========================================================================
  // VISTA 5: Alumnos Recuperados
  // =========================================================================
  function buildRecuperadosColumnMap(includeC7Override) {
    const includeC7 = includeC7Override === undefined ? isIncludeC7() : Boolean(includeC7Override);
    const divisor = includeC7 ? COURSE_KEYS.length : COURSE_KEYS_NO_C7.length;
    const cols = [
      { key: 'name', label: 'Nombre Completo', kind: 'text', thClass: 'seg-sticky-col-1', getDisplay: (ev) => ev.name || '—' },
      { key: 'email', label: 'Correo Electrónico', kind: 'text', thClass: 'seg-sticky-col-2', getDisplay: (ev) => ev.email || '—' },
      {
        key: 'weekLabel',
        label: 'Semana de Recuperación',
        kind: 'numeric',
        getDisplay: (ev) => `${ev.weekLabel} (desde ${ev.prevWeekLabel})`,
        getNum: (ev) => Number(ev.weekNum || 0),
      },
      { key: 'cutoffDate', label: 'Fecha de Recuperación', kind: 'text', getDisplay: (ev) => ev.cutoffDate || '—' },
      { key: 'prevStatus', label: 'Estatus Anterior', kind: 'text', getDisplay: (ev) => ev.prevStatus || '—' },
      { key: 'currStatus', label: 'Estatus Actual', kind: 'text', getDisplay: (ev) => ev.currStatus || '—' },
      {
        key: 'concluidos_count',
        label: 'Concluidos',
        subHtml: `<span class="seg-th-sub${!includeC7 ? ' is-no-c7' : ''}">/${divisor}</span>`,
        title: `Cursos concluidos sobre ${divisor} (${includeC7 ? 'Con Examen C1–C7' : 'Sin Examen C1–C6'})`,
        kind: 'numeric',
        getDisplay: (ev) => `${Number(ev.concluidos_count ?? 0)}/${divisor}`,
        getNum: (ev) => Number(ev.concluidos_count ?? 0),
      },
      {
        key: 'prom_global',
        label: 'Prom. Gral %',
        subHtml: `<span class="seg-th-sub${!includeC7 ? ' is-no-c7' : ''}">${includeC7 ? 'Con C7' : 'Sin C7'}</span>`,
        title: includeC7 ? 'Promedio Global calculado Con Examen Final (C1–C7)' : 'Promedio Global calculado Sin Examen Final (C1–C6)',
        kind: 'numeric',
        getDisplay: (ev) => `${Number(ev.prom_global || 0).toFixed(1)}%`,
        getNum: (ev) => (Number.isFinite(Number(ev.prom_global)) ? Number(ev.prom_global) : 0),
      },
    ];

    for (const ck of COURSE_KEYS) {
      const isExcludedC7 = !includeC7 && ck === 'C7';
      const label = ck === 'C7' ? 'C7' : COURSE_INFO[ck].short;
      cols.push({
        key: `course_${ck}`,
        label,
        subHtml: isExcludedC7 ? '<span class="seg-c7-excl-tag">Excl. prom.</span>' : '',
        thClass: isExcludedC7 ? 'seg-col-c7-excluded' : '',
        title: isExcludedC7 ? `${COURSE_INFO[ck].name} · Excluido del promedio actual (Sin Examen C1–C6)` : COURSE_INFO[ck].name,
        kind: 'numeric',
        getDisplay: (ev) => {
          const g = ev.courseGrades?.[ck];
          return g !== null && g !== undefined ? `${Number(g).toFixed(1)}%` : '-';
        },
        getNum: (ev) => {
          const g = ev.courseGrades?.[ck];
          return g !== null && g !== undefined && Number.isFinite(Number(g)) ? Number(g) : null;
        },
      });
    }

    const colMap = {};
    for (const c of cols) colMap[c.key] = c;
    return { cols, colMap };
  }

  function getBaseRecoveries(events) {
    const q = state.recuperados.q.trim().toLowerCase();
    const wk = state.recuperados.week;
    const prevSt = state.recuperados.prevStatus || 'all';
    return events.filter((ev) => {
      if (q && !ev.name.toLowerCase().includes(q) && !ev.email.toLowerCase().includes(q)) return false;
      if (wk !== 'all' && String(ev.weekNum) !== wk) return false;
      if (prevSt !== 'all' && ev.prevStatus !== prevSt) return false;
      return true;
    });
  }

  function getFilteredRecoveries(events, options) {
    const { colMap } = buildRecuperadosColumnMap(options?.includeC7);
    const base = getBaseRecoveries(events);
    return applyColumnFiltersAndSort(base, 'recuperados', colMap, options);
  }

  function renderVistaRecuperados(container) {
    const saved = getSavedWeekNumbers();
    if (saved.length === 0) {
      container.innerHTML = renderEmptyState();
      return;
    }

    const includeC7 = isIncludeC7();
    const divisor = includeC7 ? COURSE_KEYS.length : COURSE_KEYS_NO_C7.length;
    const modeLabel = includeC7 ? 'Con Examen (C1–C7)' : 'Sin Examen (C1–C6)';
    const { events, byWeek } = computeRecoveries({ includeC7 });
    const { cols, colMap } = buildRecuperadosColumnMap(includeC7);
    const base = getBaseRecoveries(events);
    const filtered = applyColumnFiltersAndSort(base, 'recuperados', colMap);
    const pageSize = state.recuperados.pageSize;
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    state.recuperados.page = Math.min(Math.max(1, state.recuperados.page), totalPages);
    const start = (state.recuperados.page - 1) * pageSize;
    const slice = filtered.slice(start, start + pageSize);

    const summaryRows = byWeek
      .map(
        (w) => `
        <tr>
          <td><strong>${ND.esc(w.prevWeekLabel)} &rarr; ${ND.esc(w.weekLabel)}</strong></td>
          <td class="tabular-nums">${ND.esc(w.cutoffDate)}</td>
          <td class="tabular-nums">${w.nonActivePrevCount}</td>
          <td class="tabular-nums" style="color:#166534;font-weight:800;">${w.recoveredCount}</td>
          <td class="tabular-nums">${w.ratePct.toFixed(1)}%</td>
        </tr>
      `
      )
      .join('');

    const detailRows = slice
      .map((ev) => {
        const prevMeta = getStatusMeta(ev.prevStatus);
        const currMeta = getStatusMeta(ev.currStatus);
        const promCls = getRecoveryPromTrafficClass(ev.prom_global);
        const courseCells = COURSE_KEYS.map((ck) => {
          const g = ev.courseGrades?.[ck];
          const hasNum = g !== null && g !== undefined && Number.isFinite(Number(g));
          const isExcludedC7 = !includeC7 && ck === 'C7';
          const gText = hasNum ? `${Number(g).toFixed(1)}%` : '-';
          const cls = isExcludedC7 ? 'seg-col-c7-excluded' : hasNum ? getRecoveryPromTrafficClass(g) : '';
          const titleAttr = isExcludedC7
            ? ` title="C7 · Excluido del promedio actual (${ND.esc(modeLabel)})"`
            : ` title="${ND.esc(COURSE_INFO[ck].name)}: ${ND.esc(gText)}"`;
          const exclSub = isExcludedC7 ? '<span class="seg-c7-excl-inline">Excl. prom.</span>' : '';
          return `<td class="tabular-nums ${cls}" style="text-align:center;${!hasNum ? 'color:#94A3B8;' : ''}"${titleAttr}><div>${ND.esc(gText)}</div>${exclSub}</td>`;
        }).join('');

        return `
          <tr>
            <td class="seg-sticky-col-1" title="${ND.esc(ev.name)}"><strong>${ND.esc(ev.name)}</strong></td>
            <td class="seg-sticky-col-2" title="${ND.esc(ev.email)}">${ND.esc(ev.email)}</td>
            <td><strong>${ND.esc(ev.weekLabel)}</strong> <span style="color:#64748B;">(desde ${ND.esc(ev.prevWeekLabel)})</span></td>
            <td class="tabular-nums">${ND.esc(ev.cutoffDate)}</td>
            <td><span class="st-cell ${prevMeta.cls}">${ND.esc(ev.prevStatus)}</span></td>
            <td><span class="st-cell ${currMeta.cls}">${ND.esc(ev.currStatus)}</span></td>
            <td class="tabular-nums" style="text-align:center;font-weight:700;">${ev.concluidos_count}/${divisor}</td>
            <td class="tabular-nums ${promCls}" style="text-align:center;">${Number(ev.prom_global || 0).toFixed(1)}%</td>
            ${courseCells}
          </tr>
        `;
      })
      .join('');

    const wkOptions = [`<option value="all">Todas las semanas</option>`]
      .concat(byWeek.map((w) => `<option value="${w.weekNum}" ${state.recuperados.week === String(w.weekNum) ? 'selected' : ''}>${w.weekLabel} (${w.recoveredCount})</option>`))
      .join('');

    const prevStatusMap = new Map();
    for (const ev of events) {
      prevStatusMap.set(ev.prevStatus, (prevStatusMap.get(ev.prevStatus) || 0) + 1);
    }
    const prevStatusOptions = [`<option value="all">Estatus anterior: Todos</option>`]
      .concat(
        Array.from(prevStatusMap.entries())
          .sort((a, b) => a[0].localeCompare(b[0], 'es', { sensitivity: 'base' }))
          .map(
            ([stName, cnt]) =>
              `<option value="${ND.esc(stName)}" ${state.recuperados.prevStatus === stName ? 'selected' : ''}>${ND.esc(stName)} (${cnt})</option>`
          )
      )
      .join('');

    const thHtml = cols.map((col) => renderFilterTh(col, 'recuperados', '', col.thClass || '')).join('');
    const activeBarHtml = renderActiveFiltersBarHtml('recuperados', filtered.length, events.length, colMap, 'recuperados');

    container.innerHTML = `
      <div class="seg-kpis" style="grid-template-columns:repeat(3,minmax(160px,1fr));">
        <div class="seg-kpi kpi-green">
          <div class="seg-kpi-lbl">Total Recuperaciones Detectadas</div>
          <div class="seg-kpi-val tabular-nums">${events.length}</div>
          <div class="seg-kpi-sub">Transiciones de no-Activo a Activo / Concluido</div>
        </div>
        <div class="seg-kpi">
          <div class="seg-kpi-lbl">Semanas Evaluadas</div>
          <div class="seg-kpi-val tabular-nums">${saved.length}</div>
          <div class="seg-kpi-sub">${saved.length < 2 ? 'Requiere al menos 2 semanas guardadas' : `Comparando ${byWeek.length} transición(es)`}</div>
        </div>
        <div class="seg-kpi kpi-blue">
          <div class="seg-kpi-lbl">Alumnos Únicos Recuperados</div>
          <div class="seg-kpi-val tabular-nums">${new Set(events.map((e) => e.email)).size}</div>
          <div class="seg-kpi-sub">Reincorporados exitosamente · ${ND.esc(modeLabel)}</div>
        </div>
      </div>

      <section class="seg-panel" style="margin-bottom:18px;">
        <div class="seg-panel-head">
          <h2 class="seg-panel-title">Resumen Semanal de Recuperación</h2>
        </div>
        <div class="seg-table-scroll" style="max-height:240px;">
          <table class="seg-table">
            <thead>
              <tr>
                <th>Transición</th>
                <th>Fecha de Recuperación</th>
                <th>No-Activos en semana previa</th>
                <th>Recuperados a Activo</th>
                <th>Tasa de recuperación</th>
              </tr>
            </thead>
            <tbody>
              ${summaryRows || '<tr><td colspan="5" style="text-align:center;padding:18px;color:#64748B;">Carga al menos 2 semanas consecutivas para detectar recuperaciones entre Sem N-1 y Sem N.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>

      <section class="seg-panel">
        <div class="seg-panel-head">
          <h2 class="seg-panel-title">Detalle de Alumnos Recuperados</h2>
          <div class="seg-filter-group">
            <input type="search" id="rc-q" class="seg-input seg-input-search" placeholder="Nombre o correo..." value="${ND.esc(state.recuperados.q)}" />
            <select id="rc-week" class="seg-select" aria-label="Filtrar por semana de recuperación">${wkOptions}</select>
            <select id="rc-prev-status" class="seg-select" aria-label="Filtrar por estatus anterior">${prevStatusOptions}</select>
            <button type="button" id="btn-rc-export-filtered" class="seg-btn seg-btn-primary" title="Descargar en CSV exactamente los ${filtered.length} registros filtrados">
              📥 Exportar CSV filtrado (<span class="tabular-nums">${filtered.length}</span>)
            </button>
          </div>
        </div>
        ${activeBarHtml}
        <div class="seg-legend-bar">
          <span><strong>Semáforo Prom. Gral %:</strong></span>
          <span class="st-cell gr-green">&ge; 70%</span>
          <span class="st-cell gr-amber">60 – 69.9%</span>
          <span class="st-cell gr-red">&lt; 60%</span>
          <span style="color:#64748B;">· Modo activo: <strong>${ND.esc(modeLabel)}</strong></span>
        </div>
        <div class="seg-table-scroll">
          <table class="seg-table">
            <thead>
              <tr>${thHtml}</tr>
            </thead>
            <tbody>
              ${detailRows || `<tr><td colspan="${cols.length}" style="text-align:center;padding:24px;color:#64748B;">Sin eventos de recuperación registrados para este filtro.</td></tr>`}
            </tbody>
          </table>
        </div>
        ${renderPaginationHtml(filtered.length, state.recuperados.page, pageSize, 'recuperados')}
      </section>
    `;

    const rerender = () => renderVistaRecuperados(container);
    $('rc-q').addEventListener('input', (e) => {
      state.recuperados.q = e.target.value;
      state.recuperados.page = 1;
      rerender();
      const inputEl = $('rc-q');
      if (inputEl) {
        inputEl.focus();
        inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
      }
    });
    $('rc-week').addEventListener('change', (e) => {
      state.recuperados.week = e.target.value;
      state.recuperados.page = 1;
      rerender();
    });
    $('rc-prev-status').addEventListener('change', (e) => {
      state.recuperados.prevStatus = e.target.value;
      state.recuperados.page = 1;
      rerender();
    });
    const exportFilteredBtn = $('btn-rc-export-filtered');
    if (exportFilteredBtn) {
      exportFilteredBtn.addEventListener('click', () => {
        exportCurrentTabCsv({ ignoreAll: false });
      });
    }
    bindTableFiltersAndChips(container, 'recuperados', colMap, base, rerender);
    bindPagination(container, 'recuperados', rerender);
  }

  // =========================================================================
  // VISTA 6: Ranking y Podio Olímpico (Super Admin · Modo Proyector)
  // =========================================================================
  function getCourseNumericGrade(st, ck) {
    return getEffectiveCourseGrade(st.courses?.[ck]);
  }

  function isCourseConcluded(st, ck) {
    const code = st.courses?.[ck]?.code || '-';
    if (code === 'CC') return true;
    const g = getCourseNumericGrade(st, ck);
    return g !== null && g >= 70;
  }

  function isCourseApproved(st, ck) {
    return isCourseConcluded(st, ck);
  }

  function formatPts(val) {
    const rounded = Math.round(Number(val || 0) * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }

  function computeGlobalProgramStats(st, includeC7Override) {
    const includeC7 = includeC7Override === undefined ? isIncludeC7() : Boolean(includeC7Override);
    const activeKeys = getActiveCourseKeys(includeC7);
    const divisor = activeKeys.length;
    const maxPts = divisor * 100;
    let rawSum = 0;
    let concluidosCount = 0;
    let startedCount = 0;
    for (const ck of activeKeys) {
      const g = getCourseNumericGrade(st, ck);
      const val = g !== null && Number.isFinite(Number(g)) ? Number(g) : 0;
      rawSum += val;
      if (isCourseConcluded(st, ck)) concluidosCount++;
      if (g !== null && g > 0) startedCount++;
    }
    const c7Grade = getCourseNumericGrade(st, 'C7');
    const c7Code = st.courses?.C7?.code || '-';
    const c7Concluded = c7Code === 'CC' || (c7Grade !== null && c7Grade >= 70);
    const c7Started = c7Grade !== null && c7Grade > 0;
    const c7Tier = c7Concluded ? 2 : c7Started ? 1 : 0;
    const sumaTotal = Math.round(rawSum * 10) / 10;
    const promGlobal = Math.round((rawSum / divisor) * 10) / 10;
    return {
      includeC7,
      divisor,
      maxPts,
      concluidosCount,
      startedCount,
      sumaTotal,
      promGlobal,
      promGlobal7: promGlobal,
      c7Grade,
      c7Code,
      c7Concluded,
      c7Started,
      c7Tier,
    };
  }

  function computeRankingData(weekObj) {
    const includeC7 = isIncludeC7();
    const scope = state.ranking.scope || 'general';
    const minFilter = state.ranking.minFilter || 'all';
    const q = (state.ranking.q || '').trim().toLowerCase();
    const all = getMasterSortedStudents(weekObj, { snapshotOnly: true, includeC7 });
    const requiredTotal = includeC7 ? COURSE_KEYS.length : COURSE_KEYS_NO_C7.length;

    const filterCounts = {
      all: all.length,
      active: 0,
      min3: 0,
      all_concluded: 0,
      c1_c6_concluded: 0,
      c7_concluded: 0,
    };

    const prepared = all.map((st) => {
      const gs = computeGlobalProgramStats(st, includeC7);
      const gs6 = includeC7 ? computeGlobalProgramStats(st, false) : gs;
      const gs7 = includeC7 ? gs : computeGlobalProgramStats(st, true);
      const isActive = st.status_operativo === 'Activo' || st.status_operativo === 'Concluido';
      const isMin3 = Number(st.evaluated_count || 0) >= 3;
      const isAllConcluded = gs.concluidosCount === requiredTotal;
      const isC1C6Concluded = gs6.concluidosCount === COURSE_KEYS_NO_C7.length;
      const isC7Concluded = Boolean(gs7.c7Concluded);

      if (isActive) filterCounts.active++;
      if (isMin3) filterCounts.min3++;
      if (isAllConcluded) filterCounts.all_concluded++;
      if (isC1C6Concluded) filterCounts.c1_c6_concluded++;
      if (isC7Concluded) filterCounts.c7_concluded++;

      return { st, gs, isActive, isMin3, isAllConcluded, isC1C6Concluded, isC7Concluded };
    });

    const eligibleItems = prepared.filter((item) => {
      if (minFilter === 'active') return item.isActive;
      if (minFilter === 'min3') return item.isMin3;
      if (minFilter === 'all_concluded') return item.isAllConcluded;
      if (minFilter === 'c1_c6_concluded') return item.isC1C6Concluded;
      if (minFilter === 'c7_concluded') return item.isC7Concluded;
      return true;
    });

    const enriched = eligibleItems.map(({ st, gs }) => {
      const promCursados = Math.round(Number(st.avg_grade || 0) * 10) / 10;
      const courseGrade = scope !== 'general' ? getCourseNumericGrade(st, scope) : null;
      const courseCode = scope !== 'general' ? (st.courses?.[scope]?.code || '-') : '-';
      return Object.assign({}, st, {
        includeC7,
        divisor: gs.divisor,
        maxPts: gs.maxPts,
        concluidosCount: gs.concluidosCount,
        approvedCount: gs.concluidosCount,
        startedCount: gs.startedCount,
        sumaTotal: gs.sumaTotal,
        promGlobal: gs.promGlobal,
        promGlobal7: gs.promGlobal,
        promCursados,
        avgRounded: gs.promGlobal,
        c7Grade: gs.c7Grade,
        c7Concluded: gs.c7Concluded,
        c7Started: gs.c7Started,
        c7Tier: gs.c7Tier,
        courseGrade,
        courseCode,
      });
    });

    const codeOrder = { CC: 0, IC: 1, IV: 2, DB: 3, '-': 4 };
    enriched.sort((a, b) => {
      if (scope === 'general') {
        if (b.concluidosCount !== a.concluidosCount) return b.concluidosCount - a.concluidosCount;
        const sumDiff = Math.round(b.sumaTotal * 10) - Math.round(a.sumaTotal * 10);
        if (sumDiff !== 0) return sumDiff;
        if (includeC7 && b.c7Tier !== a.c7Tier) return b.c7Tier - a.c7Tier;
        if (b.startedCount !== a.startedCount) return b.startedCount - a.startedCount;
        return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
      }
      const aHas = a.courseGrade !== null;
      const bHas = b.courseGrade !== null;
      if (aHas !== bHas) return aHas ? -1 : 1;
      if (aHas && bHas) {
        const gDiff = Math.round(b.courseGrade * 10) - Math.round(a.courseGrade * 10);
        if (gDiff !== 0) return gDiff;
      } else {
        const ca = codeOrder[a.courseCode] ?? 4;
        const cb = codeOrder[b.courseCode] ?? 4;
        if (ca !== cb) return ca - cb;
      }
      const sumDiff = Math.round(b.sumaTotal * 10) - Math.round(a.sumaTotal * 10);
      if (sumDiff !== 0) return sumDiff;
      if (b.concluidosCount !== a.concluidosCount) return b.concluidosCount - a.concluidosCount;
      return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
    });

    const tieCounts = {};
    for (const row of enriched) {
      if (scope === 'general') {
        row._tieKey = includeC7
          ? `${row.concluidosCount}|${Math.round(row.sumaTotal * 10)}|${row.c7Tier}|${row.startedCount}`
          : `${row.concluidosCount}|${Math.round(row.sumaTotal * 10)}|${row.startedCount}`;
      } else {
        row._tieKey =
          row.courseGrade !== null
            ? `${Math.round(row.courseGrade * 10)}|${Math.round(row.sumaTotal * 10)}|${row.concluidosCount}`
            : null;
      }
      if (row._tieKey) tieCounts[row._tieKey] = (tieCounts[row._tieKey] || 0) + 1;
    }

    for (let i = 0; i < enriched.length; i++) {
      const row = enriched[i];
      if (i > 0 && row._tieKey && row._tieKey === enriched[i - 1]._tieKey) {
        row.rank = enriched[i - 1].rank;
      } else {
        row.rank = i + 1;
      }
      row.isTie = Boolean(row._tieKey && tieCounts[row._tieKey] > 1);
    }

    const filtered = q
      ? enriched.filter((row) => {
          const rankQuery = q.replace(/^#/, '');
          if (rankQuery && /^\d+$/.test(rankQuery) && String(row.rank) === rankQuery) return true;
          if (row.name.toLowerCase().includes(q)) return true;
          if (!state.ranking.projector && row.email.toLowerCase().includes(q)) return true;
          return false;
        })
      : enriched;

    return {
      allCount: all.length,
      eligibleCount: eligibleItems.length,
      filterCounts,
      ranked: enriched,
      filtered,
      includeC7,
    };
  }

  function renderC7BadgeHtml(row) {
    if (row.c7Concluded) {
      return '<span class="seg-c7-badge" title="Examen Final C7 concluido / aprobado">🎓 C7</span>';
    }
    if (row.c7Started && row.c7Grade !== null) {
      return `<span class="seg-c7-badge is-partial" title="Examen Final C7 iniciado (${row.c7Grade.toFixed(1)}%)">C7: ${row.c7Grade.toFixed(0)}%</span>`;
    }
    return '';
  }

  function getPodiumRankLabel(rank, isTie) {
    const suffix = isTie ? ' (Empate)' : '';
    if (rank === 1) return `🥇 1º Lugar${suffix}`;
    if (rank === 2) return `🥈 2º Lugar${suffix}`;
    if (rank === 3) return `🥉 3º Lugar${suffix}`;
    return `#${rank} Lugar${suffix}`;
  }

  function renderRankingPodiumHtml(ranked, scope, includeC7Override) {
    if (!ranked || ranked.length === 0) {
      return '';
    }
    const includeC7 = includeC7Override === undefined ? isIncludeC7() : Boolean(includeC7Override);
    const divisor = includeC7 ? COURSE_KEYS.length : COURSE_KEYS_NO_C7.length;
    const maxPts = divisor * 100;
    const slots = [];
    if (ranked[1]) slots.push({ row: ranked[1], cls: 'is-rank-2' });
    if (ranked[0]) slots.push({ row: ranked[0], cls: 'is-rank-1' });
    if (ranked[2]) slots.push({ row: ranked[2], cls: 'is-rank-3' });

    const cardsHtml = slots
      .map(({ row, cls }) => {
        const mainScore =
          scope === 'general'
            ? `${row.promGlobal.toFixed(1)}%`
            : row.courseGrade !== null
            ? `${row.courseGrade.toFixed(1)}%`
            : row.courseCode || '—';

        const c7Badge = includeC7 ? renderC7BadgeHtml(row) : '';
        const ptsText = `${formatPts(row.sumaTotal)} / ${maxPts} pts`;

        const subLines =
          scope === 'general'
            ? `<div>Concluidos: <strong>${row.concluidosCount} / ${divisor}</strong> ${c7Badge}</div><div><strong>${ND.esc(ptsText)}</strong> · Inic: ${row.startedCount}/${divisor}</div>`
            : `<div>Prom. Global (${divisor}): <strong>${row.promGlobal.toFixed(1)}%</strong> (${ND.esc(ptsText)})</div><div>Concluidos: <strong>${row.concluidosCount} / ${divisor}</strong> ${c7Badge}</div>`;

        const miniCourses = COURSE_KEYS.map((ck) => {
          const g = getCourseNumericGrade(row, ck);
          const code = row.courses?.[ck]?.code || '-';
          const txt = g !== null ? `${Math.round(g)}%` : code !== '-' ? code : '—';
          const isExcludedC7 = !includeC7 && ck === 'C7';
          const colorCls = g !== null ? getTrafficClass(g) : code === 'CC' ? 'mx-CC' : '';
          const focusCls = scope === ck ? ' is-focus' : '';
          const exclCls = isExcludedC7 ? ' is-excluded' : '';
          const exclMini = isExcludedC7 ? '<span class="seg-pod-excl-mini">Excl.</span>' : '';
          const titleText = isExcludedC7 ? `${COURSE_INFO[ck].name} · Excluido del promedio` : COURSE_INFO[ck].name;
          return `<div class="seg-pod-cbox ${colorCls}${focusCls}${exclCls}" title="${ND.esc(titleText)}"><strong>${ND.esc(COURSE_INFO[ck].short)}</strong><span class="tabular-nums">${ND.esc(txt)}</span>${exclMini}</div>`;
        }).join('');

        const tieHtml = row.isTie
          ? `<span class="seg-pod-tie tabular-nums">#${row.rank}</span>`
          : `<span class="tabular-nums" style="font-size:0.74rem;font-weight:700;color:#64748B;">#${row.rank}</span>`;
        const displayMedal = getPodiumRankLabel(row.rank, row.isTie);
        const medalStyle = row.rank === 1 ? ' style="color:#854D0E;"' : '';
        const scoreCaption =
          scope === 'general'
            ? `<div style="font-size:0.68rem;font-weight:700;color:#64748B;margin-top:3px;">Prom. Global (${divisor})</div>`
            : '';

        return `
          <article class="seg-podium-card ${cls}">
            <div>
              <div class="seg-pod-top">
                <span class="seg-pod-medal"${medalStyle}>${ND.esc(displayMedal)}</span>
                ${tieHtml}
              </div>
              <h3 class="seg-pod-name">${ND.esc(row.name)}</h3>
              <div class="seg-pod-email seg-rk-email-wrap" title="${ND.esc(row.email)}">${ND.esc(row.email)}</div>
            </div>
            <div>
              <div class="seg-pod-metrics">
                <div>
                  <div class="seg-pod-score tabular-nums">${ND.esc(mainScore)}</div>
                  ${scoreCaption}
                </div>
                <div class="seg-pod-submetrics tabular-nums">${subLines}</div>
              </div>
              <div class="seg-pod-courses" style="margin-top:10px;">
                ${miniCourses}
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    const extraTop3 = ranked.slice(3).filter((r) => r.rank <= 3);
    const extraHtml =
      extraTop3.length > 0
        ? `
          <div class="seg-pod-ties-strip">
            <span class="seg-pod-ties-lbl">Empates adicionales en Top 3 (${extraTop3.length}):</span>
            ${extraTop3
              .map((r) => {
                const sc =
                  scope === 'general'
                    ? `${r.promGlobal.toFixed(1)}% · ${r.concluidosCount}/${divisor} · ${formatPts(r.sumaTotal)}/${maxPts} pts`
                    : r.courseGrade !== null
                    ? `${r.courseGrade.toFixed(1)}%`
                    : r.courseCode || '—';
                const rankLbl = getPodiumRankLabel(r.rank, true);
                const c7Pill = includeC7 && r.c7Concluded ? ' <span class="seg-c7-badge">🎓 C7</span>' : '';
                return `<span class="seg-pod-tie-pill">${ND.esc(rankLbl)} · <strong>${ND.esc(r.name)}</strong>${c7Pill} <span class="tabular-nums">(${ND.esc(sc)})</span></span>`;
              })
              .join('')}
          </div>
        `
        : '';

    return `<section class="seg-podium-stage" aria-label="Podio Top 3">${cardsHtml}</section>${extraHtml}`;
  }

  function renderVistaRanking(container) {
    const weekObj = getActiveWeekObj();
    if (!weekObj) {
      container.innerHTML = renderEmptyState();
      return;
    }

    const includeC7 = isIncludeC7();
    const divisor = includeC7 ? COURSE_KEYS.length : COURSE_KEYS_NO_C7.length;
    const maxPts = divisor * 100;
    const scope = state.ranking.scope || 'general';
    const minFilter = state.ranking.minFilter || 'all';
    const isProj = Boolean(state.ranking.projector);
    const { eligibleCount, filterCounts, filtered } = computeRankingData(weekObj);

    const rawPageSize = state.ranking.pageSize;
    const isShowAll = rawPageSize === 'all' || Number(rawPageSize) <= 0;
    const pageSize = isShowAll ? 'all' : Number(rawPageSize);
    const totalPages = isShowAll ? 1 : Math.max(1, Math.ceil(filtered.length / pageSize));
    state.ranking.page = isShowAll ? 1 : Math.min(Math.max(1, state.ranking.page), totalPages);
    const start = isShowAll ? 0 : (state.ranking.page - 1) * pageSize;
    const slice = isShowAll ? filtered : filtered.slice(start, start + pageSize);

    const scopeOpts = [`<option value="general" ${scope === 'general' ? 'selected' : ''}>Ranking General (Programa Completo)</option>`]
      .concat(
        COURSE_KEYS.map((ck) => {
          const label = ck === 'C7' ? 'Examen Final CS7' : `${COURSE_INFO[ck].short} · ${COURSE_INFO[ck].name}`;
          return `<option value="${ck}" ${scope === ck ? 'selected' : ''}>${ND.esc(label)}</option>`;
        })
      )
      .join('');

    let emptyFilterMsg = 'Ningún alumno coincide con el criterio seleccionado en este corte.';
    if (eligibleCount === 0) {
      if (minFilter === 'all_concluded') {
        emptyFilterMsg = 'Ningún alumno ha concluido todos los módulos requeridos en este corte.';
      } else if (minFilter === 'c1_c6_concluded') {
        emptyFilterMsg = 'Ningún alumno ha concluido los 6 cursos (C1–C6) en este corte.';
      } else if (minFilter === 'c7_concluded') {
        emptyFilterMsg = 'Ningún alumno ha concluido el Examen Final C7 en este corte.';
      }
    } else if (filtered.length === 0 && state.ranking.q.trim()) {
      emptyFilterMsg = 'Ningún alumno coincide con la búsqueda en este filtro y corte.';
    }

    const podiumHtml =
      filtered.length > 0
        ? renderRankingPodiumHtml(filtered, scope, includeC7)
        : `
          <div class="seg-panel" style="margin-bottom:16px;background:#FFFBEB;border-color:#FDE68A;">
            <div class="seg-empty" style="padding:26px 20px;">
              <h3 style="font-size:1rem;color:#92400E;">🎓 ${ND.esc(emptyFilterMsg)}</h3>
              <p style="margin:4px 0 0;font-size:0.84rem;color:#78350F;">
                Corte Sem ${state.activeWeek} · Modo ${includeC7 ? 'Con Examen (C1–C7)' : 'Sin Examen (C1–C6)'}
              </p>
            </div>
          </div>
        `;

    const rowsHtml = slice
      .map((row) => {
        const stMeta = getStatusMeta(row.status_operativo);
        const medal = row.rank === 1 ? '🥇 ' : row.rank === 2 ? '🥈 ' : row.rank === 3 ? '🥉 ' : '';
        const tieTag = row.isTie ? '<div style="margin-top:2px;"><span class="seg-pod-tie">Empate</span></div>' : '';
        const fillCls = row.promGlobal >= 70 ? 'is-green' : row.promGlobal > 0 ? 'is-amber' : 'is-red';
        const pctW = Math.max(0, Math.min(100, row.promGlobal));
        const c7Badge = includeC7 ? renderC7BadgeHtml(row) : '';
        const ptsText = `${formatPts(row.sumaTotal)} / ${maxPts} pts`;

        const courseCells = COURSE_KEYS.map((ck) => {
          const g = getCourseNumericGrade(row, ck);
          const code = row.courses?.[ck]?.code || '-';
          const txt = g !== null ? `${g.toFixed(1)}%` : code !== '-' ? code : '—';
          const isExcludedC7 = !includeC7 && ck === 'C7';
          const cls = isExcludedC7 ? 'seg-col-c7-excluded' : g !== null ? getTrafficClass(g) : code === 'CC' ? 'mx-CC' : '';
          const focusCls = scope === ck ? ' seg-rk-col-focus' : '';
          const titleAttr = isExcludedC7 ? ' title="CS7 · Excluido del promedio actual (Sin Examen C1–C6)"' : '';
          const exclSub = isExcludedC7 ? '<span class="seg-c7-excl-inline">Excl. prom.</span>' : '';
          return `<td class="tabular-nums ${cls}${focusCls}" style="text-align:center;"${titleAttr}><div>${ND.esc(txt)}</div>${exclSub}</td>`;
        }).join('');

        return `
          <tr>
            <td class="seg-rk-sticky-pos tabular-nums"><strong>${medal}#${row.rank}</strong>${tieTag}</td>
            <td class="seg-rk-sticky-name" title="${ND.esc(row.name)}"><strong>${ND.esc(row.name)}</strong></td>
            <td class="seg-rk-email-wrap" title="${ND.esc(row.email)}">${ND.esc(row.email)}</td>
            <td><span class="st-cell ${stMeta.cls}">${ND.esc(row.status_operativo)}</span></td>
            <td class="tabular-nums" style="text-align:center;">
              <div><strong>${row.concluidosCount} / ${divisor}</strong> ${c7Badge}</div>
              <div class="seg-rk-pts-sub">${row.startedCount}/${divisor} inic. (${row.evaluated_count || 0} eval.)</div>
            </td>
            <td class="tabular-nums ${getTrafficClass(row.promGlobal)}">
              <div class="seg-rk-prog-wrap">
                <div class="seg-rk-prog-track"><div class="seg-rk-prog-fill ${fillCls}" style="width:${pctW.toFixed(1)}%;"></div></div>
                <strong>${row.promGlobal.toFixed(1)}%</strong>
              </div>
              <div class="seg-rk-pts-sub"><strong>${ND.esc(ptsText)}</strong> · Cursados: ${row.promCursados.toFixed(1)}%</div>
            </td>
            ${courseCells}
          </tr>
        `;
      })
      .join('');

    const courseHeadersHtml = COURSE_KEYS.map((ck) => {
      const isExcludedC7 = !includeC7 && ck === 'C7';
      const thClasses = [];
      if (scope === ck) thClasses.push('seg-rk-col-focus');
      if (isExcludedC7) thClasses.push('seg-col-c7-excluded');
      const exclTag = isExcludedC7 ? '<div><span class="seg-c7-excl-tag">Excluido del promedio</span></div>' : '';
      return `<th style="text-align:center;" class="${thClasses.join(' ')}" title="${ND.esc(isExcludedC7 ? `${COURSE_INFO[ck].name} · Excluido del promedio actual` : COURSE_INFO[ck].name)}">${ND.esc(COURSE_INFO[ck].short)}${exclTag}</th>`;
    }).join('');

    const scopeDesc =
      scope === 'general'
        ? includeC7
          ? 'Modo Con Examen (C1–C7) · Ordenado por: 1) Concluidos (/7), 2) Prom. Global (7) (pts / 700), 3) Examen Final C7, 4) Cursos iniciados'
          : 'Modo Sin Examen (C1–C6) · Ordenado por: 1) Concluidos (/6), 2) Prom. Global (6) (pts / 600), 3) Cursos iniciados en C1–C6 (sin C7)'
        : `Ordenado por calificación numérica en ${COURSE_INFO[scope].short} y desempate por Prom. Global (${divisor}) (pts / ${maxPts})`;

    container.innerHTML = `
      <div class="seg-filter-bar">
        <div class="seg-filter-group">
          ${renderCalcModeToggleHtml('rk-c7-toggle')}
          <select id="rk-scope" class="seg-select" aria-label="Selector de Ranking">${scopeOpts}</select>
          <select id="rk-min" class="seg-select" aria-label="Filtro mínimo">
            <option value="all" ${minFilter === 'all' ? 'selected' : ''}>Todos (${filterCounts.all})</option>
            <option value="active" ${minFilter === 'active' ? 'selected' : ''}>Solo Activos (${filterCounts.active})</option>
            <option value="min3" ${minFilter === 'min3' ? 'selected' : ''}>Mínimo 3 cursos evaluados (${filterCounts.min3})</option>
            <option value="all_concluded" ${minFilter === 'all_concluded' ? 'selected' : ''}>🎓 Todos los módulos concluidos (${filterCounts.all_concluded})</option>
            <option value="c1_c6_concluded" ${minFilter === 'c1_c6_concluded' ? 'selected' : ''}>📘 Los 6 cursos concluidos C1–C6 (${filterCounts.c1_c6_concluded})</option>
            <option value="c7_concluded" ${minFilter === 'c7_concluded' ? 'selected' : ''}>📝 Con Examen Final C7 concluido (${filterCounts.c7_concluded})</option>
          </select>
          <select id="rk-pagesize" class="seg-select" aria-label="Alumnos visibles">
            <option value="all" ${isShowAll ? 'selected' : ''}>Mostrar: Todos (${filtered.length})</option>
            <option value="50" ${pageSize === 50 ? 'selected' : ''}>50 por página</option>
            <option value="100" ${pageSize === 100 ? 'selected' : ''}>100 por página</option>
            <option value="200" ${pageSize === 200 ? 'selected' : ''}>200 por página</option>
          </select>
          <input type="search" id="rk-q" class="seg-input seg-input-search" placeholder="Buscar alumno o #posición..." value="${ND.esc(state.ranking.q)}" />
        </div>
        <div class="seg-filter-group">
          <button type="button" id="btn-rk-projector" class="seg-btn seg-btn-projector${isProj ? ' is-active' : ''}" aria-pressed="${isProj ? 'true' : 'false'}">
            ${isProj ? '🖥️ Salir de Modo Proyector' : '🖥️ Modo Proyector (Ocultar correos)'}
          </button>
          <button type="button" id="btn-rk-export" class="seg-btn seg-btn-navy">📥 Exportar Ranking (Excel/CSV)</button>
        </div>
      </div>

      <div class="seg-legend-bar" style="justify-content:space-between;">
        <span><strong>Corte Sem ${state.activeWeek}</strong> · ${ND.esc(scopeDesc)}</span>
        <span class="tabular-nums" style="color:#475569;">Mostrando <strong>${filtered.length}</strong> de <strong>${eligibleCount}</strong> alumnos</span>
      </div>

      ${podiumHtml}

      <div class="seg-panel">
        <div class="seg-panel-head">
          <h2 class="seg-panel-title">${eligibleCount > 0 ? `Tabla de Posiciones Completa (Posiciones #1 a #${eligibleCount})` : 'Tabla de Posiciones Completa (0 alumnos)'}</h2>
          <span style="font-size:0.78rem;color:#64748B;">${isProj ? 'Modo Proyector activo: correos ocultos' : 'Vista completa de tutor'}</span>
        </div>
        <div class="seg-table-scroll">
          <table class="seg-table">
            <thead>
              <tr>
                <th class="seg-rk-sticky-pos"># Posición</th>
                <th class="seg-rk-sticky-name">Nombre Completo</th>
                <th class="seg-rk-email-wrap">Correo Electrónico</th>
                <th>Estatus Operativo</th>
                <th style="text-align:center;">Concluidos (/${divisor}) / Eval.</th>
                <th>Prom. Global (${divisor})</th>
                ${courseHeadersHtml}
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="13" style="text-align:center;padding:28px;color:#64748B;">${ND.esc(emptyFilterMsg)}</td></tr>`}
            </tbody>
          </table>
        </div>
        ${renderPaginationHtml(filtered.length, state.ranking.page, pageSize, 'ranking')}
      </div>
    `;

    const rerender = () => renderVistaRanking(container);
    const rkToggle = $('rk-c7-toggle');
    if (rkToggle) {
      rkToggle.querySelectorAll('[data-c7-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          setCalcModeIncludeC7(btn.getAttribute('data-c7-mode') !== 'without');
        });
      });
    }
    $('rk-scope').addEventListener('change', (e) => {
      state.ranking.scope = e.target.value;
      state.ranking.page = 1;
      rerender();
    });
    $('rk-min').addEventListener('change', (e) => {
      state.ranking.minFilter = e.target.value;
      state.ranking.page = 1;
      rerender();
    });
    $('rk-pagesize').addEventListener('change', (e) => {
      state.ranking.pageSize = e.target.value === 'all' ? 'all' : Number(e.target.value);
      state.ranking.page = 1;
      rerender();
    });
    $('rk-q').addEventListener('input', (e) => {
      state.ranking.q = e.target.value;
      state.ranking.page = 1;
      rerender();
      const inputEl = $('rk-q');
      if (inputEl) {
        inputEl.focus();
        inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
      }
    });
    $('btn-rk-projector').addEventListener('click', () => {
      state.ranking.projector = !state.ranking.projector;
      if (state.ranking.projector) {
        const uploader = $('seg-uploader');
        if (uploader) uploader.hidden = true;
      }
      renderActiveView();
    });
    $('btn-rk-export').addEventListener('click', () => {
      exportCurrentTabCsv({ ignoreAll: false });
    });
    bindPagination(container, 'ranking', rerender);
  }

  function bindPagination(container, key, rerender) {
    container.querySelectorAll('[data-page-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [, dir] = btn.getAttribute('data-page-act').split(':');
        if (dir === 'prev' && state[key].page > 1) state[key].page--;
        else if (dir === 'next') state[key].page++;
        rerender();
      });
    });
  }

  function getPendingRecalcInfo() {
    const savedNums = getSavedWeekNumbers();
    const pendingWeeks = [];
    let totalPendingPromos = 0;
    for (const wNum of savedNums) {
      const wk = state.history.weeks[String(wNum)];
      if (!wk) continue;
      const a = computeWeekAuditData(wk);
      if (a.needsRecalc) {
        pendingWeeks.push(`Sem ${wNum}`);
        totalPendingPromos += Number(a.pendingPromotions || 0);
      }
    }
    return { savedNums, pendingWeeks, totalPendingPromos };
  }

  function formatWeekRangeSummary(weekNums) {
    const nums = (weekNums || []).map(Number).filter((n) => n >= 1 && n <= 18).sort((a, b) => a - b);
    if (nums.length === 0) return '';
    if (nums.length === 1) return `Sem ${nums[0]}`;
    return `Sem ${nums[0]}..${nums[nums.length - 1]}`;
  }

  async function applyWeeksRecalculation(options) {
    const opts = options || {};
    const savedNumsBefore = getSavedWeekNumbers();
    if (savedNumsBefore.length === 0) {
      throw new Error('Aún no hay semanas guardadas para recalcular.');
    }
    const toolbarBtn = $('btn-recalc-weeks');
    const topBtn = $('btn-top-banner-recalc');
    if (toolbarBtn) toolbarBtn.disabled = true;
    if (topBtn) {
      topBtn.disabled = true;
      topBtn.textContent = 'Recalculando...';
    }
    try {
      // Lightweight server-side migration command (no RSA chunking, no giant history upload)
      const res = await segPostJson({ action: 'recalculate_all' });
      if (!res || !res.ok) {
        throw new Error(res?.error || 'El servidor no confirmó la migración de los cortes.');
      }

      if (state.previewMode || ND.isPreviewMode()) {
        state.history = res.history || readPreviewHistory();
      } else {
        const reloaded = await fetchHistoryIntoState();
        if (!reloaded && res.history) {
          state.history = res.history;
        }
      }

      const migratedNums = Array.isArray(res.updated_weeks) && res.updated_weeks.length > 0 ? res.updated_weeks : getSavedWeekNumbers();
      for (const wNum of migratedNums) {
        const wkObj = state.history.weeks?.[String(wNum)];
        if (wkObj) {
          if (!wkObj.rules_version || Number(wkObj.rules_version) < CURRENT_RULES_VERSION) {
            wkObj.rules_version = Number(res.rules_version || CURRENT_RULES_VERSION);
          }
          if (!wkObj.integrity_migrated || Number(wkObj.integrity_migrated) < CURRENT_RULES_VERSION) {
            wkObj.integrity_migrated = Number(res.rules_version || CURRENT_RULES_VERSION);
          }
        }
      }

      syncWeekSelectors({ forceLatest: !state.userSelectedWeek });
      renderActiveView();
      const rangeLbl = formatWeekRangeSummary(migratedNums);
      const msg = opts.autoTriggered
        ? `✅ Cortes recalculados y migrados automáticamente (${rangeLbl}).`
        : `✅ Cortes recalculados y migrados correctamente (${rangeLbl}).`;
      showMsg($('seg-global-msg'), msg, 'ok');
      return res;
    } finally {
      if (toolbarBtn) toolbarBtn.disabled = false;
      if (topBtn) {
        topBtn.disabled = false;
        topBtn.textContent = '♻️ Recalcular cortes guardados';
      }
    }
  }

  function renderActiveView() {
    closeColumnPopover();
    const workspace = $('seg-workspace');
    if (workspace) {
      workspace.classList.toggle('seg-projector-on', state.activeTab === 'ranking' && Boolean(state.ranking.projector));
    }
    const body = $('seg-view-body');
    let topBanner = $('seg-recalc-top-banner');
    if (!topBanner && body && body.parentNode) {
      topBanner = document.createElement('div');
      topBanner.id = 'seg-recalc-top-banner';
      topBanner.style.marginBottom = '10px';
      topBanner.hidden = true;
      body.parentNode.insertBefore(topBanner, body);
    }
    if (topBanner) {
      const { pendingWeeks, totalPendingPromos } = getPendingRecalcInfo();
      if (pendingWeeks.length > 0) {
        topBanner.hidden = false;
        const promoHint =
          totalPendingPromos > 0
            ? ` Se detectaron <strong>${totalPendingPromos}</strong> curso(s) aprobados en Gradebook listos para marcarse como <code>CC</code> y reflejar su semana de término.`
            : '';
        topBanner.innerHTML = `
          <div class="seg-recalc-banner">
            <div>
              <strong>Actualización pendiente en cortes guardados (${ND.esc(pendingWeeks.join(', '))}):</strong>
              Existen registros guardados antes de la última regla de integridad (aprobación automática desde Gradebook y clasificación de Activos).${promoHint}
            </div>
            <button type="button" id="btn-top-banner-recalc" class="seg-btn seg-btn-primary" style="height:32px;font-size:0.78rem;">
              ♻️ Recalcular cortes guardados
            </button>
          </div>
        `;
        const topBtn = $('btn-top-banner-recalc');
        if (topBtn) {
          topBtn.addEventListener('click', async () => {
            showMsg($('seg-global-msg'), '', 'ok');
            try {
              await applyWeeksRecalculation({ autoTriggered: false });
            } catch (err) {
              showMsg(
                $('seg-global-msg'),
                `❌ Error al recalcular cortes guardados: ${err?.message || 'No se pudieron recalcular las métricas.'}`,
                'error'
              );
            }
          });
        }
      } else {
        topBanner.hidden = true;
        topBanner.innerHTML = '';
      }
    }

    document.querySelectorAll('.seg-tab').forEach((tab) => {
      const isActive = tab.getAttribute('data-seg-tab') === state.activeTab;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });

    if (state.activeTab === 'ejecutivo') renderVistaEjecutivo(body);
    else if (state.activeTab === 'maestro') renderVistaMaestro(body);
    else if (state.activeTab === 'matriz') renderVistaMatriz(body);
    else if (state.activeTab === 'gradebooks') renderVistaGradebooks(body);
    else if (state.activeTab === 'recuperados') renderVistaRecuperados(body);
    else if (state.activeTab === 'ranking') renderVistaRanking(body);

    const emptyBtn = $('btn-empty-open-upload');
    if (emptyBtn) {
      emptyBtn.addEventListener('click', () => {
        $('seg-uploader').hidden = false;
      });
    }
  }

  // =========================================================================
  // Excel/CSV Export (UTF-8 BOM + Formula Injection Protection)
  // =========================================================================
  function safeCsvCell(val) {
    let s = String(val ?? '');
    if (s !== '-' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  }

  function downloadCsv(filename, headers, rows) {
    const lines = [headers.map(safeCsvCell).join(',')];
    for (const r of rows) lines.push(r.map(safeCsvCell).join(','));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  let exportOverlayEl = null;
  let auditOverlayEl = null;
  let recalcOverlayEl = null;
  let kpiOverlayEl = null;
  let manageWeeksOverlayEl = null;
  let calibrateRulesOverlayEl = null;
  let maratonPinOverlayEl = null;
  const kpiModalState = { key: null, q: '', subFilter: 'all' };
  const manageWeeksState = { confirm: null, msg: '', msgType: 'ok', busy: false };

  const KPI_DRILLDOWN_DEFS = {
    all: {
      title: 'Total de estudiantes asignados',
      fileTag: 'Total_Asignados',
      maestroFilter: { status: 'all', alert: 'all', alertValues: null },
    },
    Concluido: {
      title: 'Total de estudiantes concluidos',
      fileTag: 'Concluidos',
      maestroFilter: { status: 'Concluido', alert: 'all', alertValues: null },
    },
    Activo: {
      title: 'Total de estudiantes activos',
      fileTag: 'Activos',
      maestroFilter: { status: 'Activo', alert: 'all', alertValues: null },
    },
    Activo_entiempo: {
      title: 'Activos (En tiempo ≥70%)',
      fileTag: 'Activos_En_Tiempo',
      maestroFilter: { status: 'Activo', alert: 'En tiempo', alertValues: null },
    },
    Activo_riesgo: {
      title: 'Activos (En riesgo <70%)',
      fileTag: 'Activos_En_Riesgo',
      maestroFilter: { status: 'Activo', alert: 'all', alertValues: ['Rezagado', 'Crítico'] },
    },
    Desertaron: {
      title: 'Total de estudiantes que desertaron',
      fileTag: 'Desertaron',
      maestroFilter: { status: 'Desertaron', alert: 'all', alertValues: null },
    },
    Inactivo: {
      title: 'Total de estudiantes inactivos',
      fileTag: 'Inactivos',
      maestroFilter: { status: 'Inactivo', alert: 'all', alertValues: null },
    },
    Inconcluso: {
      title: 'Total de estudiantes inconclusos',
      fileTag: 'Inconclusos',
      maestroFilter: { status: 'Inconcluso_all', alert: 'all', alertValues: null },
    },
    Ausente: {
      title: 'Total de estudiantes ausentes',
      fileTag: 'Ausentes',
      maestroFilter: { status: 'Ausente', alert: 'all', alertValues: null },
    },
    'Baja temporal o definitiva': {
      title: 'Total de estudiantes con baja',
      fileTag: 'Con_Baja',
      maestroFilter: { status: 'Baja temporal o definitiva', alert: 'all', alertValues: null },
    },
    'Inscrito pendiente': {
      title: 'Inscritos pendientes',
      fileTag: 'Inscritos_Pendientes',
      maestroFilter: { status: 'Inscrito pendiente', alert: 'all', alertValues: null },
    },
  };

  function closeExportModal() {
    if (exportOverlayEl) exportOverlayEl.hidden = true;
  }

  function closeAuditModal() {
    if (auditOverlayEl) auditOverlayEl.hidden = true;
  }

  function closeRecalcModal() {
    if (recalcOverlayEl) recalcOverlayEl.hidden = true;
  }

  function closeKpiDetailModal() {
    if (kpiOverlayEl) kpiOverlayEl.hidden = true;
    kpiModalState.key = null;
    kpiModalState.subFilter = 'all';
  }

  function closeManageWeeksModal() {
    if (manageWeeksOverlayEl) manageWeeksOverlayEl.hidden = true;
    manageWeeksState.confirm = null;
    manageWeeksState.busy = false;
  }

  function closeCalibrateRulesModal() {
    if (calibrateRulesOverlayEl) calibrateRulesOverlayEl.hidden = true;
  }

  function closeMaratonPinModal() {
    if (maratonPinOverlayEl) maratonPinOverlayEl.hidden = true;
  }

  function getKpiDetailStudents(weekObj, kpiKey, options) {
    if (!weekObj) return [];
    const opts = options || {};
    const includeC7 = opts.includeC7 === undefined ? isIncludeC7() : Boolean(opts.includeC7);
    const divisor = includeC7 ? COURSE_KEYS.length : COURSE_KEYS_NO_C7.length;
    const snapshotStudents = getMasterSortedStudents(weekObj, { snapshotOnly: true, includeC7 });
    if (!kpiKey || kpiKey === 'all') return snapshotStudents;
    if (kpiKey === 'Concluido') {
      return snapshotStudents.filter((st) => st.concluidos_count === divisor);
    }
    if (kpiKey === 'Inconcluso') {
      return snapshotStudents
        .filter((st) => st.concluidos_count < divisor)
        .sort(
          (a, b) =>
            b.concluidos_count - a.concluidos_count ||
            b.global_avg - a.global_avg ||
            a.name.localeCompare(b.name, 'es', { sensitivity: 'base' })
        );
    }
    if (kpiKey === 'Activo_entiempo') {
      return snapshotStudents.filter((st) => st.status_operativo === 'Activo' && st.alert === 'En tiempo');
    }
    if (kpiKey === 'Activo_riesgo') {
      return snapshotStudents.filter((st) => st.status_operativo === 'Activo' && st.alert !== 'En tiempo');
    }
    return snapshotStudents.filter((st) => st.status_operativo === kpiKey);
  }

  function filterKpiModalStudents(rows, qRaw, kpiKey, subFilter) {
    let list = rows;
    if (kpiKey === 'Inconcluso') {
      if (subFilter === 'with_progress') {
        list = list.filter((st) => st.concluidos_count >= 1);
      } else if (subFilter === 'no_progress') {
        list = list.filter((st) => st.concluidos_count === 0);
      }
    }
    const q = String(qRaw || '').trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (st) =>
        String(st.name || '').toLowerCase().includes(q) ||
        String(st.email || '').toLowerCase().includes(q) ||
        String(st.academy_id || '').toLowerCase().includes(q)
    );
  }

  function renderKpiDetailTableBody(visibleRows, includeC7) {
    const divisor = includeC7 ? COURSE_KEYS.length : COURSE_KEYS_NO_C7.length;
    const maxPts = divisor * 100;
    if (visibleRows.length === 0) {
      return '<tr><td colspan="14" style="text-align:center;padding:28px;color:#64748B;">No hay alumnos que coincidan con la búsqueda en este grupo.</td></tr>';
    }
    return visibleRows
      .map((st, idx) => {
        const stMeta = getStatusMeta(st.status_operativo);
        const alCls = getAlertClass(st.alert);
        const courseCells = COURSE_KEYS.map((ck) => {
          const c = st.courses?.[ck];
          const g = getEffectiveCourseGrade(c);
          const code = c?.code || '-';
          const gText = g !== null ? `${Number(g).toFixed(1)}%` : code !== '-' ? code : '—';
          const isExcludedC7 = !includeC7 && ck === 'C7';
          const cls = isExcludedC7 ? 'seg-col-c7-excluded' : g !== null ? getTrafficClass(g) : code === 'CC' ? 'mx-CC' : '';
          const titleAttr = isExcludedC7 ? ' title="CS7 · Excluido del promedio actual (Sin Examen C1–C6)"' : '';
          const exclSub = isExcludedC7 ? '<span class="seg-c7-excl-inline">Excluido del promedio</span>' : '';
          return `<td class="tabular-nums ${cls}" style="text-align:center;"${titleAttr}><div>${ND.esc(gText)}</div>${exclSub}</td>`;
        }).join('');
        const promTitle = `Prom. Global (${divisor}): ${Number(st.global_avg || 0).toFixed(1)}% (${formatPts(st.global_sum || 0)} / ${maxPts} pts) · Prom. Cursados: ${Number(st.avg_grade || 0).toFixed(1)}%`;
        const desertNote = st.is_deserted ? `<div class="seg-maestro-sub" style="color:#BE185D;font-weight:700;">${st.desertion_stagnant_weeks} sem sin avance</div>` : '';

        return `
          <tr>
            <td class="tabular-nums" style="color:#64748B;font-weight:700;">${idx + 1}</td>
            <td title="${ND.esc(st.name)}"><strong>${ND.esc(st.name)}</strong></td>
            <td title="${ND.esc(st.email)}">${ND.esc(st.email)}</td>
            <td class="tabular-nums">${ND.esc(st.academy_id || '—')}</td>
            <td>
              <span class="st-cell ${stMeta.cls}">${ND.esc(st.status_operativo)}</span>
              <span class="st-cell ${alCls}" style="margin-left:4px;">${ND.esc(st.alert)}</span>
              ${desertNote}
            </td>
            <td class="tabular-nums" style="text-align:center;font-weight:700;">${st.concluidos_count}/${divisor}</td>
            <td class="tabular-nums ${getTrafficClass(st.global_avg)}" style="text-align:center;" title="${ND.esc(promTitle)}">
              <div><strong>${Number(st.global_avg || 0).toFixed(1)}%</strong></div>
              <div class="seg-maestro-sub">Cursados: ${Number(st.avg_grade || 0).toFixed(1)}%</div>
            </td>
            ${courseCells}
          </tr>
        `;
      })
      .join('');
  }

  function navigateKpiToMaestro(kpiKey) {
    const def = KPI_DRILLDOWN_DEFS[kpiKey] || KPI_DRILLDOWN_DEFS.all;
    const mf = def.maestroFilter || { status: 'all', alert: 'all', alertValues: null };
    clearAllFilters('maestro');
    if (kpiKey === 'Inconcluso') {
      state.maestro.status =
        kpiModalState.subFilter === 'with_progress'
          ? 'Inconcluso_avance'
          : kpiModalState.subFilter === 'no_progress'
          ? 'Inconcluso_sin_avance'
          : 'Inconcluso_all';
    } else {
      state.maestro.status = mf.status || 'all';
    }
    state.maestro.alert = mf.alert || 'all';
    if (Array.isArray(mf.alertValues) && mf.alertValues.length > 0) {
      state.maestro.colFilters = {
        alert: { values: new Set(mf.alertValues) },
      };
    }
    state.maestro.page = 1;
    closeKpiDetailModal();
    state.activeTab = 'maestro';
    renderActiveView();
  }

  function openKpiDetailModal(kpiKey, options) {
    const weekObj = getActiveWeekObj();
    if (!weekObj) return;
    const opts = options || {};
    ensurePopoverGlobalListeners();

    if (!kpiOverlayEl) {
      kpiOverlayEl = document.createElement('div');
      kpiOverlayEl.id = 'seg-kpi-overlay';
      kpiOverlayEl.className = 'seg-export-overlay';
      kpiOverlayEl.setAttribute('role', 'dialog');
      kpiOverlayEl.setAttribute('aria-modal', 'true');
      kpiOverlayEl.hidden = true;
      document.body.appendChild(kpiOverlayEl);
      kpiOverlayEl.addEventListener('click', (e) => {
        if (e.target === kpiOverlayEl) closeKpiDetailModal();
      });
    }

    const def = KPI_DRILLDOWN_DEFS[kpiKey] || {
      title: kpiKey || 'Alumnos',
      fileTag: String(kpiKey || 'Alumnos').replace(/[^A-Za-z0-9]+/g, '_'),
      maestroFilter: { status: kpiKey || 'all', alert: 'all', alertValues: null },
    };

    const includeC7 = isIncludeC7();
    const divisor = includeC7 ? COURSE_KEYS.length : COURSE_KEYS_NO_C7.length;
    const modeLabel = includeC7 ? 'Con Examen (C1–C7)' : 'Sin Examen (C1–C6)';
    const modeTag = includeC7 ? 'Con_C7' : 'Sin_C7';
    const wkNum = weekObj.week || state.activeWeek;
    const cutoffDate = weekObj.cutoff_date || '';
    const allRows = getKpiDetailStudents(weekObj, kpiKey, { includeC7 });

    if (!opts.preserveSearch) {
      kpiModalState.q = '';
      kpiModalState.subFilter = 'all';
    }
    kpiModalState.key = kpiKey;
    const visibleRows = filterKpiModalStudents(allRows, kpiModalState.q, kpiKey, kpiModalState.subFilter);

    const withProgressCount = kpiKey === 'Inconcluso' ? allRows.filter((st) => st.concluidos_count >= 1).length : 0;
    const noProgressCount = kpiKey === 'Inconcluso' ? allRows.length - withProgressCount : 0;
    const inconclusoFilterBarHtml =
      kpiKey === 'Inconcluso'
        ? `<div class="seg-kpi-subfilter" role="group" aria-label="Filtrar inconclusos por avance">
            <button type="button" class="seg-kpi-subbtn${kpiModalState.subFilter === 'all' ? ' is-active' : ''}" data-kpi-subfilter="all">Todos los inconclusos (${allRows.length})</button>
            <button type="button" class="seg-kpi-subbtn${kpiModalState.subFilter === 'with_progress' ? ' is-active' : ''}" data-kpi-subfilter="with_progress">Solo con avance (1–${divisor - 1} cursos) (${withProgressCount})</button>
            <button type="button" class="seg-kpi-subbtn${kpiModalState.subFilter === 'no_progress' ? ' is-active' : ''}" data-kpi-subfilter="no_progress">Sin avance (0 cursos) (${noProgressCount})</button>
          </div>`
        : '';

    const courseHeadersHtml = COURSE_KEYS.map((ck) => {
      const isExcludedC7 = !includeC7 && ck === 'C7';
      const thCls = isExcludedC7 ? ' class="seg-col-c7-excluded"' : '';
      const subTag = isExcludedC7 ? '<span class="seg-c7-excl-tag">Excluido del promedio</span>' : '';
      const titleAttr = isExcludedC7
        ? `${COURSE_INFO[ck].name} · Excluido del promedio actual (Sin Examen C1–C6)`
        : COURSE_INFO[ck].name;
      return `<th${thCls} style="text-align:center;" title="${ND.esc(titleAttr)}"><div>${ND.esc(COURSE_INFO[ck].short)}</div>${subTag}</th>`;
    }).join('');

    const countWord = allRows.length === 1 ? 'alumno' : 'alumnos';
    kpiOverlayEl.innerHTML = `
      <div class="seg-export-modal seg-kpi-modal">
        <div class="seg-kpi-modal-head">
          <div>
            <h3>📋 ${ND.esc(def.title)} · <span class="tabular-nums">${allRows.length}</span> ${countWord} · Corte Sem ${wkNum}</h3>
            <p style="margin:4px 0 0;">Fecha de corte: <strong>${ND.esc(cutoffDate)}</strong> · Modo activo: <strong>${ND.esc(modeLabel)}</strong></p>
          </div>
          <button type="button" id="seg-kpi-close-x" class="seg-btn" style="height:32px;padding:0 11px;" aria-label="Cerrar modal">✕</button>
        </div>

        ${inconclusoFilterBarHtml}

        <div class="seg-kpi-modal-tools">
          <div class="seg-filter-group">
            <input type="search" id="seg-kpi-modal-q" class="seg-input seg-input-search" placeholder="Buscar por nombre, correo o ID Academy..." value="${ND.esc(kpiModalState.q)}" autocomplete="off" />
            <span id="seg-kpi-modal-showing" style="font-size:0.78rem;color:#64748B;" class="tabular-nums">Mostrando <strong>${visibleRows.length}</strong> de <strong>${allRows.length}</strong> alumnos</span>
          </div>
          <div class="seg-kpi-modal-actions">
            <button type="button" id="seg-kpi-btn-export" class="seg-btn">📥 Exportar esta lista (Excel/CSV)</button>
            <button type="button" id="seg-kpi-btn-maestro" class="seg-btn seg-btn-primary">🔎 Ver en Concentrado Maestro</button>
          </div>
        </div>

        <div class="seg-kpi-modal-scroll">
          <table class="seg-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Nombre Completo</th>
                <th>Correo Electrónico</th>
                <th>ID Academy</th>
                <th>Estatus Operativo</th>
                <th style="text-align:center;">Concluidos<span class="seg-th-sub${!includeC7 ? ' is-no-c7' : ''}">/${divisor}</span></th>
                <th style="text-align:center;">Prom. Gral %<span class="seg-th-sub${!includeC7 ? ' is-no-c7' : ''}">${includeC7 ? 'Con C7' : 'Sin C7'}</span></th>
                ${courseHeadersHtml}
              </tr>
            </thead>
            <tbody id="seg-kpi-modal-tbody">
              ${renderKpiDetailTableBody(visibleRows, includeC7)}
            </tbody>
          </table>
        </div>
      </div>
    `;

    kpiOverlayEl.hidden = false;

    const searchInput = $('seg-kpi-modal-q');
    const tbodyEl = $('seg-kpi-modal-tbody');
    const showingEl = $('seg-kpi-modal-showing');

    const updateFilteredTable = () => {
      const nextVisible = filterKpiModalStudents(allRows, kpiModalState.q, kpiKey, kpiModalState.subFilter);
      if (tbodyEl) tbodyEl.innerHTML = renderKpiDetailTableBody(nextVisible, includeC7);
      if (showingEl) {
        showingEl.innerHTML = `Mostrando <strong>${nextVisible.length}</strong> de <strong>${allRows.length}</strong> alumnos`;
      }
      return nextVisible;
    };

    kpiOverlayEl.querySelectorAll('[data-kpi-subfilter]').forEach((subBtn) => {
      subBtn.addEventListener('click', () => {
        kpiModalState.subFilter = subBtn.getAttribute('data-kpi-subfilter') || 'all';
        kpiOverlayEl.querySelectorAll('[data-kpi-subfilter]').forEach((b) => {
          b.classList.toggle('is-active', b === subBtn);
        });
        updateFilteredTable();
      });
    });

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        kpiModalState.q = e.target.value;
        updateFilteredTable();
      });
      if (!opts.preserveSearch) searchInput.focus();
    }

    const closeBtn = $('seg-kpi-close-x');
    if (closeBtn) closeBtn.addEventListener('click', closeKpiDetailModal);

    const maestroBtn = $('seg-kpi-btn-maestro');
    if (maestroBtn) {
      maestroBtn.addEventListener('click', () => navigateKpiToMaestro(kpiKey));
    }

    const exportBtn = $('seg-kpi-btn-export');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        const currentRows = filterKpiModalStudents(allRows, kpiModalState.q, kpiKey, kpiModalState.subFilter);
        const headers = [
          '#',
          'Nombre Completo',
          'Correo Electronico',
          'ID Academy',
          'Estatus Operativo',
          'Desercion',
          'Alerta',
          `Concluidos (/${divisor} ${modeTag})`,
          `Prom. Global (${divisor}) % (${modeTag})`,
          `Prom. Cursados % (${modeTag})`,
          'C1 %',
          'C2 %',
          'C3 %',
          'C4 %',
          'C5 %',
          'C6 %',
          includeC7 ? 'CS7 %' : 'CS7 % (Excluido del promedio)',
        ];
        const csvRows = currentRows.map((st, idx) => [
          idx + 1,
          st.name,
          st.email,
          st.academy_id || '',
          st.status_operativo,
          st.desertion_label || 'No',
          st.alert,
          `${st.concluidos_count}/${divisor}`,
          Number(st.global_avg || 0).toFixed(1),
          Number(st.avg_grade || 0).toFixed(1),
          ...COURSE_KEYS.map((ck) => {
            const c = st.courses?.[ck];
            const g = getEffectiveCourseGrade(c);
            return g !== null ? Number(g).toFixed(1) : c?.code || '';
          }),
        ]);
        const subTag = kpiKey === 'Inconcluso' && kpiModalState.subFilter !== 'all' ? `_${kpiModalState.subFilter}` : '';
        const filterSuffix = kpiModalState.q.trim() ? '_filtrado' : '';
        downloadCsv(`KPI_${def.fileTag}_Sem${wkNum}_${modeTag}${subTag}${filterSuffix}.csv`, headers, csvRows);
      });
    }
  }

  function openAuditModal(weekObj, audit) {
    ensurePopoverGlobalListeners();
    if (!auditOverlayEl) {
      auditOverlayEl = document.createElement('div');
      auditOverlayEl.id = 'seg-audit-overlay';
      auditOverlayEl.className = 'seg-export-overlay';
      auditOverlayEl.setAttribute('role', 'dialog');
      auditOverlayEl.setAttribute('aria-modal', 'true');
      auditOverlayEl.hidden = true;
      document.body.appendChild(auditOverlayEl);
      auditOverlayEl.addEventListener('click', (e) => {
        if (e.target === auditOverlayEl) closeAuditModal();
      });
    }

    const sumActivosCheck = audit.originClassGrade + audit.originCCOnly + audit.originPartialOnly;
    const sumTotalCheck =
      audit.concluidosAlumnos +
      audit.activosTotal +
      audit.desertaron +
      audit.inactivos +
      audit.inscritosPendientes +
      audit.ausentes +
      audit.conBaja;
    const otrosTotal = audit.desertaron + audit.inscritosPendientes + audit.ausentes + audit.conBaja;

    const legacyCompareHtml = audit.needsRecalc
      ? `<div style="margin-top:10px;padding:9px 11px;border-radius:8px;background:#FFFBEB;border:1px solid #FDE68A;font-size:0.79rem;color:#92400E;">
          <strong>Comparativo vs corte guardado previo:</strong> Antes mostraba
          <code>Activos ${Number(audit.savedSummary.activos || 0)}</code> +
          <code>En riesgo ${Number(audit.savedCounts['En riesgo / Rezagado'] || 0)}</code> +
          <code>Inactivos ${Number(audit.savedSummary.inactivos || 0)}</code>.
          Al unificar reglas resulta <strong>Concluidos ${audit.concluidosAlumnos}</strong> + <strong>Activos ${audit.activosTotal}</strong> + <strong>Desertaron ${audit.desertaron}</strong> + <strong>Inactivos ${audit.inactivos}</strong>.
        </div>`
      : '';

    auditOverlayEl.innerHTML = `
      <div class="seg-export-modal seg-audit-modal">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
          <div>
            <h3>🔍 Auditoría: Estatus Operativos · Semana ${weekObj.week || state.activeWeek}</h3>
            <p style="margin-bottom:0;">Desglose exacto al corte <strong>${ND.esc(audit.cutoffDate)}</strong> calculado sobre los registros completos (${audit.divisor}/${audit.divisor} para concluidos).</p>
          </div>
          <button type="button" id="seg-audit-close-x" class="seg-btn" style="height:30px;padding:0 10px;">×</button>
        </div>

        <div class="seg-audit-kpis">
          <div class="seg-audit-box">
            <div class="lbl">Total Asignados</div>
            <div class="val tabular-nums">${audit.total}</div>
            <div class="sub">Suma verificada: ${sumTotalCheck}</div>
          </div>
          <div class="seg-audit-box" style="border-color:#BBF7D0;background:#F0FDF4;">
            <div class="lbl" style="color:#166534;">Concluidos + Activos</div>
            <div class="val tabular-nums" style="color:#15803D;">${audit.concluidosAlumnos + audit.activosTotal}</div>
            <div class="sub">Concluidos: <strong>${audit.concluidosAlumnos}</strong> · Activos: <strong>${audit.activosTotal}</strong></div>
          </div>
          <div class="seg-audit-box" style="border-color:#FBCFE8;background:#FDF2F8;">
            <div class="lbl" style="color:#9D174D;">Desertaron / Inactivos</div>
            <div class="val tabular-nums" style="color:#BE185D;">${audit.desertaron} / ${audit.inactivos}</div>
            <div class="sub">Umbral deserción: ≥ ${state.rulesConfig.desertionWeeksThreshold} sem</div>
          </div>
        </div>

        <table class="seg-table" style="border:1px solid #E2E8F0;border-radius:8px;overflow:hidden;margin-bottom:10px;">
          <thead>
            <tr>
              <th>Criterio de clasificación</th>
              <th style="text-align:right;">Alumnos</th>
              <th style="text-align:right;">% Padrón</th>
            </tr>
          </thead>
          <tbody>
            <tr style="background:#F0FDFA;">
              <td><strong>Concluidos</strong> (${audit.divisor}/${audit.divisor} cursos completados)</td>
              <td class="tabular-nums" style="text-align:right;font-weight:700;color:#0F766E;">${audit.concluidosAlumnos}</td>
              <td class="tabular-nums" style="text-align:right;">${audit.total ? ((audit.concluidosAlumnos / audit.total) * 100).toFixed(1) : '0.0'}%</td>
            </tr>
            <tr style="background:#F0FDF4;">
              <td><strong>Activos — 1. Con Class Grade % &gt; 0</strong> <span style="color:#475569;">(excluyente)</span></td>
              <td class="tabular-nums" style="text-align:right;font-weight:700;">${audit.originClassGrade}</td>
              <td class="tabular-nums" style="text-align:right;">${audit.total ? ((audit.originClassGrade / audit.total) * 100).toFixed(1) : '0.0'}%</td>
            </tr>
            <tr style="background:#F0FDF4;">
              <td><strong>Activos — 2. Con curso CC sin Class Grade &gt; 0</strong> <span style="color:#475569;">(excluyente)</span></td>
              <td class="tabular-nums" style="text-align:right;font-weight:700;">${audit.originCCOnly}</td>
              <td class="tabular-nums" style="text-align:right;">${audit.total ? ((audit.originCCOnly / audit.total) * 100).toFixed(1) : '0.0'}%</td>
            </tr>
            <tr style="background:#F0FDF4;">
              <td><strong>Activos — 3. Con calificación parcial &gt; 0% (módulos / examen)</strong></td>
              <td class="tabular-nums" style="text-align:right;font-weight:700;">${audit.originPartialOnly}</td>
              <td class="tabular-nums" style="text-align:right;">${audit.total ? ((audit.originPartialOnly / audit.total) * 100).toFixed(1) : '0.0'}%</td>
            </tr>
            <tr style="background:#DCFCE7;">
              <td><strong>Subtotal Activos (&lt;${audit.divisor})</strong> <span style="color:#166534;">(1 + 2 + 3 = ${sumActivosCheck})</span></td>
              <td class="tabular-nums" style="text-align:right;font-weight:800;color:#15803D;">${audit.activosTotal}</td>
              <td class="tabular-nums" style="text-align:right;font-weight:800;color:#15803D;">${audit.total ? ((audit.activosTotal / audit.total) * 100).toFixed(1) : '0.0'}%</td>
            </tr>
            <tr style="background:#FDF2F8;">
              <td><strong>Desertaron</strong> (≥${state.rulesConfig.desertionWeeksThreshold} sem consecutivas sin avance)</td>
              <td class="tabular-nums" style="text-align:right;font-weight:700;color:#BE185D;">${audit.desertaron}</td>
              <td class="tabular-nums" style="text-align:right;">${audit.total ? ((audit.desertaron / audit.total) * 100).toFixed(1) : '0.0'}%</td>
            </tr>
            <tr>
              <td>Inactivos reales (verificados/IC, 0 CC, 0.0% en todo)</td>
              <td class="tabular-nums" style="text-align:right;font-weight:700;">${audit.inactivos}</td>
              <td class="tabular-nums" style="text-align:right;">${audit.total ? ((audit.inactivos / audit.total) * 100).toFixed(1) : '0.0'}%</td>
            </tr>
            <tr>
              <td>Inscritos pendientes (${audit.inscritosPendientes}) / Ausentes (${audit.ausentes}) / Con Baja (${audit.conBaja})</td>
              <td class="tabular-nums" style="text-align:right;">${otrosTotal - audit.desertaron}</td>
              <td class="tabular-nums" style="text-align:right;">${audit.total ? (((otrosTotal - audit.desertaron) / audit.total) * 100).toFixed(1) : '0.0'}%</td>
            </tr>
          </tbody>
        </table>

        <div style="font-size:0.76rem;color:#475569;line-height:1.45;">
          <strong>Indicadores totales (no excluyentes):</strong>
          Con algún <code>CC</code>: <strong>${audit.withCC}</strong> ·
          Con <code>Class Grade % &gt; 0</code>: <strong>${audit.withClassGradeGt0}</strong> ·
          Con evaluaciones parciales/módulos <code>&gt; 0%</code>: <strong>${audit.withPartialGt0}</strong>.
        </div>
        ${legacyCompareHtml}
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
          ${audit.needsRecalc ? '<button type="button" id="seg-audit-recalc" class="seg-btn seg-btn-primary">♻️ Recalcular métricas guardadas</button>' : ''}
          <button type="button" id="seg-audit-close" class="seg-btn">Cerrar</button>
        </div>
      </div>
    `;

    auditOverlayEl.hidden = false;
    $('seg-audit-close').addEventListener('click', closeAuditModal);
    $('seg-audit-close-x').addEventListener('click', closeAuditModal);
    const recalcFromAudit = $('seg-audit-recalc');
    if (recalcFromAudit) {
      recalcFromAudit.addEventListener('click', () => {
        closeAuditModal();
        openRecalcConfirmModal();
      });
    }
  }

  function openRecalcConfirmModal() {
    ensurePopoverGlobalListeners();
    const savedCount = getSavedWeekNumbers().length;
    if (savedCount === 0) {
      showMsg($('seg-global-msg'), 'Aún no hay semanas guardadas para recalcular.', 'warn');
      return;
    }
    if (!recalcOverlayEl) {
      recalcOverlayEl = document.createElement('div');
      recalcOverlayEl.id = 'seg-recalc-overlay';
      recalcOverlayEl.className = 'seg-export-overlay';
      recalcOverlayEl.setAttribute('role', 'dialog');
      recalcOverlayEl.setAttribute('aria-modal', 'true');
      recalcOverlayEl.hidden = true;
      document.body.appendChild(recalcOverlayEl);
      recalcOverlayEl.addEventListener('click', (e) => {
        if (e.target === recalcOverlayEl) closeRecalcModal();
      });
    }
    recalcOverlayEl.innerHTML = `
      <div class="seg-export-modal">
        <h3>♻️ Recalcular métricas sobre cortes guardados</h3>
        <p>
          Se re-evaluarán el estatus operativo (<strong>Activos</strong> unificado con parciales &gt; 0%, <strong>Inactivos</strong>),
          las alertas y los promedios por curso (&gt; 0%) en las <strong class="tabular-nums">${savedCount}</strong> semana(s) guardada(s).
          Las fechas de corte y el padrón de alumnos de cada semana (ej. 484, 611, 771) permanecerán intactos.
        </p>
        <div class="seg-export-actions">
          <button type="button" id="seg-recalc-confirm" class="seg-btn seg-btn-primary">Sí, recalcular cortes guardados</button>
          <button type="button" id="seg-recalc-cancel" class="seg-btn">Cancelar</button>
        </div>
      </div>
    `;
    recalcOverlayEl.hidden = false;
    $('seg-recalc-cancel').addEventListener('click', closeRecalcModal);
    $('seg-recalc-confirm').addEventListener('click', async () => {
      const btnConfirm = $('seg-recalc-confirm');
      btnConfirm.disabled = true;
      btnConfirm.textContent = 'Recalculando...';
      showMsg($('seg-global-msg'), '', 'ok');
      try {
        await applyWeeksRecalculation({ autoTriggered: false });
        closeRecalcModal();
      } catch (err) {
        closeRecalcModal();
        showMsg(
          $('seg-global-msg'),
          `❌ Error al recalcular cortes guardados: ${err?.message || 'No se pudieron recalcular las métricas.'}`,
          'error'
        );
      }
    });
  }

  async function refreshStateAfterMutation(fallbackHistory) {
    if (fallbackHistory && typeof fallbackHistory === 'object') {
      state.history = fallbackHistory;
    }
    try {
      await fetchHistoryIntoState();
    } catch {
      if (fallbackHistory && typeof fallbackHistory === 'object') {
        state.history = fallbackHistory;
      }
    }
    state.userSelectedWeek = false;
    closeKpiDetailModal();
    syncWeekSelectors({ forceLatest: true });
    renderActiveView();
  }

  function renderManageWeeksModalContent() {
    if (!manageWeeksOverlayEl) return;
    const savedWeeks = getSavedWeekNumbers();

    const weeksHtml =
      savedWeeks.length === 0
        ? `<div class="seg-mgr-week-card" style="text-align:center;padding:24px;color:#64748B;">
            <strong>No hay semanas guardadas actualmente.</strong>
            <div style="margin-top:4px;font-size:0.79rem;">El historial está limpio y listo para cargar desde la Semana 1 con <strong>+ Cargar Semana</strong>.</div>
          </div>`
        : savedWeeks
            .map((wNum) => {
              const wkObj = state.history.weeks?.[String(wNum)] || {};
              const studentsCount = Object.keys(wkObj.students || {}).length;
              const filesMeta = Array.isArray(wkObj.files_meta) ? wkObj.files_meta : [];
              const cutoffDate = wkObj.cutoff_date || '—';
              const isWeekConfirm = manageWeeksState.confirm && manageWeeksState.confirm.kind === 'week' && manageWeeksState.confirm.week === wNum;

              const filesHtml =
                filesMeta.length === 0
                  ? `<div style="font-size:0.78rem;color:#64748B;background:#FFFFFF;border:1px dashed #CBD5E1;border-radius:8px;padding:8px 10px;">
                      Esta semana no tiene desglose individual de archivos CSV guardado; puedes eliminar y volver a subir la semana completa.
                    </div>`
                  : `<div class="seg-mgr-files">
                      ${filesMeta
                        .map((fm, idx) => {
                          const courseKey = normalizeCourseKey(fm.course);
                          const cShort = COURSE_INFO[courseKey]?.fileTag || courseKey || '—';
                          const typeTag = String(fm.type || '').toUpperCase() || 'CSV';
                          const rowsCnt = Number(fm.rows || 0);
                          const isFileConfirm =
                            manageWeeksState.confirm &&
                            manageWeeksState.confirm.kind === 'file' &&
                            manageWeeksState.confirm.week === wNum &&
                            manageWeeksState.confirm.index === idx;
                          const lastFileNote =
                            filesMeta.length === 1
                              ? ' (es el único archivo registrado: al quitarlo se eliminará esta semana).'
                              : ' Se recalculará la semana con los archivos restantes.';
                          return `
                            <div>
                              <div class="seg-mgr-file-row">
                                <div class="seg-mgr-file-info">
                                  <strong>${ND.esc(fm.filename || 'archivo.csv')}</strong>
                                  <span class="seg-mgr-badge">${ND.esc(cShort)} · ${ND.esc(typeTag)}</span>
                                  <span class="tabular-nums" style="color:#64748B;">${rowsCnt} registros</span>
                                </div>
                                <button type="button" class="seg-btn seg-btn-danger-outline" style="height:28px;padding:0 10px;font-size:0.75rem;" data-mgr-ask-file="${wNum}:${idx}" ${manageWeeksState.busy ? 'disabled' : ''}>🗑️ Quitar</button>
                              </div>
                              ${
                                isFileConfirm
                                  ? `<div class="seg-mgr-confirm-bar">
                                      <span>¿Quitar <strong>${ND.esc(fm.filename || 'archivo.csv')}</strong> de <strong>Sem ${wNum}</strong>?${ND.esc(lastFileNote)}</span>
                                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                                        <button type="button" class="seg-btn seg-btn-danger" style="height:28px;padding:0 10px;font-size:0.75rem;" data-mgr-exec-file="${wNum}:${idx}" ${manageWeeksState.busy ? 'disabled' : ''}>Sí, quitar archivo</button>
                                        <button type="button" class="seg-btn" style="height:28px;padding:0 10px;font-size:0.75rem;" data-mgr-cancel ${manageWeeksState.busy ? 'disabled' : ''}>Cancelar</button>
                                      </div>
                                    </div>`
                                  : ''
                              }
                            </div>
                          `;
                        })
                        .join('')}
                    </div>`;

              return `
                <article class="seg-mgr-week-card">
                  <div class="seg-mgr-week-head">
                    <div class="seg-mgr-week-meta">
                      <strong>Sem ${wNum}</strong>
                      <span class="tabular-nums" style="color:#475569;">Corte: <strong>${ND.esc(cutoffDate)}</strong></span>
                      <span class="seg-mgr-badge tabular-nums">${studentsCount} alumnos</span>
                      <span class="seg-mgr-badge tabular-nums">${filesMeta.length} CSV(s)</span>
                    </div>
                    <button type="button" class="seg-btn seg-btn-danger-outline" style="height:30px;padding:0 10px;font-size:0.76rem;" data-mgr-ask-week="${wNum}" ${manageWeeksState.busy ? 'disabled' : ''}>🗑️ Eliminar Semana</button>
                  </div>
                  ${
                    isWeekConfirm
                      ? `<div class="seg-mgr-confirm-bar" style="margin-bottom:8px;">
                          <span>¿Eliminar <strong>Sem ${wNum} (${ND.esc(cutoffDate)})</strong>? Se borrará este corte para volver a subirlo sin afectar las demás semanas.</span>
                          <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button type="button" class="seg-btn seg-btn-danger" style="height:28px;padding:0 10px;font-size:0.75rem;" data-mgr-exec-week="${wNum}" ${manageWeeksState.busy ? 'disabled' : ''}>Sí, eliminar Sem ${wNum}</button>
                            <button type="button" class="seg-btn" style="height:28px;padding:0 10px;font-size:0.75rem;" data-mgr-cancel ${manageWeeksState.busy ? 'disabled' : ''}>Cancelar</button>
                          </div>
                        </div>`
                      : ''
                  }
                  ${filesHtml}
                </article>
              `;
            })
            .join('');

    manageWeeksOverlayEl.innerHTML = `
      <div class="seg-export-modal seg-mgr-modal">
        <div class="seg-kpi-modal-head">
          <div>
            <h3>🛠️ Administrar / Resetear Cortes y Archivos</h3>
            <p style="margin:4px 0 0;">Exclusivo Super Administrador (<strong>Tutor34</strong>). Antes de modificar o borrar se crea un respaldo automático en el servidor sin tocar <code>users.csv</code>, <code>scores.csv</code>, actividades ni el Maratón.</p>
          </div>
          <button type="button" id="seg-mgr-close-x" class="seg-btn" style="height:32px;padding:0 11px;" aria-label="Cerrar panel" ${manageWeeksState.busy ? 'disabled' : ''}>✕</button>
        </div>

        <div id="seg-mgr-msg" aria-live="polite"></div>

        <div class="seg-mgr-scroll">
          ${weeksHtml}
        </div>

        <div class="seg-danger-zone">
          <h4>⚠️ Reiniciar todo el historial de Seguimiento</h4>
          <p>Elimina todas las semanas y el padrón guardado de Seguimiento para iniciar desde cero (Sem 1), conservando un respaldo previo automático. No afecta cuentas de alumnos, calificaciones de actividades ni el Maratón.</p>
          <form id="seg-mgr-reset-form" class="seg-danger-form" novalidate>
            <input type="password" id="seg-mgr-reset-pw" class="seg-input" placeholder="Contraseña de Super Admin (Tutor34)" maxlength="128" autocomplete="current-password" style="min-width:230px;flex:1;" ${manageWeeksState.busy ? 'disabled' : ''} />
            <label style="display:flex;align-items:center;gap:6px;font-size:0.76rem;color:#7F1D1D;font-weight:600;cursor:pointer;">
              <input type="checkbox" id="seg-mgr-reset-check" ${manageWeeksState.busy ? 'disabled' : ''} />
              <span>Confirmo reiniciar todo</span>
            </label>
            <button type="submit" id="seg-mgr-reset-btn" class="seg-btn seg-btn-danger" ${manageWeeksState.busy ? 'disabled' : ''}>⚠️ Reiniciar todo el Seguimiento</button>
          </form>
        </div>
      </div>
    `;

    showMsg($('seg-mgr-msg'), manageWeeksState.msg, manageWeeksState.msgType);

    const closeBtn = $('seg-mgr-close-x');
    if (closeBtn) closeBtn.addEventListener('click', closeManageWeeksModal);

    manageWeeksOverlayEl.querySelectorAll('[data-mgr-ask-week]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wk = Number(btn.getAttribute('data-mgr-ask-week'));
        manageWeeksState.confirm = { kind: 'week', week: wk };
        manageWeeksState.msg = '';
        renderManageWeeksModalContent();
      });
    });

    manageWeeksOverlayEl.querySelectorAll('[data-mgr-ask-file]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const parts = String(btn.getAttribute('data-mgr-ask-file') || '').split(':');
        manageWeeksState.confirm = { kind: 'file', week: Number(parts[0]), index: Number(parts[1]) };
        manageWeeksState.msg = '';
        renderManageWeeksModalContent();
      });
    });

    manageWeeksOverlayEl.querySelectorAll('[data-mgr-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        manageWeeksState.confirm = null;
        renderManageWeeksModalContent();
      });
    });

    manageWeeksOverlayEl.querySelectorAll('[data-mgr-exec-week]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const wk = Number(btn.getAttribute('data-mgr-exec-week'));
        manageWeeksState.busy = true;
        manageWeeksState.msg = '';
        renderManageWeeksModalContent();
        try {
          const res = await segPostEncrypted({ action: 'delete_week', week: wk });
          manageWeeksState.confirm = null;
          manageWeeksState.busy = false;
          await refreshStateAfterMutation(res.history);
          const msgTxt = `✅ Semana ${wk} eliminada del historial.${res.backup_file ? ` Respaldo creado: ${res.backup_file}.` : ''}`;
          manageWeeksState.msg = msgTxt;
          manageWeeksState.msgType = 'ok';
          showMsg($('seg-global-msg'), msgTxt, 'ok');
          renderManageWeeksModalContent();
        } catch (err) {
          manageWeeksState.busy = false;
          manageWeeksState.msg = `❌ ${err?.message || 'No se pudo eliminar la semana.'}`;
          manageWeeksState.msgType = 'error';
          renderManageWeeksModalContent();
        }
      });
    });

    manageWeeksOverlayEl.querySelectorAll('[data-mgr-exec-file]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const [wkStr, idxStr] = String(btn.getAttribute('data-mgr-exec-file') || '').split(':');
        const wk = Number(wkStr);
        const fileIdx = Number(idxStr);
        const fm = state.history.weeks?.[String(wk)]?.files_meta?.[fileIdx] || {};
        manageWeeksState.busy = true;
        manageWeeksState.msg = '';
        renderManageWeeksModalContent();
        try {
          const res = await segPostEncrypted({
            action: 'delete_file_from_week',
            week: wk,
            file_index: fileIdx,
            filename: fm.filename || '',
            course: fm.course || '',
            type: fm.type || '',
          });
          manageWeeksState.confirm = null;
          manageWeeksState.busy = false;
          await refreshStateAfterMutation(res.history);
          const fLabel = res.removed_file?.filename || fm.filename || 'archivo.csv';
          const msgTxt = res.week_removed
            ? `✅ Archivo "${fLabel}" quitado y Semana ${wk} eliminada por quedar sin archivos.`
            : `✅ Archivo "${fLabel}" quitado de Sem ${wk} y métricas recalculadas.`;
          manageWeeksState.msg = msgTxt;
          manageWeeksState.msgType = 'ok';
          showMsg($('seg-global-msg'), msgTxt, 'ok');
          renderManageWeeksModalContent();
        } catch (err) {
          manageWeeksState.busy = false;
          manageWeeksState.msg = `❌ ${err?.message || 'No se pudo quitar el archivo CSV.'}`;
          manageWeeksState.msgType = 'error';
          renderManageWeeksModalContent();
        }
      });
    });

    const resetForm = $('seg-mgr-reset-form');
    if (resetForm) {
      resetForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const pwInput = $('seg-mgr-reset-pw');
        const chkInput = $('seg-mgr-reset-check');
        const pw = pwInput ? pwInput.value : '';
        if (!pw) {
          manageWeeksState.msg = 'Ingresa tu contraseña de Super Administrador para confirmar el reinicio total.';
          manageWeeksState.msgType = 'error';
          showMsg($('seg-mgr-msg'), manageWeeksState.msg, 'error');
          if (pwInput) pwInput.focus();
          return;
        }
        if (!chkInput || !chkInput.checked) {
          manageWeeksState.msg = 'Marca la casilla de confirmación para autorizar el reinicio completo de Seguimiento.';
          manageWeeksState.msgType = 'error';
          showMsg($('seg-mgr-msg'), manageWeeksState.msg, 'error');
          if (chkInput) chkInput.focus();
          return;
        }
        manageWeeksState.busy = true;
        manageWeeksState.msg = '';
        renderManageWeeksModalContent();
        try {
          const res = await segPostEncrypted({ action: 'reset_all_seguimiento', password: pw });
          manageWeeksState.confirm = null;
          manageWeeksState.busy = false;
          await refreshStateAfterMutation(res.history);
          closeManageWeeksModal();
          showMsg(
            $('seg-global-msg'),
            `✅ Historial de Seguimiento reiniciado desde cero.${res.backup_file ? ` Respaldo previo: ${res.backup_file}.` : ''} Listo para cargar la Semana 1.`,
            'ok'
          );
        } catch (err) {
          manageWeeksState.busy = false;
          manageWeeksState.msg = `❌ ${err?.message || 'No se pudo reiniciar el historial de Seguimiento.'}`;
          manageWeeksState.msgType = 'error';
          renderManageWeeksModalContent();
        }
      });
    }
  }

  function openManageWeeksModal() {
    ensurePopoverGlobalListeners();
    if (!manageWeeksOverlayEl) {
      manageWeeksOverlayEl = document.createElement('div');
      manageWeeksOverlayEl.id = 'seg-manage-weeks-overlay';
      manageWeeksOverlayEl.className = 'seg-export-overlay';
      manageWeeksOverlayEl.setAttribute('role', 'dialog');
      manageWeeksOverlayEl.setAttribute('aria-modal', 'true');
      manageWeeksOverlayEl.hidden = true;
      document.body.appendChild(manageWeeksOverlayEl);
      manageWeeksOverlayEl.addEventListener('click', (e) => {
        if (e.target === manageWeeksOverlayEl && !manageWeeksState.busy) closeManageWeeksModal();
      });
    }
    manageWeeksState.confirm = null;
    manageWeeksState.msg = '';
    manageWeeksState.msgType = 'ok';
    manageWeeksState.busy = false;
    renderManageWeeksModalContent();
    manageWeeksOverlayEl.hidden = false;
  }

  function openCalibrateRulesModal() {
    const curUser = ND.getUser();
    if (!curUser || String(curUser.alias || '').toLowerCase() !== 'tutor34') {
      showMsg($('seg-global-msg'), 'Acción exclusiva del Super Administrador Tutor34.', 'error');
      return;
    }
    ensurePopoverGlobalListeners();
    if (!calibrateRulesOverlayEl) {
      calibrateRulesOverlayEl = document.createElement('div');
      calibrateRulesOverlayEl.id = 'seg-calibrate-rules-overlay';
      calibrateRulesOverlayEl.className = 'seg-export-overlay';
      calibrateRulesOverlayEl.setAttribute('role', 'dialog');
      calibrateRulesOverlayEl.setAttribute('aria-modal', 'true');
      calibrateRulesOverlayEl.hidden = true;
      document.body.appendChild(calibrateRulesOverlayEl);
      calibrateRulesOverlayEl.addEventListener('click', (e) => {
        if (e.target === calibrateRulesOverlayEl) closeCalibrateRulesModal();
      });
    }

    const weekObj = getActiveWeekObj();
    const includeC7 = isIncludeC7();
    const draft = normalizeRulesConfig(state.rulesConfig);

    calibrateRulesOverlayEl.innerHTML = `
      <div class="seg-export-modal" style="max-width:560px;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
          <div>
            <h3>⚙️ Calibrar Reglas de Deserción e Integridad</h3>
            <p style="margin-bottom:0;">Exclusivo Super Administrador (<strong>Tutor34</strong>). Ajusta el umbral para clasificar a los alumnos en <strong>Total de estudiantes que desertaron</strong> sin modificar el historial inmutable en disco.</p>
          </div>
          <button type="button" id="seg-cal-close-x" class="seg-btn" style="height:30px;padding:0 10px;">✕</button>
        </div>

        <div style="display:grid;gap:12px;margin-top:14px;">
          <label style="display:grid;gap:5px;font-size:0.83rem;font-weight:700;color:#0F172A;">
            <span>Semanas consecutivas sin nuevo avance / actividad (después de haber iniciado):</span>
            <select id="seg-cal-threshold" class="seg-select">
              <option value="2" ${draft.desertionWeeksThreshold === 2 ? 'selected' : ''}>2 semanas sin avance (estricto)</option>
              <option value="3" ${draft.desertionWeeksThreshold === 3 ? 'selected' : ''}>3 semanas sin avance (predeterminado)</option>
              <option value="4" ${draft.desertionWeeksThreshold === 4 ? 'selected' : ''}>4 semanas sin avance</option>
              <option value="5" ${draft.desertionWeeksThreshold === 5 ? 'selected' : ''}>5 semanas sin avance</option>
              <option value="6" ${draft.desertionWeeksThreshold === 6 ? 'selected' : ''}>6 semanas sin avance (tolerante)</option>
            </select>
          </label>

          <label style="display:flex;align-items:flex-start;gap:8px;font-size:0.82rem;color:#334155;cursor:pointer;padding:10px 12px;border:1px solid #E2E8F0;border-radius:8px;background:#F8FAFC;">
            <input type="checkbox" id="seg-cal-prolonged-inact" style="margin-top:2px;" ${draft.includeProlongedInactive ? 'checked' : ''} />
            <span><strong>Incluir Inactivos prolongados:</strong> contar también como desertores a alumnos verificados que llevan ≥ N semanas inscritos sin completar ningún curso ni calificación (&gt;0%).</span>
          </label>

          <div id="seg-cal-preview" style="padding:10px 12px;border-radius:8px;background:#FDF2F8;border:1px solid #FBCFE8;font-size:0.8rem;color:#831843;"></div>
        </div>

        <div class="seg-export-actions" style="margin-top:16px;">
          <button type="button" id="seg-cal-save" class="seg-btn seg-btn-primary">Guardar reglas y recalcular vista</button>
          <button type="button" id="seg-cal-reset" class="seg-btn">Restaurar predeterminado</button>
          <button type="button" id="seg-cal-cancel" class="seg-btn">Cancelar</button>
        </div>
      </div>
    `;

    const thrEl = $('seg-cal-threshold');
    const inactEl = $('seg-cal-prolonged-inact');
    const previewEl = $('seg-cal-preview');

    const updatePreview = () => {
      const cfg = normalizeRulesConfig({
        desertionWeeksThreshold: Number(thrEl.value || 3),
        includeProlongedInactive: Boolean(inactEl.checked),
      });
      if (!weekObj) {
        previewEl.textContent = 'Sin corte seleccionado aún.';
        return;
      }
      const saved = getSavedWeekNumbers();
      const maxWk = saved.length ? saved[saved.length - 1] : Number(weekObj.week || 0);
      const tracker = buildDesertionTracker(maxWk, includeC7, cfg);
      const previewAudit = computeWeekAuditData(weekObj, { includeC7, desertionTracker: tracker, rulesConfig: cfg });
      previewEl.innerHTML = `
        <strong>Vista previa en Corte Sem ${weekObj.week}:</strong>
        Desertaron: <strong class="tabular-nums">${previewAudit.desertaron}</strong> ·
        Activos: <strong class="tabular-nums">${previewAudit.activosTotal}</strong> ·
        Inactivos: <strong class="tabular-nums">${previewAudit.inactivos}</strong> ·
        Concluidos: <strong class="tabular-nums">${previewAudit.concluidosAlumnos}</strong> ·
        Con Baja: <strong class="tabular-nums">${previewAudit.conBaja}</strong>
        <span style="display:block;color:#64748B;margin-top:2px;">Los alumnos marcados explícitamente con baja (<code>DB</code>) siempre permanecen en <em>Total de estudiantes con baja</em>.</span>
      `;
    };

    updatePreview();
    thrEl.addEventListener('change', updatePreview);
    inactEl.addEventListener('change', updatePreview);

    $('seg-cal-close-x').addEventListener('click', closeCalibrateRulesModal);
    $('seg-cal-cancel').addEventListener('click', closeCalibrateRulesModal);
    $('seg-cal-reset').addEventListener('click', () => {
      thrEl.value = String(DEFAULT_RULES_CONFIG.desertionWeeksThreshold);
      inactEl.checked = DEFAULT_RULES_CONFIG.includeProlongedInactive;
      updatePreview();
    });
    $('seg-cal-save').addEventListener('click', () => {
      state.rulesConfig = saveRulesConfig({
        desertionWeeksThreshold: Number(thrEl.value || 3),
        includeProlongedInactive: Boolean(inactEl.checked),
      });
      closeCalibrateRulesModal();
      renderActiveView();
      if (kpiOverlayEl && !kpiOverlayEl.hidden && kpiModalState.key) {
        openKpiDetailModal(kpiModalState.key, { preserveSearch: true });
      }
      showMsg(
        $('seg-global-msg'),
        `✅ Reglas calibradas: Deserción a partir de ≥ ${state.rulesConfig.desertionWeeksThreshold} semanas sin avance${state.rulesConfig.includeProlongedInactive ? ' (incluyendo inactivos prolongados)' : ''}.`,
        'ok'
      );
    });

    calibrateRulesOverlayEl.hidden = false;
  }

  function openMaratonPinModal() {
    const curUser = ND.getUser();
    if (!curUser || String(curUser.alias || '').toLowerCase() !== 'tutor34') {
      showMsg($('seg-global-msg'), 'Acción exclusiva del Super Administrador Tutor34.', 'error');
      return;
    }
    ensurePopoverGlobalListeners();
    if (!maratonPinOverlayEl) {
      maratonPinOverlayEl = document.createElement('div');
      maratonPinOverlayEl.id = 'seg-maraton-pin-overlay';
      maratonPinOverlayEl.className = 'seg-export-overlay';
      maratonPinOverlayEl.setAttribute('role', 'dialog');
      maratonPinOverlayEl.setAttribute('aria-modal', 'true');
      maratonPinOverlayEl.hidden = true;
      document.body.appendChild(maratonPinOverlayEl);
      maratonPinOverlayEl.addEventListener('click', (e) => {
        if (e.target === maratonPinOverlayEl) closeMaratonPinModal();
      });
    }

    maratonPinOverlayEl.innerHTML = `
      <div class="seg-export-modal" style="max-width:480px;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
          <div>
            <h3>🔑 Cambiar PIN del Maratón</h3>
            <p style="margin-bottom:0;">Actualiza de forma segura el PIN de Tutor del Maratón (validado contra la contraseña de <strong>Tutor34</strong>).</p>
          </div>
          <button type="button" id="seg-mpin-close-x" class="seg-btn" style="height:30px;padding:0 10px;">✕</button>
        </div>

        <form id="seg-mpin-form" style="display:grid;gap:11px;margin-top:14px;" novalidate>
          <label style="display:grid;gap:4px;font-size:0.82rem;font-weight:700;color:#0F172A;">
            <span>Cuenta Super Admin</span>
            <input type="text" class="seg-input" value="Tutor34 / tutor.cpfia34@infotec.mx" readonly style="background:#F1F5F9;color:#475569;" />
          </label>
          <label style="display:grid;gap:4px;font-size:0.82rem;font-weight:700;color:#0F172A;">
            <span>Contraseña de Super Administrador (Tutor34)</span>
            <input type="password" id="seg-mpin-admin-pw" class="seg-input" maxlength="128" placeholder="Ingresa tu contraseña de Tutor34" autocomplete="current-password" required />
          </label>
          <label style="display:grid;gap:4px;font-size:0.82rem;font-weight:700;color:#0F172A;">
            <span>Nuevo PIN del Maratón (mín. 4 caracteres)</span>
            <input type="password" id="seg-mpin-new" class="seg-input" minlength="4" maxlength="64" placeholder="Escribe el nuevo PIN" autocomplete="new-password" required />
          </label>
          <label style="display:grid;gap:4px;font-size:0.82rem;font-weight:700;color:#0F172A;">
            <span>Confirmar nuevo PIN</span>
            <input type="password" id="seg-mpin-confirm" class="seg-input" minlength="4" maxlength="64" placeholder="Repite el nuevo PIN" autocomplete="new-password" required />
          </label>
          <div id="seg-mpin-msg" aria-live="polite"></div>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px;">
            <button type="button" id="seg-mpin-cancel" class="seg-btn">Cancelar</button>
            <button type="submit" id="seg-mpin-save" class="seg-btn seg-btn-primary">Guardar nuevo PIN</button>
          </div>
        </form>
      </div>
    `;

    $('seg-mpin-close-x').addEventListener('click', closeMaratonPinModal);
    $('seg-mpin-cancel').addEventListener('click', closeMaratonPinModal);
    $('seg-mpin-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const adminPassword = $('seg-mpin-admin-pw')?.value || '';
      const newPin = ($('seg-mpin-new')?.value || '').trim();
      const confirmPin = ($('seg-mpin-confirm')?.value || '').trim();
      const msgEl = $('seg-mpin-msg');
      const saveBtn = $('seg-mpin-save');

      if (!adminPassword) {
        showMsg(msgEl, 'Ingresa la contraseña de Super Administrador (Tutor34).', 'error');
        return;
      }
      if (newPin.length < 4 || newPin.length > 64) {
        showMsg(msgEl, 'El nuevo PIN del Maratón debe tener entre 4 y 64 caracteres.', 'error');
        return;
      }
      if (newPin !== confirmPin) {
        showMsg(msgEl, 'La confirmación del nuevo PIN no coincide.', 'error');
        return;
      }

      saveBtn.disabled = true;
      saveBtn.textContent = 'Actualizando...';
      try {
        const res = await ND.maratonResetPin({
          alias: 'Tutor34',
          email: 'tutor.cpfia34@infotec.mx',
          adminPassword,
          newPin,
          confirmPin,
        });
        closeMaratonPinModal();
        showMsg(
          $('seg-global-msg'),
          `✅ ${(res && res.message) ? res.message : 'PIN actualizado correctamente'}. Ya puedes usarlo en el Panel del Maratón.`,
          'ok'
        );
      } catch (err) {
        showMsg(msgEl, (err && err.message) ? err.message : 'No se pudo actualizar el PIN del Maratón.', 'error');
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Guardar nuevo PIN';
      }
    });

    maratonPinOverlayEl.hidden = false;
    setTimeout(() => {
      const pwEl = $('seg-mpin-admin-pw');
      if (pwEl) pwEl.focus();
    }, 30);
  }

  function getExportCountsForTab() {
    const weekObj = getActiveWeekObj();
    if (state.activeTab === 'maestro' && weekObj) {
      return {
        filtered: getFilteredMaestroRows(weekObj).length,
        total: getMasterSortedStudents(weekObj).length,
      };
    }
    if (state.activeTab === 'matriz' && weekObj) {
      return {
        filtered: getFilteredMatrizStudents().length,
        total: getMasterSortedStudents(weekObj).length,
      };
    }
    if (state.activeTab === 'gradebooks' && weekObj) {
      return {
        filtered: getFilteredGradebookStudents(weekObj).length,
        total: getMasterSortedStudents(weekObj).length,
      };
    }
    if (state.activeTab === 'recuperados') {
      const { events } = computeRecoveries();
      return {
        filtered: getFilteredRecoveries(events).length,
        total: events.length,
      };
    }
    return { filtered: 0, total: 0 };
  }

  function handleExportClick() {
    if (state.activeTab === 'ejecutivo' || state.activeTab === 'ranking' || !hasAnyActiveFilter(state.activeTab)) {
      exportCurrentTabCsv({ ignoreAll: false });
      return;
    }
    ensurePopoverGlobalListeners();
    const { filtered, total } = getExportCountsForTab();
    if (!exportOverlayEl) {
      exportOverlayEl = document.createElement('div');
      exportOverlayEl.id = 'seg-export-overlay';
      exportOverlayEl.className = 'seg-export-overlay';
      exportOverlayEl.setAttribute('role', 'dialog');
      exportOverlayEl.setAttribute('aria-modal', 'true');
      exportOverlayEl.hidden = true;
      document.body.appendChild(exportOverlayEl);
      exportOverlayEl.addEventListener('click', (e) => {
        if (e.target === exportOverlayEl) closeExportModal();
      });
    }
    exportOverlayEl.innerHTML = `
      <div class="seg-export-modal">
        <h3>Exportar Excel / CSV</h3>
        <p>Hay filtros activos en esta tabla: se muestran <strong class="tabular-nums">${filtered}</strong> de <strong class="tabular-nums">${total}</strong> registros. ¿Qué deseas exportar?</p>
        <div class="seg-export-actions">
          <button type="button" id="seg-exp-filtered" class="seg-btn seg-btn-primary">Exportar solo filtrados (${filtered})</button>
          <button type="button" id="seg-exp-all" class="seg-btn">Exportar todos sin filtros (${total})</button>
          <button type="button" id="seg-exp-cancel" class="seg-btn">Cancelar</button>
        </div>
      </div>
    `;
    exportOverlayEl.hidden = false;
    $('seg-exp-filtered').addEventListener('click', () => {
      closeExportModal();
      exportCurrentTabCsv({ ignoreAll: false });
    });
    $('seg-exp-all').addEventListener('click', () => {
      closeExportModal();
      exportCurrentTabCsv({ ignoreAll: true });
    });
    $('seg-exp-cancel').addEventListener('click', closeExportModal);
  }

  function exportCurrentTabCsv(options) {
    const opts = options || {};
    const ignoreAll = Boolean(opts.ignoreAll);
    const weekObj = getActiveWeekObj();
    const wkTag = `Sem${state.activeWeek || 0}`;
    const suffix = !ignoreAll && hasAnyActiveFilter(state.activeTab) ? '_Filtrado' : '';
    const includeC7 = isIncludeC7();
    const divisor = includeC7 ? COURSE_KEYS.length : COURSE_KEYS_NO_C7.length;
    const maxPts = divisor * 100;
    const modeTag = includeC7 ? 'Con C7' : 'Sin C7';
    const fileMode = includeC7 ? 'ConC7' : 'SinC7';

    if (state.activeTab === 'ejecutivo') {
      const savedWeeks = getSavedWeekNumbers();
      const maxWk = savedWeeks.length ? savedWeeks[savedWeeks.length - 1] : Number(weekObj?.week || 0);
      const tracker = buildDesertionTracker(maxWk, includeC7, state.rulesConfig);
      const headers = [
        'Semana',
        'Fecha Corte',
        'Total de estudiantes asignados',
        'Total de estudiantes activos',
        `En Tiempo (>=70% ${modeTag})`,
        `En Riesgo (<70% ${modeTag})`,
        'Total de estudiantes inactivos',
        `Total de estudiantes concluidos (/${divisor} ${modeTag})`,
        'Total de estudiantes inconclusos',
        'Total de estudiantes que desertaron',
        'Total de estudiantes ausentes',
        'Total de estudiantes con baja',
        'Inscritos Pendientes',
      ];
      const rows = savedWeeks.map((wNum) => {
        const w = state.history.weeks[String(wNum)];
        const wAudit = computeWeekAuditData(w, { includeC7, desertionTracker: tracker });
        return [
          `Sem ${wNum}`,
          w.cutoff_date || '',
          wAudit.total,
          wAudit.activosTotal,
          wAudit.activosEnTiempo,
          wAudit.activosEnRiesgo,
          wAudit.inactivos,
          wAudit.concluidosAlumnos,
          wAudit.inconclusosAlumnos,
          wAudit.desertaron,
          wAudit.ausentes,
          wAudit.conBaja,
          wAudit.inscritosPendientes,
        ];
      });
      if (weekObj) {
        const curAudit = computeWeekAuditData(weekObj, { includeC7, desertionTracker: tracker });
        const pct = (n) => (curAudit.total ? `${((n / curAudit.total) * 100).toFixed(1)}%` : '0.0%');
        rows.push([]);
        rows.push([`RESUMEN DE LOS 8 INDICADORES OBLIGATORIOS — Corte Sem ${state.activeWeek} (${modeTag})`, 'Cantidad', '% del Padron']);
        rows.push(['Total de estudiantes asignados', curAudit.total, '100.0%']);
        rows.push(['Total de estudiantes activos', curAudit.activosTotal, pct(curAudit.activosTotal)]);
        rows.push(['Total de estudiantes inactivos', curAudit.inactivos, pct(curAudit.inactivos)]);
        rows.push([`Total de estudiantes concluidos (${divisor}/${divisor})`, curAudit.concluidosAlumnos, pct(curAudit.concluidosAlumnos)]);
        rows.push(['Total de estudiantes inconclusos', curAudit.inconclusosAlumnos, pct(curAudit.inconclusosAlumnos)]);
        rows.push(['Total de estudiantes que desertaron', curAudit.desertaron, pct(curAudit.desertaron)]);
        rows.push(['Total de estudiantes ausentes', curAudit.ausentes, pct(curAudit.ausentes)]);
        rows.push(['Total de estudiantes con baja', curAudit.conBaja, pct(curAudit.conBaja)]);
        rows.push(['Inscritos pendientes', curAudit.inscritosPendientes, pct(curAudit.inscritosPendientes)]);
      }
      downloadCsv(`Seguimiento_Resumen_Ejecutivo_${wkTag}_${fileMode}.csv`, headers, rows);
      return;
    }

    if (state.activeTab === 'maestro' && weekObj) {
      const savedWeeks = getSavedWeekNumbers();
      const maxWk = savedWeeks.length ? savedWeeks[savedWeeks.length - 1] : Number(weekObj.week || 0);
      const tracker = buildDesertionTracker(maxWk, includeC7, state.rulesConfig);
      const rowsData = ignoreAll
        ? getMasterSortedStudents(weekObj, { includeC7, desertionTracker: tracker })
        : getFilteredMaestroRows(weekObj, { includeC7, desertionTracker: tracker });
      const headers = [
        'Nombre Completo',
        'Correo Electronico',
        'ID Academy',
        'Verificado',
        'Estatus Operativo',
        'Desercion',
        `Alerta Automatica (${modeTag})`,
        `Cursos Evaluados (${modeTag})`,
        `Cursos Concluidos (/${divisor} ${modeTag})`,
        `Promedio Cursados % (${modeTag})`,
        `Promedio Global (${divisor}) % (${modeTag})`,
        `Puntaje Total (/${maxPts} ${modeTag})`,
        'C1 %',
        'C2 %',
        'C3 %',
        'C4 %',
        'C5 %',
        'C6 %',
        includeC7 ? 'CS7 %' : 'CS7 % (Excluido del promedio)',
        ...WEEKS_CALENDAR.map((w) => w.label),
        'Term C1',
        'Term C2',
        'Term C3',
        'Term C4',
        'Term C5',
        'Term C6',
        'Term CS7',
      ];
      const rows = rowsData.map((st) => [
        st.name,
        st.email,
        st.academy_id,
        st.verified,
        st.status_operativo,
        st.desertion_label || 'No',
        st.alert,
        st.evaluated_count,
        st.concluidos_count,
        Number(st.avg_grade || 0).toFixed(1),
        Number(st.global_avg ?? st.global_avg_7 ?? 0).toFixed(1),
        formatPts(st.global_sum ?? st.global_sum_7 ?? 0),
        ...COURSE_KEYS.map((ck) => {
          const c = st.courses?.[ck];
          const g = getEffectiveCourseGrade(c);
          return g !== null ? Number(g).toFixed(1) : c?.code || '';
        }),
        ...WEEKS_CALENDAR.map((w) => {
          const wkSt = state.history.weeks?.[String(w.week)]?.students?.[st.email];
          if (!wkSt) return '';
          const desInfo = tracker?.[String(w.week)]?.[st.email] || null;
          if (desInfo?.isDeserted && wkSt.status_operativo !== 'Concluido' && wkSt.status_operativo !== 'Baja temporal o definitiva' && wkSt.status_operativo !== 'Ausente') {
            return 'Desertaron';
          }
          return wkSt.status_operativo || '';
        }),
        ...COURSE_KEYS.map((ck) => st.completion_weeks?.[ck] || ''),
      ]);
      const curAudit = computeWeekAuditData(weekObj, { includeC7, desertionTracker: tracker });
      const pct = (n) => (curAudit.total ? `${((n / curAudit.total) * 100).toFixed(1)}%` : '0.0%');
      rows.push([]);
      rows.push([`RESUMEN DE LOS 8 INDICADORES — Corte Sem ${state.activeWeek} (${modeTag})`, 'Cantidad', '% del Padron']);
      rows.push(['Total de estudiantes asignados', curAudit.total, '100.0%']);
      rows.push(['Total de estudiantes activos', curAudit.activosTotal, pct(curAudit.activosTotal)]);
      rows.push(['Total de estudiantes inactivos', curAudit.inactivos, pct(curAudit.inactivos)]);
      rows.push([`Total de estudiantes concluidos (${divisor}/${divisor})`, curAudit.concluidosAlumnos, pct(curAudit.concluidosAlumnos)]);
      rows.push(['Total de estudiantes inconclusos', curAudit.inconclusosAlumnos, pct(curAudit.inconclusosAlumnos)]);
      rows.push(['Total de estudiantes que desertaron', curAudit.desertaron, pct(curAudit.desertaron)]);
      rows.push(['Total de estudiantes ausentes', curAudit.ausentes, pct(curAudit.ausentes)]);
      rows.push(['Total de estudiantes con baja', curAudit.conBaja, pct(curAudit.conBaja)]);
      rows.push(['Inscritos pendientes', curAudit.inscritosPendientes, pct(curAudit.inscritosPendientes)]);
      downloadCsv(`Concentrado_Maestro_${wkTag}_${fileMode}${suffix}.csv`, headers, rows);
      return;
    }

    if (state.activeTab === 'matriz') {
      const visibleWeeks = getMatrizVisibleWeeks();
      const rowsData = ignoreAll ? getMasterSortedStudents(weekObj) : getFilteredMatrizStudents();
      const headers = ['Nombre Completo', 'Correo Electronico'];
      for (const wNum of visibleWeeks) {
        for (const ck of COURSE_KEYS) headers.push(`Sem${wNum}_${COURSE_INFO[ck].short}`);
      }
      const rows = rowsData.map((st) => {
        const r = [st.name, st.email];
        for (const wNum of visibleWeeks) {
          const wkSt = state.history.weeks?.[String(wNum)]?.students?.[st.email];
          for (const ck of COURSE_KEYS) r.push(wkSt?.courses?.[ck]?.code || '-');
        }
        return r;
      });
      downloadCsv(`Historico_Estatus_Matriz_${wkTag}${suffix}.csv`, headers, rows);
      return;
    }

    if (state.activeTab === 'gradebooks' && weekObj) {
      const course = state.gradebooks.course;
      const modHeaders = Array.isArray(weekObj.course_module_headers?.[course]) ? weekObj.course_module_headers[course] : [];
      const rowsData = ignoreAll ? getMasterSortedStudents(weekObj) : getFilteredGradebookStudents(weekObj);
      const headers = [
        'Nombre Completo',
        'Correo Electronico',
        'Estatus',
        ...modHeaders,
        'Examen Final',
        'Average',
        `Class Grade % (Sem ${state.activeWeek})`,
        ...WEEKS_CALENDAR.map((w) => `${w.label} Class Grade %`),
      ];
      const rows = rowsData.map((st) => {
        const c = st.courses?.[course] || {};
        const effCg = getEffectiveCourseGrade(c);
        return [
          st.name,
          st.email,
          c.code || '-',
          ...modHeaders.map((mh) => (c.modules?.[mh] !== null && c.modules?.[mh] !== undefined ? Number(c.modules[mh]).toFixed(1) : '')),
          c.final_exam !== null && c.final_exam !== undefined ? Number(c.final_exam).toFixed(1) : '',
          c.average !== null && c.average !== undefined ? Number(c.average).toFixed(1) : '',
          effCg !== null ? Number(effCg).toFixed(1) : '',
          ...WEEKS_CALENDAR.map((w) => {
            const wkC = state.history.weeks?.[String(w.week)]?.students?.[st.email]?.courses?.[course];
            const val = getEffectiveCourseGrade(wkC);
            return val !== null ? Number(val).toFixed(1) : '';
          }),
        ];
      });
      downloadCsv(`Gradebook_${COURSE_INFO[course].fileTag}_${wkTag}${suffix}.csv`, headers, rows);
      return;
    }

    if (state.activeTab === 'recuperados') {
      const { events } = computeRecoveries({ includeC7 });
      const rowsData = ignoreAll ? events : getFilteredRecoveries(events, { includeC7 });
      const hasFilters = !ignoreAll && hasAnyActiveFilter('recuperados');
      const headers = [
        'Nombre Completo',
        'Correo Electronico',
        'Semana de Recuperacion',
        'Fecha de Recuperacion',
        'Estatus Anterior',
        'Estatus Actual',
        `Concluidos (/${divisor})`,
        `Prom. Gral % (${modeTag})`,
        'C1',
        'C2',
        'C3',
        'C4',
        'C5',
        'C6',
        includeC7 ? 'C7' : 'C7 (Excl. prom.)',
      ];
      const rows = rowsData.map((ev) => [
        ev.name,
        ev.email,
        `${ev.weekLabel} (desde ${ev.prevWeekLabel})`,
        ev.cutoffDate,
        ev.prevStatus,
        ev.currStatus,
        `${ev.concluidos_count}/${divisor}`,
        Number(ev.prom_global || 0).toFixed(1),
        ...COURSE_KEYS.map((ck) => {
          const g = ev.courseGrades?.[ck];
          return g !== null && g !== undefined && Number.isFinite(Number(g)) ? Number(g).toFixed(1) : '-';
        }),
      ]);
      const recSuffix = hasFilters ? '_filtrado' : '';
      downloadCsv(`alumnos_recuperados_${wkTag}${recSuffix}.csv`, headers, rows);
      return;
    }

    if (state.activeTab === 'ranking' && weekObj) {
      const scope = state.ranking.scope || 'general';
      const { filtered } = computeRankingData(weekObj);
      const headers = [
        'Posicion (#)',
        'Empate',
        'Nombre Completo',
        'Correo Electronico',
        'Estatus Operativo',
        `Cursos Concluidos (/${divisor} ${modeTag})`,
        'C7 Concluido',
        `Cursos Iniciados (/${divisor} ${modeTag})`,
        `Cursos Evaluados (${modeTag})`,
        `Puntaje Total (/${maxPts} ${modeTag})`,
        `Prom. Global (${divisor}) % (${modeTag})`,
        `Prom. Cursados % (${modeTag})`,
        'C1 %',
        'C2 %',
        'C3 %',
        'C4 %',
        'C5 %',
        'C6 %',
        includeC7 ? 'CS7 %' : 'CS7 % (Excluido del promedio)',
      ];
      const rows = filtered.map((row) => [
        row.rank,
        row.isTie ? 'Empate' : '',
        row.name,
        row.email,
        row.status_operativo,
        row.concluidosCount,
        row.c7Concluded ? 'SI' : 'NO',
        row.startedCount,
        row.evaluated_count || 0,
        formatPts(row.sumaTotal),
        row.promGlobal.toFixed(1),
        row.promCursados.toFixed(1),
        ...COURSE_KEYS.map((ck) => {
          const g = getCourseNumericGrade(row, ck);
          return g !== null ? g.toFixed(1) : row.courses?.[ck]?.code || '';
        }),
      ]);
      const scopeTag = scope === 'general' ? 'General' : COURSE_INFO[scope].fileTag;
      downloadCsv(`Ranking_Podio_${scopeTag}_${wkTag}_${fileMode}.csv`, headers, rows);
    }
  }

  // =========================================================================
  // Event Wiring & Boot
  // =========================================================================
  function bindEvents() {
    $('gate-setup-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pw = $('inp-setup-pw').value;
      const cfm = $('inp-setup-confirm').value;
      const msgEl = $('gate-msg');
      const btn = $('btn-setup-submit');
      showMsg(msgEl, '', 'ok');

      if (pw.length < 8) {
        showMsg(msgEl, 'La contraseña debe tener al menos 8 caracteres.', 'error');
        return;
      }
      if (pw !== cfm) {
        showMsg(msgEl, 'Las contraseñas no coinciden.', 'error');
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Cifrando y guardando...';
      try {
        await segPostEncrypted({ action: 'admin_setup', password: pw, confirm_password: cfm });
        $('inp-setup-pw').value = '';
        $('inp-setup-confirm').value = '';
        await checkGate();
      } catch (err) {
        showMsg(msgEl, err.message || 'No se pudo configurar la contraseña.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Guardar contraseña y entrar';
      }
    });

    $('gate-unlock-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pw = $('inp-unlock-pw').value;
      const msgEl = $('gate-msg');
      const btn = $('btn-unlock-submit');
      showMsg(msgEl, '', 'ok');

      if (!pw) {
        showMsg(msgEl, 'Ingresa tu contraseña de Super Administrador.', 'error');
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Verificando...';
      try {
        await segPostEncrypted({ action: 'admin_unlock', password: pw });
        $('inp-unlock-pw').value = '';
        await checkGate();
      } catch (err) {
        showMsg(msgEl, err.message || 'Contraseña incorrecta.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Desbloquear Concentrado Maestro';
      }
    });

    $('btn-seg-lock').addEventListener('click', async () => {
      closeKpiDetailModal();
      closeManageWeeksModal();
      closeCalibrateRulesModal();
      closeRecalcModal();
      closeAuditModal();
      closeExportModal();
      try {
        await segPostEncrypted({ action: 'admin_lock' });
      } catch {}
      await checkGate({ allowLockedUnlock: true });
    });

    document.querySelectorAll('.seg-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        closeKpiDetailModal();
        state.activeTab = tab.getAttribute('data-seg-tab') || 'ejecutivo';
        renderActiveView();
      });
    });

    $('sel-active-week').addEventListener('change', (e) => {
      closeColumnPopover();
      closeKpiDetailModal();
      state.activeWeek = Number(e.target.value || 0);
      state.userSelectedWeek = true;
      state.maestro.page = 1;
      state.matriz.page = 1;
      state.gradebooks.page = 1;
      state.recuperados.page = 1;
      state.ranking.page = 1;
      renderActiveView();
    });

    const topC7Toggle = $('seg-c7-toggle');
    if (topC7Toggle) {
      topC7Toggle.querySelectorAll('[data-c7-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          setCalcModeIncludeC7(btn.getAttribute('data-c7-mode') !== 'without');
        });
      });
    }

    $('btn-toggle-upload').addEventListener('click', () => {
      const box = $('seg-uploader');
      box.hidden = !box.hidden;
    });
    const recalcBtn = $('btn-recalc-weeks');
    if (recalcBtn) {
      recalcBtn.addEventListener('click', openRecalcConfirmModal);
    }
    const calibrateBtn = $('btn-calibrate-rules');
    if (calibrateBtn) {
      calibrateBtn.addEventListener('click', openCalibrateRulesModal);
    }
    const manageWeeksBtn = $('btn-manage-weeks');
    if (manageWeeksBtn) {
      manageWeeksBtn.addEventListener('click', openManageWeeksModal);
    }
    const maratonPinBtn = $('btn-maraton-pin');
    if (maratonPinBtn) {
      maratonPinBtn.addEventListener('click', openMaratonPinModal);
    }
    $('btn-close-upload').addEventListener('click', () => {
      $('seg-uploader').hidden = true;
    });
    $('btn-export-csv').addEventListener('click', handleExportClick);

    const dropzone = $('seg-dropzone');
    const fileInput = $('inp-csv-files');
    $('btn-pick-files').addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput.click();
    });
    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });
    fileInput.addEventListener('change', () => {
      if (fileInput.files && fileInput.files.length > 0) {
        handleFilesAdded(fileInput.files);
        fileInput.value = '';
      }
    });
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      if (e.dataTransfer?.files?.length) handleFilesAdded(e.dataTransfer.files);
    });

    $('btn-clear-queue').addEventListener('click', () => {
      state.uploadQueue = [];
      renderUploadQueue();
      showMsg($('upload-msg'), '', 'ok');
    });

    $('btn-save-week').addEventListener('click', async () => {
      if (state.uploadQueue.length === 0) return;
      const btn = $('btn-save-week');
      const msgEl = $('upload-msg');
      const weekNum = Number($('up-week').value || 1);
      const cutoffDate = $('up-cutoff').value;
      const replaceCurrent = $('up-replace-week').checked;
      const allowPast = $('up-allow-past').checked;

      if (!cutoffDate) {
        showMsg(msgEl, 'Selecciona una fecha de corte válida (yyyy-mm-dd).', 'error');
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Guardando semana...';
      showMsg(msgEl, '', 'ok');
      try {
        const res = await segPostJson({
          action: 'save_week',
          week: weekNum,
          cutoff_date: cutoffDate,
          replace_current_week: replaceCurrent,
          allow_past_edit: allowPast,
          files: state.uploadQueue.map((q) => ({
            filename: q.filename,
            course: q.course,
            type: q.type,
            module_headers: q.module_headers,
            rows: q.rows,
          })),
        });
        state.history = res.history || state.history;
        state.activeWeek = weekNum;
        state.userSelectedWeek = true;
        state.uploadQueue = [];
        $('up-replace-week').checked = false;
        $('up-allow-past').checked = false;
        renderUploadQueue();
        syncWeekSelectors();
        renderActiveView();
        showMsg(msgEl, `Semana ${weekNum} (${cutoffDate}) guardada correctamente en el historial inmutable.`, 'ok');
      } catch (err) {
        showMsg(msgEl, err.message || 'No se pudo guardar la semana.', 'error');
      } finally {
        btn.disabled = state.uploadQueue.length === 0;
        btn.textContent = 'Guardar Semana en Historial';
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const user = ND.requireUser();
    if (!user) return;
    ND.renderThemeSelector('#theme-switcher-seg');
    initUploaderSelectors();
    bindEvents();
    checkGate();
  });
})(window);
