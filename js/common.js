(function (global) {
  'use strict';

  const USER_KEY = 'nd_cyber_user_v1';
  const SCORES_KEY = 'nd_cyber_scores_v1';
  const SFX_KEY = 'nd_cyber_sfx_v1';
  const THEME_KEY = 'nd_cyber_theme_v1';
  const API_URL = '/save_score.php';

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

  function getUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.alias && parsed.email) return parsed;
      return null;
    } catch {
      return null;
    }
  }

  function setUser(user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function logout() {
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

  async function apiPost(params) {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Error de comunicación con el servidor.');
    }
    return data;
  }

  async function register(alias, email) {
    const data = await apiPost({ action: 'register', alias, email });
    setUser(data.user);
    return data;
  }

  async function login(alias, email) {
    const data = await apiPost({ action: 'login', alias, email });
    setUser(data.user);
    return data;
  }

  function heartbeat(activity, title, step) {
    const user = getUser();
    if (!user || !activity) return Promise.resolve(null);
    return fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'heartbeat',
        alias: user.alias,
        activity,
        title: title || activity,
        step: step || '',
      }),
    })
      .then((r) => r.json())
      .catch(() => null);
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
    const res = await fetch(`${API_URL}?action=list&_=${Date.now()}`, { cache: 'no-store' });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'No se pudo consultar el tablero.');
    }
    return data;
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

  // DualTimer: countdown display + exact elapsed duration_sec
  class DualTimer {
    constructor(totalSec, options) {
      this.totalSec = Math.max(30, Number(totalSec) || 180);
      this.remaining = this.totalSec;
      this.elapsed = 0;
      this.options = options || {};
      this.intervalId = null;
      this.running = false;
      this.startedAt = 0;
    }

    start() {
      if (this.running) return;
      this.running = true;
      this.startedAt = Date.now();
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
      if (this.running) {
        this.elapsed = Math.max(this.elapsed, Math.floor((Date.now() - this.startedAt) / 1000));
      }
      this.running = false;
      if (this.intervalId) {
        clearInterval(this.intervalId);
        this.intervalId = null;
      }
    }

    getElapsedSec() {
      if (this.running && this.startedAt) {
        return Math.max(1, Math.floor((Date.now() - this.startedAt) / 1000));
      }
      return Math.max(1, this.elapsed);
    }

    render() {
      const el = this.options.textEl;
      const box = this.options.boxEl;
      if (el) el.textContent = formatDuration(this.remaining);
      if (box) {
        box.classList.remove('timer-warn', 'timer-danger');
        if (this.remaining <= 20) {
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
        mount.innerHTML = `<div class="card engine-card"><div class="alert alert-error">Actividad no encontrada: ${esc(activityId)}</div><a href="/index.html" class="btn btn-primary">Volver al catálogo</a></div>`;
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

  global.ND = {
    STORAGE_KEY: USER_KEY,
    THEME_KEY,
    esc,
    formatDuration,
    getUser,
    setUser,
    requireUser,
    logout,
    register,
    login,
    heartbeat,
    getLocalScores,
    setLocalScore,
    saveScore,
    resetSubmitLock,
    fetchBoard,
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
