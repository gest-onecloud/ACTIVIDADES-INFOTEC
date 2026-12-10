(function (global) {
  'use strict';

  const ND = global.ND;
  if (!ND) return;

  const SEG_API = '/seguimiento_api.php';
  const PREVIEW_HISTORY_KEY = 'nd_preview_seg_history_v1';
  const RSA_CHUNK_SIZE = 200;

  const COURSE_KEYS = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7'];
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
    { key: 'Activo', label: 'Activo', color: '#16A34A', cls: 'st-activo' },
    { key: 'En riesgo / Rezagado', label: 'En riesgo / Rezagado', color: '#D97706', cls: 'st-riesgo' },
    { key: 'Inactivo', label: 'Inactivo', color: '#64748B', cls: 'st-inactivo' },
    { key: 'Inscrito pendiente', label: 'Inscrito pendiente', color: '#2563EB', cls: 'st-pendiente' },
    { key: 'Ausente', label: 'Ausente', color: '#EA580C', cls: 'st-ausente' },
    { key: 'Inconcluso', label: 'Inconcluso', color: '#7C3AED', cls: 'st-inconcluso' },
    { key: 'Baja temporal o definitiva', label: 'Baja temporal o definitiva', color: '#DC2626', cls: 'st-baja' },
  ];

  const state = {
    previewMode: false,
    pubkey: null,
    token: null,
    history: { version: 1, roster: {}, weeks: {}, updated_at: '' },
    activeTab: 'ejecutivo',
    activeWeek: 1,
    uploadQueue: [],
    // View-specific filters & pagination
    maestro: { q: '', status: 'all', alert: 'all', verified: 'all', page: 1, pageSize: 50 },
    matriz: { q: '', code: 'all', weekSlice: 'all', page: 1, pageSize: 50 },
    gradebooks: { course: 'C1', traffic: 'all', q: '', page: 1, pageSize: 50 },
    recuperados: { q: '', week: 'all', page: 1, pageSize: 50 },
  };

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
    const text = await res.text();
    try {
      return { parsed: JSON.parse(text), isJson: true };
    } catch {
      return { parsed: null, isJson: false };
    }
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
    const { parsed, isJson } = await parseJsonSafe(res);
    if (!isJson || !parsed) {
      state.previewMode = true;
      return null;
    }
    if (!res.ok || !parsed.ok) {
      const err = new Error(parsed.error || 'No se pudo obtener el contexto de seguridad.');
      err.status = res.status;
      throw err;
    }
    state.pubkey = parsed.pubkey;
    state.token = parsed.token;
    return { pubkey: state.pubkey, token: state.token };
  }

  async function segPostEncrypted(payload) {
    if (state.previewMode || ND.isPreviewMode()) {
      return ND.apiPost(payload);
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctx = await fetchSegSecurityContext(attempt > 0);
      if (!ctx) return ND.apiPost(payload);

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
      const { parsed, isJson } = await parseJsonSafe(res);
      if (!isJson || !parsed) {
        state.previewMode = true;
        return ND.apiPost(payload);
      }
      if (res.status === 403 && attempt === 0 && (parsed.code === 'TOKEN_INVALID' || parsed.code === 'RSA_DECRYPT_FAILED' || parsed.code === 'NONCE_REPLAY')) {
        state.token = null;
        state.pubkey = null;
        continue;
      }
      if (!res.ok || !parsed.ok) {
        const err = new Error(parsed.error || 'Solicitud rechazada.');
        err.status = res.status;
        err.code = parsed.code;
        throw err;
      }
      return parsed;
    }
    throw new Error('No se pudo completar la operación segura.');
  }

  async function segPostJson(payload) {
    if (state.previewMode || ND.isPreviewMode()) {
      return previewSaveWeek(payload);
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctx = await fetchSegSecurityContext(attempt > 0);
      if (!ctx) return previewSaveWeek(payload);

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
      const { parsed, isJson } = await parseJsonSafe(res);
      if (!isJson || !parsed) {
        state.previewMode = true;
        return previewSaveWeek(payload);
      }
      if (res.status === 403 && attempt === 0 && (parsed.code === 'TOKEN_INVALID' || parsed.code === 'NONCE_REPLAY')) {
        state.token = null;
        continue;
      }
      if (!res.ok || !parsed.ok) {
        const err = new Error(parsed.error || 'No se pudo guardar la semana.');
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

  function classifyStudentWeekClient(st, cutoffDate) {
    const courses = st.courses || {};
    const verified = String(st.verified || '');
    let countCC = 0;
    let countIC = 0;
    let countIV = 0;
    let countDB = 0;
    let gradeSum = 0;
    let evaluatedCount = 0;
    let hasPositiveGrade = false;

    const dueCourses = [];
    const endedCourses = [];
    for (const cKey of COURSE_KEYS) {
      const win = COURSE_INFO[cKey];
      if (cutoffDate >= win.start) dueCourses.push(cKey);
      if (cutoffDate > win.end) endedCourses.push(cKey);
    }
    if (dueCourses.length === 0) dueCourses.push('C1');

    let icOnlyInCurrentOrFuture = true;
    let dueUncompletedPast = 0;

    for (const cKey of COURSE_KEYS) {
      const c = courses[cKey];
      if (!c) {
        if (endedCourses.includes(cKey)) dueUncompletedPast++;
        continue;
      }
      const code = c.code || '-';
      if (code === 'CC') countCC++;
      else if (code === 'IC') countIC++;
      else if (code === 'IV') countIV++;
      else if (code === 'DB') countDB++;

      const grade = c.class_grade ?? c.average ?? c.final_exam ?? null;
      if (grade !== null && Number.isFinite(Number(grade))) {
        const g = Math.round(Math.max(0, Math.min(100, Number(grade))) * 10) / 10;
        gradeSum += g;
        evaluatedCount++;
        if (g > 0) hasPositiveGrade = true;
      }
      if (code === 'IC' && endedCourses.includes(cKey)) icOnlyInCurrentOrFuture = false;
      if (endedCourses.includes(cKey) && code !== 'CC') dueUncompletedPast++;
    }

    const avgGrade = evaluatedCount > 0 ? Math.round((gradeSum / evaluatedCount) * 10) / 10 : 0.0;
    const alert = avgGrade >= 70.0 ? 'En tiempo' : avgGrade >= 60.0 ? 'Rezagado' : 'Crítico';

    let status = 'Ausente';
    if (countDB > 0 && countIC === 0 && countCC === 0) {
      status = 'Baja temporal o definitiva';
    } else if (countCC === 0 && countIC === 0 && countIV > 0 && !hasPositiveGrade) {
      status = 'Ausente';
    } else if (countCC === 0 && countIC > 0 && !hasPositiveGrade) {
      status = verified === 'NO' || icOnlyInCurrentOrFuture ? 'Inscrito pendiente' : 'Inactivo';
    } else if (
      (cutoffDate > PROGRAM_FINAL_CLOSE && countCC < COURSE_KEYS.length && (countCC > 0 || countIC > 0)) ||
      (countCC >= 1 && countIC === 0 && endedCourses.length > 0 && countCC < endedCourses.length)
    ) {
      status = 'Inconcluso';
    } else if (
      countCC >= dueCourses.length ||
      (endedCourses.length > 0 && countCC >= endedCourses.length && countIC === 0) ||
      ((countIC > 0 || countCC > 0) && (avgGrade >= 70.0 || (countCC > 0 && dueUncompletedPast === 0 && evaluatedCount === 0)))
    ) {
      status = 'Activo';
    } else if (countCC >= 1 || hasPositiveGrade) {
      status = 'En riesgo / Rezagado';
    } else if (countIC > 0) {
      status = 'Inactivo';
    }
    return { status_operativo: status, alert, evaluated_count: evaluatedCount, avg_grade: avgGrade };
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
          cEntry.modules = {};
          for (const [k, v] of Object.entries(row.modules || {})) {
            cEntry.modules[k] = normalizeGrade(v);
          }
        }
      }
      weekData.files_meta.push({ filename: f.filename, course, type, rows: cnt, uploaded_at: weekData.saved_at });
    }

    const statusCounts = {};
    STATUS_LIST.forEach((s) => (statusCounts[s.key] = 0));
    const courseCounts = {};
    COURSE_KEYS.forEach((ck) => (courseCounts[ck] = { CC: 0, IC: 0, IV: 0, DB: 0, assigned: 0, grade_sum: 0, grade_cnt: 0, avg_grade: null }));

    for (const st of Object.values(weekData.students)) {
      const m = classifyStudentWeekClient(st, cutoffDate);
      st.status_operativo = m.status_operativo;
      st.alert = m.alert;
      st.evaluated_count = m.evaluated_count;
      st.avg_grade = m.avg_grade;
      statusCounts[m.status_operativo] = (statusCounts[m.status_operativo] || 0) + 1;
      for (const ck of COURSE_KEYS) {
        const c = st.courses[ck];
        if (!c) continue;
        if (['CC', 'IC', 'IV', 'DB'].includes(c.code)) {
          courseCounts[ck][c.code]++;
          courseCounts[ck].assigned++;
        }
        if (typeof c.class_grade === 'number') {
          courseCounts[ck].grade_sum += c.class_grade;
          courseCounts[ck].grade_cnt++;
        }
      }
    }
    for (const ck of COURSE_KEYS) {
      const cc = courseCounts[ck];
      cc.avg_grade = cc.grade_cnt > 0 ? Math.round((cc.grade_sum / cc.grade_cnt) * 10) / 10 : null;
      delete cc.grade_sum;
    }
    weekData.status_counts = statusCounts;
    weekData.course_counts = courseCounts;
    weekData.summary = {
      total_assigned: Object.keys(weekData.students).length,
      activos: statusCounts['Activo'],
      en_riesgo: statusCounts['En riesgo / Rezagado'],
      inactivos: statusCounts['Inactivo'],
      inconclusos: statusCounts['Inconcluso'],
      ausentes: statusCounts['Ausente'],
      con_baja: statusCounts['Baja temporal o definitiva'],
      inscritos_pendientes: statusCounts['Inscrito pendiente'],
    };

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
      const { parsed, isJson } = await parseJsonSafe(res);
      if (!isJson || !parsed) {
        state.previewMode = true;
        await ND.getSecurityContext(false);
        statusData = await ND.checkAdminSession(scopeCheck, curUser.alias);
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

  async function loadHistory() {
    if (state.previewMode || ND.isPreviewMode()) {
      state.history = readPreviewHistory();
    } else {
      const res = await fetch(`${SEG_API}?action=get_data&_=${Date.now()}`, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const { parsed, isJson } = await parseJsonSafe(res);
      if (!isJson || !parsed) {
        state.previewMode = true;
        state.history = readPreviewHistory();
      } else if (!res.ok || !parsed.ok) {
        if (parsed.code === 'ADMIN_LOCKED' || parsed.code === 'FORBIDDEN') {
          await checkGate();
          return;
        }
        throw new Error(parsed.error || 'Error al cargar historial.');
      } else {
        state.history = parsed.history || { version: 1, roster: {}, weeks: {}, updated_at: '' };
      }
    }

    syncWeekSelectors();
    renderActiveView();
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
    const firstLine = (text.split(/\r?\n/).find((l) => l.trim().length > 0) || '');
    let commas = 0;
    let semis = 0;
    let inQ = false;
    for (let i = 0; i < firstLine.length; i++) {
      const ch = firstLine[i];
      if (ch === '"') inQ = !inQ;
      else if (!inQ) {
        if (ch === ',') commas++;
        else if (ch === ';') semis++;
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

    const findCol = (candidates) => {
      for (let i = 0; i < normHeaders.length; i++) {
        const h = normHeaders[i];
        for (const cand of candidates) {
          if (h === cand || h.includes(cand)) return i;
        }
      }
      return -1;
    };

    const emailIdx = findCol(['correo electronico', 'correo', 'email', 'e-mail', 'student email', 'learner email']);
    if (emailIdx === -1) {
      throw new Error(`No se encontró columna de correo electrónico en "${fileName}".`);
    }

    let detectedType = meta.type;
    const statusColIdx = findCol(['estado', 'estatus', 'status']);
    const classGradeIdx = findCol(['class grade %', 'class grade', 'calificacion final del curso', 'calificacion del curso']);
    const avgIdx = findCol(['evaluacion (average)', 'evaluacion', 'average', 'promedio']);

    if (!detectedType) {
      if (classGradeIdx !== -1 || avgIdx !== -1) detectedType = 'GRADEBOOK';
      else if (statusColIdx !== -1) detectedType = 'ESTATUS';
      else detectedType = 'ESTATUS';
    }

    const nameIdx = findCol(['aprendiz', 'nombre completo', 'alumno', 'student', 'learner', 'full name']);
    const firstNameIdx = findCol(['nombre', 'first name', 'firstname']);
    const lastNameIdx = findCol(['apellido', 'apellidos', 'last name', 'lastname', 'surname']);
    const idIdx = findCol(['id de academy', 'id academy', 'academy id', 'sis id', 'student id', 'id']);
    const verifiedIdx = findCol(['verificado', 'verified', 'cuenta verificada']);
    const invDateIdx = findCol(['fecha de invitacion', 'invitation date']);
    const enrDateIdx = findCol(['fecha de inscripcion', 'enrollment date']);
    const finalExamIdx = findCol(['examen final', 'final exam', 'final assessment', 'curso examen final']);

    const moduleCols = [];
    if (detectedType === 'GRADEBOOK') {
      const reserved = new Set([emailIdx, nameIdx, firstNameIdx, lastNameIdx, idIdx, verifiedIdx, classGradeIdx, avgIdx, finalExamIdx, statusColIdx, invDateIdx, enrDateIdx]);
      for (let i = 0; i < rawHeaders.length; i++) {
        if (reserved.has(i)) continue;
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
        parsedRows.push({
          email,
          name: fullName,
          first_name: firstName,
          last_name: lastName,
          academy_id: academyId,
          class_grade: classGradeIdx !== -1 ? normalizeGrade(cols[classGradeIdx]) : null,
          average: avgIdx !== -1 ? normalizeGrade(cols[avgIdx]) : null,
          final_exam: finalExamIdx !== -1 ? normalizeGrade(cols[finalExamIdx]) : null,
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

  function syncWeekSelectors() {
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
      if (!saved.includes(state.activeWeek)) {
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

  function getMasterSortedStudents(weekObj) {
    const roster = state.history.roster || {};
    const studentsMap = weekObj?.students || {};
    const emails = new Set([...Object.keys(roster), ...Object.keys(studentsMap)]);
    const list = [];
    for (const email of emails) {
      const r = roster[email] || {};
      const st = studentsMap[email] || null;
      list.push({
        email,
        name: st?.name || r.name || email,
        academy_id: st?.academy_id || r.academy_id || '',
        verified: st?.verified || r.verified || '',
        status_operativo: st?.status_operativo || 'Ausente',
        alert: st?.alert || 'Crítico',
        evaluated_count: st?.evaluated_count ?? 0,
        avg_grade: st?.avg_grade ?? 0,
        courses: st?.courses || {},
        completion_weeks: r.completion_weeks || {},
      });
    }
    list.sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
    return list;
  }

  function computeRecoveries() {
    const saved = getSavedWeekNumbers();
    const events = [];
    const byWeek = [];
    if (saved.length < 2) {
      return { events, byWeek };
    }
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
        if (prevStatus && prevStatus !== 'Activo') {
          nonActivePrevCount++;
          const currSt = currStudents[email];
          if (currSt && currSt.status_operativo === 'Activo') {
            weekRecCount++;
            events.push({
              email,
              name: currSt.name || prevSt.name || state.history.roster?.[email]?.name || email,
              weekNum: currWk,
              weekLabel: `Sem ${currWk}`,
              cutoffDate: currObj.cutoff_date || '',
              prevWeekLabel: `Sem ${prevWk}`,
              prevStatus,
              currStatus: 'Activo',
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
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
    const endIdx = Math.min(totalItems, safePage * pageSize);
    return `
      <div class="seg-pager">
        <div>Mostrando <strong class="tabular-nums">${startIdx}–${endIdx}</strong> de <strong class="tabular-nums">${totalItems}</strong> registros</div>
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
  // SVG Donut Chart Builder
  // =========================================================================
  function buildDonutSvg(counts, total) {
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

    let offset = 0;
    const arcs = [];
    for (const st of STATUS_LIST) {
      const val = Number(counts[st.key] || 0);
      if (val <= 0) continue;
      const frac = val / total;
      const len = frac * circ;
      const gap = STATUS_LIST.filter((x) => (counts[x.key] || 0) > 0).length > 1 ? 1.5 : 0;
      arcs.push(
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${st.color}" stroke-width="${strokeW}" ` +
          `stroke-dasharray="${Math.max(0.5, len - gap).toFixed(2)} ${circ.toFixed(2)}" ` +
          `stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})">` +
          `<title>${ND.esc(st.label)}: ${val} (${(frac * 100).toFixed(1)}%)</title></circle>`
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

    const sum = weekObj.summary || {};
    const counts = weekObj.status_counts || {};
    const total = Number(sum.total_assigned || Object.keys(weekObj.students || {}).length || 0);
    const cutoffDate = weekObj.cutoff_date || WEEKS_CALENDAR[0].end;
    const savedWeeks = getSavedWeekNumbers();

    const kpisHtml = `
      <div class="seg-kpis">
        <div class="seg-kpi">
          <div class="seg-kpi-lbl">Total Asignados</div>
          <div class="seg-kpi-val tabular-nums">${total}</div>
          <div class="seg-kpi-sub">Corte Sem ${state.activeWeek} (${ND.esc(cutoffDate)})</div>
        </div>
        <div class="seg-kpi kpi-green">
          <div class="seg-kpi-lbl">Activos</div>
          <div class="seg-kpi-val tabular-nums">${Number(sum.activos || 0)}</div>
          <div class="seg-kpi-sub">${total ? ((Number(sum.activos || 0) / total) * 100).toFixed(1) : '0.0'}% del padrón</div>
        </div>
        <div class="seg-kpi kpi-amber">
          <div class="seg-kpi-lbl">Inactivos</div>
          <div class="seg-kpi-val tabular-nums">${Number(sum.inactivos || 0)}</div>
          <div class="seg-kpi-sub">En riesgo: <strong class="tabular-nums">${Number(sum.en_riesgo || 0)}</strong></div>
        </div>
        <div class="seg-kpi" style="border-color:#DDD6FE;">
          <div class="seg-kpi-lbl">Inconclusos</div>
          <div class="seg-kpi-val tabular-nums" style="color:#6D28D9;">${Number(sum.inconclusos || 0)}</div>
          <div class="seg-kpi-sub">Avance parcial pendiente</div>
        </div>
        <div class="seg-kpi kpi-amber">
          <div class="seg-kpi-lbl">Ausentes</div>
          <div class="seg-kpi-val tabular-nums" style="color:#C2410C;">${Number(sum.ausentes || 0)}</div>
          <div class="seg-kpi-sub">Solo invitados sin acceso</div>
        </div>
        <div class="seg-kpi kpi-red">
          <div class="seg-kpi-lbl">Con Baja</div>
          <div class="seg-kpi-val tabular-nums">${Number(sum.con_baja || 0)}</div>
          <div class="seg-kpi-sub">Baja temporal/definitiva</div>
        </div>
        <div class="seg-kpi kpi-blue">
          <div class="seg-kpi-lbl">Inscritos pendientes</div>
          <div class="seg-kpi-val tabular-nums">${Number(sum.inscritos_pendientes || 0)}</div>
          <div class="seg-kpi-sub">Sin verificación/actividad</div>
        </div>
      </div>
    `;

    const legendHtml = STATUS_LIST.map((s) => {
      const cnt = Number(counts[s.key] || 0);
      const pct = total > 0 ? ((cnt / total) * 100).toFixed(1) : '0.0';
      return `
        <div class="seg-legend-row">
          <div class="seg-legend-left">
            <span class="seg-swatch" style="background:${s.color};"></span>
            <span>${ND.esc(s.label)}</span>
          </div>
          <div class="tabular-nums"><strong>${cnt}</strong> <span style="color:#64748B;">(${pct}%)</span></div>
        </div>
      `;
    }).join('');

    const cronoRows = COURSE_KEYS.map((ck) => {
      const c = COURSE_INFO[ck];
      const cc = weekObj.course_counts?.[ck] || {};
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
      return `
        <tr>
          <td><strong>${ND.esc(c.short)}</strong> · ${ND.esc(c.name)}</td>
          <td class="tabular-nums">${ND.esc(c.weeksLabel)}</td>
          <td><span class="st-cell ${badgeCls}">${dynamicState}</span></td>
          <td class="tabular-nums">${Number(cc.CC || 0)}</td>
          <td class="tabular-nums">${Number(cc.IC || 0)}</td>
          <td class="tabular-nums">${cc.avg_grade !== null && cc.avg_grade !== undefined ? `${Number(cc.avg_grade).toFixed(1)}%` : '—'}</td>
        </tr>
      `;
    }).join('');

    const histRows = savedWeeks
      .map((wNum) => {
        const w = state.history.weeks[String(wNum)];
        const s = w.summary || {};
        const tot = Number(s.total_assigned || Object.keys(w.students || {}).length || 0);
        const filesCount = Array.isArray(w.files_meta) ? w.files_meta.length : 0;
        const isCur = wNum === state.activeWeek;
        return `
          <tr ${isCur ? 'style="background:#F0FDF4;"' : ''}>
            <td><strong>Sem ${wNum}</strong> ${isCur ? '(Corte actual)' : ''}</td>
            <td class="tabular-nums">${ND.esc(w.cutoff_date || '')}</td>
            <td class="tabular-nums"><strong>${tot}</strong></td>
            <td class="tabular-nums" style="color:#166534;font-weight:700;">${Number(s.activos || 0)}</td>
            <td class="tabular-nums">${Number(s.en_riesgo || 0)}</td>
            <td class="tabular-nums">${Number(s.inactivos || 0)}</td>
            <td class="tabular-nums">${Number(s.inscritos_pendientes || 0)}</td>
            <td class="tabular-nums">${Number(s.ausentes || 0)}</td>
            <td class="tabular-nums">${Number(s.inconclusos || 0)}</td>
            <td class="tabular-nums">${Number(s.con_baja || 0)}</td>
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
            <h2 class="seg-panel-title">Distribución actual · Semana ${state.activeWeek}</h2>
            <span style="font-size:0.78rem;color:#64748B;">7 Estatus Operativos</span>
          </div>
          <div class="seg-donut-wrap">
            ${buildDonutSvg(counts, total)}
            <div class="seg-donut-legend">${legendHtml}</div>
          </div>
        </section>

        <section class="seg-panel">
          <div class="seg-panel-head">
            <h2 class="seg-panel-title">Cronograma Oficial 2026 (24 Ago – 23 Dic)</h2>
            <span style="font-size:0.78rem;color:#64748B;">Evaluado al corte ${ND.esc(cutoffDate)}</span>
          </div>
          <div class="seg-table-scroll" style="max-height:300px;">
            <table class="seg-table">
              <thead>
                <tr>
                  <th>Curso</th>
                  <th>Periodo oficial</th>
                  <th>Estado dinámico</th>
                  <th>CC</th>
                  <th>IC</th>
                  <th>Prom. %</th>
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
          <span style="font-size:0.78rem;color:#64748B;">Cierre final del programa: 23 Dic 2026</span>
        </div>
        <div class="seg-table-scroll">
          <table class="seg-table">
            <thead>
              <tr>
                <th>Semana</th>
                <th>Fecha corte</th>
                <th>Asignados</th>
                <th>Activos</th>
                <th>En riesgo</th>
                <th>Inactivos</th>
                <th>Insc. pend.</th>
                <th>Ausentes</th>
                <th>Inconclusos</th>
                <th>Bajas</th>
                <th>Archivos</th>
              </tr>
            </thead>
            <tbody>${histRows}</tbody>
          </table>
        </div>
      </section>
    `;
  }

  // =========================================================================
  // VISTA 2: Seguimiento de Alumnos (Concentrado Maestro)
  // =========================================================================
  function getFilteredMaestroRows(weekObj) {
    const all = getMasterSortedStudents(weekObj);
    const f = state.maestro;
    const q = f.q.trim().toLowerCase();
    return all.filter((st) => {
      if (q && !st.name.toLowerCase().includes(q) && !st.email.toLowerCase().includes(q) && !st.academy_id.toLowerCase().includes(q)) {
        return false;
      }
      if (f.status !== 'all' && st.status_operativo !== f.status) return false;
      if (f.alert !== 'all' && st.alert !== f.alert) return false;
      if (f.verified !== 'all') {
        const v = st.verified || '-';
        if (f.verified === 'SI' && v !== 'SI') return false;
        if (f.verified === 'NO' && v !== 'NO') return false;
      }
      return true;
    });
  }

  function renderVistaMaestro(container) {
    const weekObj = getActiveWeekObj();
    if (!weekObj) {
      container.innerHTML = renderEmptyState();
      return;
    }

    const filtered = getFilteredMaestroRows(weekObj);
    const pageSize = state.maestro.pageSize;
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    state.maestro.page = Math.min(Math.max(1, state.maestro.page), totalPages);
    const start = (state.maestro.page - 1) * pageSize;
    const slice = filtered.slice(start, start + pageSize);
    const savedWeeks = getSavedWeekNumbers();

    const statusOpts = [`<option value="all">Todos los estatus</option>`]
      .concat(STATUS_LIST.map((s) => `<option value="${ND.esc(s.key)}" ${state.maestro.status === s.key ? 'selected' : ''}>${ND.esc(s.label)}</option>`))
      .join('');

    const rowsHtml = slice
      .map((st) => {
        const stMeta = getStatusMeta(st.status_operativo);
        const alCls = getAlertClass(st.alert);

        const courseGradeCells = COURSE_KEYS.map((ck) => {
          const c = st.courses?.[ck];
          const g = c ? (c.class_grade ?? c.average ?? c.final_exam ?? null) : null;
          const code = c?.code || '-';
          const gText = g !== null && g !== undefined ? `${Number(g).toFixed(1)}%` : code !== '-' ? code : '—';
          const cls = g !== null && g !== undefined ? getTrafficClass(g) : code === 'CC' ? 'mx-CC' : '';
          return `<td class="tabular-nums ${cls}" style="text-align:center;">${ND.esc(gText)}</td>`;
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
          const stOp = wkSt.status_operativo || 'Ausente';
          const meta = getStatusMeta(stOp);
          const abbr =
            stOp === 'Activo' ? 'A' : stOp === 'En riesgo / Rezagado' ? 'R' : stOp === 'Inactivo' ? 'I' : stOp === 'Inscrito pendiente' ? 'P' : stOp === 'Ausente' ? 'Au' : stOp === 'Inconcluso' ? 'In' : 'B';
          return `<span class="seg-wk-chip" style="background:${meta.color};color:#FFFFFF;" title="Sem ${w.week}: ${ND.esc(stOp)} (${Number(wkSt.avg_grade || 0).toFixed(1)}%)">${abbr}</span>`;
        }).join('');

        const compCells = COURSE_KEYS.map((ck) => {
          const wk = st.completion_weeks?.[ck] || '—';
          return `<td class="tabular-nums" style="text-align:center;${wk !== '—' ? 'color:#166534;font-weight:700;' : 'color:#94A3B8;'}">${ND.esc(wk)}</td>`;
        }).join('');

        return `
          <tr>
            <td class="seg-sticky-col-1" title="${ND.esc(st.name)}"><strong>${ND.esc(st.name)}</strong></td>
            <td class="seg-sticky-col-2" title="${ND.esc(st.email)}">${ND.esc(st.email)}</td>
            <td class="tabular-nums">${ND.esc(st.academy_id || '—')}</td>
            <td style="text-align:center;">${ND.esc(st.verified || '—')}</td>
            <td><span class="st-cell ${stMeta.cls}">${ND.esc(st.status_operativo)}</span></td>
            <td><span class="st-cell ${alCls}">${ND.esc(st.alert)}</span></td>
            <td class="tabular-nums" style="text-align:center;">${st.evaluated_count}</td>
            <td class="tabular-nums ${getTrafficClass(st.avg_grade)}" style="text-align:center;">${Number(st.avg_grade || 0).toFixed(1)}%</td>
            ${courseGradeCells}
            <td><div class="seg-week-strip">${weekChips}</div></td>
            ${compCells}
          </tr>
        `;
      })
      .join('');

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

      <div class="seg-legend-bar">
        <span><strong>Chips Sem 1–Sem 18:</strong></span>
        <span><strong>A</strong> Activo</span>
        <span><strong>R</strong> En riesgo</span>
        <span><strong>I</strong> Inactivo</span>
        <span><strong>P</strong> Insc. pend.</span>
        <span><strong>Au</strong> Ausente</span>
        <span><strong>In</strong> Inconcluso</span>
        <span><strong>B</strong> Baja</span>
      </div>

      <div class="seg-table-scroll">
        <table class="seg-table">
          <thead>
            <tr>
              <th class="seg-sticky-col-1">Nombre Completo</th>
              <th class="seg-sticky-col-2">Correo Electrónico</th>
              <th>ID Academy</th>
              <th>Verif.</th>
              <th>Estatus Operativo</th>
              <th>Alerta Automática</th>
              <th>Eval.</th>
              <th>Prom. Gral %</th>
              <th>C1</th>
              <th>C2</th>
              <th>C3</th>
              <th>C4</th>
              <th>C5</th>
              <th>C6</th>
              <th>CS7</th>
              <th>Evolución Sem 1 – Sem 18</th>
              <th>Term. C1</th>
              <th>Term. C2</th>
              <th>Term. C3</th>
              <th>Term. C4</th>
              <th>Term. C5</th>
              <th>Term. C6</th>
              <th>Term. CS7</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="23" style="text-align:center;padding:28px;color:#64748B;">No hay alumnos que coincidan con los filtros seleccionados.</td></tr>'}
          </tbody>
        </table>
      </div>
      ${renderPaginationHtml(filtered.length, state.maestro.page, pageSize, 'maestro')}
    `;

    $('ms-q').addEventListener('input', (e) => {
      state.maestro.q = e.target.value;
      state.maestro.page = 1;
      renderVistaMaestro(container);
      const inputEl = $('ms-q');
      if (inputEl) {
        inputEl.focus();
        inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
      }
    });
    $('ms-status').addEventListener('change', (e) => {
      state.maestro.status = e.target.value;
      state.maestro.page = 1;
      renderVistaMaestro(container);
    });
    $('ms-alert').addEventListener('change', (e) => {
      state.maestro.alert = e.target.value;
      state.maestro.page = 1;
      renderVistaMaestro(container);
    });
    $('ms-verified').addEventListener('change', (e) => {
      state.maestro.verified = e.target.value;
      state.maestro.page = 1;
      renderVistaMaestro(container);
    });
    bindPagination(container, 'maestro', () => renderVistaMaestro(container));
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

  function getFilteredMatrizStudents() {
    const weekObj = getActiveWeekObj();
    const all = getMasterSortedStudents(weekObj);
    const q = state.matriz.q.trim().toLowerCase();
    const codeFilter = state.matriz.code;
    const saved = getSavedWeekNumbers();
    const lastWk = saved[saved.length - 1];

    return all.filter((st) => {
      if (q && !st.name.toLowerCase().includes(q) && !st.email.toLowerCase().includes(q)) return false;
      if (codeFilter !== 'all' && lastWk) {
        const wkSt = state.history.weeks[String(lastWk)]?.students?.[st.email];
        const hasCode = COURSE_KEYS.some((ck) => (wkSt?.courses?.[ck]?.code || '-') === codeFilter);
        if (!hasCode) return false;
      }
      return true;
    });
  }

  function renderVistaMatriz(container) {
    const saved = getSavedWeekNumbers();
    if (saved.length === 0) {
      container.innerHTML = renderEmptyState();
      return;
    }

    const visibleWeeks = getMatrizVisibleWeeks();
    const filtered = getFilteredMatrizStudents();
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
      .map(() => COURSE_KEYS.map((ck) => `<th style="border-left:${ck === 'C1' ? '2px solid #334155' : 'none'};">${COURSE_INFO[ck].short}</th>`).join(''))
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
            <tr>
              <th rowspan="2" class="seg-sticky-col-1">Nombre Completo</th>
              <th rowspan="2" class="seg-sticky-col-2">Correo Electrónico</th>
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

    $('mx-q').addEventListener('input', (e) => {
      state.matriz.q = e.target.value;
      state.matriz.page = 1;
      renderVistaMatriz(container);
      const inputEl = $('mx-q');
      if (inputEl) {
        inputEl.focus();
        inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
      }
    });
    $('mx-code').addEventListener('change', (e) => {
      state.matriz.code = e.target.value;
      state.matriz.page = 1;
      renderVistaMatriz(container);
    });
    $('mx-slice').addEventListener('change', (e) => {
      state.matriz.weekSlice = e.target.value;
      renderVistaMatriz(container);
    });
    bindPagination(container, 'matriz', () => renderVistaMatriz(container));
  }

  // =========================================================================
  // VISTA 4: Gradebooks por Curso (C1 a C7)
  // =========================================================================
  function getFilteredGradebookStudents(weekObj) {
    const course = state.gradebooks.course;
    const all = getMasterSortedStudents(weekObj);
    const q = state.gradebooks.q.trim().toLowerCase();
    const traffic = state.gradebooks.traffic;

    return all.filter((st) => {
      if (q && !st.name.toLowerCase().includes(q) && !st.email.toLowerCase().includes(q)) return false;
      const c = st.courses?.[course];
      const g = c ? (c.class_grade ?? c.average ?? c.final_exam ?? null) : null;
      if (traffic === 'green' && !(g !== null && g >= 70)) return false;
      if (traffic === 'amber' && !(g !== null && g > 0 && g < 70)) return false;
      if (traffic === 'red' && !(g !== null && g === 0)) return false;
      if (traffic === 'none' && g !== null) return false;
      return true;
    });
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
    const savedWeeks = getSavedWeekNumbers();

    const filtered = getFilteredGradebookStudents(weekObj);
    const pageSize = state.gradebooks.pageSize;
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    state.gradebooks.page = Math.min(Math.max(1, state.gradebooks.page), totalPages);
    const start = (state.gradebooks.page - 1) * pageSize;
    const slice = filtered.slice(start, start + pageSize);

    const courseBtns = COURSE_KEYS.map(
      (ck) =>
        `<button type="button" class="seg-course-btn ${course === ck ? 'active' : ''}" data-gb-course="${ck}">${COURSE_INFO[ck].short} · ${ND.esc(COURSE_INFO[ck].name)}</button>`
    ).join('');

    const modThs = moduleHeaders.map((mh) => `<th title="${ND.esc(mh)}">${ND.esc(mh.length > 26 ? `${mh.slice(0, 24)}…` : mh)}</th>`).join('');
    const weekThs = WEEKS_CALENDAR.map((w) => {
      const has = savedWeeks.includes(w.week);
      return `<th style="text-align:center;${has ? '' : 'opacity:0.55;'}">${w.label}</th>`;
    }).join('');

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
        const cg = c.class_grade ?? avg ?? fe ?? null;

        const wkTds = WEEKS_CALENDAR.map((w) => {
          const wkSt = state.history.weeks?.[String(w.week)]?.students?.[st.email];
          const wkC = wkSt?.courses?.[course];
          const val = wkC ? (wkC.class_grade ?? wkC.average ?? wkC.final_exam ?? null) : null;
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

      <div class="seg-table-scroll">
        <table class="seg-table">
          <thead>
            <tr>
              <th class="seg-sticky-col-1">Nombre Completo</th>
              <th class="seg-sticky-col-2">Correo Electrónico</th>
              <th>Estatus</th>
              ${modThs}
              <th>Examen Final</th>
              <th>Average</th>
              <th>Class Grade % (Sem ${state.activeWeek})</th>
              ${weekThs}
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="26" style="text-align:center;padding:28px;color:#64748B;">Sin registros para este filtro en ' + ND.esc(cMeta.short) + '.</td></tr>'}
          </tbody>
        </table>
      </div>
      ${renderPaginationHtml(filtered.length, state.gradebooks.page, pageSize, 'gradebooks')}
    `;

    container.querySelectorAll('[data-gb-course]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.gradebooks.course = btn.getAttribute('data-gb-course');
        state.gradebooks.page = 1;
        renderVistaGradebooks(container);
      });
    });
    $('gb-q').addEventListener('input', (e) => {
      state.gradebooks.q = e.target.value;
      state.gradebooks.page = 1;
      renderVistaGradebooks(container);
      const inputEl = $('gb-q');
      if (inputEl) {
        inputEl.focus();
        inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
      }
    });
    $('gb-traffic').addEventListener('change', (e) => {
      state.gradebooks.traffic = e.target.value;
      state.gradebooks.page = 1;
      renderVistaGradebooks(container);
    });
    bindPagination(container, 'gradebooks', () => renderVistaGradebooks(container));
  }

  // =========================================================================
  // VISTA 5: Alumnos Recuperados
  // =========================================================================
  function getFilteredRecoveries(events) {
    const q = state.recuperados.q.trim().toLowerCase();
    const wk = state.recuperados.week;
    return events.filter((ev) => {
      if (q && !ev.name.toLowerCase().includes(q) && !ev.email.toLowerCase().includes(q)) return false;
      if (wk !== 'all' && String(ev.weekNum) !== wk) return false;
      return true;
    });
  }

  function renderVistaRecuperados(container) {
    const saved = getSavedWeekNumbers();
    if (saved.length === 0) {
      container.innerHTML = renderEmptyState();
      return;
    }

    const { events, byWeek } = computeRecoveries();
    const filtered = getFilteredRecoveries(events);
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
        return `
          <tr>
            <td class="seg-sticky-col-1"><strong>${ND.esc(ev.name)}</strong></td>
            <td class="seg-sticky-col-2">${ND.esc(ev.email)}</td>
            <td><strong>${ND.esc(ev.weekLabel)}</strong> <span style="color:#64748B;">(desde ${ND.esc(ev.prevWeekLabel)})</span></td>
            <td class="tabular-nums">${ND.esc(ev.cutoffDate)}</td>
            <td><span class="st-cell ${prevMeta.cls}">${ND.esc(ev.prevStatus)}</span></td>
            <td><span class="st-cell st-activo">${ND.esc(ev.currStatus)}</span></td>
          </tr>
        `;
      })
      .join('');

    const wkOptions = [`<option value="all">Todas las semanas</option>`]
      .concat(byWeek.map((w) => `<option value="${w.weekNum}" ${state.recuperados.week === String(w.weekNum) ? 'selected' : ''}>${w.weekLabel} (${w.recoveredCount})</option>`))
      .join('');

    container.innerHTML = `
      <div class="seg-kpis" style="grid-template-columns:repeat(3,minmax(160px,1fr));">
        <div class="seg-kpi kpi-green">
          <div class="seg-kpi-lbl">Total Recuperaciones Detectadas</div>
          <div class="seg-kpi-val tabular-nums">${events.length}</div>
          <div class="seg-kpi-sub">Transiciones de no-Activo a Activo</div>
        </div>
        <div class="seg-kpi">
          <div class="seg-kpi-lbl">Semanas Evaluadas</div>
          <div class="seg-kpi-val tabular-nums">${saved.length}</div>
          <div class="seg-kpi-sub">${saved.length < 2 ? 'Requiere al menos 2 semanas guardadas' : `Comparando ${byWeek.length} transición(es)`}</div>
        </div>
        <div class="seg-kpi kpi-blue">
          <div class="seg-kpi-lbl">Alumnos Únicos Recuperados</div>
          <div class="seg-kpi-val tabular-nums">${new Set(events.map((e) => e.email)).size}</div>
          <div class="seg-kpi-sub">Reincorporados exitosamente</div>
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
            <input type="search" id="rc-q" class="seg-input seg-input-search" placeholder="Buscar alumno o correo..." value="${ND.esc(state.recuperados.q)}" />
            <select id="rc-week" class="seg-select">${wkOptions}</select>
          </div>
        </div>
        <div class="seg-table-scroll">
          <table class="seg-table">
            <thead>
              <tr>
                <th class="seg-sticky-col-1">Nombre Completo</th>
                <th class="seg-sticky-col-2">Correo Electrónico</th>
                <th>Semana de Recuperación</th>
                <th>Fecha de Recuperación</th>
                <th>Estatus Anterior</th>
                <th>Estatus Actual</th>
              </tr>
            </thead>
            <tbody>
              ${detailRows || '<tr><td colspan="6" style="text-align:center;padding:24px;color:#64748B;">Sin eventos de recuperación registrados para este filtro.</td></tr>'}
            </tbody>
          </table>
        </div>
        ${renderPaginationHtml(filtered.length, state.recuperados.page, pageSize, 'recuperados')}
      </section>
    `;

    $('rc-q').addEventListener('input', (e) => {
      state.recuperados.q = e.target.value;
      state.recuperados.page = 1;
      renderVistaRecuperados(container);
      const inputEl = $('rc-q');
      if (inputEl) {
        inputEl.focus();
        inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
      }
    });
    $('rc-week').addEventListener('change', (e) => {
      state.recuperados.week = e.target.value;
      state.recuperados.page = 1;
      renderVistaRecuperados(container);
    });
    bindPagination(container, 'recuperados', () => renderVistaRecuperados(container));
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

  function renderActiveView() {
    const body = $('seg-view-body');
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
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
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

  function exportCurrentTabCsv() {
    const weekObj = getActiveWeekObj();
    const wkTag = `Sem${state.activeWeek || 0}`;

    if (state.activeTab === 'ejecutivo') {
      const headers = ['Semana', 'Fecha Corte', 'Total Asignados', 'Activos', 'En Riesgo', 'Inactivos', 'Inscritos Pendientes', 'Ausentes', 'Inconclusos', 'Con Baja'];
      const rows = getSavedWeekNumbers().map((wNum) => {
        const w = state.history.weeks[String(wNum)];
        const s = w.summary || {};
        return [
          `Sem ${wNum}`,
          w.cutoff_date || '',
          s.total_assigned || 0,
          s.activos || 0,
          s.en_riesgo || 0,
          s.inactivos || 0,
          s.inscritos_pendientes || 0,
          s.ausentes || 0,
          s.inconclusos || 0,
          s.con_baja || 0,
        ];
      });
      downloadCsv(`Seguimiento_Resumen_Ejecutivo_${wkTag}.csv`, headers, rows);
      return;
    }

    if (state.activeTab === 'maestro' && weekObj) {
      const filtered = getFilteredMaestroRows(weekObj);
      const headers = [
        'Nombre Completo',
        'Correo Electronico',
        'ID Academy',
        'Verificado',
        'Estatus Operativo',
        'Alerta Automatica',
        'Cursos Evaluados',
        'Promedio General %',
        'C1 %',
        'C2 %',
        'C3 %',
        'C4 %',
        'C5 %',
        'C6 %',
        'CS7 %',
        ...WEEKS_CALENDAR.map((w) => w.label),
        'Term C1',
        'Term C2',
        'Term C3',
        'Term C4',
        'Term C5',
        'Term C6',
        'Term CS7',
      ];
      const rows = filtered.map((st) => [
        st.name,
        st.email,
        st.academy_id,
        st.verified,
        st.status_operativo,
        st.alert,
        st.evaluated_count,
        Number(st.avg_grade || 0).toFixed(1),
        ...COURSE_KEYS.map((ck) => {
          const c = st.courses?.[ck];
          const g = c ? (c.class_grade ?? c.average ?? c.final_exam ?? null) : null;
          return g !== null && g !== undefined ? Number(g).toFixed(1) : c?.code || '';
        }),
        ...WEEKS_CALENDAR.map((w) => state.history.weeks?.[String(w.week)]?.students?.[st.email]?.status_operativo || ''),
        ...COURSE_KEYS.map((ck) => st.completion_weeks?.[ck] || ''),
      ]);
      downloadCsv(`Concentrado_Maestro_${wkTag}.csv`, headers, rows);
      return;
    }

    if (state.activeTab === 'matriz') {
      const visibleWeeks = getMatrizVisibleWeeks();
      const filtered = getFilteredMatrizStudents();
      const headers = ['Nombre Completo', 'Correo Electronico'];
      for (const wNum of visibleWeeks) {
        for (const ck of COURSE_KEYS) headers.push(`Sem${wNum}_${COURSE_INFO[ck].short}`);
      }
      const rows = filtered.map((st) => {
        const r = [st.name, st.email];
        for (const wNum of visibleWeeks) {
          const wkSt = state.history.weeks?.[String(wNum)]?.students?.[st.email];
          for (const ck of COURSE_KEYS) r.push(wkSt?.courses?.[ck]?.code || '-');
        }
        return r;
      });
      downloadCsv(`Historico_Estatus_Matriz_${wkTag}.csv`, headers, rows);
      return;
    }

    if (state.activeTab === 'gradebooks' && weekObj) {
      const course = state.gradebooks.course;
      const modHeaders = Array.isArray(weekObj.course_module_headers?.[course]) ? weekObj.course_module_headers[course] : [];
      const filtered = getFilteredGradebookStudents(weekObj);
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
      const rows = filtered.map((st) => {
        const c = st.courses?.[course] || {};
        return [
          st.name,
          st.email,
          c.code || '-',
          ...modHeaders.map((mh) => (c.modules?.[mh] !== null && c.modules?.[mh] !== undefined ? Number(c.modules[mh]).toFixed(1) : '')),
          c.final_exam !== null && c.final_exam !== undefined ? Number(c.final_exam).toFixed(1) : '',
          c.average !== null && c.average !== undefined ? Number(c.average).toFixed(1) : '',
          (c.class_grade ?? c.average ?? c.final_exam) !== null && (c.class_grade ?? c.average ?? c.final_exam) !== undefined
            ? Number(c.class_grade ?? c.average ?? c.final_exam).toFixed(1)
            : '',
          ...WEEKS_CALENDAR.map((w) => {
            const wkC = state.history.weeks?.[String(w.week)]?.students?.[st.email]?.courses?.[course];
            const val = wkC ? (wkC.class_grade ?? wkC.average ?? wkC.final_exam ?? null) : null;
            return val !== null && val !== undefined ? Number(val).toFixed(1) : '';
          }),
        ];
      });
      downloadCsv(`Gradebook_${COURSE_INFO[course].fileTag}_${wkTag}.csv`, headers, rows);
      return;
    }

    if (state.activeTab === 'recuperados') {
      const { events } = computeRecoveries();
      const filtered = getFilteredRecoveries(events);
      const headers = ['Nombre Completo', 'Correo Electronico', 'Semana de Recuperacion', 'Fecha de Recuperacion', 'Estatus Anterior', 'Estatus Actual'];
      const rows = filtered.map((ev) => [ev.name, ev.email, ev.weekLabel, ev.cutoffDate, ev.prevStatus, ev.currStatus]);
      downloadCsv(`Alumnos_Recuperados_${wkTag}.csv`, headers, rows);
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
      try {
        await segPostEncrypted({ action: 'admin_lock' });
      } catch {}
      await checkGate({ allowLockedUnlock: true });
    });

    document.querySelectorAll('.seg-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.activeTab = tab.getAttribute('data-seg-tab') || 'ejecutivo';
        renderActiveView();
      });
    });

    $('sel-active-week').addEventListener('change', (e) => {
      state.activeWeek = Number(e.target.value || 0);
      renderActiveView();
    });

    $('btn-toggle-upload').addEventListener('click', () => {
      const box = $('seg-uploader');
      box.hidden = !box.hidden;
    });
    $('btn-close-upload').addEventListener('click', () => {
      $('seg-uploader').hidden = true;
    });
    $('btn-export-csv').addEventListener('click', exportCurrentTabCsv);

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
