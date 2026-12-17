(function (global) {
  'use strict';

  const registry = (global.ND_C2_ENGINES = global.ND_C2_ENGINES || {});

  function shuffleTaggedMcq(rawList, answerIdx, prefix, prevOrder, nextOrder, shuffle) {
    const tagged = (rawList || []).map((text, idx) => ({
      oid: `${prefix}_${idx}`,
      text: String(text),
      isCorrect: idx === answerIdx,
    }));
    const shuffled = shuffle(tagged, prevOrder.options?.[prefix] || null, (o) => o.oid);
    nextOrder.options[prefix] = shuffled.map((o) => o.oid);
    const correctObj = shuffled.find((o) => o.isCorrect);
    return {
      options: shuffled,
      correctOid: correctObj ? correctObj.oid : null,
      correctText: correctObj ? correctObj.text : '',
    };
  }

  // =========================================================================
  // 1. PRIORIZADOR DE ALERTAS SOC / NOCTURNO (`c5_alert_prioritizer`)
  //    Para: m9_analista (Syslog, DNS, ICMP, P2P, Tor) & m10_soc (Snort, Zeek, NetFlow 02:15 a.m.)
  // =========================================================================
  registry.c5_alert_prioritizer = function runC5AlertPrioritizer(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const rawRounds = (spec.rounds || []).map((r, i) => ({ ...r, rid: `${spec.id}_r_${i}` }));
    const rounds = shuffle(rawRounds, prevOrder.questions || null, (r) => r.rid);
    nextOrder.questions = rounds.map((r) => r.rid);
    persistOrder();

    let idx = 0;
    let correctCount = 0;
    const hudLabel = spec.hudLabel || 'Turno SOC';
    updateHud(0, rounds.length, hudLabel);
    emitStep(`${hudLabel} 1/${rounds.length}`);

    function render() {
      const round = rounds[idx];
      const taggedAlerts = (round.alerts || []).map((a, i) => ({
        ...a,
        aid: `${round.rid}_a_${i}`,
      }));
      const alerts = shuffle(taggedAlerts, prevOrder.options?.[round.rid] || null, (a) => a.aid);
      nextOrder.options[round.rid] = alerts.map((a) => a.aid);
      persistOrder();

      let answered = false;

      stageBody.innerHTML = `
        <div class="c2-kicker">Incidente ${idx + 1} de ${rounds.length} · ${esc(round.kicker || 'Consola de Alertas')}</div>
        <div class="scenario-prompt">${esc(round.prompt)}</div>
        ${round.context ? `<div class="case-evidence mono">${esc(round.context)}</div>` : ''}
        <p style="margin:8px 0 4px;font-size:0.86rem;color:var(--muted);">
          Selecciona la alerta con <strong>mayor prioridad real de contención</strong> (evalúa impacto, señal vs ruido y visibilidad):
        </p>
        <div class="c5-alert-list">
          ${alerts.map((al, aIdx) => `
            <button type="button" class="c5-alert-row" data-aid="${esc(al.aid)}">
              <div class="c5-alert-meta">
                <span class="option-key">${aIdx + 1}</span>
                <span class="c5-sev-tag ${esc(al.sevClass || 'med')}">${esc(al.source || 'SENSOR')} · ${esc(al.timestamp || '02:15 UTC')}</span>
                <span class="mono" style="color:var(--muted);">${esc(al.tuple || '')}</span>
              </div>
              <div style="font-weight:700;font-size:0.94rem;">${esc(al.title)}</div>
              <div class="mono" style="font-size:0.8rem;color:var(--muted);">${esc(al.detail)}</div>
            </button>
          `).join('')}
        </div>
        <div id="c5-prio-fb"></div>
        <div class="c2-next-row" id="c5-prio-next-wrap" style="display:none;">
          <button type="button" id="c5-prio-next" class="btn btn-gold">
            ${idx + 1 < rounds.length ? 'Siguiente turno →' : 'Finalizar turno SOC'}
          </button>
        </div>
      `;

      stageBody.querySelectorAll('.c5-alert-row').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (answered) return;
          ensureStarted();
          answered = true;
          const chosenAid = btn.getAttribute('data-aid');
          const chosenObj = alerts.find((a) => a.aid === chosenAid);
          const correctObj = alerts.find((a) => a.isPriority === true);
          const isOk = Boolean(chosenObj && correctObj && chosenObj.aid === correctObj.aid);

          stageBody.querySelectorAll('.c5-alert-row').forEach((b) => {
            const bid = b.getAttribute('data-aid');
            b.disabled = true;
            if (correctObj && bid === correctObj.aid) b.classList.add('correct');
            else if (bid === chosenAid && !isOk) b.classList.add('wrong');
          });

          if (isOk) {
            correctCount++;
            recordCorrect(round.successGuide || 'Priorización SOC exacta.');
          } else {
            recordWrong(round.failGuide || 'Observa cuál alerta implica riesgo activo real vs ruido normal.');
          }

          updateHud(idx + 1, rounds.length, hudLabel);
          document.getElementById('c5-prio-fb').innerHTML = `
            <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
              <strong>${isOk ? '✓ Prioridad correcta:' : '✗ Prioridad incorrecta:'}</strong> ${esc(round.explanation)}
            </div>
          `;
          document.getElementById('c5-prio-next-wrap').style.display = 'flex';
          document.getElementById('c5-prio-next').addEventListener('click', () => {
            sfx.click();
            idx++;
            if (idx < rounds.length) {
              emitStep(`${hudLabel} ${idx + 1}/${rounds.length}`);
              render();
            } else {
              const score = Math.round((correctCount / Math.max(1, rounds.length)) * 100);
              finishActivity(score, `Priorizaste correctamente ${correctCount} de ${rounds.length} bloques de alertas.`);
            }
          });
        });
      });
    }

    render();
  };

  // =========================================================================
  // 2. SELECTOR DE REGLAS SIN ROMPER SERVICIO (`c5_rule_selector`)
  //    Para: m9_filtrado (Reglas de detección/IPS/DNS sin interrumpir producción)
  // =========================================================================
  registry.c5_rule_selector = function runC5RuleSelector(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const rawCases = (spec.cases || []).map((c, i) => ({ ...c, cid: `${spec.id}_f_${i}` }));
    const cases = shuffle(rawCases, prevOrder.questions || null, (c) => c.cid);
    nextOrder.questions = cases.map((c) => c.cid);
    persistOrder();

    let idx = 0;
    let correctCount = 0;
    updateHud(0, cases.length, 'Regla Segura');
    emitStep(`Regla 1/${cases.length}`);

    function render() {
      const ch = cases[idx];
      const q = shuffleTaggedMcq(ch.rules, ch.answer, ch.cid, prevOrder, nextOrder, shuffle);
      persistOrder();
      let answered = false;
      const letters = ['A', 'B', 'C', 'D'];

      stageBody.innerHTML = `
        <div class="c2-kicker">Escenario ${idx + 1} de ${cases.length} · ${esc(ch.protocol || 'Política de Detección')}</div>
        <div class="scenario-prompt">${esc(ch.prompt)}</div>
        <div class="case-evidence">
          <div><strong>Servicio crítico en producción:</strong> ${esc(ch.service)}</div>
          <div style="margin-top:4px;"><strong>Amenaza observada:</strong> ${esc(ch.threat)}</div>
        </div>
        <p style="margin:8px 0 6px;font-size:0.86rem;color:var(--muted);">
          Elige la regla o control que <strong>detecta/neutraliza el abuso sin provocar indisponibilidad del servicio legítimo</strong>:
        </p>
        <div class="options-grid">
          ${q.options.map((opt, oIdx) => `
            <button type="button" class="option-btn" data-oid="${esc(opt.oid)}">
              <span class="option-key">${letters[oIdx] || oIdx + 1}</span>
              <span class="mono" style="font-size:0.88rem;">${esc(opt.text)}</span>
            </button>
          `).join('')}
        </div>
        <div id="c5-rule-fb"></div>
        <div class="c2-next-row" id="c5-rule-next-wrap" style="display:none;">
          <button type="button" id="c5-rule-next" class="btn btn-gold">
            ${idx + 1 < cases.length ? 'Siguiente escenario →' : 'Finalizar calibración'}
          </button>
        </div>
      `;

      stageBody.querySelectorAll('.option-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (answered) return;
          ensureStarted();
          answered = true;
          const chosenId = btn.getAttribute('data-oid');
          const chosen = q.options.find((o) => o.oid === chosenId);
          const isOk = Boolean(chosen && q.correctOid && chosen.oid === q.correctOid && chosen.isCorrect);

          stageBody.querySelectorAll('.option-btn').forEach((b) => {
            const bid = b.getAttribute('data-oid');
            b.disabled = true;
            if (bid === q.correctOid) b.classList.add('correct');
            else if (bid === chosenId && !isOk) b.classList.add('wrong');
          });

          if (isOk) {
            correctCount++;
            recordCorrect('Regla equilibrada: amenaza mitigada y servicio 100% operativo.');
          } else {
            recordWrong('Cuidado: esa opción rompe el servicio legítimo o deja ciego al SOC.');
          }

          updateHud(idx + 1, cases.length, 'Regla Segura');
          document.getElementById('c5-rule-fb').innerHTML = `
            <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
              <strong>${isOk ? '✓ Decisión segura:' : '✗ Impacto no deseado:'}</strong> ${esc(ch.explanation)}
            </div>
          `;
          document.getElementById('c5-rule-next-wrap').style.display = 'flex';
          document.getElementById('c5-rule-next').addEventListener('click', () => {
            sfx.click();
            idx++;
            if (idx < cases.length) {
              emitStep(`Regla ${idx + 1}/${cases.length}`);
              render();
            } else {
              const score = Math.round((correctCount / Math.max(1, cases.length)) * 100);
              finishActivity(score, `Seleccionaste ${correctCount} de ${cases.length} reglas sin interrumpir la continuidad del negocio.`);
            }
          });
        });
      });
    }

    render();
  };

  // =========================================================================
  // 3. INVESTIGACIÓN PROGRESIVA POR PISTAS + REPORTE EJECUTIVO (`c5_clue_investigation`)
  //    Para: m9_tunel (5 pistas exfiltración) & m10_filtracion (pistas + reporte ejecutivo)
  // =========================================================================
  registry.c5_clue_investigation = function runC5ClueInvestigation(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const clues = spec.clues || [];
    const reportFields = spec.reportFields || [];
    const hasReport = reportFields.length > 0;
    const totalSteps = clues.length + (hasReport ? 1 : 0);

    let stepIdx = 0;
    let clueScoreSum = 0;
    const findings = [];

    const hudLabel = spec.hudLabel || 'Pistas';
    updateHud(0, totalSteps, hudLabel);
    emitStep(`Pista 1/${totalSteps}`);

    function renderClue() {
      const cl = clues[stepIdx];
      const prefix = `${spec.id}_cl_${stepIdx}`;
      const q = shuffleTaggedMcq(cl.options, cl.answer, prefix, prevOrder, nextOrder, shuffle);
      persistOrder();
      let answered = false;
      const letters = ['A', 'B', 'C', 'D'];

      stageBody.innerHTML = `
        <div class="c5-clue-stepper">
          ${clues.map((_, i) => `
            <span class="c5-clue-step ${i < stepIdx ? 'done' : i === stepIdx ? 'active' : ''}">
              ${i < stepIdx ? '✓ ' : ''}Pista ${i + 1}
            </span>
          `).join('')}
          ${hasReport ? `<span class="c5-clue-step">Reporte Ejecutivo</span>` : ''}
        </div>
        <div class="c2-kicker">Pista ${stepIdx + 1} de ${clues.length} · ${esc(cl.title)}</div>
        <div class="case-evidence mono">${esc(cl.evidence)}</div>
        ${findings.length ? `
          <div style="font-size:0.82rem;color:var(--muted);margin-bottom:10px;">
            <strong>Evidencia confirmada previa:</strong> ${esc(findings.join(' · '))}
          </div>
        ` : ''}
        <div class="scenario-prompt">${esc(cl.prompt)}</div>
        <div class="options-grid">
          ${q.options.map((opt, oIdx) => `
            <button type="button" class="option-btn" data-oid="${esc(opt.oid)}">
              <span class="option-key">${letters[oIdx] || oIdx + 1}</span>
              <span>${esc(opt.text)}</span>
            </button>
          `).join('')}
        </div>
        <div id="c5-clue-fb"></div>
        <div class="c2-next-row" id="c5-clue-next-wrap" style="display:none;">
          <button type="button" id="c5-clue-next" class="btn btn-gold">
            ${stepIdx + 1 < clues.length ? `Desbloquear Pista ${stepIdx + 2} →` : hasReport ? 'Armar Reporte Ejecutivo →' : 'Cerrar investigación'}
          </button>
        </div>
      `;

      stageBody.querySelectorAll('.option-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (answered) return;
          ensureStarted();
          answered = true;
          const chosenId = btn.getAttribute('data-oid');
          const chosen = q.options.find((o) => o.oid === chosenId);
          const isOk = Boolean(chosen && q.correctOid && chosen.oid === q.correctOid && chosen.isCorrect);

          stageBody.querySelectorAll('.option-btn').forEach((b) => {
            const bid = b.getAttribute('data-oid');
            b.disabled = true;
            if (bid === q.correctOid) b.classList.add('correct');
            else if (bid === chosenId && !isOk) b.classList.add('wrong');
          });

          if (isOk) {
            clueScoreSum += 1;
            recordCorrect(`Pista ${stepIdx + 1} validada con éxito.`);
          } else {
            recordWrong(`Revisa la evidencia de la Pista ${stepIdx + 1}.`);
          }
          if (cl.findingSummary) findings.push(cl.findingSummary);

          updateHud(stepIdx + 1, totalSteps, hudLabel);
          document.getElementById('c5-clue-fb').innerHTML = `
            <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
              <strong>${isOk ? '✓ Hallazgo confirmado:' : '✗ Interpretación errónea:'}</strong> ${esc(cl.explanation)}
            </div>
          `;
          document.getElementById('c5-clue-next-wrap').style.display = 'flex';
          document.getElementById('c5-clue-next').addEventListener('click', () => {
            sfx.click();
            stepIdx++;
            if (stepIdx < clues.length) {
              emitStep(`Pista ${stepIdx + 1}/${totalSteps}`);
              renderClue();
            } else if (hasReport) {
              emitStep('Reporte Ejecutivo');
              renderReport();
            } else {
              const score = Math.round((clueScoreSum / Math.max(1, totalSteps)) * 100);
              finishActivity(score, `Completaste la investigación forense en ${clues.length} pistas (${clueScoreSum}/${clues.length} acertadas).`);
            }
          });
        });
      });
    }

    function renderReport() {
      const preparedFields = reportFields.map((rf, i) => {
        const prefix = `${spec.id}_rep_${i}`;
        const q = shuffleTaggedMcq(rf.options, rf.answer, prefix, prevOrder, nextOrder, shuffle);
        return { ...rf, ...q, idx: i };
      });
      persistOrder();

      let submitted = false;

      stageBody.innerHTML = `
        <div class="c5-clue-stepper">
          ${clues.map((_, i) => `<span class="c5-clue-step done">✓ Pista ${i + 1}</span>`).join('')}
          <span class="c5-clue-step active">Reporte Ejecutivo</span>
        </div>
        <div class="c2-kicker">Cierre del Incidente · Reporte Ejecutivo para Dirección y CSIRT</div>
        <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
          Con base en todas las pistas recolectadas, completa cada campo del reporte ejecutivo oficial:
        </p>
        ${findings.length ? `
          <div class="case-evidence">
            <strong>Cadena de evidencia recolectada:</strong> ${esc(findings.join(' · '))}
          </div>
        ` : ''}
        <div class="c5-report-grid">
          ${preparedFields.map((f) => `
            <div class="c5-report-field">
              <label for="rep-sel-${f.idx}">${esc(f.label)}</label>
              <select id="rep-sel-${f.idx}" class="form-input">
                <option value="">-- Selecciona conclusión --</option>
                ${f.options.map((o) => `<option value="${esc(o.oid)}">${esc(o.text)}</option>`).join('')}
              </select>
            </div>
          `).join('')}
        </div>
        <div id="c5-rep-fb"></div>
        <div class="c2-next-row">
          <button type="button" id="c5-rep-submit" class="btn btn-primary">Emitir Reporte Ejecutivo</button>
        </div>
      `;

      document.getElementById('c5-rep-submit').addEventListener('click', () => {
        if (submitted) return;
        ensureStarted();
        const chosenValues = preparedFields.map((f) => document.getElementById(`rep-sel-${f.idx}`).value);
        if (chosenValues.some((v) => !v)) {
          sfx.wrong();
          document.getElementById('c5-rep-fb').innerHTML = '<div class="feedback-banner bad">Completa todos los campos del reporte ejecutivo antes de emitirlo.</div>';
          return;
        }
        submitted = true;
        let repOk = 0;
        const corrections = [];
        preparedFields.forEach((f, i) => {
          const sel = document.getElementById(`rep-sel-${f.idx}`);
          sel.disabled = true;
          const isFieldOk = chosenValues[i] === f.correctOid;
          if (isFieldOk) {
            repOk++;
          } else {
            corrections.push(`${f.label}: ${f.correctText}`);
          }
        });

        const repFraction = repOk / Math.max(1, preparedFields.length);
        if (repOk === preparedFields.length) {
          recordCorrect('Reporte ejecutivo 100% preciso y accionable.');
        } else {
          recordWrong(`Acertaste ${repOk}/${preparedFields.length} campos del reporte.`);
        }

        updateHud(totalSteps, totalSteps, hudLabel);
        const totalScore = Math.round(((clueScoreSum + repFraction) / Math.max(1, totalSteps)) * 100);
        document.getElementById('c5-rep-fb').innerHTML = `
          <div class="feedback-banner ${repOk === preparedFields.length ? 'ok' : 'bad'}">
            <strong>Reporte evaluado: ${repOk}/${preparedFields.length} campos exactos.</strong>
            ${corrections.length ? `<div style="margin-top:6px;">Correcciones: ${esc(corrections.join(' · '))}</div>` : ''}
          </div>
          <div class="c2-next-row">
            <button type="button" id="c5-rep-finish" class="btn btn-gold">Ver resultado final →</button>
          </div>
        `;
        document.getElementById('c5-rep-submit').disabled = true;
        document.getElementById('c5-rep-finish').addEventListener('click', () => {
          sfx.click();
          finishActivity(totalScore, `Completaste las ${clues.length} pistas (${clueScoreSum}/${clues.length}) y el reporte ejecutivo (${repOk}/${preparedFields.length}).`);
        });
      });
    }

    renderClue();
  };

  // =========================================================================
  // 4. CONSOLA SGUIL TRIAGE (`c5_sguil_triage`)
  //    Para: m11_triage (Leer ST, CNT, sensor y transcript en Sguil)
  // =========================================================================
  registry.c5_sguil_triage = function runC5SguilTriage(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const rawCases = (spec.cases || []).map((c, i) => ({ ...c, cid: `${spec.id}_sg_${i}` }));
    const cases = shuffle(rawCases, prevOrder.questions || null, (c) => c.cid);
    nextOrder.questions = cases.map((c) => c.cid);
    persistOrder();

    let idx = 0;
    let correctCount = 0;
    updateHud(0, cases.length, 'Sguil');
    emitStep(`Sguil 1/${cases.length}`);

    function render() {
      const ch = cases[idx];
      const q = shuffleTaggedMcq(ch.options, ch.answer, ch.cid, prevOrder, nextOrder, shuffle);
      persistOrder();
      let answered = false;
      let showTranscript = false;
      const letters = ['A', 'B', 'C', 'D'];

      function paint() {
        stageBody.innerHTML = `
          <div class="c2-kicker">Cola Sguil · Evento ${idx + 1} de ${cases.length}</div>
          <div class="c5-sguil-wrap">
            <table class="c5-sguil-table">
              <thead>
                <tr>
                  <th>ST</th>
                  <th>CNT</th>
                  <th>Sensor</th>
                  <th>Event ID</th>
                  <th>Date/Time</th>
                  <th>Src IP:Port</th>
                  <th>Dst IP:Port</th>
                  <th>Alert Message</th>
                </tr>
              </thead>
              <tbody>
                ${(ch.queueRows || []).map((row) => `
                  <tr class="${row.focus ? 'sguil-target' : ''}">
                    <td>${esc(row.st)}</td>
                    <td>${esc(String(row.cnt))}</td>
                    <td>${esc(row.sensor)}</td>
                    <td>${esc(row.eid)}</td>
                    <td>${esc(row.time)}</td>
                    <td>${esc(row.src)}</td>
                    <td>${esc(row.dst)}</td>
                    <td>${esc(row.msg)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
            <span style="font-size:0.82rem;color:var(--muted);">
              <strong>Referencia Sguil:</strong> ST = Estado (RT tiempo real, C1..C7 categorizado, NA sin acción) · CNT = Eventos agrupados · Sensor = Interfaz/Segmento.
            </span>
            <button type="button" id="c5-sguil-tx" class="btn btn-outline btn-sm">
              ${showTranscript ? 'Ocultar Transcript (TCP)' : '🔍 Ver Transcript / Payload'}
            </button>
          </div>
          ${showTranscript ? `<div class="case-evidence mono">${esc(ch.transcript || 'Sin transcript adicional.')}</div>` : ''}
          <div class="scenario-prompt">${esc(ch.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((opt, oIdx) => `
              <button type="button" class="option-btn" data-oid="${esc(opt.oid)}">
                <span class="option-key">${letters[oIdx] || oIdx + 1}</span>
                <span>${esc(opt.text)}</span>
              </button>
            `).join('')}
          </div>
          <div id="c5-sg-fb"></div>
          <div class="c2-next-row" id="c5-sg-next-wrap" style="display:none;">
            <button type="button" id="c5-sg-next" class="btn btn-gold">
              ${idx + 1 < cases.length ? 'Siguiente evento Sguil →' : 'Finalizar triage Sguil'}
            </button>
          </div>
        `;

        const txBtn = document.getElementById('c5-sguil-tx');
        txBtn.addEventListener('click', () => {
          ensureStarted();
          sfx.click();
          showTranscript = !showTranscript;
          if (!answered) {
            paint();
          } else {
            txBtn.textContent = showTranscript ? 'Ocultar Transcript (TCP)' : '🔍 Ver Transcript / Payload';
            const existing = stageBody.querySelector('.c5-tx-inline');
            if (existing) existing.remove();
            if (showTranscript) {
              const div = document.createElement('div');
              div.className = 'case-evidence mono c5-tx-inline';
              div.textContent = ch.transcript || '';
              document.getElementById('c5-sg-fb').before(div);
            }
          }
        });

        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (answered) return;
            ensureStarted();
            answered = true;
            const chosenId = btn.getAttribute('data-oid');
            const chosen = q.options.find((o) => o.oid === chosenId);
            const isOk = Boolean(chosen && q.correctOid && chosen.oid === q.correctOid && chosen.isCorrect);

            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOid) b.classList.add('correct');
              else if (bid === chosenId && !isOk) b.classList.add('wrong');
            });

            if (isOk) {
              correctCount++;
              recordCorrect('Triage Sguil preciso.');
            } else {
              recordWrong('Analiza con atención ST, CNT, dirección del sensor y payload.');
            }

            updateHud(idx + 1, cases.length, 'Sguil');
            document.getElementById('c5-sg-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
                <strong>${isOk ? '✓ Triage correcto:' : '✗ Triage incorrecto:'}</strong> ${esc(ch.explanation)}
              </div>
            `;
            document.getElementById('c5-sg-next-wrap').style.display = 'flex';
            document.getElementById('c5-sg-next').addEventListener('click', () => {
              sfx.click();
              idx++;
              if (idx < cases.length) {
                emitStep(`Sguil ${idx + 1}/${cases.length}`);
                render();
              } else {
                const score = Math.round((correctCount / Math.max(1, cases.length)) * 100);
                finishActivity(score, `Resolviste ${correctCount} de ${cases.length} eventos en la consola Sguil.`);
              }
            });
          });
        });
      }

      paint();
    }

    render();
  };

  // =========================================================================
  // 5. MATRIZ DE CLASIFICACIÓN VP / FP / FN (`c5_verdict_matrix`)
  //    Para: m11_clasificacion (Clasificar alerta en VP/FP/FN + evidencia)
  // =========================================================================
  registry.c5_verdict_matrix = function runC5VerdictMatrix(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const rawCases = (spec.cases || []).map((c, i) => ({ ...c, cid: `${spec.id}_vm_${i}` }));
    const cases = shuffle(rawCases, prevOrder.questions || null, (c) => c.cid);
    nextOrder.questions = cases.map((c) => c.cid);
    persistOrder();

    let idx = 0;
    let earned = 0;
    updateHud(0, cases.length, 'Alertas');
    emitStep(`Alerta 1/${cases.length}`);

    function render() {
      const ch = cases[idx];
      const verdictTagged = shuffle(
        [
          { id: 'VP', label: 'VP · Verdadero Positivo (Alerta disparada y ataque real)' },
          { id: 'FP', label: 'FP · Falso Positivo (Alerta disparada, tráfico benigno)' },
          { id: 'FN', label: 'FN · Falso Negativo (Sin alerta ante amenaza real)' },
        ],
        prevOrder.options?.[`${ch.cid}_v`] || null,
        (v) => v.id
      );
      nextOrder.options[`${ch.cid}_v`] = verdictTagged.map((v) => v.id);

      const evQ = shuffleTaggedMcq(ch.evidenceOptions, ch.evidenceAnswer, `${ch.cid}_ev`, prevOrder, nextOrder, shuffle);
      persistOrder();

      let selectedVerdict = null;
      let selectedEv = null;
      let checked = false;

      function paint() {
        stageBody.innerHTML = `
          <div class="c2-kicker">Caso ${idx + 1} de ${cases.length} · Evaluación de Alertas</div>
          <div class="scenario-prompt">${esc(ch.title)}</div>
          <div class="case-evidence mono">${esc(ch.telemetry)}</div>

          <h3 class="stage-subhead">1. Clasifica la naturaleza de la detección</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin-bottom:14px;">
            ${verdictTagged.map((v) => {
              let cls = selectedVerdict === v.id ? 'selected' : '';
              if (checked) {
                if (v.id === ch.verdict) cls = 'correct';
                else if (v.id === selectedVerdict) cls = 'wrong';
              }
              return `<button type="button" class="option-btn ${cls}" data-verdict="${esc(v.id)}" ${checked ? 'disabled' : ''}>
                <span class="option-key">${esc(v.id)}</span>
                <span style="font-size:0.86rem;">${esc(v.label.replace(/^(VP|FP|FN)\s*·\s*/, ''))}</span>
              </button>`;
            }).join('')}
          </div>

          <h3 class="stage-subhead">2. Selecciona la evidencia técnica y acción SOC adecuada</h3>
          <div class="options-grid">
            ${evQ.options.map((opt, oIdx) => {
              let cls = selectedEv === opt.oid ? 'selected' : '';
              if (checked) {
                if (opt.oid === evQ.correctOid) cls = 'correct';
                else if (opt.oid === selectedEv) cls = 'wrong';
              }
              return `<button type="button" class="option-btn ${cls}" data-ev="${esc(opt.oid)}" ${checked ? 'disabled' : ''}>
                <span class="option-key">${oIdx + 1}</span>
                <span>${esc(opt.text)}</span>
              </button>`;
            }).join('')}
          </div>

          <div id="c5-vm-fb"></div>
          <div class="c2-next-row">
            ${!checked ? `<button type="button" id="c5-vm-check" class="btn btn-primary" ${!selectedVerdict || !selectedEv ? 'disabled' : ''}>Validar clasificación</button>` : ''}
            ${checked ? `<button type="button" id="c5-vm-next" class="btn btn-gold">${idx + 1 < cases.length ? 'Siguiente alerta →' : 'Finalizar clasificación'}</button>` : ''}
          </div>
        `;

        if (!checked) {
          stageBody.querySelectorAll('[data-verdict]').forEach((b) => {
            b.addEventListener('click', () => {
              ensureStarted();
              sfx.click();
              selectedVerdict = b.getAttribute('data-verdict');
              paint();
            });
          });
          stageBody.querySelectorAll('[data-ev]').forEach((b) => {
            b.addEventListener('click', () => {
              ensureStarted();
              sfx.click();
              selectedEv = b.getAttribute('data-ev');
              paint();
            });
          });
          document.getElementById('c5-vm-check').addEventListener('click', () => {
            if (!selectedVerdict || !selectedEv || checked) return;
            ensureStarted();
            checked = true;
            const vOk = selectedVerdict === ch.verdict;
            const eOk = selectedEv === evQ.correctOid;
            const pts = (vOk ? 0.5 : 0) + (eOk ? 0.5 : 0);
            earned += pts;

            if (vOk && eOk) {
              recordCorrect(`¡Exacto! ${ch.verdict} justificado con evidencia.`);
            } else {
              recordWrong(`Esperado: ${ch.verdict} con la evidencia correcta.`);
            }
            updateHud(idx + 1, cases.length, 'Alertas');
            paint();
            document.getElementById('c5-vm-fb').innerHTML = `
              <div class="feedback-banner ${vOk && eOk ? 'ok' : 'bad'}">
                <strong>${vOk && eOk ? '✓ Evaluación completa:' : `Clasificación: ${vOk ? '✓' : '✗'} (${ch.verdict}) · Evidencia: ${eOk ? '✓' : '✗'}`}</strong>
                <div style="margin-top:4px;">${esc(ch.explanation)}</div>
              </div>
            `;
            document.getElementById('c5-vm-next').addEventListener('click', () => {
              sfx.click();
              idx++;
              if (idx < cases.length) {
                emitStep(`Alerta ${idx + 1}/${cases.length}`);
                render();
              } else {
                const score = Math.round((earned / Math.max(1, cases.length)) * 100);
                finishActivity(score, `Evaluaste ${cases.length} alertas clasificándolas en VP, FP y FN con evidencia.`);
              }
            });
          });
        }
      }

      paint();
    }

    render();
  };

  // =========================================================================
  // 6. CONSTRUCTOR PASO A PASO DE REGLA SNORT (`c5_snort_builder`)
  //    Para: m11_regla (Construir firma Snort anti-ransomware paso a paso)
  // =========================================================================
  registry.c5_snort_builder = function runC5SnortBuilder(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const steps = spec.steps || [];
    let sIdx = 0;
    let correctCount = 0;
    const ruleTokens = {
      header: 'alert tcp $HOME_NET any -> $EXTERNAL_NET any',
      flow: '...',
      payload: '...',
      meta: '...',
    };

    updateHud(0, steps.length, 'Paso Snort');
    emitStep(`Snort 1/${steps.length}`);

    function render() {
      const st = steps[sIdx];
      const prefix = `${spec.id}_sn_${sIdx}`;
      const q = shuffleTaggedMcq(st.options, st.answer, prefix, prevOrder, nextOrder, shuffle);
      persistOrder();
      let answered = false;
      const letters = ['A', 'B', 'C', 'D'];

      const previewRule = `${ruleTokens.header} (${ruleTokens.flow}; ${ruleTokens.payload}; ${ruleTokens.meta};)`;

      stageBody.innerHTML = `
        <div class="c2-kicker">Paso ${sIdx + 1} de ${steps.length} · ${esc(st.title)}</div>
        <div class="c5-snort-bar">
          <div class="c5-snort-label">Vista previa de firma Snort anti-ransomware</div>
          <div id="c5-snort-preview-code">${esc(previewRule)}</div>
        </div>
        ${st.evidence ? `<div class="case-evidence mono">${esc(st.evidence)}</div>` : ''}
        <div class="scenario-prompt">${esc(st.prompt)}</div>
        <div class="options-grid">
          ${q.options.map((opt, oIdx) => `
            <button type="button" class="option-btn" data-oid="${esc(opt.oid)}">
              <span class="option-key">${letters[oIdx] || oIdx + 1}</span>
              <span class="mono" style="font-size:0.86rem;">${esc(opt.text)}</span>
            </button>
          `).join('')}
        </div>
        <div id="c5-snort-fb"></div>
        <div class="c2-next-row" id="c5-snort-next-wrap" style="display:none;">
          <button type="button" id="c5-snort-next" class="btn btn-gold">
            ${sIdx + 1 < steps.length ? 'Aplicar y continuar →' : 'Desplegar firma Snort'}
          </button>
        </div>
      `;

      stageBody.querySelectorAll('.option-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (answered) return;
          ensureStarted();
          answered = true;
          const chosenId = btn.getAttribute('data-oid');
          const chosen = q.options.find((o) => o.oid === chosenId);
          const isOk = Boolean(chosen && q.correctOid && chosen.oid === q.correctOid && chosen.isCorrect);

          stageBody.querySelectorAll('.option-btn').forEach((b) => {
            const bid = b.getAttribute('data-oid');
            b.disabled = true;
            if (bid === q.correctOid) b.classList.add('correct');
            else if (bid === chosenId && !isOk) b.classList.add('wrong');
          });

          if (st.slot && st.slotValue) {
            ruleTokens[st.slot] = st.slotValue;
            const prevEl = document.getElementById('c5-snort-preview-code');
            if (prevEl) {
              prevEl.textContent = `${ruleTokens.header} (${ruleTokens.flow}; ${ruleTokens.payload}; ${ruleTokens.meta};)`;
            }
          }

          if (isOk) {
            correctCount++;
            recordCorrect(`Bloque ${st.title} integrado en la firma Snort.`);
          } else {
            recordWrong('Revisa la sintaxis Snort oficial para evitar falsos positivos o reglas inválidas.');
          }

          updateHud(sIdx + 1, steps.length, 'Paso Snort');
          document.getElementById('c5-snort-fb').innerHTML = `
            <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
              <strong>${isOk ? '✓ Bloque válido:' : '✗ Error de firma:'}</strong> ${esc(st.explanation)}
            </div>
          `;
          document.getElementById('c5-snort-next-wrap').style.display = 'flex';
          document.getElementById('c5-snort-next').addEventListener('click', () => {
            sfx.click();
            sIdx++;
            if (sIdx < steps.length) {
              emitStep(`Snort ${sIdx + 1}/${steps.length}`);
              render();
            } else {
              const score = Math.round((correctCount / Math.max(1, steps.length)) * 100);
              finishActivity(score, `Construiste la firma Snort anti-ransomware con ${correctCount}/${steps.length} bloques exactos.`);
            }
          });
        });
      });
    }

    render();
  };

  // =========================================================================
  // 7. CONSTRUCTOR PASO A PASO DE ACL CISCO IOS (`c5_acl_builder`)
  //    Para: m4_armar_acl (Wildcards, orden secuencial y vista previa Cisco IOS)
  // =========================================================================
  registry.c5_acl_builder = function runC5AclBuilder(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const steps = spec.steps || [];
    let sIdx = 0;
    let correctCount = 0;
    const aclLines = {
      header: 'Router(config)# ip access-list extended CLINICA_ACL',
      ace1: ' ! (ACE 10 pendiente: bloqueo específico con wildcard)',
      ace2: ' ! (ACE 20 pendiente: permiso de servicio autorizado)',
      ace3: ' ! (ACE 30 pendiente: tráfico general / retorno)',
      apply: ' ! (Pendiente: aplicar en interfaz in/out)',
    };

    updateHud(0, steps.length, 'Paso ACL');
    emitStep(`ACL 1/${steps.length}`);

    function formatCliPreview() {
      return [aclLines.header, aclLines.ace1, aclLines.ace2, aclLines.ace3, aclLines.apply].join('\n');
    }

    function render() {
      const st = steps[sIdx];
      const prefix = `${spec.id}_acl_${sIdx}`;
      const q = shuffleTaggedMcq(st.options, st.answer, prefix, prevOrder, nextOrder, shuffle);
      persistOrder();
      let answered = false;
      const letters = ['A', 'B', 'C', 'D'];

      stageBody.innerHTML = `
        <div class="c2-kicker">Paso ${sIdx + 1} de ${steps.length} · ${esc(st.title)}</div>
        <div class="c5-snort-bar">
          <div class="c5-snort-label">Vista previa Cisco IOS CLI en vivo</div>
          <pre id="c5-acl-preview-code" style="margin:0;white-space:pre-wrap;font-family:inherit;">${esc(formatCliPreview())}</pre>
        </div>
        ${st.evidence ? `<div class="case-evidence mono">${esc(st.evidence)}</div>` : ''}
        <div class="scenario-prompt">${esc(st.prompt)}</div>
        <div class="options-grid">
          ${q.options.map((opt, oIdx) => `
            <button type="button" class="option-btn" data-oid="${esc(opt.oid)}">
              <span class="option-key">${letters[oIdx] || oIdx + 1}</span>
              <span class="mono" style="font-size:0.86rem;">${esc(opt.text)}</span>
            </button>
          `).join('')}
        </div>
        <div id="c5-acl-fb"></div>
        <div class="c2-next-row" id="c5-acl-next-wrap" style="display:none;">
          <button type="button" id="c5-acl-next" class="btn btn-gold">
            ${sIdx + 1 < steps.length ? 'Aplicar sentencia y seguir →' : 'Validar ACL completa'}
          </button>
        </div>
      `;

      stageBody.querySelectorAll('.option-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (answered) return;
          ensureStarted();
          answered = true;
          const chosenId = btn.getAttribute('data-oid');
          const chosen = q.options.find((o) => o.oid === chosenId);
          const isOk = Boolean(chosen && q.correctOid && chosen.oid === q.correctOid && chosen.isCorrect);

          stageBody.querySelectorAll('.option-btn').forEach((b) => {
            const bid = b.getAttribute('data-oid');
            b.disabled = true;
            if (bid === q.correctOid) b.classList.add('correct');
            else if (bid === chosenId && !isOk) b.classList.add('wrong');
          });

          if (st.slot && st.slotValue) {
            aclLines[st.slot] = st.slotValue;
            const prevEl = document.getElementById('c5-acl-preview-code');
            if (prevEl) prevEl.textContent = formatCliPreview();
          }

          if (isOk) {
            correctCount++;
            recordCorrect(`Sentencia Cisco IOS aplicada correctamente (${st.title}).`);
          } else {
            recordWrong('Revisa la máscara wildcard, el orden de evaluación o el sentido inbound/outbound.');
          }

          updateHud(sIdx + 1, steps.length, 'Paso ACL');
          document.getElementById('c5-acl-fb').innerHTML = `
            <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
              <strong>${isOk ? '✓ Sentencia válida:' : '✗ Error de configuración:'}</strong> ${esc(st.explanation)}
            </div>
          `;
          document.getElementById('c5-acl-next-wrap').style.display = 'flex';
          document.getElementById('c5-acl-next').addEventListener('click', () => {
            sfx.click();
            sIdx++;
            if (sIdx < steps.length) {
              emitStep(`ACL ${sIdx + 1}/${steps.length}`);
              render();
            } else {
              const score = Math.round((correctCount / Math.max(1, steps.length)) * 100);
              finishActivity(score, `Construiste la ACL Cisco IOS paso a paso con ${correctCount}/${steps.length} decisiones exactas.`);
            }
          });
        });
      });
    }

    render();
  };

  // =========================================================================
  // 8. CONSTRUCTOR PASO A PASO DE ZPF CISCO IOS (`c5_zpf_builder`)
  //    Para: m6_armar (Zonas, class-map, policy-map, zone-pair e interfaces)
  // =========================================================================
  registry.c5_zpf_builder = function runC5ZpfBuilder(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const steps = spec.steps || [];
    let sIdx = 0;
    let correctCount = 0;
    const zpfLines = {
      zones: '! Paso 1 pendiente: crear zonas de seguridad (zone security)',
      cmap: '! Paso 2 pendiente: class-map type inspect match-any',
      pmap: '! Paso 3 pendiente: policy-map type inspect + acción',
      zpair: '! Paso 4 pendiente: zone-pair security source -> destination',
      ifaces: '! Paso 5 pendiente: asignar zone-member security a interfaces',
    };

    updateHud(0, steps.length, 'Paso ZPF');
    emitStep(`ZPF 1/${steps.length}`);

    function formatZpfPreview() {
      return [zpfLines.zones, zpfLines.cmap, zpfLines.pmap, zpfLines.zpair, zpfLines.ifaces].join('\n');
    }

    function render() {
      const st = steps[sIdx];
      const prefix = `${spec.id}_zpf_${sIdx}`;
      const q = shuffleTaggedMcq(st.options, st.answer, prefix, prevOrder, nextOrder, shuffle);
      persistOrder();
      let answered = false;
      const letters = ['A', 'B', 'C', 'D'];

      stageBody.innerHTML = `
        <div class="c2-kicker">Paso ${sIdx + 1} de ${steps.length} · ${esc(st.title)}</div>
        <div class="c5-snort-bar">
          <div class="c5-snort-label">Configuración Cisco IOS Zone-Based Policy Firewall (en vivo)</div>
          <pre id="c5-zpf-preview-code" style="margin:0;white-space:pre-wrap;font-family:inherit;">${esc(formatZpfPreview())}</pre>
        </div>
        ${st.evidence ? `<div class="case-evidence mono">${esc(st.evidence)}</div>` : ''}
        <div class="scenario-prompt">${esc(st.prompt)}</div>
        <div class="options-grid">
          ${q.options.map((opt, oIdx) => `
            <button type="button" class="option-btn" data-oid="${esc(opt.oid)}">
              <span class="option-key">${letters[oIdx] || oIdx + 1}</span>
              <span class="mono" style="font-size:0.84rem;white-space:pre-wrap;">${esc(opt.text)}</span>
            </button>
          `).join('')}
        </div>
        <div id="c5-zpf-fb"></div>
        <div class="c2-next-row" id="c5-zpf-next-wrap" style="display:none;">
          <button type="button" id="c5-zpf-next" class="btn btn-gold">
            ${sIdx + 1 < steps.length ? 'Aplicar bloque IOS y seguir →' : 'Validar arquitectura ZPF'}
          </button>
        </div>
      `;

      stageBody.querySelectorAll('.option-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (answered) return;
          ensureStarted();
          answered = true;
          const chosenId = btn.getAttribute('data-oid');
          const chosen = q.options.find((o) => o.oid === chosenId);
          const isOk = Boolean(chosen && q.correctOid && chosen.oid === q.correctOid && chosen.isCorrect);

          stageBody.querySelectorAll('.option-btn').forEach((b) => {
            const bid = b.getAttribute('data-oid');
            b.disabled = true;
            if (bid === q.correctOid) b.classList.add('correct');
            else if (bid === chosenId && !isOk) b.classList.add('wrong');
          });

          if (st.slot && st.slotValue) {
            zpfLines[st.slot] = st.slotValue;
            const prevEl = document.getElementById('c5-zpf-preview-code');
            if (prevEl) prevEl.textContent = formatZpfPreview();
          }

          if (isOk) {
            correctCount++;
            recordCorrect(`Bloque ${st.title} configurado correctamente en Cisco IOS ZPF.`);
          } else {
            recordWrong('Revisa la jerarquía oficial ZPF: Zonas → class-map → policy-map → zone-pair → zone-member.');
          }

          updateHud(sIdx + 1, steps.length, 'Paso ZPF');
          document.getElementById('c5-zpf-fb').innerHTML = `
            <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
              <strong>${isOk ? '✓ Bloque ZPF válido:' : '✗ Error de sintaxis/orden ZPF:'}</strong> ${esc(st.explanation)}
            </div>
          `;
          document.getElementById('c5-zpf-next-wrap').style.display = 'flex';
          document.getElementById('c5-zpf-next').addEventListener('click', () => {
            sfx.click();
            sIdx++;
            if (sIdx < steps.length) {
              emitStep(`ZPF ${sIdx + 1}/${steps.length}`);
              render();
            } else {
              const score = Math.round((correctCount / Math.max(1, steps.length)) * 100);
              finishActivity(score, `Configuraste el firewall ZPF en Cisco IOS con ${correctCount}/${steps.length} bloques exactos.`);
            }
          });
        });
      });
    }

    render();
  };
})(window);
