(function (global) {
  'use strict';

  function shuffle(arr, prevOrderIds, getId) {
    if (global.ND && typeof global.ND.shuffleFisherYates === 'function') {
      return global.ND.shuffleFisherYates(arr, prevOrderIds || null, getId || null);
    }
    const copy = (arr || []).slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function loadPrevOrder(actId) {
    try {
      const raw = global.sessionStorage ? sessionStorage.getItem(`nd_prev_order_${actId}`) : null;
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function savePrevOrder(actId, map) {
    try {
      if (global.sessionStorage) {
        sessionStorage.setItem(`nd_prev_order_${actId}`, JSON.stringify(map || {}));
      }
    } catch {}
  }

  function stripNumericStagePrefix(title) {
    return String(title || '').replace(/^(Etapa|Caso|Crisis|Ronda|Inspecci[oó]n)\s+\d+\s*[·:\-]\s*/i, '').trim();
  }

  function normalizeMcq(raw, qId, prevOptIds) {
    const rawOpts = Array.isArray(raw.options) ? raw.options : [];
    const ansIdx = Number(raw.answer ?? 0);
    const tagged = rawOpts.map((optText, oIdx) => ({
      id: `${qId}_opt_${oIdx}`,
      text: String(optText),
      isCorrect: oIdx === ansIdx,
    }));
    const correctObj = tagged.find((o) => o.isCorrect) || null;
    const shuffledOpts = shuffle(tagged, prevOptIds || null, (o) => o.id);
    return Object.assign({}, raw, {
      qid: qId,
      options: shuffledOpts,
      correctOptionId: correctObj ? correctObj.id : null,
      correctText: correctObj ? correctObj.text : null,
    });
  }

  function gradeMcqOption(item, chosenId) {
    const chosenOpt = (item.options || []).find((o) => o.id === chosenId) || null;
    const isOk = Boolean(
      chosenOpt &&
      item.correctOptionId &&
      chosenOpt.id === item.correctOptionId &&
      chosenOpt.isCorrect === true &&
      chosenOpt.text === item.correctText
    );
    return { isOk, chosenOpt };
  }

  // Official CVSS v3.1 Base Score formula
  function calcCvss31Base(v) {
    const AV = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 }[v.AV] ?? 0.85;
    const AC = { L: 0.77, H: 0.44 }[v.AC] ?? 0.77;
    const PR_U = { N: 0.85, L: 0.62, H: 0.27 };
    const PR_C = { N: 0.85, L: 0.68, H: 0.5 };
    const PR = (v.S === 'C' ? PR_C : PR_U)[v.PR] ?? 0.85;
    const UI = { N: 0.85, R: 0.62 }[v.UI] ?? 0.85;
    const C = { H: 0.56, L: 0.22, N: 0 }[v.C] ?? 0;
    const I = { H: 0.56, L: 0.22, N: 0 }[v.I] ?? 0;
    const A = { H: 0.56, L: 0.22, N: 0 }[v.A] ?? 0;

    const iss = 1 - (1 - C) * (1 - I) * (1 - A);
    let impact = 0;
    if (v.S === 'U') {
      impact = 6.42 * iss;
    } else {
      impact = 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15);
    }
    const exploitability = 8.22 * AV * AC * PR * UI;
    let base = 0;
    if (impact > 0) {
      if (v.S === 'U') {
        base = Math.min(impact + exploitability, 10);
      } else {
        base = Math.min(1.08 * (impact + exploitability), 10);
      }
      base = Math.ceil(base * 10) / 10;
    }
    let severity = 'None';
    if (base >= 9.0) severity = 'Crítica';
    else if (base >= 7.0) severity = 'Alta';
    else if (base >= 4.0) severity = 'Media';
    else if (base >= 0.1) severity = 'Baja';
    return { score: base.toFixed(1), severity };
  }

  function mount(spec, user) {
    const root = document.getElementById('engine-root');
    if (!root) return;

    const esc = global.ND.esc;
    const state = {
      errors: 0,
      streak: 0,
      maxStreak: 0,
      attempts: 1,
      progressDone: 0,
      progressTotal: 1,
      finished: false,
      hasInteracted: false,
      timer: null,
      hbInterval: null,
      sessionToken: `${spec.id}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    };

    const prevOrder = loadPrevOrder(spec.id);
    const nextOrder = {
      options: {},
      zones: {},
      order: {},
    };
    function persistOrder() {
      savePrevOrder(spec.id, nextOrder);
    }

    root.innerHTML = `
      <div class="runner-topbar">
        <div>
          <div style="font-size:0.82rem;color:#E8D595;font-weight:700;">${esc(spec.moduleLabel)} · ${esc(spec.tag)}</div>
          <h1 style="margin:2px 0 0;font-size:clamp(1.25rem,2.4vw,1.7rem);color:#FFFFFF;">${esc(spec.title)}</h1>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <div id="theme-switcher-runner"></div>
          <button type="button" id="btn-sfx-toggle" class="btn btn-ghost btn-sm"></button>
          <a href="/tablero.html" class="btn btn-ghost btn-sm">Tablero</a>
          <a href="/actividades.html" class="btn btn-gold btn-sm">← Actividades</a>
        </div>
      </div>

      <div class="hud-grid">
        <div class="hud-box timer-paused" id="hud-timer-box">
          <div class="hud-label" id="hud-timer-label">Tiempo · ⏸️ Inicia al interactuar</div>
          <div class="hud-value tabular-nums" id="hud-timer-val">00:00</div>
        </div>
        <div class="hud-box">
          <div class="hud-label" id="hud-prog-label">Progreso</div>
          <div class="hud-value tabular-nums" id="hud-prog-val">0 / 0</div>
        </div>
        <div class="hud-box">
          <div class="hud-label">Errores</div>
          <div class="hud-value tabular-nums" id="hud-err-val">0</div>
        </div>
        <div class="hud-box">
          <div class="hud-label">Racha</div>
          <div class="hud-value tabular-nums" id="hud-streak-val">🔥 0</div>
        </div>
      </div>

      <div class="npc-box">
        <div class="npc-avatar" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 2l7 4v6c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-4z"/>
            <path d="M9 12l2 2 4-4"/>
          </svg>
        </div>
        <div>
          <div class="npc-name">Ing. Sofía · SOC Lead INFOTEC</div>
          <p class="npc-text" id="npc-guide-text">${esc(spec.intro || 'Analiza con rigor técnico y completa la actividad antes de que termine el reloj.')}</p>
        </div>
      </div>

      <div class="stage-progress-track">
        <div class="stage-progress-fill" id="stage-progress-fill"></div>
      </div>

      <div class="card engine-card" id="stage-body"></div>
    `;

    global.ND.renderThemeSelector('#theme-switcher-runner');
    const sfxBtn = document.getElementById('btn-sfx-toggle');
    function syncSfxBtn() {
      sfxBtn.textContent = global.ND.SFX.isEnabled() ? '🔊 Audio: On' : '🔇 Audio: Off';
    }
    syncSfxBtn();
    sfxBtn.addEventListener('click', () => {
      global.ND.SFX.toggle();
      syncSfxBtn();
    });

    const stageBody = document.getElementById('stage-body');
    const npcTextEl = document.getElementById('npc-guide-text');
    const progLabelEl = document.getElementById('hud-prog-label');
    const progValEl = document.getElementById('hud-prog-val');
    const errValEl = document.getElementById('hud-err-val');
    const streakValEl = document.getElementById('hud-streak-val');
    const progFillEl = document.getElementById('stage-progress-fill');

    function setGuide(text) {
      if (npcTextEl && text) npcTextEl.textContent = text;
    }

    function formatStreak(n) {
      return `🔥 ${n}`;
    }

    function updateHud(done, total, label) {
      state.progressDone = done;
      state.progressTotal = Math.max(1, total);
      if (label) progLabelEl.textContent = label;
      progValEl.textContent = `${done} / ${state.progressTotal}`;
      errValEl.textContent = String(state.errors);
      streakValEl.textContent = formatStreak(state.streak);
      const pct = Math.min(100, Math.round((done / state.progressTotal) * 100));
      progFillEl.style.width = `${pct}%`;
    }

    function recordCorrect(msg) {
      state.streak++;
      if (state.streak > state.maxStreak) state.maxStreak = state.streak;
      global.ND.SFX.correct(state.streak);
      errValEl.textContent = String(state.errors);
      streakValEl.textContent = formatStreak(state.streak);
      if (msg) setGuide(msg);
    }

    function recordWrong(msg) {
      state.errors++;
      state.streak = 0;
      global.ND.SFX.wrong();
      errValEl.textContent = String(state.errors);
      streakValEl.textContent = formatStreak(0);
      if (msg) setGuide(msg);
    }

    function finishActivity(rawScore, reasonText) {
      if (state.finished) return;
      state.finished = true;
      if (state.timer) state.timer.stop();
      if (state.hbInterval) clearInterval(state.hbInterval);

      const finalScore = Math.max(0, Math.min(100, Math.round(rawScore)));
      const durationSec = state.timer ? state.timer.getElapsedSec() : 1;

      if (finalScore >= 70) {
        global.ND.SFX.victory();
        global.ND.confetti();
      }

      setGuide(
        finalScore >= 70
          ? `¡Excelente trabajo, ${user.alias}! Obtuviste ${finalScore}/100. Envía tu puntaje al tablero en vivo.`
          : `Actividad finalizada con ${finalScore}/100. Envía tu puntaje o vuelve a intentarlo para mejorar.`
      );

      stageBody.innerHTML = `
        <div class="result-box">
          <div class="module-kicker">Resultado de actividad · ${esc(spec.title)}</div>
          <div class="result-score-big tabular-nums">${finalScore} <span style="font-size:1.4rem;color:var(--muted);">/ 100 pts</span></div>
          <p style="color:var(--muted);margin:8px 0 18px;">${esc(reasonText || 'Evaluación completada.')}</p>
          <div style="display:flex;justify-content:center;gap:18px;flex-wrap:wrap;margin-bottom:20px;font-size:0.92rem;">
            <span><strong>Errores:</strong> <span class="tabular-nums">${state.errors}</span></span>
            <span><strong>Racha máx:</strong> <span class="tabular-nums">${state.maxStreak}</span></span>
            <span><strong>Duración:</strong> <span class="tabular-nums">${esc(global.ND.formatDuration(durationSec))}</span></span>
          </div>

          <div id="submit-status-box" style="margin-bottom:16px;"></div>

          <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
            <button type="button" id="btn-submit-score" class="btn btn-gold">Enviar puntaje al tablero</button>
            <button type="button" id="btn-retry-act" class="btn btn-outline">Reintentar</button>
            <a href="/tablero.html" class="btn btn-primary">Ver Tablero en vivo</a>
            <a href="/actividades.html" class="btn btn-outline">← Actividades</a>
          </div>
        </div>
      `;

      const submitBtn = document.getElementById('btn-submit-score');
      const statusBox = document.getElementById('submit-status-box');
      const retryBtn = document.getElementById('btn-retry-act');

      submitBtn.addEventListener('click', async () => {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Enviando...';
        try {
          const res = await global.ND.saveScore(
            spec.id,
            finalScore,
            state.attempts,
            durationSec,
            state.sessionToken
          );
          submitBtn.textContent = 'Puntaje registrado ✓';
          statusBox.innerHTML = `<div class="alert alert-success">Puntaje guardado exitosamente (${res.points} pts) · Hora CDMX: <strong class="tabular-nums">${esc(res.recorded_at)}</strong></div>`;
        } catch (err) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Reintentar envío';
          statusBox.innerHTML = `<div class="alert alert-error">${esc(err.message || 'Error al guardar puntaje.')}</div>`;
        }
      });

      retryBtn.addEventListener('click', () => {
        global.ND.SFX.click();
        global.ND.resetSubmitLock();
        mount(spec, user);
      });
    }

    // DualTimer & Heartbeat deferred until the student's first real interaction
    state.timer = new global.ND.DualTimer(spec.timeLimitSec || 240, {
      textEl: document.getElementById('hud-timer-val'),
      boxEl: document.getElementById('hud-timer-box'),
      labelEl: document.getElementById('hud-timer-label'),
      pausedLabel: 'Tiempo · ⏸️ Inicia al interactuar',
      activeLabel: 'Tiempo',
      onTimeout: () => {
        const partial = Math.round((state.progressDone / Math.max(1, state.progressTotal)) * 65);
        finishActivity(partial, 'Se agotó el tiempo límite. Se calculó tu progreso alcanzado.');
      },
    });

    let currentStepLabel = 'Inicio';

    function ensureStarted(stepOverride) {
      if (state.finished || state.hasInteracted) return;
      state.hasInteracted = true;
      if (stepOverride) currentStepLabel = stepOverride;
      if (state.timer) state.timer.start();
      global.ND.heartbeat(spec.id, spec.title, currentStepLabel);
      if (state.hbInterval) clearInterval(state.hbInterval);
      state.hbInterval = global.setInterval(() => {
        if (!state.finished && state.hasInteracted) {
          global.ND.heartbeat(spec.id, spec.title, currentStepLabel);
        }
      }, 30000);
    }

    function emitStep(stepLabel) {
      currentStepLabel = stepLabel;
      if (state.hasInteracted && !state.finished) {
        global.ND.heartbeat(spec.id, spec.title, stepLabel);
      }
    }

    // Delegated first-interaction listeners inside stageBody (covers click, dragstart, typing, key action)
    const onFirstInteractiveEvent = (e) => {
      if (state.hasInteracted || state.finished) return;
      const tgt = e.target;
      if (tgt && tgt.closest && tgt.closest('button, input, select, textarea, [role="button"], [draggable="true"], .zone-box')) {
        ensureStarted();
      }
    };
    stageBody.addEventListener('pointerdown', onFirstInteractiveEvent, true);
    stageBody.addEventListener('click', onFirstInteractiveEvent, true);
    stageBody.addEventListener('dragstart', onFirstInteractiveEvent, true);
    stageBody.addEventListener('input', onFirstInteractiveEvent, true);
    stageBody.addEventListener('keydown', (e) => {
      if (state.hasInteracted || state.finished) return;
      if (e.key === 'Enter' || e.key === ' ' || (e.target && e.target.tagName === 'INPUT')) {
        onFirstInteractiveEvent(e);
      }
    }, true);

    if (global.ND_C2_ENGINES && typeof global.ND_C2_ENGINES[spec.engine] === 'function') {
      global.ND_C2_ENGINES[spec.engine]({
        spec,
        user,
        stageBody,
        state,
        esc,
        shuffle,
        normalizeMcq,
        gradeMcqOption,
        prevOrder,
        nextOrder,
        persistOrder,
        stripNumericStagePrefix,
        setGuide,
        updateHud,
        recordCorrect,
        recordWrong,
        ensureStarted,
        emitStep,
        finishActivity,
        sfx: global.ND.SFX,
        errValEl,
        streakValEl,
      });
      return;
    }

    // Dispatch to one of the interactive engines
    if (spec.engine === 'match') {
      runMatchEngine();
    } else if (spec.engine === 'scenarios') {
      runScenariosEngine();
    } else if (spec.engine === 'flashcards') {
      runFlashcardsEngine();
    } else if (spec.engine === 'builder') {
      runBuilderEngine();
    } else if (spec.engine === 'cases') {
      runCasesEngine();
    } else if (spec.engine === 'mccumber') {
      runMcCumberEngine();
    } else if (spec.engine === 'nist_forge') {
      runNistForgeEngine();
    }

    // =========================================================================
    // ENGINE 1: MATCH (2 Columns, BOTH shuffled independently, validated by pairId)
    // =========================================================================
    function runMatchEngine() {
      const rawPairs = spec.pairs || [];
      const taggedPairs = rawPairs.map((p, idx) => ({
        pairId: `${spec.id}_p_${idx}`,
        left: p.left,
        right: p.right,
        icon: p.icon || '🔹',
      }));
      const pairById = {};
      taggedPairs.forEach((p) => {
        pairById[p.pairId] = p;
      });

      const total = taggedPairs.length;
      const leftItems = shuffle(taggedPairs, prevOrder.matchLeft || null, (p) => p.pairId);
      let rightItems = shuffle(taggedPairs, prevOrder.matchRight || null, (p) => p.pairId);
      if (total > 1 && rightItems.every((r, i) => r.pairId === leftItems[i].pairId)) {
        rightItems = shuffle(taggedPairs, leftItems.map((l) => l.pairId), (p) => p.pairId);
      }
      nextOrder.matchLeft = leftItems.map((p) => p.pairId);
      nextOrder.matchRight = rightItems.map((p) => p.pairId);
      persistOrder();

      const matchedSet = new Set();
      let selectedLeftId = null;
      let selectedRightId = null;

      updateHud(0, total, 'Parejas');
      emitStep(`0/${total} parejas`);

      function render() {
        const leftColTitle = spec.leftHeader || 'Concepto / Comando';
        const rightColTitle = spec.rightHeader || 'Significado / Función';
        stageBody.innerHTML = `
          <p style="margin:0 0 14px;color:var(--muted);font-size:0.92rem;">
            Selecciona un elemento de la columna izquierda y haz clic (o arrástralo) hacia su función correspondiente a la derecha.
          </p>
          <div class="match-grid">
            <div class="match-col">
              <div class="match-col-title">${esc(leftColTitle)}</div>
              ${leftItems
                .map((p) => {
                  const isMatched = matchedSet.has(p.pairId);
                  const isSel = selectedLeftId === p.pairId;
                  return `<button type="button" ${isMatched ? '' : 'draggable="true"'} class="match-item ${isMatched ? 'matched' : ''} ${isSel ? 'selected' : ''}" data-side="left" data-pid="${esc(p.pairId)}" ${isMatched ? 'disabled' : ''}>
                    <span style="font-size:1.15rem;" aria-hidden="true">${esc(p.icon)}</span>
                    <span>${esc(p.left)}</span>
                  </button>`;
                })
                .join('')}
            </div>
            <div class="match-col">
              <div class="match-col-title">${esc(rightColTitle)}</div>
              ${rightItems
                .map((item) => {
                  const isMatched = matchedSet.has(item.pairId);
                  const isSel = selectedRightId === item.pairId;
                  return `<button type="button" ${isMatched ? '' : 'draggable="true"'} class="match-item ${isMatched ? 'matched' : ''} ${isSel ? 'selected' : ''}" data-side="right" data-pid="${esc(item.pairId)}" ${isMatched ? 'disabled' : ''}>
                    <span>${esc(item.right)}</span>
                  </button>`;
                })
                .join('')}
            </div>
          </div>
          <div id="match-feedback"></div>
        `;

        stageBody.querySelectorAll('.match-item:not(:disabled)').forEach((btn) => {
          btn.addEventListener('click', () => {
            ensureStarted();
            const side = btn.getAttribute('data-side');
            const pid = btn.getAttribute('data-pid');
            global.ND.SFX.click();
            if (side === 'left') {
              selectedLeftId = selectedLeftId === pid ? null : pid;
            } else {
              selectedRightId = selectedRightId === pid ? null : pid;
            }
            if (selectedLeftId !== null && selectedRightId !== null) {
              checkPair();
            } else {
              render();
            }
          });

          btn.addEventListener('dragstart', (e) => {
            ensureStarted();
            const side = btn.getAttribute('data-side');
            const pid = btn.getAttribute('data-pid');
            e.dataTransfer.setData('text/plain', JSON.stringify({ side, pid }));
            btn.classList.add('dragging');
          });
          btn.addEventListener('dragend', () => btn.classList.remove('dragging'));
          btn.addEventListener('dragover', (e) => {
            e.preventDefault();
          });
          btn.addEventListener('drop', (e) => {
            e.preventDefault();
            ensureStarted();
            try {
              const payload = JSON.parse(e.dataTransfer.getData('text/plain') || '{}');
              const targetSide = btn.getAttribute('data-side');
              const targetPid = btn.getAttribute('data-pid');
              if (payload.side && payload.side !== targetSide && payload.pid) {
                selectedLeftId = payload.side === 'left' ? payload.pid : targetPid;
                selectedRightId = payload.side === 'right' ? payload.pid : targetPid;
                checkPair();
              }
            } catch {}
          });
        });
      }

      function checkPair() {
        const lPid = selectedLeftId;
        const rPid = selectedRightId;
        selectedLeftId = null;
        selectedRightId = null;
        const leftObj = pairById[lPid];
        const rightObj = pairById[rPid];

        if (lPid && lPid === rPid && leftObj && rightObj) {
          matchedSet.add(lPid);
          recordCorrect(`¡Correcto! ${leftObj.left} emparejado con éxito.`);
          updateHud(matchedSet.size, total, 'Parejas');
          emitStep(`${matchedSet.size}/${total} parejas`);
          if (matchedSet.size === total) {
            const score = Math.max(40, 100 - state.errors * 6);
            finishActivity(score, `Completaste las ${total} parejas con ${state.errors} error(es).`);
            return;
          }
          render();
        } else {
          recordWrong('Esa pareja no corresponde. Observa bien la definición técnica e intenta de nuevo.');
          render();
          const fb = document.getElementById('match-feedback');
          if (fb) {
            fb.innerHTML = `<div class="feedback-banner bad">No coincide <strong>${esc(leftObj ? leftObj.left : '')}</strong> con esa descripción. Revisa el concepto e intenta otra combinación.</div>`;
          }
        }
      }

      render();
    }

    // =========================================================================
    // ENGINE 2: SCENARIOS (Shuffled questions + shuffled {id, text, isCorrect} options)
    // =========================================================================
    function runScenariosEngine() {
      const rawItems = (spec.items || []).map((it, idx) => Object.assign({}, it, { qid: `${spec.id}_s_${idx}` }));
      const shuffledItems = shuffle(rawItems, prevOrder.questions || null, (it) => it.qid);
      const items = shuffledItems.map((raw) => {
        const prevOptIds = prevOrder.options ? prevOrder.options[raw.qid] : null;
        const norm = normalizeMcq(raw, raw.qid, prevOptIds);
        nextOrder.options[raw.qid] = norm.options.map((o) => o.id);
        return norm;
      });
      nextOrder.questions = items.map((it) => it.qid);
      persistOrder();

      const total = items.length;
      let idx = 0;
      let correctCount = 0;
      let answered = false;

      const hudLabel = spec.hudLabel || 'Escenario';
      updateHud(0, total, hudLabel);
      emitStep(`${hudLabel} 1/${total}`);

      function render() {
        const item = items[idx];
        answered = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div style="font-size:0.82rem;font-weight:700;color:var(--gold-dark);margin-bottom:6px;">
            Escenario ${idx + 1} de ${total}${item.topic ? ` · ${esc(item.topic)}` : ''}
          </div>
          <div class="scenario-prompt">${esc(item.prompt)}</div>
          <div class="options-grid">
            ${item.options
              .map(
                (opt, oIdx) => `
              <button type="button" class="option-btn" data-oid="${esc(opt.id)}">
                <span class="option-key">${letters[oIdx] || oIdx + 1}</span>
                <span>${esc(opt.text)}</span>
              </button>
            `
              )
              .join('')}
          </div>
          <div id="scenario-fb"></div>
          <div id="scenario-next-wrap" style="margin-top:14px;display:none;justify-content:flex-end;">
            <button type="button" id="btn-next-scen" class="btn btn-primary">
              ${idx + 1 < total ? 'Siguiente escenario →' : 'Finalizar evaluación'}
            </button>
          </div>
        `;

        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (answered) return;
            ensureStarted();
            answered = true;
            const chosenId = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(item, chosenId);

            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === item.correctOptionId) b.classList.add('correct');
              else if (bid === chosenId && !isOk) b.classList.add('wrong');
            });

            if (isOk) {
              correctCount++;
              recordCorrect('Decisión técnica acertada.');
            } else {
              recordWrong('Revisa el fundamento normativo o técnico en la retroalimentación.');
            }

            updateHud(idx + 1, total, hudLabel);
            const fb = document.getElementById('scenario-fb');
            fb.innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
                <strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(item.explanation)}
              </div>
            `;
            const nextWrap = document.getElementById('scenario-next-wrap');
            nextWrap.style.display = 'flex';
            document.getElementById('btn-next-scen').addEventListener('click', () => {
              global.ND.SFX.click();
              idx++;
              if (idx < total) {
                emitStep(`Escenario ${idx + 1}/${total}`);
                render();
              } else {
                const score = Math.round((correctCount / total) * 100);
                finishActivity(score, `Respondiste correctamente ${correctCount} de ${total} escenarios.`);
              }
            });
          });
        });
      }

      render();
    }

    // =========================================================================
    // ENGINE 3: FLASHCARDS 3D (Shuffled deck + Shuffled Mini-Quiz + Shuffled Options)
    // =========================================================================
    function runFlashcardsEngine() {
      const taggedCards = (spec.cards || []).map((c, i) => Object.assign({}, c, { cid: `${spec.id}_c_${i}` }));
      const cards = shuffle(taggedCards, prevOrder.flashcards || null, (c) => c.cid);
      const rawQuiz = (spec.quiz || []).map((q, i) => Object.assign({}, q, { qid: `${spec.id}_fq_${i}` }));
      const shuffledQuiz = shuffle(rawQuiz, prevOrder.questions || null, (q) => q.qid);
      const quiz = shuffledQuiz.map((raw) => {
        const prevOptIds = prevOrder.options ? prevOrder.options[raw.qid] : null;
        const norm = normalizeMcq(raw, raw.qid, prevOptIds);
        nextOrder.options[raw.qid] = norm.options.map((o) => o.id);
        return norm;
      });
      nextOrder.flashcards = cards.map((c) => c.cid);
      nextOrder.questions = quiz.map((q) => q.qid);
      persistOrder();

      let queue = cards.map((_, i) => i);
      let mastered = new Set();
      let flipped = false;
      let phase = 'cards'; // 'cards' | 'quiz'
      let quizIdx = 0;
      let quizCorrect = 0;

      const totalSteps = cards.length + quiz.length;
      updateHud(0, totalSteps, 'Tarjetas + Quiz');
      emitStep(`Tarjetas (0/${cards.length})`);

      function renderCards() {
        if (queue.length === 0) {
          phase = 'quiz';
          setGuide('¡Excelente repaso! Ahora responde el mini-quiz de verificación para registrar tu calificación.');
          emitStep(`Quiz 1/${quiz.length}`);
          renderQuiz();
          return;
        }
        const cardIndex = queue[0];
        const card = cards[cardIndex];
        flipped = false;

        stageBody.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
            <span style="font-size:0.86rem;font-weight:700;color:var(--muted);">Dominadas: ${mastered.size} / ${cards.length} · En cola: ${queue.length}</span>
            <button type="button" id="btn-skip-quiz" class="btn btn-outline btn-sm">Ir directo al quiz →</button>
          </div>
          <div class="flashcard-scene">
            <div class="flashcard-inner" id="fc-card" tabindex="0" role="button" aria-label="Girar tarjeta">
              <div class="flashcard-face flashcard-front">
                <div class="flashcard-cat">${esc(card.category)}</div>
                <h2 class="flashcard-term">${esc(card.term)}</h2>
                <p style="margin-top:14px;font-size:0.84rem;color:var(--gold-soft);">Haz clic o presiona Enter para girar</p>
              </div>
              <div class="flashcard-face flashcard-back">
                <div class="flashcard-cat" style="color:var(--green-mid);">${esc(card.term)}</div>
                <p style="font-size:1.02rem;font-weight:600;margin:0;">${esc(card.definition)}</p>
                <div class="flashcard-example"><strong>Ejemplo real:</strong> ${esc(card.example)}</div>
              </div>
            </div>
          </div>
          <div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap;">
            <button type="button" id="btn-flip" class="btn btn-outline">↻ Girar tarjeta</button>
            <button type="button" id="btn-review" class="btn btn-outline">Repasar después</button>
            <button type="button" id="btn-master" class="btn btn-primary">✓ Lo domino</button>
          </div>
        `;

        const cardEl = document.getElementById('fc-card');
        function toggleFlip() {
          ensureStarted();
          flipped = !flipped;
          cardEl.classList.toggle('flipped', flipped);
          global.ND.SFX.flip();
        }
        cardEl.addEventListener('click', toggleFlip);
        cardEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleFlip();
          }
        });
        document.getElementById('btn-flip').addEventListener('click', toggleFlip);

        document.getElementById('btn-review').addEventListener('click', () => {
          ensureStarted();
          global.ND.SFX.click();
          const cur = queue.shift();
          queue.push(cur);
          renderCards();
        });

        document.getElementById('btn-master').addEventListener('click', () => {
          ensureStarted();
          const cur = queue.shift();
          mastered.add(cur);
          recordCorrect(`Dominaste: ${cards[cur].term}`);
          updateHud(mastered.size, totalSteps, 'Tarjetas + Quiz');
          emitStep(`Tarjetas (${mastered.size}/${cards.length})`);
          renderCards();
        });

        document.getElementById('btn-skip-quiz').addEventListener('click', () => {
          ensureStarted();
          global.ND.SFX.click();
          cards.forEach((_, idx) => mastered.add(idx));
          queue = [];
          updateHud(cards.length, totalSteps, 'Quiz');
          renderCards();
        });
      }

      function renderQuiz() {
        const q = quiz[quizIdx];
        let answered = false;
        const letters = ['A', 'B', 'C', 'D'];

        stageBody.innerHTML = `
          <div style="font-size:0.84rem;font-weight:700;color:var(--gold-dark);margin-bottom:6px;">
            Mini-Quiz de Verificación · Pregunta ${quizIdx + 1} de ${quiz.length}
          </div>
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options
              .map(
                (opt, oIdx) => `
              <button type="button" class="option-btn" data-oid="${esc(opt.id)}">
                <span class="option-key">${letters[oIdx] || oIdx + 1}</span>
                <span>${esc(opt.text)}</span>
              </button>`
              )
              .join('')}
          </div>
          <div id="fc-quiz-fb"></div>
          <div id="fc-quiz-next" style="margin-top:14px;display:none;justify-content:flex-end;">
            <button type="button" id="btn-fc-next" class="btn btn-primary">
              ${quizIdx + 1 < quiz.length ? 'Siguiente pregunta →' : 'Ver resultado final'}
            </button>
          </div>
        `;

        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (answered) return;
            ensureStarted();
            answered = true;
            const chosenId = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosenId);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosenId && !isOk) b.classList.add('wrong');
            });
            if (isOk) {
              quizCorrect++;
              recordCorrect('¡Respuesta de verificación correcta!');
            } else {
              recordWrong('Revisa la explicación del término.');
            }
            updateHud(cards.length + quizIdx + 1, totalSteps, 'Quiz');
            document.getElementById('fc-quiz-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">${esc(q.explanation)}</div>
            `;
            const nextWrap = document.getElementById('fc-quiz-next');
            nextWrap.style.display = 'flex';
            document.getElementById('btn-fc-next').addEventListener('click', () => {
              global.ND.SFX.click();
              quizIdx++;
              if (quizIdx < quiz.length) {
                emitStep(`Quiz ${quizIdx + 1}/${quiz.length}`);
                renderQuiz();
              } else {
                const score = Math.round((quizCorrect / quiz.length) * 100);
                finishActivity(score, `Repasaste ${cards.length} tarjetas y acertaste ${quizCorrect}/${quiz.length} en el mini-quiz.`);
              }
            });
          });
        });
      }

      renderCards();
    }

    // =========================================================================
    // ENGINE 4: BUILDER (Zones Classifier | CVSS v3.1 Builder | Order + Zones)
    // =========================================================================
    function runBuilderEngine() {
      if (spec.mode === 'zones') {
        runZonesBuilder();
      } else if (spec.mode === 'cvss') {
        runCvssBuilder();
      } else if (spec.mode === 'order_and_zones') {
        runOrderAndZonesBuilder();
      }
    }

    function runZonesBuilder() {
      const stages = spec.stages || [];
      let sIdx = 0;
      let totalCorrectItems = 0;
      let totalAllItems = stages.reduce((acc, s) => acc + s.items.length, 0);

      updateHud(0, stages.length, 'Ronda');
      emitStep(`Ronda 1/${stages.length}`);

      function renderStage() {
        const st = stages[sIdx];
        const stageKey = `z_${sIdx}`;
        const prevIds = prevOrder.zones ? prevOrder.zones[stageKey] : null;
        const poolItems = shuffle(st.items.map((it, i) => ({ ...it, uid: `i_${sIdx}_${i}` })), prevIds, (it) => it.uid);
        nextOrder.zones[stageKey] = poolItems.map((it) => it.uid);
        persistOrder();
        const placements = {}; // uid -> zoneId
        let selectedUid = null;
        let checked = false;

        function paint() {
          const unassigned = poolItems.filter((it) => !placements[it.uid]);
          stageBody.innerHTML = `
            <div style="font-size:0.84rem;font-weight:700;color:var(--gold-dark);margin-bottom:4px;">
              Ronda ${sIdx + 1} de ${stages.length} · ${esc(stripNumericStagePrefix(st.title))}
            </div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">${esc(st.instruction)} (Toca un elemento y luego la zona destino, o arrástralo).</p>

            <div class="token-pool" id="zone-pool">
              ${
                unassigned.length
                  ? unassigned
                      .map(
                        (it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${it.uid}">${esc(it.label)}</button>`
                      )
                      .join('')
                  : '<span style="color:var(--muted);font-size:0.86rem;">Todos los elementos asignados. Presiona "Verificar clasificación".</span>'
              }
            </div>

            <div class="zones-grid">
              ${st.zones
                .map((z) => {
                  const placed = poolItems.filter((it) => placements[it.uid] === z.id);
                  return `
                  <div class="zone-box" data-zone="${esc(z.id)}">
                    <div class="zone-title">${esc(z.label)}</div>
                    <div style="font-size:0.78rem;color:var(--muted);margin-bottom:8px;">${esc(z.hint || '')}</div>
                    <div style="display:flex;flex-wrap:wrap;gap:6px;">
                      ${placed
                        .map(
                          (it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${it.uid}">${esc(it.label)} ✕</button>`
                        )
                        .join('')}
                    </div>
                  </div>`;
                })
                .join('')}
            </div>

            <div id="zone-fb"></div>
            <div style="margin-top:16px;display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;">
              <button type="button" id="btn-zone-reset" class="btn btn-outline">Limpiar ronda</button>
              <button type="button" id="btn-zone-check" class="btn btn-primary" ${unassigned.length > 0 ? 'disabled' : ''}>Verificar clasificación</button>
            </div>
          `;

          stageBody.querySelectorAll('.chip-item').forEach((chip) => {
            chip.addEventListener('dragstart', (e) => {
              e.dataTransfer.setData('text/plain', chip.getAttribute('data-uid'));
            });
            chip.addEventListener('click', (e) => {
              if (checked) return;
              e.stopPropagation();
              const uid = chip.getAttribute('data-uid');
              global.ND.SFX.click();
              if (placements[uid]) {
                delete placements[uid];
                selectedUid = null;
              } else {
                selectedUid = selectedUid === uid ? null : uid;
              }
              paint();
            });
          });

          stageBody.querySelectorAll('.zone-box').forEach((box) => {
            box.addEventListener('dragover', (e) => {
              e.preventDefault();
              box.classList.add('drag-over');
            });
            box.addEventListener('dragleave', () => box.classList.remove('drag-over'));
            box.addEventListener('drop', (e) => {
              e.preventDefault();
              box.classList.remove('drag-over');
              if (checked) return;
              const uid = e.dataTransfer.getData('text/plain');
              if (uid) {
                placements[uid] = box.getAttribute('data-zone');
                selectedUid = null;
                global.ND.SFX.click();
                paint();
              }
            });
            box.addEventListener('click', () => {
              if (checked || !selectedUid) return;
              placements[selectedUid] = box.getAttribute('data-zone');
              selectedUid = null;
              global.ND.SFX.click();
              paint();
            });
          });

          document.getElementById('btn-zone-reset').addEventListener('click', () => {
            if (checked) return;
            Object.keys(placements).forEach((k) => delete placements[k]);
            selectedUid = null;
            paint();
          });

          document.getElementById('btn-zone-check').addEventListener('click', () => {
            if (checked) return;
            checked = true;
            let roundOk = 0;
            const wrongNames = [];
            for (const it of poolItems) {
              if (placements[it.uid] === it.zone) {
                roundOk++;
              } else {
                wrongNames.push(`${it.label} → ${st.zones.find((z) => z.id === it.zone)?.label}`);
              }
            }
            totalCorrectItems += roundOk;
            if (wrongNames.length === 0) {
              recordCorrect(`¡Ronda perfecta! Clasificaste los ${poolItems.length} elementos sin errores.`);
            } else {
              state.errors += wrongNames.length;
              state.streak = 0;
              global.ND.SFX.wrong();
              errValEl.textContent = String(state.errors);
              streakValEl.textContent = '0';
              setGuide('Revisa las correcciones indicadas abajo antes de continuar.');
            }
            updateHud(sIdx + 1, stages.length, 'Ronda');
            const fb = document.getElementById('zone-fb');
            fb.innerHTML = `
              <div class="feedback-banner ${wrongNames.length === 0 ? 'ok' : 'bad'}">
                <strong>Acertaste ${roundOk} de ${poolItems.length}.</strong>
                ${wrongNames.length ? `<div style="margin-top:6px;">Correcciones: ${esc(wrongNames.join(' · '))}</div>` : ''}
              </div>
              <div style="margin-top:12px;display:flex;justify-content:flex-end;">
                <button type="button" id="btn-zone-next" class="btn btn-gold">${sIdx + 1 < stages.length ? 'Siguiente ronda →' : 'Finalizar actividad'}</button>
              </div>
            `;
            document.getElementById('btn-zone-next').addEventListener('click', () => {
              global.ND.SFX.click();
              sIdx++;
              if (sIdx < stages.length) {
                emitStep(`Ronda ${sIdx + 1}/${stages.length}`);
                renderStage();
              } else {
                const score = Math.round((totalCorrectItems / Math.max(1, totalAllItems)) * 100);
                finishActivity(score, `Clasificaste correctamente ${totalCorrectItems} de ${totalAllItems} conceptos.`);
              }
            });
          });
        }

        paint();
      }

      renderStage();
    }

    function runCvssBuilder() {
      const rawChallenges = (spec.challenges || []).map((c, i) => {
        const qid = `${spec.id}_cv_${i}`;
        if (c.type === 'choice') {
          const prevOptIds = prevOrder.options ? prevOrder.options[qid] : null;
          const norm = normalizeMcq(c, qid, prevOptIds);
          nextOrder.options[qid] = norm.options.map((o) => o.id);
          return norm;
        }
        return Object.assign({}, c, { qid });
      });
      const challenges = shuffle(rawChallenges, prevOrder.questions || null, (c) => c.qid);
      nextOrder.questions = challenges.map((c) => c.qid);
      persistOrder();

      let cIdx = 0;
      let totalScore = 0;

      const metricDefs = [
        { key: 'AV', label: 'Vector de Ataque (AV)', opts: [{ k: 'N', t: 'N (Red)' }, { k: 'A', t: 'A (Adyacente)' }, { k: 'L', t: 'L (Local)' }, { k: 'P', t: 'P (Físico)' }] },
        { key: 'AC', label: 'Complejidad (AC)', opts: [{ k: 'L', t: 'L (Baja)' }, { k: 'H', t: 'H (Alta)' }] },
        { key: 'PR', label: 'Privilegios (PR)', opts: [{ k: 'N', t: 'N (Ninguno)' }, { k: 'L', t: 'L (Bajos)' }, { k: 'H', t: 'H (Altos)' }] },
        { key: 'UI', label: 'Interacción (UI)', opts: [{ k: 'N', t: 'N (Ninguna)' }, { k: 'R', t: 'R (Requerida)' }] },
        { key: 'S', label: 'Alcance (S)', opts: [{ k: 'U', t: 'U (Sin cambio)' }, { k: 'C', t: 'C (Cambiado)' }] },
        { key: 'C', label: 'Confidencialidad (C)', opts: [{ k: 'H', t: 'H (Alta)' }, { k: 'L', t: 'L (Baja)' }, { k: 'N', t: 'N (Ninguna)' }] },
        { key: 'I', label: 'Integridad (I)', opts: [{ k: 'H', t: 'H (Alta)' }, { k: 'L', t: 'L (Baja)' }, { k: 'N', t: 'N (Ninguna)' }] },
        { key: 'A', label: 'Disponibilidad (A)', opts: [{ k: 'H', t: 'H (Alta)' }, { k: 'L', t: 'L (Baja)' }, { k: 'N', t: 'N (Ninguna)' }] },
      ];

      updateHud(0, challenges.length, 'Caso CVSS');
      emitStep(`CVSS 1/${challenges.length}`);

      function renderChallenge() {
        const ch = challenges[cIdx];
        if (ch.type === 'choice') {
          let answered = false;
          const letters = ['A', 'B', 'C', 'D'];
          stageBody.innerHTML = `
            <div style="font-size:0.84rem;font-weight:700;color:var(--gold-dark);margin-bottom:6px;">
              Desafío ${cIdx + 1} de ${challenges.length} · Grupos de Métricas CVSS v3.1
            </div>
            <div class="scenario-prompt">${esc(ch.prompt)}</div>
            <div class="options-grid">
              ${ch.options
                .map(
                  (opt, i) => `
                <button type="button" class="option-btn" data-oid="${esc(opt.id)}">
                  <span class="option-key">${letters[i] || i + 1}</span>
                  <span>${esc(opt.text)}</span>
                </button>`
                )
                .join('')}
            </div>
            <div id="cvss-fb"></div>
          `;
          stageBody.querySelectorAll('.option-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (answered) return;
              ensureStarted();
              answered = true;
              const chosenId = btn.getAttribute('data-oid');
              const { isOk: ok } = gradeMcqOption(ch, chosenId);
              stageBody.querySelectorAll('.option-btn').forEach((b) => {
                const bid = b.getAttribute('data-oid');
                b.disabled = true;
                if (bid === ch.correctOptionId) b.classList.add('correct');
                else if (bid === chosenId && !ok) b.classList.add('wrong');
              });
              if (ok) {
                totalScore += 100 / challenges.length;
                recordCorrect('Identificación correcta del grupo CVSS.');
              } else {
                recordWrong('Revisa la diferencia entre métricas Base, Temporal y Ambiental.');
              }
              updateHud(cIdx + 1, challenges.length, 'Caso CVSS');
              document.getElementById('cvss-fb').innerHTML = `
                <div class="feedback-banner ${ok ? 'ok' : 'bad'}">${esc(ch.explanation)}</div>
                <div style="margin-top:12px;display:flex;justify-content:flex-end;">
                  <button type="button" id="btn-cvss-next" class="btn btn-gold">${cIdx + 1 < challenges.length ? 'Siguiente →' : 'Finalizar CVSS'}</button>
                </div>
              `;
              document.getElementById('btn-cvss-next').addEventListener('click', () => {
                cIdx++;
                if (cIdx < challenges.length) {
                  emitStep(`CVSS ${cIdx + 1}/${challenges.length}`);
                  renderChallenge();
                } else {
                  finishActivity(totalScore, `Completaste los ${challenges.length} desafíos de evaluación CVSS v3.1.`);
                }
              });
            });
          });
          return;
        }

        const vec = { AV: 'N', AC: 'L', PR: 'N', UI: 'N', S: 'U', C: 'N', I: 'N', A: 'N' };
        let submitted = false;

        function paintVector() {
          const calc = calcCvss31Base(vec);
          const vectorStr = `CVSS:3.1/AV:${vec.AV}/AC:${vec.AC}/PR:${vec.PR}/UI:${vec.UI}/S:${vec.S}/C:${vec.C}/I:${vec.I}/A:${vec.A}`;
          const promptClean = String(ch.prompt || '').replace(/^CASO\s+\d+\s*/i, `Caso ${cIdx + 1} `);
          stageBody.innerHTML = `
            <div style="font-size:0.84rem;font-weight:700;color:var(--gold-dark);margin-bottom:6px;">
              Constructor CVSS v3.1 · Caso ${cIdx + 1} de ${challenges.length}
            </div>
            <div class="scenario-prompt">${esc(promptClean)}</div>

            <div class="cvss-preview">
              <div>
                <div style="font-size:0.75rem;color:#E8D595;font-weight:700;">VECTOR GENERADO EN TIEMPO REAL</div>
                <div class="cvss-vector">${esc(vectorStr)}</div>
              </div>
              <div style="text-align:right;">
                <div style="font-size:0.75rem;color:#E8D595;font-weight:700;">PUNTUACIÓN BASE</div>
                <div style="font-size:1.45rem;font-weight:900;color:#FFFFFF;" class="tabular-nums">${calc.score} · ${esc(calc.severity)}</div>
              </div>
            </div>

            <div class="cvss-metric-group">
              ${metricDefs
                .map(
                  (m) => `
                <div class="cvss-metric-card">
                  <h4>${esc(m.label)}</h4>
                  <div class="cvss-btn-row">
                    ${m.opts
                      .map(
                        (o) => `<button type="button" class="cvss-opt-btn ${vec[m.key] === o.k ? 'active' : ''}" data-mkey="${m.key}" data-mval="${o.k}">${esc(o.t)}</button>`
                      )
                      .join('')}
                  </div>
                </div>`
                )
                .join('')}
            </div>

            <div id="cvss-fb"></div>
            <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:12px;">
              <button type="button" id="btn-cvss-verify" class="btn btn-primary">Evaluar Vector CVSS</button>
            </div>
          `;

          stageBody.querySelectorAll('.cvss-opt-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (submitted) return;
              vec[btn.getAttribute('data-mkey')] = btn.getAttribute('data-mval');
              global.ND.SFX.click();
              paintVector();
            });
          });

          document.getElementById('btn-cvss-verify').addEventListener('click', () => {
            if (submitted) return;
            submitted = true;
            const target = ch.expected;
            let matches = 0;
            const diffs = [];
            for (const m of metricDefs) {
              if (vec[m.key] === target[m.key]) {
                matches++;
              } else {
                diffs.push(`${m.key}:${target[m.key]}`);
              }
            }
            const ratio = matches / metricDefs.length;
            totalScore += ratio * (100 / challenges.length);
            const expectedCalc = calcCvss31Base(target);

            if (diffs.length === 0) {
              recordCorrect(`¡Vector exacto! Gravedad ${expectedCalc.severity} (${expectedCalc.score}).`);
            } else {
              state.errors += diffs.length;
              state.streak = 0;
              global.ND.SFX.wrong();
              errValEl.textContent = String(state.errors);
              streakValEl.textContent = '0';
              setGuide('Ajusta tu análisis de alcance, privilegios e impacto CIA.');
            }
            updateHud(cIdx + 1, challenges.length, 'Caso CVSS');
            document.getElementById('cvss-fb').innerHTML = `
              <div class="feedback-banner ${diffs.length === 0 ? 'ok' : 'bad'}">
                <strong>${diffs.length === 0 ? '✓ Vector 100% exacto.' : `Acertaste ${matches}/8 métricas.`}</strong>
                <div>Vector esperado: <code class="mono">CVSS:3.1/AV:${target.AV}/AC:${target.AC}/PR:${target.PR}/UI:${target.UI}/S:${target.S}/C:${target.C}/I:${target.I}/A:${target.A}</code> (${expectedCalc.score} · ${expectedCalc.severity})</div>
                <div style="margin-top:6px;">${esc(ch.explanation)}</div>
              </div>
              <div style="margin-top:12px;display:flex;justify-content:flex-end;">
                <button type="button" id="btn-cvss-next" class="btn btn-gold">${cIdx + 1 < challenges.length ? 'Siguiente caso →' : 'Finalizar CVSS'}</button>
              </div>
            `;
            document.getElementById('btn-cvss-next').addEventListener('click', () => {
              global.ND.SFX.click();
              cIdx++;
              if (cIdx < challenges.length) {
                emitStep(`CVSS ${cIdx + 1}/${challenges.length}`);
                renderChallenge();
              } else {
                finishActivity(totalScore, `Construiste e interpretaste los vectores CVSS v3.1 en ${challenges.length} escenarios.`);
              }
            });
          });
        }

        paintVector();
      }

      renderChallenge();
    }

    function runOrderAndZonesBuilder() {
      const stages = spec.stages || [];
      let sIdx = 0;
      let earnedWeight = 0;
      const hudLabel = spec.hudLabel || (spec.id === 'm2_equipos' ? 'Etapa' : 'Etapa');
      const doneMessage = spec.doneMessage || spec.completionText || 'Completaste todas las etapas de la actividad.';

      updateHud(0, stages.length, hudLabel);
      emitStep(`Etapa 1/${stages.length}`);

      function goNextStage() {
        sIdx++;
        if (sIdx < stages.length) {
          emitStep(`Etapa ${sIdx + 1}/${stages.length}`);
          renderStage();
        } else {
          finishActivity((earnedWeight / stages.length) * 100, doneMessage);
        }
      }

      function renderStage() {
        const st = stages[sIdx];
        if (st.type === 'order') {
          const stageKey = `ord_${sIdx}`;
          const baseSteps = st.correctOrder.map((label, idx) => ({ id: `ord_${sIdx}_${idx}`, label, correctPos: idx }));
          const correctIds = baseSteps.map((b) => b.id);
          const prevOrdIds = prevOrder.order ? prevOrder.order[stageKey] : null;
          let currentList = shuffle(baseSteps, prevOrdIds || correctIds, (it) => it.id);
          if (currentList.length > 1 && currentList.every((it, idx) => it.id === correctIds[idx])) {
            currentList = shuffle(baseSteps, correctIds, (it) => it.id);
          }
          nextOrder.order[stageKey] = currentList.map((it) => it.id);
          persistOrder();
          let checked = false;
          let dragIdx = null;

          function paintOrder() {
            const previewSteps = currentList
              .map((it, idx) => `<span class="builder-preview-step">${idx + 1}. ${esc(it.label.split('(')[0].trim())}</span>`)
              .join(' <span aria-hidden="true">→</span> ');

            stageBody.innerHTML = `
              <div style="font-size:0.84rem;font-weight:700;color:var(--gold-dark);margin-bottom:4px;">
                Etapa ${sIdx + 1} de ${stages.length} · ${esc(st.title)}
              </div>
              <p style="margin:0 0 14px;color:var(--muted);font-size:0.92rem;">${esc(st.instruction)} (Usa los botones ↑ ↓ o arrastra las tarjetas para reordenar).</p>
              <div class="order-list">
                ${currentList
                  .map(
                    (item, idx) => `
                  <div class="order-row" draggable="${checked ? 'false' : 'true'}" data-row-idx="${idx}">
                    <div style="display:flex;align-items:center;gap:10px;">
                      <span class="option-key">${idx + 1}</span>
                      <span style="font-weight:700;">${esc(item.label)}</span>
                    </div>
                    <div class="order-controls">
                      <button type="button" class="btn btn-outline btn-sm" data-move="up" data-idx="${idx}" ${idx === 0 || checked ? 'disabled' : ''} aria-label="Subir">↑</button>
                      <button type="button" class="btn btn-outline btn-sm" data-move="down" data-idx="${idx}" ${idx === currentList.length - 1 || checked ? 'disabled' : ''} aria-label="Bajar">↓</button>
                    </div>
                  </div>`
                  )
                  .join('')}
              </div>
              <div class="builder-preview">
                <div class="builder-preview-title">Vista previa de la secuencia</div>
                <div class="builder-preview-chain">${previewSteps}</div>
              </div>
              <div id="ord-fb"></div>
              <div style="margin-top:14px;display:flex;justify-content:flex-end;">
                <button type="button" id="btn-ord-check" class="btn btn-primary" ${checked ? 'disabled' : ''}>Verificar orden</button>
              </div>
            `;

            stageBody.querySelectorAll('[data-move]').forEach((btn) => {
              btn.addEventListener('click', () => {
                if (checked) return;
                const dir = btn.getAttribute('data-move');
                const i = Number(btn.getAttribute('data-idx'));
                const swapIdx = dir === 'up' ? i - 1 : i + 1;
                if (swapIdx >= 0 && swapIdx < currentList.length) {
                  [currentList[i], currentList[swapIdx]] = [currentList[swapIdx], currentList[i]];
                  global.ND.SFX.click();
                  paintOrder();
                }
              });
            });

            stageBody.querySelectorAll('.order-row').forEach((row) => {
              row.addEventListener('dragstart', (e) => {
                if (checked) return;
                dragIdx = Number(row.getAttribute('data-row-idx'));
                row.classList.add('dragging');
                e.dataTransfer.setData('text/plain', String(dragIdx));
              });
              row.addEventListener('dragend', () => row.classList.remove('dragging'));
              row.addEventListener('dragover', (e) => {
                if (checked) return;
                e.preventDefault();
                row.classList.add('drag-over');
              });
              row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
              row.addEventListener('drop', (e) => {
                if (checked) return;
                e.preventDefault();
                row.classList.remove('drag-over');
                const toIdx = Number(row.getAttribute('data-row-idx'));
                if (dragIdx !== null && dragIdx !== toIdx) {
                  const [moved] = currentList.splice(dragIdx, 1);
                  currentList.splice(toIdx, 0, moved);
                  dragIdx = null;
                  global.ND.SFX.click();
                  paintOrder();
                }
              });
            });

            document.getElementById('btn-ord-check').addEventListener('click', () => {
              if (checked) return;
              checked = true;
              let exact = 0;
              currentList.forEach((it, idx) => {
                if (it.correctPos === idx) exact++;
              });
              const ratio = exact / currentList.length;
              earnedWeight += ratio;
              if (exact === currentList.length) {
                recordCorrect(`¡Secuencia exacta! (${exact}/${currentList.length}).`);
              } else {
                state.errors += currentList.length - exact;
                state.streak = 0;
                global.ND.SFX.wrong();
                errValEl.textContent = String(state.errors);
                streakValEl.textContent = formatStreak(0);
              }
              updateHud(sIdx + 1, stages.length, hudLabel);
              document.getElementById('ord-fb').innerHTML = `
                <div class="feedback-banner ${exact === currentList.length ? 'ok' : 'bad'}">
                  <strong>Posiciones correctas: ${exact} de ${currentList.length}.</strong>
                  <div style="margin-top:6px;">Orden oficial: ${esc(st.correctOrder.join(' → '))}</div>
                </div>
                <div style="margin-top:12px;display:flex;justify-content:flex-end;">
                  <button type="button" id="btn-ord-next" class="btn btn-gold">${sIdx + 1 < stages.length ? 'Siguiente etapa →' : 'Finalizar reto'}</button>
                </div>
              `;
              document.getElementById('btn-ord-next').addEventListener('click', () => {
                global.ND.SFX.click();
                goNextStage();
              });
            });
          }

          paintOrder();
        } else if (st.type === 'teams_and_sniffers') {
          const teamPool = shuffle((st.teamItems || []).map((it, i) => ({ ...it, uid: `tm_${sIdx}_${i}` })), prevOrder.zones?.teams || null, (it) => it.uid);
          const snifferList = shuffle((st.snifferCandidates || []).map((it, i) => ({ ...it, uid: `sn_${sIdx}_${i}` })), prevOrder.zones?.sniffers || null, (it) => it.uid);
          nextOrder.zones.teams = teamPool.map((it) => it.uid);
          nextOrder.zones.sniffers = snifferList.map((it) => it.uid);
          persistOrder();
          const placements = {};
          const selectedSniffers = new Set();
          let selectedTeamUid = null;
          let checked = false;

          function paintStage3() {
            const unassigned = teamPool.filter((it) => !placements[it.uid]);
            const expectedSniffers = snifferList.filter((s) => s.isSniffer).length;
            const assignedSummary = st.zones
              .map((z) => {
                const count = teamPool.filter((it) => placements[it.uid] === z.id).length;
                return `${z.label}: ${count ? '✓' : '—'}`;
              })
              .join(' · ');
            const snifferNames = snifferList.filter((s) => selectedSniffers.has(s.uid)).map((s) => s.label);

            stageBody.innerHTML = `
              <div style="font-size:0.84rem;font-weight:700;color:var(--gold-dark);margin-bottom:4px;">
                Etapa ${sIdx + 1} de ${stages.length} · ${esc(st.title)}
              </div>
              <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">${esc(st.instruction)}</p>

              <h3 class="stage-subhead">1. Empareja los Equipos de Ejercicios (clic/toque o arrastre)</h3>
              <div class="token-pool" id="team-pool">
                ${
                  unassigned.length
                    ? unassigned
                        .map((it) => `<button type="button" draggable="true" class="chip-item ${selectedTeamUid === it.uid ? 'selected' : ''}" data-uid="${it.uid}">${esc(it.label)}</button>`)
                        .join('')
                    : '<span style="color:var(--muted);font-size:0.86rem;">Todos los equipos emparejados.</span>'
                }
              </div>

              <div class="zones-grid">
                ${st.zones
                  .map((z) => {
                    const placed = teamPool.filter((it) => placements[it.uid] === z.id);
                    return `
                    <div class="zone-box" data-zone="${esc(z.id)}">
                      <div class="zone-title">${esc(z.label)}</div>
                      <div style="font-size:0.78rem;color:var(--muted);margin-bottom:8px;">${esc(z.hint || '')}</div>
                      <div style="display:flex;flex-wrap:wrap;gap:6px;">
                        ${placed.map((it) => `<button type="button" draggable="true" class="chip-item" data-uid="${it.uid}">${esc(it.label)} ✕</button>`).join('')}
                      </div>
                    </div>`;
                  })
                  .join('')}
              </div>

              <div class="stage-subsection">
                <h3 class="stage-subhead">2. Identifica los ${expectedSniffers} Analizadores de Paquetes del Módulo 2</h3>
                <p style="margin:0 0 8px;color:var(--muted);font-size:0.86rem;">
                  Selecciona únicamente los analizadores de paquetes (descarta escáneres de vulnerabilidades, auditoría de contraseñas o integridad).
                </p>
                <div class="analyzer-chip-grid" id="sniffer-grid">
                  ${snifferList
                    .map((s) => {
                      const isSel = selectedSniffers.has(s.uid);
                      let cls = isSel ? 'selected' : '';
                      if (checked) {
                        if (s.isSniffer && isSel) cls = 'correct';
                        else if (!s.isSniffer && isSel) cls = 'wrong';
                        else if (s.isSniffer && !isSel) cls = 'wrong';
                      }
                      return `<button type="button" class="analyzer-toggle ${cls}" data-snuid="${s.uid}" ${checked ? 'disabled' : ''}>
                        <span>${isSel ? '📡' : '▫️'}</span>
                        <span>${esc(s.label)}</span>
                      </button>`;
                    })
                    .join('')}
                </div>
              </div>

              <div class="builder-preview">
                <div class="builder-preview-title">Vista previa de la Etapa 3</div>
                <div style="font-size:0.84rem;color:var(--ink);font-weight:600;">
                  <div><strong>Equipos:</strong> ${esc(assignedSummary)}</div>
                  <div style="margin-top:4px;"><strong>Analizadores seleccionados (${snifferNames.length}/${expectedSniffers}):</strong> ${snifferNames.length ? esc(snifferNames.join(', ')) : 'Ninguno aún'}</div>
                </div>
              </div>

              <div id="st3-fb"></div>
              <div style="margin-top:14px;display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;">
                <button type="button" id="btn-st3-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Limpiar etapa</button>
                <button type="button" id="btn-st3-check" class="btn btn-primary" ${checked || unassigned.length > 0 || selectedSniffers.size === 0 ? 'disabled' : ''}>Verificar Etapa 3</button>
              </div>
            `;

            stageBody.querySelectorAll('.chip-item').forEach((chip) => {
              chip.addEventListener('dragstart', (e) => {
                if (checked) return;
                e.dataTransfer.setData('text/plain', chip.getAttribute('data-uid'));
                chip.classList.add('dragging');
              });
              chip.addEventListener('dragend', () => chip.classList.remove('dragging'));
              chip.addEventListener('click', (e) => {
                if (checked) return;
                e.stopPropagation();
                const uid = chip.getAttribute('data-uid');
                global.ND.SFX.click();
                if (placements[uid]) {
                  delete placements[uid];
                  selectedTeamUid = null;
                } else {
                  selectedTeamUid = selectedTeamUid === uid ? null : uid;
                }
                paintStage3();
              });
            });

            stageBody.querySelectorAll('.zone-box').forEach((box) => {
              box.addEventListener('dragover', (e) => {
                if (checked) return;
                e.preventDefault();
                box.classList.add('drag-over');
              });
              box.addEventListener('dragleave', () => box.classList.remove('drag-over'));
              box.addEventListener('drop', (e) => {
                if (checked) return;
                e.preventDefault();
                box.classList.remove('drag-over');
                const uid = e.dataTransfer.getData('text/plain');
                if (uid) {
                  placements[uid] = box.getAttribute('data-zone');
                  selectedTeamUid = null;
                  global.ND.SFX.click();
                  paintStage3();
                }
              });
              box.addEventListener('click', () => {
                if (checked || !selectedTeamUid) return;
                placements[selectedTeamUid] = box.getAttribute('data-zone');
                selectedTeamUid = null;
                global.ND.SFX.click();
                paintStage3();
              });
            });

            stageBody.querySelectorAll('.analyzer-toggle').forEach((btn) => {
              btn.addEventListener('click', () => {
                if (checked) return;
                const uid = btn.getAttribute('data-snuid');
                global.ND.SFX.click();
                if (selectedSniffers.has(uid)) selectedSniffers.delete(uid);
                else selectedSniffers.add(uid);
                paintStage3();
              });
            });

            document.getElementById('btn-st3-reset').addEventListener('click', () => {
              if (checked) return;
              Object.keys(placements).forEach((k) => delete placements[k]);
              selectedSniffers.clear();
              selectedTeamUid = null;
              global.ND.SFX.click();
              paintStage3();
            });

            document.getElementById('btn-st3-check').addEventListener('click', () => {
              if (checked) return;
              checked = true;
              let teamOk = 0;
              const wrongTeams = [];
              teamPool.forEach((it) => {
                if (placements[it.uid] === it.zone) teamOk++;
                else wrongTeams.push(`${it.label} → ${st.zones.find((z) => z.id === it.zone)?.label}`);
              });

              let truePos = 0;
              let falsePos = 0;
              snifferList.forEach((s) => {
                const sel = selectedSniffers.has(s.uid);
                if (s.isSniffer && sel) truePos++;
                else if (!s.isSniffer && sel) falsePos++;
              });
              const missedSniffers = expectedSniffers - truePos;
              const snifferRatio = Math.max(0, truePos - falsePos) / Math.max(1, expectedSniffers);
              const teamRatio = teamOk / Math.max(1, teamPool.length);
              const stageRatio = teamRatio * 0.5 + snifferRatio * 0.5;
              earnedWeight += stageRatio;

              const totalErrs = wrongTeams.length + falsePos + missedSniffers;
              if (totalErrs === 0) {
                recordCorrect('¡Excelente! Equipos y los 7 analizadores de paquetes identificados con precisión.');
              } else {
                state.errors += totalErrs;
                state.streak = 0;
                global.ND.SFX.wrong();
                errValEl.textContent = String(state.errors);
                streakValEl.textContent = formatStreak(0);
                setGuide('Revisa los equipos y los 7 analizadores oficiales (Wireshark, PCPdump, Ettercap, Kismet, ngrep, ntop, EtherApe).');
              }

              updateHud(sIdx + 1, stages.length, hudLabel);
              paintStage3();
              document.getElementById('st3-fb').innerHTML = `
                <div class="feedback-banner ${totalErrs === 0 ? 'ok' : 'bad'}">
                  <strong>Equipos: ${teamOk}/${teamPool.length} · Analizadores correctos: ${truePos}/${expectedSniffers}${falsePos ? ` (${falsePos} extra incorrecto)` : ''}.</strong>
                  ${wrongTeams.length ? `<div style="margin-top:6px;">Equipos: ${esc(wrongTeams.join(' · '))}</div>` : ''}
                  <div style="margin-top:6px;">Analizadores del Módulo 2: Wireshark, PCPdump, Ettercap, Kismet, ngrep, ntop y EtherApe.</div>
                </div>
                <div style="margin-top:12px;display:flex;justify-content:flex-end;">
                  <button type="button" id="btn-st3-finish" class="btn btn-gold">Finalizar reto →</button>
                </div>
              `;
              document.getElementById('btn-st3-finish').addEventListener('click', () => {
                global.ND.SFX.click();
                goNextStage();
              });
            });
          }

          paintStage3();
        } else if (st.type === 'mcq') {
          const mqId = `${spec.id}_bm_${sIdx}`;
          const norm = normalizeMcq(st, mqId, prevOrder.options?.[mqId] || null);
          nextOrder.options[mqId] = norm.options.map((o) => o.id);
          persistOrder();
          let answered = false;
          const letters = ['A', 'B', 'C', 'D'];
          const evHtml = st.evidence ? `<div class="case-evidence">${esc(st.evidence).replace(/\n/g, '<br>')}</div>` : '';
          stageBody.innerHTML = `
            <div style="font-size:0.84rem;font-weight:700;color:var(--gold-dark);margin-bottom:4px;">
              Etapa ${sIdx + 1} de ${stages.length} · ${esc(st.title)}
            </div>
            ${evHtml}
            <div class="scenario-prompt">${esc(st.prompt)}</div>
            <div class="options-grid">
              ${norm.options.map((opt, oIdx) => `
                <button type="button" class="option-btn" data-oid="${esc(opt.id)}">
                  <span class="option-key">${letters[oIdx] || oIdx + 1}</span>
                  <span>${esc(opt.text)}</span>
                </button>`).join('')}
            </div>
            <div id="bm-fb"></div>
          `;
          stageBody.querySelectorAll('.option-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (answered) return;
              ensureStarted();
              answered = true;
              const chosen = btn.getAttribute('data-oid');
              const { isOk } = gradeMcqOption(norm, chosen);
              stageBody.querySelectorAll('.option-btn').forEach((b) => {
                const bid = b.getAttribute('data-oid');
                b.disabled = true;
                if (bid === norm.correctOptionId) b.classList.add('correct');
                else if (bid === chosen && !isOk) b.classList.add('wrong');
              });
              if (isOk) {
                earnedWeight += 1;
                recordCorrect('Respuesta técnica acertada.');
              } else {
                recordWrong('Revisa la explicación de esta etapa.');
              }
              updateHud(sIdx + 1, stages.length, hudLabel);
              document.getElementById('bm-fb').innerHTML = `
                <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(st.explanation)}</div>
                <div style="margin-top:12px;display:flex;justify-content:flex-end;">
                  <button type="button" id="bm-next" class="btn btn-gold">${sIdx + 1 < stages.length ? 'Siguiente etapa →' : 'Finalizar reto'}</button>
                </div>
              `;
              document.getElementById('bm-next').addEventListener('click', () => {
                global.ND.SFX.click();
                goNextStage();
              });
            });
          });
        } else {
          // Zone classification inside order_and_zones (supports click/tap + drag & drop + live preview)
          const zKey = `oz_${sIdx}`;
          const poolItems = shuffle(st.items.map((it, i) => ({ ...it, uid: `oz_${sIdx}_${i}` })), prevOrder.zones?.[zKey] || null, (it) => it.uid);
          nextOrder.zones[zKey] = poolItems.map((it) => it.uid);
          persistOrder();
          const placements = {};
          let selectedUid = null;
          let checked = false;

          function paintZ() {
            const unassigned = poolItems.filter((it) => !placements[it.uid]);
            const zoneSummary = st.zones
              .map((z) => {
                const count = poolItems.filter((it) => placements[it.uid] === z.id).length;
                return `${z.label}: ${count}`;
              })
              .join(' · ');

            stageBody.innerHTML = `
              <div style="font-size:0.84rem;font-weight:700;color:var(--gold-dark);margin-bottom:4px;">
                Etapa ${sIdx + 1} de ${stages.length} · ${esc(st.title)}
              </div>
              <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">${esc(st.instruction)} (Toca un elemento y la zona destino, o arrástralo).</p>
              <div class="token-pool" id="oz-pool">
                ${
                  unassigned.length
                    ? unassigned
                        .map((it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${it.uid}">${esc(it.label)}</button>`)
                        .join('')
                    : '<span style="color:var(--muted);font-size:0.86rem;">Todos los elementos clasificados.</span>'
                }
              </div>
              <div class="zones-grid">
                ${st.zones
                  .map((z) => {
                    const placed = poolItems.filter((it) => placements[it.uid] === z.id);
                    return `<div class="zone-box" data-zone="${esc(z.id)}">
                      <div class="zone-title">${esc(z.label)}</div>
                      ${z.hint ? `<div style="font-size:0.78rem;color:var(--muted);margin-bottom:8px;">${esc(z.hint)}</div>` : ''}
                      <div style="display:flex;flex-wrap:wrap;gap:6px;">
                        ${placed.map((it) => `<button type="button" draggable="true" class="chip-item" data-uid="${it.uid}">${esc(it.label)} ✕</button>`).join('')}
                      </div>
                    </div>`;
                  })
                  .join('')}
              </div>
              <div class="builder-preview">
                <div class="builder-preview-title">Vista previa de clasificación</div>
                <div style="font-size:0.84rem;font-weight:700;color:var(--green-deep);">${esc(zoneSummary)} · Pendientes: ${unassigned.length}</div>
              </div>
              <div id="oz-fb"></div>
              <div style="margin-top:14px;display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;">
                <button type="button" id="btn-oz-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Limpiar etapa</button>
                <button type="button" id="btn-oz-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar clasificación</button>
              </div>
            `;

            stageBody.querySelectorAll('.chip-item').forEach((chip) => {
              chip.addEventListener('dragstart', (e) => {
                if (checked) return;
                e.dataTransfer.setData('text/plain', chip.getAttribute('data-uid'));
                chip.classList.add('dragging');
              });
              chip.addEventListener('dragend', () => chip.classList.remove('dragging'));
              chip.addEventListener('click', (e) => {
                if (checked) return;
                e.stopPropagation();
                const uid = chip.getAttribute('data-uid');
                if (placements[uid]) {
                  delete placements[uid];
                  selectedUid = null;
                } else {
                  selectedUid = selectedUid === uid ? null : uid;
                }
                global.ND.SFX.click();
                paintZ();
              });
            });

            stageBody.querySelectorAll('.zone-box').forEach((box) => {
              box.addEventListener('dragover', (e) => {
                if (checked) return;
                e.preventDefault();
                box.classList.add('drag-over');
              });
              box.addEventListener('dragleave', () => box.classList.remove('drag-over'));
              box.addEventListener('drop', (e) => {
                if (checked) return;
                e.preventDefault();
                box.classList.remove('drag-over');
                const uid = e.dataTransfer.getData('text/plain');
                if (uid) {
                  placements[uid] = box.getAttribute('data-zone');
                  selectedUid = null;
                  global.ND.SFX.click();
                  paintZ();
                }
              });
              box.addEventListener('click', () => {
                if (checked || !selectedUid) return;
                placements[selectedUid] = box.getAttribute('data-zone');
                selectedUid = null;
                global.ND.SFX.click();
                paintZ();
              });
            });

            document.getElementById('btn-oz-reset').addEventListener('click', () => {
              if (checked) return;
              Object.keys(placements).forEach((k) => delete placements[k]);
              selectedUid = null;
              global.ND.SFX.click();
              paintZ();
            });

            document.getElementById('btn-oz-check').addEventListener('click', () => {
              if (checked) return;
              checked = true;
              let okCount = 0;
              const wrongNames = [];
              poolItems.forEach((it) => {
                if (placements[it.uid] === it.zone) okCount++;
                else wrongNames.push(`${it.label} → ${st.zones.find((z) => z.id === it.zone)?.label}`);
              });
              earnedWeight += okCount / poolItems.length;
              if (okCount === poolItems.length) {
                recordCorrect(`¡Clasificación impecable! (${okCount}/${poolItems.length}).`);
              } else {
                state.errors += poolItems.length - okCount;
                state.streak = 0;
                global.ND.SFX.wrong();
                errValEl.textContent = String(state.errors);
                streakValEl.textContent = formatStreak(0);
              }
              updateHud(sIdx + 1, stages.length, hudLabel);
              document.getElementById('oz-fb').innerHTML = `
                <div class="feedback-banner ${okCount === poolItems.length ? 'ok' : 'bad'}">
                  <strong>Acertaste ${okCount} de ${poolItems.length} elementos.</strong>
                  ${wrongNames.length ? `<div style="margin-top:6px;">Correcciones: ${esc(wrongNames.join(' · '))}</div>` : ''}
                </div>
                <div style="margin-top:12px;display:flex;justify-content:flex-end;">
                  <button type="button" id="btn-oz-next" class="btn btn-gold">${sIdx + 1 < stages.length ? 'Siguiente etapa →' : 'Finalizar reto'}</button>
                </div>
              `;
              document.getElementById('btn-oz-next').addEventListener('click', () => {
                global.ND.SFX.click();
                goNextStage();
              });
            });
          }

          paintZ();
        }
      }

      renderStage();
    }

    // =========================================================================
    // ENGINE 5: CASES (Shuffled stages + shuffled {id, text, isCorrect} options)
    // =========================================================================
    function runCasesEngine() {
      const rawStages = (spec.stages || []).map((st, idx) => {
        const cid = `${spec.id}_cs_${idx}`;
        if (st.type !== 'numeric' && Array.isArray(st.options)) {
          const prevOptIds = prevOrder.options ? prevOrder.options[cid] : null;
          const norm = normalizeMcq(st, cid, prevOptIds);
          nextOrder.options[cid] = norm.options.map((o) => o.id);
          return Object.assign({}, norm, { cid });
        }
        return Object.assign({}, st, { cid });
      });
      const stages = shuffle(rawStages, prevOrder.cases || null, (st) => st.cid);
      nextOrder.cases = stages.map((st) => st.cid);
      persistOrder();

      let sIdx = 0;
      let earnedPoints = 0;

      updateHud(0, stages.length, 'Etapa de Caso');
      emitStep(`Caso 1/${stages.length}`);

      function renderStage() {
        const st = stages[sIdx];
        const cleanTitle = stripNumericStagePrefix(st.title);
        let submitted = false;

        const evidenceHtml = st.evidence
          ? `<div class="case-evidence">${esc(st.evidence).replace(/\n/g, '<br>')}</div>`
          : '';

        const heatmapHtml = st.showHeatmap
          ? `
          <table class="heatmap-table" aria-label="Mapa de calor cualitativo de riesgos">
            <thead>
              <tr><th>Probabilidad \\ Impacto</th><th>1 · Insignificante</th><th>2 · Moderado</th><th>3 · Mayor</th><th>4 · Crítico</th></tr>
            </thead>
            <tbody>
              <tr><th>4 · Muy Alta</th><td class="hm-med">Medio (4)</td><td class="hm-high">Alto (8)</td><td class="hm-crit">Crítico (12)</td><td class="hm-crit">Crítico (16)</td></tr>
              <tr><th>3 · Alta</th><td class="hm-low">Bajo (3)</td><td class="hm-med">Medio (6)</td><td class="hm-high">Alto (9)</td><td class="hm-crit">Crítico (12)</td></tr>
              <tr><th>2 · Media</th><td class="hm-low">Bajo (2)</td><td class="hm-med">Medio (4)</td><td class="hm-med">Medio (6)</td><td class="hm-high">Alto (8)</td></tr>
              <tr><th>1 · Baja</th><td class="hm-low">Bajo (1)</td><td class="hm-low">Bajo (2)</td><td class="hm-low">Bajo (3)</td><td class="hm-med">Medio (4)</td></tr>
            </tbody>
          </table>`
          : '';

        if (st.type === 'numeric') {
          stageBody.innerHTML = `
            <div style="font-size:0.84rem;font-weight:700;color:var(--gold-dark);margin-bottom:6px;">
              Caso ${sIdx + 1} de ${stages.length} · ${esc(cleanTitle)}
            </div>
            <div class="scenario-prompt">${esc(st.prompt)}</div>
            ${evidenceHtml}
            ${heatmapHtml}
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-bottom:14px;">
              ${st.fields
                .map(
                  (f) => `
                <div class="form-field" style="margin:0;">
                  <label for="num-${esc(f.key)}">${esc(f.label)}</label>
                  <input type="number" step="any" id="num-${esc(f.key)}" class="form-input tabular-nums" placeholder="${esc(f.placeholder || '0')}">
                </div>`
                )
                .join('')}
            </div>
            <div id="case-fb"></div>
            <div style="display:flex;justify-content:flex-end;">
              <button type="button" id="btn-case-calc" class="btn btn-primary">Verificar cálculos</button>
            </div>
          `;

          document.getElementById('btn-case-calc').addEventListener('click', () => {
            if (submitted) return;
            submitted = true;
            let okFields = 0;
            const summary = [];
            for (const f of st.fields) {
              const rawVal = Number(document.getElementById(`num-${f.key}`).value);
              const tol = f.tolerance ?? 0.05;
              const isOk = !Number.isNaN(rawVal) && Math.abs(rawVal - f.expected) <= tol;
              if (isOk) okFields++;
              summary.push(`${f.label}: ${isOk ? '✓' : `esperado ${f.expected}`}`);
            }
            const ratio = okFields / st.fields.length;
            earnedPoints += ratio * (100 / stages.length);
            if (okFields === st.fields.length) {
              recordCorrect('Cálculos cuantitativos exactos.');
            } else {
              state.errors += st.fields.length - okFields;
              state.streak = 0;
              global.ND.SFX.wrong();
              errValEl.textContent = String(state.errors);
              streakValEl.textContent = '0';
            }
            updateHud(sIdx + 1, stages.length, 'Etapa de Caso');
            document.getElementById('case-fb').innerHTML = `
              <div class="feedback-banner ${okFields === st.fields.length ? 'ok' : 'bad'}">
                <strong>Resultado (${okFields}/${st.fields.length}):</strong> ${esc(summary.join(' · '))}
                <div style="margin-top:6px;">${esc(st.explanation)}</div>
              </div>
              <div style="margin-top:12px;display:flex;justify-content:flex-end;">
                <button type="button" id="btn-case-next" class="btn btn-gold">${sIdx + 1 < stages.length ? 'Siguiente caso →' : 'Finalizar casos'}</button>
              </div>
            `;
            document.getElementById('btn-case-next').addEventListener('click', () => {
              global.ND.SFX.click();
              sIdx++;
              if (sIdx < stages.length) {
                emitStep(`Caso ${sIdx + 1}/${stages.length}`);
                renderStage();
              } else {
                finishActivity(earnedPoints, `Resolviste los ${stages.length} casos cuantitativos y de mapa de calor.`);
              }
            });
          });
        } else {
          const letters = ['A', 'B', 'C', 'D'];
          const criteriaHtml = Array.isArray(st.criteria)
            ? `<div class="criteria-grid">${st.criteria.map((c) => `<div class="criteria-card"><span>${esc(c.label)}</span><strong>${esc(c.value)}</strong></div>`).join('')}</div>`
            : '';
          stageBody.innerHTML = `
            <div style="font-size:0.84rem;font-weight:700;color:var(--gold-dark);margin-bottom:6px;">
              Etapa ${sIdx + 1} de ${stages.length} · ${esc(cleanTitle)}
            </div>
            ${evidenceHtml}
            ${criteriaHtml}
            ${heatmapHtml}
            <div class="scenario-prompt">${esc(st.prompt)}</div>
            <div class="options-grid">
              ${st.options
                .map(
                  (opt, oIdx) => `
                <button type="button" class="option-btn" data-oid="${esc(opt.id)}">
                  <span class="option-key">${letters[oIdx] || oIdx + 1}</span>
                  <span>${esc(opt.text)}</span>
                </button>`
                )
                .join('')}
            </div>
            <div id="case-fb"></div>
          `;

          stageBody.querySelectorAll('.option-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (submitted) return;
              ensureStarted();
              submitted = true;
              const chosenId = btn.getAttribute('data-oid');
              const { isOk } = gradeMcqOption(st, chosenId);
              stageBody.querySelectorAll('.option-btn').forEach((b) => {
                const bid = b.getAttribute('data-oid');
                b.disabled = true;
                if (bid === st.correctOptionId) b.classList.add('correct');
                else if (bid === chosenId && !isOk) b.classList.add('wrong');
              });
              if (isOk) {
                earnedPoints += 100 / stages.length;
                recordCorrect('Hallazgo auditado correctamente.');
              } else {
                recordWrong('Revisa el marco o indicador técnico en la retroalimentación.');
              }
              updateHud(sIdx + 1, stages.length, 'Etapa de Caso');
              document.getElementById('case-fb').innerHTML = `
                <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
                  <strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(st.explanation)}
                </div>
                <div style="margin-top:12px;display:flex;justify-content:flex-end;">
                  <button type="button" id="btn-case-next" class="btn btn-gold">${sIdx + 1 < stages.length ? 'Siguiente etapa →' : 'Finalizar caso'}</button>
                </div>
              `;
              document.getElementById('btn-case-next').addEventListener('click', () => {
                global.ND.SFX.click();
                sIdx++;
                if (sIdx < stages.length) {
                  emitStep(`Caso ${sIdx + 1}/${stages.length}`);
                  renderStage();
                } else {
                  finishActivity(earnedPoints, `Completaste las ${stages.length} etapas de auditoría e investigación.`);
                }
              });
            });
          });
        }
      }

      renderStage();
    }

    // =========================================================================
    // ENGINE 6: McCUMBER CUBE 3D ARCHITECT (Shuffled cases)
    // =========================================================================
    function runMcCumberEngine() {
      const rawCases = (spec.cases || []).map((c, i) => Object.assign({}, c, { cid: `${spec.id}_mc_${i}` }));
      const cases = shuffle(rawCases, prevOrder.mccumber || null, (c) => c.cid);
      nextOrder.mccumber = cases.map((c) => c.cid);
      persistOrder();

      let cIdx = 0;
      let totalScore = 0;
      const hudLabel = spec.hudLabel || 'Coordenada';

      const goals = [
        { k: 'C', title: 'Confidencialidad', desc: 'Solo usuarios autorizados acceden al dato' },
        { k: 'I', title: 'Integridad', desc: 'El dato se mantiene exacto y sin alteraciones' },
        { k: 'A', title: 'Disponibilidad', desc: 'Acceso oportuno y continuo al servicio' },
      ];
      const states = [
        { k: 'S', title: 'Almacenamiento', desc: 'En reposo (discos, USB, bases, respaldos)' },
        { k: 'T', title: 'Transmisión', desc: 'En tránsito (cables, Wi-Fi, VPN, red)' },
        { k: 'P', title: 'Procesamiento', desc: 'En uso (RAM, CPU, ejecución activa)' },
      ];
      const measures = [
        { k: 'T', title: 'Tecnología', desc: 'Cifrado, firewalls, IDS/IPS, MFA, enlaces' },
        { k: 'P', title: 'Políticas y Prácticas', desc: 'Normas, procedimientos y reglas formales' },
        { k: 'H', title: 'Educación y Concienciación', desc: 'Capacitación y cultura del factor humano' },
      ];

      updateHud(0, cases.length, hudLabel);
      emitStep(`${hudLabel} 1/${cases.length}`);

      function renderCase() {
        const ch = cases[cIdx];
        const cleanCaseTitle = stripNumericStagePrefix(ch.title);
        const pick = { goal: 'C', state: 'S', measure: 'T' };
        let submitted = false;

        function paint() {
          const gObj = goals.find((x) => x.k === pick.goal);
          const sObj = states.find((x) => x.k === pick.state);
          const mObj = measures.find((x) => x.k === pick.measure);

          stageBody.innerHTML = `
            <div style="font-size:0.84rem;font-weight:700;color:var(--gold-dark);margin-bottom:6px;">
              Coordenada ${cIdx + 1} de ${cases.length} · ${esc(cleanCaseTitle)}
            </div>
            <div class="scenario-prompt">${esc(ch.prompt)}</div>

            <div class="cube-stage">
              <div class="cube-visual" aria-label="Representación 3D del Cubo McCumber">
                <div class="cube-badge">CUBO McCUMBER · 3×3×3</div>
                <div class="cube-coord-grid">
                  <div class="cube-face-card">
                    <div class="cube-axis">Eje 1 · Principio CIA</div>
                    <div class="cube-val">${esc(gObj.title)}</div>
                  </div>
                  <div class="cube-face-card">
                    <div class="cube-axis">Eje 2 · Estado de Datos</div>
                    <div class="cube-val">${esc(sObj.title)}</div>
                  </div>
                  <div class="cube-face-card">
                    <div class="cube-axis">Eje 3 · Contramedida</div>
                    <div class="cube-val">${esc(mObj.title)}</div>
                  </div>
                </div>
                <div class="cube-summary-line">Coordenada activa: <strong>[${esc(gObj.title)} × ${esc(sObj.title)} × ${esc(mObj.title)}]</strong></div>
              </div>

              <div class="cube-controls">
                <div class="cvss-metric-card">
                  <h4>1. Objetivo de Seguridad (CIA)</h4>
                  <div class="cube-btn-col">
                    ${goals
                      .map(
                        (g) => `<button type="button" class="cube-opt-btn ${pick.goal === g.k ? 'active' : ''}" data-dim="goal" data-val="${g.k}" ${submitted ? 'disabled' : ''}>
                          <strong>${esc(g.title)}</strong>
                          <span>${esc(g.desc)}</span>
                        </button>`
                      )
                      .join('')}
                  </div>
                </div>
                <div class="cvss-metric-card">
                  <h4>2. Estado de la Información</h4>
                  <div class="cube-btn-col">
                    ${states
                      .map(
                        (s) => `<button type="button" class="cube-opt-btn ${pick.state === s.k ? 'active' : ''}" data-dim="state" data-val="${s.k}" ${submitted ? 'disabled' : ''}>
                          <strong>${esc(s.title)}</strong>
                          <span>${esc(s.desc)}</span>
                        </button>`
                      )
                      .join('')}
                  </div>
                </div>
                <div class="cvss-metric-card">
                  <h4>3. Contramedida Aplicada</h4>
                  <div class="cube-btn-col">
                    ${measures
                      .map(
                        (m) => `<button type="button" class="cube-opt-btn ${pick.measure === m.k ? 'active' : ''}" data-dim="measure" data-val="${m.k}" ${submitted ? 'disabled' : ''}>
                          <strong>${esc(m.title)}</strong>
                          <span>${esc(m.desc)}</span>
                        </button>`
                      )
                      .join('')}
                  </div>
                </div>
              </div>
            </div>

            <div id="cube-fb"></div>
            <div style="display:flex;justify-content:flex-end;margin-top:14px;">
              <button type="button" id="btn-cube-check" class="btn btn-primary" ${submitted ? 'disabled' : ''}>Fijar coordenada 3D</button>
            </div>
          `;

          stageBody.querySelectorAll('.cube-opt-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (submitted) return;
              pick[btn.getAttribute('data-dim')] = btn.getAttribute('data-val');
              global.ND.SFX.click();
              paint();
            });
          });

          document.getElementById('btn-cube-check').addEventListener('click', () => {
            if (submitted) return;
            submitted = true;
            const exp = ch.expected;
            const okG = pick.goal === exp.goal;
            const okS = pick.state === exp.state;
            const okM = pick.measure === exp.measure;
            const hits = (okG ? 1 : 0) + (okS ? 1 : 0) + (okM ? 1 : 0);
            totalScore += (hits / 3) * (100 / cases.length);

            if (hits === 3) {
              recordCorrect('¡Coordenada exacta en las 3 dimensiones del Cubo McCumber!');
            } else {
              state.errors += 3 - hits;
              state.streak = 0;
              global.ND.SFX.wrong();
              errValEl.textContent = String(state.errors);
              streakValEl.textContent = formatStreak(0);
              setGuide('Revisa qué eje falló: Objetivo CIA, Estado del dato o Contramedida.');
            }
            updateHud(cIdx + 1, cases.length, hudLabel);

            const expG = goals.find((x) => x.k === exp.goal)?.title;
            const expS = states.find((x) => x.k === exp.state)?.title;
            const expM = measures.find((x) => x.k === exp.measure)?.title;

            paint();
            document.getElementById('cube-fb').innerHTML = `
              <div class="feedback-banner ${hits === 3 ? 'ok' : 'bad'}">
                <strong>${hits === 3 ? '✓ Coordenada perfecta (3/3 ejes).' : `Acertaste ${hits}/3 ejes.`}</strong>
                <div style="margin-top:4px;">Coordenada correcta: <strong>[${esc(expG)} × ${esc(expS)} × ${esc(expM)}]</strong></div>
                <div style="margin-top:6px;">${esc(ch.explanation)}</div>
              </div>
              <div style="margin-top:12px;display:flex;justify-content:flex-end;">
                <button type="button" id="btn-cube-next" class="btn btn-gold">${cIdx + 1 < cases.length ? 'Siguiente caso →' : 'Finalizar Cubo 3D'}</button>
              </div>
            `;
            document.getElementById('btn-cube-next').addEventListener('click', () => {
              global.ND.SFX.click();
              cIdx++;
              if (cIdx < cases.length) {
                emitStep(`${hudLabel} ${cIdx + 1}/${cases.length}`);
                renderCase();
              } else {
                finishActivity(totalScore, `Configuraste el Cubo McCumber en ${cases.length} escenarios de seguridad.`);
              }
            });
          });
        }

        paint();
      }

      renderCase();
    }

    // =========================================================================
    // ENGINE 7: NIST SP 800-63B PASSWORD FORGE + SHUFFLED POLICY QUIZ
    // =========================================================================
    function runNistForgeEngine() {
      const challenge = spec.forgeChallenge || {};
      const rawQuiz = (spec.quiz || []).map((q, i) => Object.assign({}, q, { qid: `${spec.id}_nq_${i}` }));
      const shuffledQuiz = shuffle(rawQuiz, prevOrder.questions || null, (q) => q.qid);
      const quiz = shuffledQuiz.map((raw) => {
        const prevOptIds = prevOrder.options ? prevOrder.options[raw.qid] : null;
        const norm = normalizeMcq(raw, raw.qid, prevOptIds);
        nextOrder.options[raw.qid] = norm.options.map((o) => o.id);
        return norm;
      });
      nextOrder.questions = quiz.map((q) => q.qid);
      persistOrder();

      const minLen = Number(challenge.minLength || 14);
      const blocked = (challenge.blockedWords || ['password', '123456', 'qwerty', 'admin']).map((w) => w.toLowerCase());
      const totalSteps = 1 + quiz.length;
      let phase = 'forge';
      let qIdx = 0;
      let scoreAcc = 0;

      updateHud(0, totalSteps, 'Validador NIST');
      emitStep('Forja NIST');

      function analyzePwd(pwd) {
        const lenOk = pwd.length >= minLen;
        const lower = pwd.toLowerCase();
        const hasCommon = blocked.some((w) => lower.includes(w));
        const hasSpacesOrPhrase = pwd.trim().split(/\s+/).length >= 3 || pwd.length >= 16;
        const uniqueChars = new Set(pwd.split('')).size;
        const notRepetitive = pwd.length === 0 || (uniqueChars >= Math.min(7, Math.ceil(pwd.length * 0.4)) && !/(.)\1{3,}/.test(pwd));
        const hasMix = /[a-z]/.test(pwd) && (/[A-Z0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/? ]/.test(pwd));

        let pool = 0;
        if (/[a-z]/.test(pwd)) pool += 26;
        if (/[A-Z]/.test(pwd)) pool += 26;
        if (/[0-9]/.test(pwd)) pool += 10;
        if (/[^a-zA-Z0-9\s]/.test(pwd)) pool += 32;
        if (/\s/.test(pwd)) pool += 1;
        const entropy = pwd.length > 0 && pool > 0 ? Math.round(pwd.length * Math.log2(pool)) : 0;

        const allOk = lenOk && !hasCommon && notRepetitive && hasMix && entropy >= 65;
        return { lenOk, hasCommon, hasSpacesOrPhrase, notRepetitive, hasMix, entropy, allOk };
      }

      function renderForge() {
        stageBody.innerHTML = `
          <div style="font-size:0.84rem;font-weight:700;color:var(--gold-dark);margin-bottom:6px;">
            Paso 1 de ${totalSteps} · ${esc(challenge.title || 'Forja de Contraseñas NIST')}
          </div>
          <p style="margin:0 0 12px;color:var(--muted);font-size:0.92rem;">${esc(challenge.instruction)}</p>

          <div class="nist-forge-box">
            <label for="nist-pwd-input" style="display:block;font-weight:800;margin-bottom:6px;color:var(--green-deep);">
              Frase o contraseña de laboratorio (en memoria local, nunca se envía al servidor):
            </label>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <input type="text" id="nist-pwd-input" class="form-input mono" autocomplete="off" spellcheck="false" placeholder="Ej. CafeTostado-SierraNorte-74!" style="flex:1;min-width:220px;" />
              <span class="score-pill none tabular-nums" id="nist-entropy-pill">0 bits</span>
            </div>

            <div class="nist-meter-track"><div class="nist-meter-fill" id="nist-meter-fill"></div></div>

            <ul class="nist-checks" id="nist-checks">
              <li id="chk-len">▫️ Longitud mínima recomendada (${minLen}+ caracteres)</li>
              <li id="chk-dict">▫️ Sin palabras comunes o comprometidas (password, 123456, admin, cisco...)</li>
              <li id="chk-rep">▫️ Sin repeticiones triviales (ej. aaaa, 1111)</li>
              <li id="chk-ent">▫️ Entropía estimada sólida (≥ 65 bits / combinación rica o frase larga)</li>
            </ul>
          </div>

          <div id="nist-forge-fb"></div>
          <div style="display:flex;justify-content:flex-end;margin-top:14px;">
            <button type="button" id="btn-nist-validate" class="btn btn-primary" disabled>Validar frase NIST →</button>
          </div>
        `;

        const inp = document.getElementById('nist-pwd-input');
        const fill = document.getElementById('nist-meter-fill');
        const entPill = document.getElementById('nist-entropy-pill');
        const btnVal = document.getElementById('btn-nist-validate');

        function sync() {
          ensureStarted();
          const val = inp.value;
          const res = analyzePwd(val);
          document.getElementById('chk-len').textContent = `${res.lenOk ? '✅' : '▫️'} Longitud mínima recomendada (${val.length}/${minLen}+ caracteres)`;
          document.getElementById('chk-dict').textContent = `${!res.hasCommon && val.length > 0 ? '✅' : res.hasCommon ? '❌' : '▫️'} Sin palabras comunes o comprometidas`;
          document.getElementById('chk-rep').textContent = `${res.notRepetitive && val.length > 0 ? '✅' : !res.notRepetitive ? '❌' : '▫️'} Sin repeticiones triviales`;
          document.getElementById('chk-ent').textContent = `${res.entropy >= 65 && res.hasMix ? '✅' : '▫️'} Entropía estimada sólida (${res.entropy} / 65+ bits)`;

          const pct = Math.min(100, Math.round((res.entropy / 95) * 100));
          fill.style.width = `${pct}%`;
          fill.style.background = res.allOk ? 'var(--success)' : res.entropy >= 45 ? 'var(--gold)' : 'var(--error)';
          entPill.textContent = `${res.entropy} bits`;
          entPill.className = `score-pill tabular-nums ${res.allOk ? 'high' : res.entropy >= 45 ? 'mid' : 'low'}`;
          btnVal.disabled = !res.allOk;
        }

        inp.addEventListener('input', sync);
        btnVal.addEventListener('click', () => {
          ensureStarted();
          scoreAcc += 100 / totalSteps;
          recordCorrect('¡Frase aprobada bajo criterios NIST SP 800-63B!');
          updateHud(1, totalSteps, 'Validador NIST');
          phase = 'quiz';
          emitStep(`Quiz NIST 1/${quiz.length}`);
          renderQuiz();
        });
      }

      function renderQuiz() {
        const q = quiz[qIdx];
        let answered = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div style="font-size:0.84rem;font-weight:700;color:var(--gold-dark);margin-bottom:6px;">
            Paso ${2 + qIdx} de ${totalSteps} · Criterio NIST SP 800-63B
          </div>
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options
              .map(
                (opt, oIdx) => `
              <button type="button" class="option-btn" data-oid="${esc(opt.id)}">
                <span class="option-key">${letters[oIdx] || oIdx + 1}</span>
                <span>${esc(opt.text)}</span>
              </button>`
              )
              .join('')}
          </div>
          <div id="nist-q-fb"></div>
          <div id="nist-q-next" style="margin-top:14px;display:none;justify-content:flex-end;">
            <button type="button" id="btn-nist-next" class="btn btn-gold">${qIdx + 1 < quiz.length ? 'Siguiente →' : 'Finalizar Forja NIST'}</button>
          </div>
        `;

        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (answered) return;
            ensureStarted();
            answered = true;
            const chosenId = btn.getAttribute('data-oid');
            const { isOk: ok } = gradeMcqOption(q, chosenId);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosenId && !ok) b.classList.add('wrong');
            });
            if (ok) {
              scoreAcc += 100 / totalSteps;
              recordCorrect('Criterio NIST aplicado correctamente.');
            } else {
              recordWrong('Revisa el estándar moderno NIST SP 800-63B.');
            }
            updateHud(2 + qIdx, totalSteps, 'Validador NIST');
            document.getElementById('nist-q-fb').innerHTML = `
              <div class="feedback-banner ${ok ? 'ok' : 'bad'}"><strong>${ok ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
            `;
            document.getElementById('nist-q-next').style.display = 'flex';
            document.getElementById('btn-nist-next').addEventListener('click', () => {
              global.ND.SFX.click();
              qIdx++;
              if (qIdx < quiz.length) {
                emitStep(`Quiz NIST ${qIdx + 1}/${quiz.length}`);
                renderQuiz();
              } else {
                finishActivity(scoreAcc, 'Completaste la Forja de Contraseñas y evaluación NIST SP 800-63B.');
              }
            });
          });
        });
      }

      if (phase === 'forge') renderForge();
    }
  }

  global.ND_ENGINES = { mount, calcCvss31Base };
})(window);
