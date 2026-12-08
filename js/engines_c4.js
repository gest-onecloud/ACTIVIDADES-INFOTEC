(function (global) {
  'use strict';

  const registry = (global.ND_C2_ENGINES = global.ND_C2_ENGINES || {});

  function shuffleOptionsWithIds(rawList, answerIdx, prefix, prevOrder, nextOrder, shuffle) {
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
  // 1. C4 M1 · CLASIFICADOR DE DOMINIOS Y AMENAZAS (`c4_domain_classifier`)
  // =========================================================================
  registry.c4_domain_classifier = function runC4DomainClassifier(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const items = shuffle(
      (spec.items || []).map((it, i) => ({ ...it, uid: `dom_${i}` })),
      prevOrder.zones?.items || null,
      (it) => it.uid
    );
    nextOrder.zones.items = items.map((it) => it.uid);

    const zones = shuffle(
      (spec.zones || []).map((z) => ({ ...z })),
      prevOrder.zones?.bins || null,
      (z) => z.id
    );
    nextOrder.zones.bins = zones.map((z) => z.id);
    persistOrder();

    const placements = {};
    let selectedUid = null;
    let checked = false;

    updateHud(0, items.length, 'Clasificador');
    emitStep(`Dominios 0/${items.length}`);

    function render() {
      const unassigned = items.filter((it) => !placements[it.uid]);
      const assignedCount = items.length - unassigned.length;

      stageBody.innerHTML = `
        <div class="c2-kicker">Clasificador de Dominios y Amenazas · ${assignedCount}/${items.length} asignados</div>
        <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
          Selecciona o arrastra cada escenario de riesgo hacia su categoría oficial de amenaza o dominio operativo:
        </p>
        <div class="token-pool">
          ${unassigned.length
            ? unassigned.map((it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${esc(it.uid)}">${esc(it.label)}</button>`).join('')
            : '<span style="font-size:0.86rem;color:var(--muted);">Todos los escenarios fueron asignados. Presiona "Verificar clasificación".</span>'}
        </div>
        <div class="c4-zones-dense">
          ${zones.map((z) => {
            const placed = items.filter((it) => placements[it.uid] === z.id);
            return `
              <div class="zone-box" data-zone="${esc(z.id)}">
                <div class="zone-title">${esc(z.label)}</div>
                <div style="font-size:0.77rem;color:var(--muted);margin-bottom:8px;">${esc(z.hint)}</div>
                <div style="display:flex;flex-direction:column;gap:6px;">
                  ${placed.map((it) => {
                    const isRight = it.zone === z.id;
                    const cls = checked ? (isRight ? 'correct' : 'wrong') : '';
                    const mark = checked ? (isRight ? '✓ ' : '✕ ') : '✕ ';
                    return `<button type="button" class="chip-item ${cls}" data-uid="${esc(it.uid)}" ${checked ? 'disabled' : ''}>${mark}${esc(it.label)}</button>`;
                  }).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div id="dom-fb"></div>
        <div class="c2-next-row">
          <button type="button" id="dom-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
          <button type="button" id="dom-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar clasificación</button>
        </div>
      `;

      stageBody.querySelectorAll('.chip-item[data-uid]').forEach((chip) => {
        chip.addEventListener('dragstart', (e) => {
          ensureStarted();
          if (e.dataTransfer) e.dataTransfer.setData('text/plain', chip.getAttribute('data-uid'));
        });
        chip.addEventListener('click', (e) => {
          if (checked) return;
          ensureStarted();
          e.stopPropagation();
          const uid = chip.getAttribute('data-uid');
          if (placements[uid]) {
            delete placements[uid];
            selectedUid = null;
          } else {
            selectedUid = selectedUid === uid ? null : uid;
          }
          sfx.click();
          render();
        });
      });

      stageBody.querySelectorAll('.zone-box[data-zone]').forEach((box) => {
        box.addEventListener('dragover', (e) => {
          e.preventDefault();
          box.classList.add('drag-over');
        });
        box.addEventListener('dragleave', () => box.classList.remove('drag-over'));
        box.addEventListener('drop', (e) => {
          e.preventDefault();
          box.classList.remove('drag-over');
          if (checked) return;
          ensureStarted();
          const uid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
          if (uid) {
            placements[uid] = box.getAttribute('data-zone');
            selectedUid = null;
            sfx.click();
            render();
          }
        });
        box.addEventListener('click', () => {
          if (checked || !selectedUid) return;
          ensureStarted();
          placements[selectedUid] = box.getAttribute('data-zone');
          selectedUid = null;
          sfx.click();
          render();
        });
      });

      document.getElementById('dom-reset').addEventListener('click', () => {
        if (checked) return;
        ensureStarted();
        Object.keys(placements).forEach((k) => delete placements[k]);
        selectedUid = null;
        sfx.click();
        render();
      });

      document.getElementById('dom-check').addEventListener('click', () => {
        if (checked || unassigned.length > 0) return;
        ensureStarted();
        checked = true;
        let ok = 0;
        items.forEach((it) => {
          if (placements[it.uid] === it.zone) ok++;
        });
        const pct = Math.round((ok / items.length) * 100);
        if (ok === items.length) {
          recordCorrect('¡Excelente! Clasificaste los 8 dominios y amenazas sin errores.');
        } else {
          recordWrong(`Acertaste ${ok} de ${items.length} escenarios. Revisa las marcas ✕ para reforzar cada dominio.`);
        }
        updateHud(items.length, items.length, 'Clasificador');
        emitStep(`Resultado ${ok}/${items.length}`);
        render();
        document.getElementById('dom-fb').innerHTML = `
          <div class="feedback-banner ${ok === items.length ? 'ok' : 'bad'}">
            <strong>Resultado (${ok}/${items.length}):</strong> ${ok === items.length ? 'Todos los escenarios quedaron en su dominio correcto.' : 'Los elementos marcados con ✕ pertenecen a otra categoría de riesgo.'}
          </div>
          <div class="c2-next-row">
            <button type="button" id="dom-finish" class="btn btn-gold">Ver resultado final</button>
          </div>
        `;
        document.getElementById('dom-finish').addEventListener('click', () => {
          sfx.click();
          finishActivity(pct, `Clasificaste correctamente ${ok} de ${items.length} escenarios de amenazas y dominios.`);
        });
      });
    }

    render();
  };

  // =========================================================================
  // 2. C4 M1 · SIMULADOR DE INGENIERÍA SOCIAL @APOLLO (`c4_apollo_sim`)
  // =========================================================================
  registry.c4_apollo_sim = function runC4ApolloSim(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const cases = shuffle(
      (spec.cases || []).map((c, idx) => {
        const cid = `${spec.id}_ap_${idx}`;
        const tac = shuffleOptionsWithIds(c.tacticOptions, c.tacticAnswer, `${cid}_tac`, prevOrder, nextOrder, shuffle);
        const def = shuffleOptionsWithIds(c.defenseOptions, c.defenseAnswer, `${cid}_def`, prevOrder, nextOrder, shuffle);
        return { ...c, cid, tac, def };
      }),
      prevOrder.questions || null,
      (c) => c.cid
    );
    nextOrder.questions = cases.map((c) => c.cid);
    persistOrder();

    let idx = 0;
    let scoreAcc = 0;
    updateHud(0, cases.length, 'Casos @Apollo');
    emitStep(`Caso 1/${cases.length}`);

    function renderCase() {
      const c = cases[idx];
      let pickTac = null;
      let pickDef = null;
      let graded = false;
      const letters = ['A', 'B', 'C', 'D'];

      function paint() {
        stageBody.innerHTML = `
          <div class="c2-kicker">Expediente ${idx + 1} de ${cases.length} · Investigación @Apollo · ${esc(c.technique)}</div>
          <div class="c4-dossier-card">
            <div class="c4-dossier-meta">
              <span>Vector: ${esc(c.channel)}</span>
              <span aria-hidden="true">·</span>
              <span>Objetivo: ${esc(c.target)}</span>
            </div>
            <div class="scenario-prompt" style="margin-bottom:6px;">${esc(c.narrative)}</div>
            <div style="font-size:0.84rem;color:var(--muted);"><strong>Pista observada:</strong> ${esc(c.clue)}</div>
          </div>

          <div class="c4-two-col">
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">1. Táctica psicológica o técnica aplicada</div>
              <div class="options-grid">
                ${c.tac.options.map((o, i) => {
                  let cls = pickTac === o.oid ? 'selected' : '';
                  let prefix = letters[i];
                  if (graded) {
                    if (o.oid === c.tac.correctOid) { cls = 'correct'; prefix = '✓'; }
                    else if (o.oid === pickTac) { cls = 'wrong'; prefix = '✕'; }
                    else { cls = ''; }
                  }
                  return `<button type="button" class="option-btn ${cls}" data-tac-oid="${esc(o.oid)}" ${graded ? 'disabled' : ''}>
                    <span class="option-key">${prefix}</span>
                    <span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>

            <div class="c4-subpanel">
              <div class="c4-subpanel-title">2. Medida de defensa efectiva</div>
              <div class="options-grid">
                ${c.def.options.map((o, i) => {
                  let cls = pickDef === o.oid ? 'selected' : '';
                  let prefix = letters[i];
                  if (graded) {
                    if (o.oid === c.def.correctOid) { cls = 'correct'; prefix = '✓'; }
                    else if (o.oid === pickDef) { cls = 'wrong'; prefix = '✕'; }
                    else { cls = ''; }
                  }
                  return `<button type="button" class="option-btn ${cls}" data-def-oid="${esc(o.oid)}" ${graded ? 'disabled' : ''}>
                    <span class="option-key">${prefix}</span>
                    <span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
          </div>

          <div id="ap-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="ap-check" class="btn btn-primary" ${graded || !pickTac || !pickDef ? 'disabled' : ''}>Evaluar caso @Apollo</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-tac-oid]').forEach((b) => {
          b.addEventListener('click', () => {
            if (graded) return;
            ensureStarted();
            pickTac = b.getAttribute('data-tac-oid');
            sfx.click();
            paint();
          });
        });
        stageBody.querySelectorAll('[data-def-oid]').forEach((b) => {
          b.addEventListener('click', () => {
            if (graded) return;
            ensureStarted();
            pickDef = b.getAttribute('data-def-oid');
            sfx.click();
            paint();
          });
        });

        document.getElementById('ap-check').addEventListener('click', () => {
          if (graded || !pickTac || !pickDef) return;
          ensureStarted();
          graded = true;
          const tacOk = pickTac === c.tac.correctOid;
          const defOk = pickDef === c.def.correctOid;
          const earned = ((tacOk ? 0.5 : 0) + (defOk ? 0.5 : 0)) * (100 / cases.length);
          scoreAcc += earned;

          if (tacOk && defOk) {
            recordCorrect(`Caso ${c.technique} resuelto al 100%: táctica y defensa correctas.`);
          } else {
            recordWrong(`Revisa la táctica o la defensa recomendada para ${c.technique}.`);
          }
          updateHud(idx + 1, cases.length, 'Casos @Apollo');
          paint();
          document.getElementById('ap-fb').innerHTML = `
            <div class="feedback-banner ${tacOk && defOk ? 'ok' : 'bad'}">
              <strong>${tacOk && defOk ? '✓ Análisis completo:' : '✗ Detalle a corregir:'}</strong> ${esc(c.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="ap-next" class="btn btn-gold">${idx + 1 < cases.length ? 'Siguiente expediente →' : 'Finalizar Simulador @Apollo'}</button>
            </div>
          `;
          document.getElementById('ap-next').addEventListener('click', () => {
            sfx.click();
            idx++;
            if (idx < cases.length) {
              emitStep(`Caso ${idx + 1}/${cases.length}`);
              renderCase();
            } else {
              finishActivity(scoreAcc, 'Analizaste los 6 escenarios @Apollo de ingeniería social identificando tácticas de manipulación y controles de defensa.');
            }
          });
        });
      }

      paint();
    }

    renderCase();
  };

  // =========================================================================
  // 3. C4 M1 · ARQUITECTO DE MALWARE Y ATAQUES WEB (`c4_malware_architect`)
  // =========================================================================
  registry.c4_malware_architect = function runC4MalwareArchitect(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const rounds = (spec.rounds || []).map((r, rIdx) => {
      const rows = shuffle(
        (r.rows || []).map((row, i) => ({ ...row, uid: `mw_${rIdx}_${i}` })),
        prevOrder.zones?.[`r${rIdx}_rows`] || null,
        (x) => x.uid
      );
      const behChips = shuffle(
        rows.map((x) => ({ uid: x.uid, text: x.behavior })),
        prevOrder.order?.[`r${rIdx}_beh`] || null,
        (x) => x.uid
      );
      const defChips = shuffle(
        rows.map((x) => ({ uid: x.uid, text: x.defense })),
        prevOrder.order?.[`r${rIdx}_def`] || null,
        (x) => x.uid
      );
      nextOrder.zones[`r${rIdx}_rows`] = rows.map((x) => x.uid);
      nextOrder.order[`r${rIdx}_beh`] = behChips.map((x) => x.uid);
      nextOrder.order[`r${rIdx}_def`] = defChips.map((x) => x.uid);
      return { title: r.title, rows, behChips, defChips };
    });
    persistOrder();

    let roundIdx = 0;
    let totalChecks = 0;
    let totalCorrect = 0;
    rounds.forEach((r) => { totalChecks += r.rows.length * 2; });

    updateHud(0, rounds.length, 'Arquitecto');
    emitStep(`Bloque 1/${rounds.length}`);

    function renderRound() {
      const r = rounds[roundIdx];
      const behMap = {};
      const defMap = {};
      let activeSlot = null; // { kind: 'beh'|'def', rowUid }
      let selectedChip = null; // { kind: 'beh'|'def', uid }
      let checked = false;

      function paint() {
        const usedBeh = new Set(Object.values(behMap));
        const usedDef = new Set(Object.values(defMap));
        const availBeh = r.behChips.filter((c) => !usedBeh.has(c.uid));
        const availDef = r.defChips.filter((c) => !usedDef.has(c.uid));
        const allFilled = availBeh.length === 0 && availDef.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">Bloque ${roundIdx + 1} de ${rounds.length} · ${esc(r.title)}</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Para cada mecanismo, enlaza su <strong>Comportamiento técnico</strong> y su <strong>Medida de defensa</strong> (haz clic en una ficha y luego en su casilla correspondiente, o viceversa; clic en una casilla llena para devolver la ficha).
          </p>

          <div class="c4-two-col">
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">Fichas · Comportamiento técnico (${availBeh.length} pendientes)</div>
              <div class="token-pool" style="margin-bottom:0;">
                ${availBeh.length
                  ? availBeh.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedChip && selectedChip.kind === 'beh' && selectedChip.uid === c.uid ? 'selected' : ''}" data-pick-kind="beh" data-pick-uid="${esc(c.uid)}" ${checked ? 'disabled' : ''}>${esc(c.text)}</button>`).join('')
                  : '<span style="font-size:0.82rem;color:var(--muted);">Todos los comportamientos asignados.</span>'}
              </div>
            </div>
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">Fichas · Medida de defensa (${availDef.length} pendientes)</div>
              <div class="token-pool" style="margin-bottom:0;">
                ${availDef.length
                  ? availDef.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedChip && selectedChip.kind === 'def' && selectedChip.uid === c.uid ? 'selected' : ''}" data-pick-kind="def" data-pick-uid="${esc(c.uid)}" ${checked ? 'disabled' : ''}>${esc(c.text)}</button>`).join('')
                  : '<span style="font-size:0.82rem;color:var(--muted);">Todas las defensas asignadas.</span>'}
              </div>
            </div>
          </div>

          <div>
            ${r.rows.map((row) => {
              const bUid = behMap[row.uid];
              const dUid = defMap[row.uid];
              const bObj = bUid ? r.behChips.find((x) => x.uid === bUid) : null;
              const dObj = dUid ? r.defChips.find((x) => x.uid === dUid) : null;
              const bOk = checked && bUid === row.uid;
              const dOk = checked && dUid === row.uid;
              const bCls = checked ? (bOk ? 'ok' : 'bad') : bObj ? 'filled' : (activeSlot && activeSlot.kind === 'beh' && activeSlot.rowUid === row.uid ? 'active-target' : '');
              const dCls = checked ? (dOk ? 'ok' : 'bad') : dObj ? 'filled' : (activeSlot && activeSlot.kind === 'def' && activeSlot.rowUid === row.uid ? 'active-target' : '');

              return `
                <div class="c4-arch-row">
                  <div class="c4-arch-mech">
                    <span>${esc(row.name)}</span>
                    <small style="color:var(--muted);font-weight:600;font-size:0.74rem;">${esc(row.category)}</small>
                  </div>
                  <button type="button" class="c4-slot-btn ${bCls}" data-slot-kind="beh" data-row-uid="${esc(row.uid)}" ${checked ? 'disabled' : ''}>
                    ${bObj ? `${checked ? (bOk ? '✓ ' : '✕ ') : ''}${esc(bObj.text)}` : '+ Asignar comportamiento técnico'}
                  </button>
                  <button type="button" class="c4-slot-btn ${dCls}" data-slot-kind="def" data-row-uid="${esc(row.uid)}" ${checked ? 'disabled' : ''}>
                    ${dObj ? `${checked ? (dOk ? '✓ ' : '✕ ') : ''}${esc(dObj.text)}` : '+ Asignar medida de defensa'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>

          <div id="mw-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="mw-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar bloque</button>
            <button type="button" id="mw-check" class="btn btn-primary" ${!allFilled || checked ? 'disabled' : ''}>Verificar arquitectura</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-pick-kind]').forEach((btn) => {
          btn.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) {
              e.dataTransfer.setData('text/plain', JSON.stringify({
                kind: btn.getAttribute('data-pick-kind'),
                uid: btn.getAttribute('data-pick-uid'),
              }));
            }
          });
          btn.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const kind = btn.getAttribute('data-pick-kind');
            const uid = btn.getAttribute('data-pick-uid');
            if (activeSlot && activeSlot.kind === kind) {
              if (kind === 'beh') behMap[activeSlot.rowUid] = uid;
              else defMap[activeSlot.rowUid] = uid;
              activeSlot = null;
              selectedChip = null;
            } else {
              selectedChip = { kind, uid };
            }
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-slot-kind]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => {
            e.preventDefault();
            slot.classList.add('active-target');
          });
          slot.addEventListener('dragleave', () => slot.classList.remove('active-target'));
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            slot.classList.remove('active-target');
            if (checked) return;
            ensureStarted();
            try {
              const payload = JSON.parse(e.dataTransfer.getData('text/plain') || '{}');
              const sKind = slot.getAttribute('data-slot-kind');
              const rowUid = slot.getAttribute('data-row-uid');
              if (payload.kind === sKind && payload.uid) {
                if (sKind === 'beh') behMap[rowUid] = payload.uid;
                else defMap[rowUid] = payload.uid;
                selectedChip = null;
                activeSlot = null;
                sfx.click();
                paint();
              }
            } catch {}
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const sKind = slot.getAttribute('data-slot-kind');
            const rowUid = slot.getAttribute('data-row-uid');
            const mapRef = sKind === 'beh' ? behMap : defMap;
            if (selectedChip && selectedChip.kind === sKind) {
              mapRef[rowUid] = selectedChip.uid;
              selectedChip = null;
              activeSlot = null;
            } else if (mapRef[rowUid]) {
              delete mapRef[rowUid];
              activeSlot = null;
            } else {
              activeSlot = { kind: sKind, rowUid };
            }
            sfx.click();
            paint();
          });
        });

        document.getElementById('mw-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(behMap).forEach((k) => delete behMap[k]);
          Object.keys(defMap).forEach((k) => delete defMap[k]);
          selectedChip = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('mw-check').addEventListener('click', () => {
          if (checked || !allFilled) return;
          ensureStarted();
          checked = true;
          let roundOk = 0;
          r.rows.forEach((row) => {
            if (behMap[row.uid] === row.uid) roundOk++;
            if (defMap[row.uid] === row.uid) roundOk++;
          });
          totalCorrect += roundOk;
          const maxRound = r.rows.length * 2;
          if (roundOk === maxRound) {
            recordCorrect(`¡Bloque ${roundIdx + 1} ensamblado sin fallas (${roundOk}/${maxRound})!`);
          } else {
            recordWrong(`Acertaste ${roundOk} de ${maxRound} vínculos técnicos en este bloque.`);
          }
          updateHud(roundIdx + 1, rounds.length, 'Arquitecto');
          paint();
          document.getElementById('mw-fb').innerHTML = `
            <div class="feedback-banner ${roundOk === maxRound ? 'ok' : 'bad'}">
              <strong>Arquitectura (${roundOk}/${maxRound}):</strong> ${roundOk === maxRound ? 'Todos los mecanismos quedaron enlazados con su comportamiento y defensa exactos.' : 'Revisa las casillas marcadas con ✕ para distinguir cada técnica y control.'}
            </div>
            <div class="c2-next-row">
              <button type="button" id="mw-next" class="btn btn-gold">${roundIdx + 1 < rounds.length ? 'Siguiente bloque de ataques →' : 'Ver puntaje final'}</button>
            </div>
          `;
          document.getElementById('mw-next').addEventListener('click', () => {
            sfx.click();
            roundIdx++;
            if (roundIdx < rounds.length) {
              emitStep(`Bloque ${roundIdx + 1}/${rounds.length}`);
              renderRound();
            } else {
              const pct = Math.round((totalCorrect / Math.max(1, totalChecks)) * 100);
              finishActivity(pct, `Completaste el mapa técnico de malware y ataques web con ${totalCorrect} de ${totalChecks} enlaces exactos.`);
            }
          });
        });
      }

      paint();
    }

    renderRound();
  };

  // =========================================================================
  // 4. C4 M1 · RADAR MÓVIL E INALÁMBRICO (`c4_wireless_radar`)
  // =========================================================================
  registry.c4_wireless_radar = function runC4WirelessRadar(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const incidents = shuffle(
      (spec.incidents || []).map((inc, i) => {
        const iid = `${spec.id}_wr_${i}`;
        const diag = shuffleOptionsWithIds(inc.diagOptions, inc.diagAnswer, `${iid}_dg`, prevOrder, nextOrder, shuffle);
        const def = shuffleOptionsWithIds(inc.defOptions, inc.defAnswer, `${iid}_df`, prevOrder, nextOrder, shuffle);
        return { ...inc, iid, diag, def };
      }),
      prevOrder.questions || null,
      (x) => x.iid
    );
    nextOrder.questions = incidents.map((x) => x.iid);
    persistOrder();

    let idx = 0;
    let scoreAcc = 0;
    updateHud(0, incidents.length, 'Radar Móvil');
    emitStep(`Incidente 1/${incidents.length}`);

    function renderIncident() {
      const inc = incidents[idx];
      let pickDiag = null;
      let pickDef = null;
      let checked = false;
      const letters = ['A', 'B', 'C', 'D'];

      function paint() {
        stageBody.innerHTML = `
          <div class="c2-kicker">Barrido de Radar ${idx + 1} de ${incidents.length} · ${esc(inc.bandLabel)}</div>
          <div class="c4-radar-banner">
            <div style="font-weight:800;font-size:0.98rem;color:#FDE68A;">${esc(inc.headline)}</div>
            <div style="font-size:0.86rem;color:#E2E8F0;margin-top:4px;">${esc(inc.symptom)}</div>
            <div class="c4-radar-grid">
              <div class="c4-radar-stat"><strong>Medio / Protocolo</strong><span class="mono">${esc(inc.medium)}</span></div>
              <div class="c4-radar-stat"><strong>Cifrado / Estado</strong><span class="mono">${esc(inc.crypto)}</span></div>
              <div class="c4-radar-stat"><strong>Alerta de Captura</strong><span>${esc(inc.telemetry)}</span></div>
            </div>
          </div>

          <div class="c4-two-col">
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">1. Diagnóstico técnico del incidente</div>
              <div class="options-grid">
                ${inc.diag.options.map((o, i) => {
                  let cls = pickDiag === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === inc.diag.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickDiag) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-dg="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span>
                    <span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>

            <div class="c4-subpanel">
              <div class="c4-subpanel-title">2. Defensa y mitigación recomendada</div>
              <div class="options-grid">
                ${inc.def.options.map((o, i) => {
                  let cls = pickDef === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === inc.def.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickDef) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-df="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span>
                    <span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
          </div>

          <div id="wr-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="wr-check" class="btn btn-primary" ${checked || !pickDiag || !pickDef ? 'disabled' : ''}>Aplicar diagnóstico y defensa</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-dg]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickDiag = b.getAttribute('data-dg');
            sfx.click();
            paint();
          });
        });
        stageBody.querySelectorAll('[data-df]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickDef = b.getAttribute('data-df');
            sfx.click();
            paint();
          });
        });

        document.getElementById('wr-check').addEventListener('click', () => {
          if (checked || !pickDiag || !pickDef) return;
          ensureStarted();
          checked = true;
          const dOk = pickDiag === inc.diag.correctOid;
          const fOk = pickDef === inc.def.correctOid;
          scoreAcc += ((dOk ? 0.5 : 0) + (fOk ? 0.5 : 0)) * (100 / incidents.length);
          if (dOk && fOk) recordCorrect('Diagnóstico y mitigación inalámbrica aplicados.');
          else recordWrong('Revisa el indicador de captura y la defensa recomendada.');
          updateHud(idx + 1, incidents.length, 'Radar Móvil');
          paint();
          document.getElementById('wr-fb').innerHTML = `
            <div class="feedback-banner ${dOk && fOk ? 'ok' : 'bad'}">
              <strong>${dOk && fOk ? '✓ Mitigado:' : '✗ Observación:'}</strong> ${esc(inc.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="wr-next" class="btn btn-gold">${idx + 1 < incidents.length ? 'Siguiente captura de radar →' : 'Finalizar Radar Móvil'}</button>
            </div>
          `;
          document.getElementById('wr-next').addEventListener('click', () => {
            sfx.click();
            idx++;
            if (idx < incidents.length) {
              emitStep(`Incidente ${idx + 1}/${incidents.length}`);
              renderIncident();
            } else {
              finishActivity(scoreAcc, 'Diagnosticaste amenazas móviles, Bluetooth, puntos de acceso falsos y cifrado Wi-Fi.');
            }
          });
        });
      }

      paint();
    }

    renderIncident();
  };

  // =========================================================================
  // 5. C4 M2 · MATRIZ DE RIESGO CORPORATIVO (`c4_risk_matrix`)
  // =========================================================================
  registry.c4_risk_matrix = function runC4RiskMatrix(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const terms = shuffle(
      (spec.terms || []).map((t, i) => ({ ...t, pid: `rmt_${i}` })),
      prevOrder.order?.terms || null,
      (x) => x.pid
    );
    const defs = shuffle(
      terms.map((t) => ({ pid: t.pid, definition: t.definition })),
      prevOrder.order?.defs || null,
      (x) => x.pid
    );
    const scenarios = shuffle(
      (spec.scenarios || []).map((s, i) => ({ ...s, sid: `rms_${i}` })),
      prevOrder.questions || null,
      (x) => x.sid
    );
    const strategies = shuffle(
      (spec.strategies || []).map((st) => ({ ...st })),
      prevOrder.order?.strats || null,
      (x) => x.id
    );
    nextOrder.order.terms = terms.map((x) => x.pid);
    nextOrder.order.defs = defs.map((x) => x.pid);
    nextOrder.questions = scenarios.map((x) => x.sid);
    nextOrder.order.strats = strategies.map((x) => x.id);
    persistOrder();

    let part1Ratio = 0;
    updateHud(0, 2, 'Matriz Riesgo');
    emitStep('Parte 1/2 · Anatomía');

    function renderPart1() {
      const pairMap = {};
      let selTerm = null;
      let checked = false;

      function paint() {
        const pairedDefs = new Set(Object.values(pairMap));
        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 1 de 2 · Empareja los 5 Conceptos Fundamentales del Riesgo</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Selecciona un concepto clave a la izquierda y luego haz clic en su definición técnica a la derecha (puedes reasignar antes de verificar):
          </p>
          <div class="c4-two-col">
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">Conceptos</div>
              <div class="options-grid">
                ${terms.map((t) => {
                  const linkedDef = pairMap[t.pid];
                  const isOk = checked && linkedDef === t.pid;
                  const cls = checked ? (isOk ? 'correct' : 'wrong') : (selTerm === t.pid ? 'selected' : linkedDef ? 'filled' : '');
                  return `<button type="button" class="option-btn ${cls}" data-rm-term="${esc(t.pid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${checked ? (isOk ? '✓' : '✕') : (linkedDef ? '●' : '•')}</span>
                    <span><strong>${esc(t.term)}</strong>${linkedDef ? ' (enlazado)' : ''}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">Definición operativa</div>
              <div class="options-grid">
                ${defs.map((d) => {
                  const ownerTerm = Object.keys(pairMap).find((k) => pairMap[k] === d.pid);
                  const ownerObj = ownerTerm ? terms.find((x) => x.pid === ownerTerm) : null;
                  const isOk = checked && ownerTerm === d.pid;
                  const cls = checked ? (isOk ? 'correct' : 'wrong') : (pairedDefs.has(d.pid) ? 'selected' : '');
                  return `<button type="button" class="option-btn ${cls}" data-rm-def="${esc(d.pid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${ownerObj ? esc(ownerObj.shortTag) : '?'}</span>
                    <span>${esc(d.definition)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
          </div>
          <div id="rm1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="rm1-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="rm1-check" class="btn btn-primary" ${Object.keys(pairMap).length < terms.length || checked ? 'disabled' : ''}>Verificar Parte 1</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-rm-term]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            selTerm = b.getAttribute('data-rm-term');
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-rm-def]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const dPid = b.getAttribute('data-rm-def');
            if (!selTerm) {
              // Unassign if already assigned
              const existing = Object.keys(pairMap).find((k) => pairMap[k] === dPid);
              if (existing) { delete pairMap[existing]; sfx.click(); paint(); }
              return;
            }
            Object.keys(pairMap).forEach((k) => {
              if (pairMap[k] === dPid) delete pairMap[k];
            });
            pairMap[selTerm] = dPid;
            selTerm = null;
            sfx.click();
            paint();
          });
        });

        document.getElementById('rm1-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(pairMap).forEach((k) => delete pairMap[k]);
          selTerm = null;
          sfx.click();
          paint();
        });

        document.getElementById('rm1-check').addEventListener('click', () => {
          if (checked || Object.keys(pairMap).length < terms.length) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          terms.forEach((t) => { if (pairMap[t.pid] === t.pid) ok++; });
          part1Ratio = ok / terms.length;
          if (ok === terms.length) recordCorrect('¡Anatomía del riesgo dominada (5/5)!');
          else recordWrong(`Acertaste ${ok}/5 relaciones en la anatomía del riesgo.`);
          updateHud(1, 2, 'Matriz Riesgo');
          paint();
          document.getElementById('rm1-fb').innerHTML = `
            <div class="feedback-banner ${ok === terms.length ? 'ok' : 'bad'}">
              <strong>Parte 1 (${ok}/5):</strong> Amenaza (agente), Vulnerabilidad (debilidad), Superficie de ataque (puntos expuestos), Exploit (acción) y Riesgo (probabilidad × impacto).
            </div>
            <div class="c2-next-row">
              <button type="button" id="rm1-next" class="btn btn-gold">Ir a Parte 2: Estrategias de Gestión →</button>
            </div>
          `;
          document.getElementById('rm1-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Parte 2/2 · Estrategias');
            renderPart2();
          });
        });
      }

      paint();
    }

    function renderPart2() {
      const picks = {};
      let checked = false;

      function paint() {
        const allPicked = scenarios.every((s) => Boolean(picks[s.sid]));
        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 2 de 2 · Estrategias de Gestión del Riesgo (4 Escenarios de Negocio)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Asigna a cada caso empresarial la estrategia de respuesta adecuada (<strong>Aceptación</strong>, <strong>Evasión</strong>, <strong>Reducción</strong> o <strong>Transferencia</strong>):
          </p>
          <div style="display:grid;gap:12px;margin-bottom:14px;">
            ${scenarios.map((s, i) => `
              <div class="c4-dossier-card" style="margin-bottom:0;">
                <div class="c4-dossier-meta"><span>Escenario ${i + 1}</span><span>·</span><span>${esc(s.area)}</span></div>
                <div style="font-weight:700;margin-bottom:10px;">${esc(s.prompt)}</div>
                <div style="display:flex;flex-wrap:wrap;gap:8px;">
                  ${strategies.map((st) => {
                    const isPicked = picks[s.sid] === st.id;
                    let cls = isPicked ? 'selected' : '';
                    let mark = '';
                    if (checked) {
                      if (st.id === s.answerId) { cls = 'correct'; mark = '✓ '; }
                      else if (isPicked) { cls = 'wrong'; mark = '✕ '; }
                      else cls = '';
                    }
                    return `<button type="button" class="chip-item ${cls}" data-scen="${esc(s.sid)}" data-strat="${esc(st.id)}" ${checked ? 'disabled' : ''}>${mark}${esc(st.label)}</button>`;
                  }).join('')}
                </div>
                ${checked ? `<div style="font-size:0.8rem;color:var(--muted);margin-top:8px;">${esc(s.explanation)}</div>` : ''}
              </div>
            `).join('')}
          </div>
          <div id="rm2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="rm2-check" class="btn btn-primary" ${!allPicked || checked ? 'disabled' : ''}>Verificar estrategias de riesgo</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-scen]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            picks[b.getAttribute('data-scen')] = b.getAttribute('data-strat');
            sfx.click();
            paint();
          });
        });

        document.getElementById('rm2-check').addEventListener('click', () => {
          if (checked || !allPicked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          scenarios.forEach((s) => { if (picks[s.sid] === s.answerId) ok++; });
          const part2Ratio = ok / scenarios.length;
          const totalScore = Math.round((part1Ratio * 50) + (part2Ratio * 50));
          if (ok === scenarios.length) recordCorrect('¡Todas las estrategias de tratamiento del riesgo acertadas!');
          else recordWrong(`Acertaste ${ok}/${scenarios.length} estrategias de negocio.`);
          updateHud(2, 2, 'Matriz Riesgo');
          paint();
          document.getElementById('rm2-fb').innerHTML = `
            <div class="feedback-banner ${ok === scenarios.length ? 'ok' : 'bad'}">
              <strong>Parte 2 (${ok}/${scenarios.length}):</strong> Puntuación combinada estimada: ${totalScore}/100.
            </div>
            <div class="c2-next-row">
              <button type="button" id="rm2-finish" class="btn btn-gold">Ver resultado final</button>
            </div>
          `;
          document.getElementById('rm2-finish').addEventListener('click', () => {
            sfx.click();
            finishActivity(totalScore, 'Relacionaste los 5 elementos del riesgo y aplicaste Aceptación, Evasión, Reducción y Transferencia.');
          });
        });
      }

      paint();
    }

    renderPart1();
  };

  // =========================================================================
  // 6. C4 M2 · PERFILADOR DE ACTORES Y FUGA DE DATOS (`c4_actors_dlp`)
  // =========================================================================
  registry.c4_actors_dlp = function runC4ActorsDlp(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const actorItems = shuffle(
      (spec.actorItems || []).map((it, i) => ({ ...it, uid: `act_${i}` })),
      prevOrder.zones?.actItems || null,
      (x) => x.uid
    );
    const actorZones = shuffle(
      (spec.actorZones || []).map((z) => ({ ...z })),
      prevOrder.zones?.actBins || null,
      (z) => z.id
    );
    const dlpRows = shuffle(
      (spec.dlpRows || []).map((r, i) => ({ ...r, did: `dlp_${i}` })),
      prevOrder.order?.dlpRows || null,
      (x) => x.did
    );
    const dlpControls = shuffle(
      dlpRows.map((r) => ({ did: r.did, control: r.control })),
      prevOrder.order?.dlpCtrls || null,
      (x) => x.did
    );

    nextOrder.zones.actItems = actorItems.map((x) => x.uid);
    nextOrder.zones.actBins = actorZones.map((x) => x.id);
    nextOrder.order.dlpRows = dlpRows.map((x) => x.did);
    nextOrder.order.dlpCtrls = dlpControls.map((x) => x.did);
    persistOrder();

    let part1Ratio = 0;
    updateHud(0, 2, 'Actores y DLP');
    emitStep('Parte 1/2 · Actores');

    function renderActorsPart() {
      const placements = {};
      let selectedUid = null;
      let checked = false;

      function paint() {
        const unassigned = actorItems.filter((it) => !placements[it.uid]);
        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 1 de 2 · Perfilador de Actores de Amenaza y Sombreros (6 Perfiles)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Asigna cada descripción operativa al perfil de atacante o categoría de sombrero que le corresponde:
          </p>
          <div class="token-pool">
            ${unassigned.length
              ? unassigned.map((it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${esc(it.uid)}">${esc(it.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">6 perfiles asignados. Presiona "Verificar perfiles".</span>'}
          </div>
          <div class="c4-zones-dense">
            ${actorZones.map((z) => {
              const placed = actorItems.filter((it) => placements[it.uid] === z.id);
              return `
                <div class="zone-box" data-zone="${esc(z.id)}">
                  <div class="zone-title">${esc(z.label)}</div>
                  <div style="font-size:0.77rem;color:var(--muted);margin-bottom:8px;">${esc(z.hint)}</div>
                  <div style="display:flex;flex-direction:column;gap:6px;">
                    ${placed.map((it) => {
                      const ok = it.zone === z.id;
                      const cls = checked ? (ok ? 'correct' : 'wrong') : '';
                      const mk = checked ? (ok ? '✓ ' : '✕ ') : '✕ ';
                      return `<button type="button" class="chip-item ${cls}" data-uid="${esc(it.uid)}" ${checked ? 'disabled' : ''}>${mk}${esc(it.label)}</button>`;
                    }).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
          <div id="ad1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="ad1-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="ad1-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar perfiles</button>
          </div>
        `;

        stageBody.querySelectorAll('.chip-item[data-uid]').forEach((c) => {
          c.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', c.getAttribute('data-uid'));
          });
          c.addEventListener('click', (e) => {
            if (checked) return;
            ensureStarted();
            e.stopPropagation();
            const uid = c.getAttribute('data-uid');
            if (placements[uid]) { delete placements[uid]; selectedUid = null; }
            else selectedUid = selectedUid === uid ? null : uid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('.zone-box[data-zone]').forEach((box) => {
          box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('drag-over'); });
          box.addEventListener('dragleave', () => box.classList.remove('drag-over'));
          box.addEventListener('drop', (e) => {
            e.preventDefault();
            box.classList.remove('drag-over');
            if (checked) return;
            ensureStarted();
            const uid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (uid) { placements[uid] = box.getAttribute('data-zone'); selectedUid = null; sfx.click(); paint(); }
          });
          box.addEventListener('click', () => {
            if (checked || !selectedUid) return;
            ensureStarted();
            placements[selectedUid] = box.getAttribute('data-zone');
            selectedUid = null;
            sfx.click();
            paint();
          });
        });

        document.getElementById('ad1-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(placements).forEach((k) => delete placements[k]);
          selectedUid = null;
          sfx.click();
          paint();
        });

        document.getElementById('ad1-check').addEventListener('click', () => {
          if (checked || unassigned.length > 0) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          actorItems.forEach((it) => { if (placements[it.uid] === it.zone) ok++; });
          part1Ratio = ok / actorItems.length;
          if (ok === actorItems.length) recordCorrect('¡6 perfiles de actores y sombreros clasificados correctamente!');
          else recordWrong(`Acertaste ${ok}/${actorItems.length} perfiles de amenaza.`);
          updateHud(1, 2, 'Actores y DLP');
          paint();
          document.getElementById('ad1-fb').innerHTML = `
            <div class="feedback-banner ${ok === actorItems.length ? 'ok' : 'bad'}">
              <strong>Parte 1 (${ok}/${actorItems.length}):</strong> Perfiles evaluados. Ahora conecta los 5 vectores de fuga de datos.
            </div>
            <div class="c2-next-row">
              <button type="button" id="ad1-next" class="btn btn-gold">Ir a Parte 2: Vectores de Fuga de Datos →</button>
            </div>
          `;
          document.getElementById('ad1-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Parte 2/2 · Fuga DLP');
            renderDlpPart();
          });
        });
      }

      paint();
    }

    function renderDlpPart() {
      const linkMap = {};
      let selCtrl = null;
      let checked = false;

      function paint() {
        const usedCtrls = new Set(Object.values(linkMap));
        const availCtrls = dlpControls.filter((c) => !usedCtrls.has(c.did));
        const allLinked = availCtrls.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 2 de 2 · Asociar los 5 Vectores de Pérdida de Datos (DLP) con su Control</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Selecciona un control de prevención (arriba) y haz clic en el vector de fuga de datos correspondiente (abajo):
          </p>
          <div class="token-pool">
            ${availCtrls.length
              ? availCtrls.map((c) => `<button type="button" class="chip-item ${selCtrl === c.did ? 'selected' : ''}" data-dlp-ctrl="${esc(c.did)}" ${checked ? 'disabled' : ''}>${esc(c.control)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">Todos los controles asignados. Presiona "Verificar vectores DLP".</span>'}
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px;">
            ${dlpRows.map((row) => {
              const assignedDid = linkMap[row.did];
              const assignedObj = assignedDid ? dlpControls.find((x) => x.did === assignedDid) : null;
              const isOk = checked && assignedDid === row.did;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : '');
              return `
                <div class="c4-arch-row" style="grid-template-columns:minmax(180px, 1fr) minmax(0, 1.3fr);">
                  <div class="c4-arch-mech">
                    <span>${esc(row.vector)}</span>
                    <small style="color:var(--muted);font-weight:600;font-size:0.75rem;">${esc(row.riskNote)}</small>
                  </div>
                  <button type="button" class="c4-slot-btn ${cls}" data-dlp-row="${esc(row.did)}" ${checked ? 'disabled' : ''}>
                    ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj.control)}` : '+ Asignar control DLP'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div id="ad2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="ad2-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="ad2-check" class="btn btn-primary" ${!allLinked || checked ? 'disabled' : ''}>Verificar vectores DLP</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-dlp-ctrl]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const did = b.getAttribute('data-dlp-ctrl');
            selCtrl = selCtrl === did ? null : did;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-dlp-row]').forEach((slot) => {
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowDid = slot.getAttribute('data-dlp-row');
            if (selCtrl) {
              linkMap[rowDid] = selCtrl;
              selCtrl = null;
            } else if (linkMap[rowDid]) {
              delete linkMap[rowDid];
            }
            sfx.click();
            paint();
          });
        });

        document.getElementById('ad2-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(linkMap).forEach((k) => delete linkMap[k]);
          selCtrl = null;
          sfx.click();
          paint();
        });

        document.getElementById('ad2-check').addEventListener('click', () => {
          if (checked || !allLinked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          dlpRows.forEach((r) => { if (linkMap[r.did] === r.did) ok++; });
          const part2Ratio = ok / dlpRows.length;
          const totalScore = Math.round((part1Ratio * 50) + (part2Ratio * 50));
          if (ok === dlpRows.length) recordCorrect('¡Los 5 vectores de fuga de datos y controles DLP vinculados!');
          else recordWrong(`Acertaste ${ok}/${dlpRows.length} controles de prevención de fuga.`);
          updateHud(2, 2, 'Actores y DLP');
          paint();
          document.getElementById('ad2-fb').innerHTML = `
            <div class="feedback-banner ${ok === dlpRows.length ? 'ok' : 'bad'}">
              <strong>Parte 2 (${ok}/${dlpRows.length}):</strong> Resultado global: ${totalScore}/100.
            </div>
            <div class="c2-next-row">
              <button type="button" id="ad2-finish" class="btn btn-gold">Ver resultado final</button>
            </div>
          `;
          document.getElementById('ad2-finish').addEventListener('click', () => {
            sfx.click();
            finishActivity(totalScore, 'Perfilaste los 6 tipos de actores/sombreros y mitigaste los 5 vectores críticos de pérdida de datos.');
          });
        });
      }

      paint();
    }

    renderActorsPart();
  };

  // =========================================================================
  // 7. C4 M2 · CONSOLA DE INTELIGENCIA IOC VS IOA (`c4_ioc_ioa_console`)
  // =========================================================================
  registry.c4_ioc_ioa_console = function runC4IocIoaConsole(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const indicators = shuffle(
      (spec.indicators || []).map((ind, i) => ({ ...ind, uid: `ind_${i}` })),
      prevOrder.zones?.indicators || null,
      (x) => x.uid
    );
    const dispatches = shuffle(
      (spec.dispatches || []).map((d, i) => {
        const did = `${spec.id}_dp_${i}`;
        const opts = shuffleOptionsWithIds(d.options, d.answer, `${did}_opt`, prevOrder, nextOrder, shuffle);
        return { ...d, did, opts };
      }),
      prevOrder.questions || null,
      (x) => x.did
    );
    nextOrder.zones.indicators = indicators.map((x) => x.uid);
    nextOrder.questions = dispatches.map((x) => x.did);
    persistOrder();

    const totalUnits = indicators.length + dispatches.length;
    let totalOk = 0;
    let phaseStep = 0;

    updateHud(0, 1 + dispatches.length, 'Consola SOC');
    emitStep('Triaje IOC vs IOA');

    function renderIndicators() {
      const placements = {};
      let selectedUid = null;
      let checked = false;

      function paint() {
        const unassigned = indicators.filter((it) => !placements[it.uid]);
        stageBody.innerHTML = `
          <div class="c2-kicker">Fase 1 de ${1 + dispatches.length} · Clasificación Reactiva (IOC) vs. Proactiva (IOA)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Clasifica los 8 hallazgos de telemetría: <strong>IOC</strong> (evidencia estática de un compromiso ya ocurrido) frente a <strong>IOA</strong> (comportamiento, táctica o motivación de un ataque en curso):
          </p>
          <div class="token-pool">
            ${unassigned.length
              ? unassigned.map((it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${esc(it.uid)}">${esc(it.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">8 indicadores clasificados. Presiona "Verificar triaje IOC/IOA".</span>'}
          </div>
          <div class="zones-grid">
            ${[
              { id: 'ioc', title: 'IOC · Indicador de Compromiso (Reactivo)', hint: 'Evidencia forense puntual: hash de malware, IP atacante, archivo o dominio.' },
              { id: 'ioa', title: 'IOA · Indicador de Ataque (Proactivo)', hint: 'Secuencia, táctica en ejecución, movimiento lateral o intención del adversario.' },
            ].map((z) => {
              const placed = indicators.filter((it) => placements[it.uid] === z.id);
              return `
                <div class="zone-box" data-zone="${z.id}">
                  <div class="zone-title">${esc(z.title)}</div>
                  <div style="font-size:0.78rem;color:var(--muted);margin-bottom:8px;">${esc(z.hint)}</div>
                  <div style="display:flex;flex-direction:column;gap:6px;">
                    ${placed.map((it) => {
                      const ok = it.zone === z.id;
                      const cls = checked ? (ok ? 'correct' : 'wrong') : '';
                      const mk = checked ? (ok ? '✓ ' : '✕ ') : '✕ ';
                      return `<button type="button" class="chip-item ${cls}" data-uid="${esc(it.uid)}" ${checked ? 'disabled' : ''}>${mk}${esc(it.label)}</button>`;
                    }).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
          <div id="io1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="io1-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="io1-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar triaje IOC/IOA</button>
          </div>
        `;

        stageBody.querySelectorAll('.chip-item[data-uid]').forEach((c) => {
          c.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', c.getAttribute('data-uid'));
          });
          c.addEventListener('click', (e) => {
            if (checked) return;
            ensureStarted();
            e.stopPropagation();
            const uid = c.getAttribute('data-uid');
            if (placements[uid]) { delete placements[uid]; selectedUid = null; }
            else selectedUid = selectedUid === uid ? null : uid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('.zone-box[data-zone]').forEach((box) => {
          box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('drag-over'); });
          box.addEventListener('dragleave', () => box.classList.remove('drag-over'));
          box.addEventListener('drop', (e) => {
            e.preventDefault();
            box.classList.remove('drag-over');
            if (checked) return;
            ensureStarted();
            const uid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (uid) { placements[uid] = box.getAttribute('data-zone'); selectedUid = null; sfx.click(); paint(); }
          });
          box.addEventListener('click', () => {
            if (checked || !selectedUid) return;
            ensureStarted();
            placements[selectedUid] = box.getAttribute('data-zone');
            selectedUid = null;
            sfx.click();
            paint();
          });
        });

        document.getElementById('io1-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(placements).forEach((k) => delete placements[k]);
          selectedUid = null;
          sfx.click();
          paint();
        });

        document.getElementById('io1-check').addEventListener('click', () => {
          if (checked || unassigned.length > 0) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          indicators.forEach((it) => { if (placements[it.uid] === it.zone) ok++; });
          totalOk += ok;
          if (ok === indicators.length) recordCorrect('¡8 indicadores IOC vs. IOA clasificados con precisión!');
          else recordWrong(`Acertaste ${ok}/${indicators.length}. IOC = artefacto reactivo; IOA = comportamiento proactivo en curso.`);
          updateHud(1, 1 + dispatches.length, 'Consola SOC');
          paint();
          document.getElementById('io1-fb').innerHTML = `
            <div class="feedback-banner ${ok === indicators.length ? 'ok' : 'bad'}">
              <strong>Triaje IOC/IOA (${ok}/${indicators.length}):</strong> Los IOCs describen rastros puntuales (hash, IP, archivo); los IOAs revelan intención y ejecución activa.
            </div>
            <div class="c2-next-row">
              <button type="button" id="io1-next" class="btn btn-gold">Continuar a Inteligencia (CISA AIS, Talos y PSIRT) →</button>
            </div>
          `;
          document.getElementById('io1-next').addEventListener('click', () => {
            sfx.click();
            phaseStep = 1;
            emitStep(`Inteligencia 1/${dispatches.length}`);
            renderDispatch();
          });
        });
      }

      paint();
    }

    function renderDispatch() {
      const d = dispatches[phaseStep - 1];
      let done = false;
      const letters = ['A', 'B', 'C', 'D'];

      stageBody.innerHTML = `
        <div class="c2-kicker">Fase ${phaseStep + 1} de ${1 + dispatches.length} · Ecosistema de Inteligencia de Amenazas</div>
        <div class="c4-dossier-card">
          <div class="c4-dossier-meta"><span>Organismo / Fuente: ${esc(d.context)}</span></div>
          <div class="scenario-prompt" style="margin-bottom:0;">${esc(d.prompt)}</div>
        </div>
        <div class="options-grid">
          ${d.opts.options.map((o, i) => `
            <button type="button" class="option-btn" data-dp-oid="${esc(o.oid)}">
              <span class="option-key">${letters[i]}</span>
              <span>${esc(o.text)}</span>
            </button>
          `).join('')}
        </div>
        <div id="io2-fb"></div>
      `;

      stageBody.querySelectorAll('[data-dp-oid]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (done) return;
          ensureStarted();
          done = true;
          const chosen = btn.getAttribute('data-dp-oid');
          const isOk = chosen === d.opts.correctOid;
          stageBody.querySelectorAll('[data-dp-oid]').forEach((b) => {
            const oid = b.getAttribute('data-dp-oid');
            b.disabled = true;
            if (oid === d.opts.correctOid) b.classList.add('correct');
            else if (oid === chosen && !isOk) b.classList.add('wrong');
          });
          if (isOk) {
            totalOk++;
            recordCorrect('Fuente de inteligencia de amenazas identificada.');
          } else {
            recordWrong('Revisa el rol específico de CISA AIS, Cisco Talos y Cisco PSIRT.');
          }
          updateHud(phaseStep + 1, 1 + dispatches.length, 'Consola SOC');
          document.getElementById('io2-fb').innerHTML = `
            <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
              <strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(d.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="io2-next" class="btn btn-gold">${phaseStep < dispatches.length ? 'Siguiente consulta →' : 'Finalizar Consola SOC'}</button>
            </div>
          `;
          document.getElementById('io2-next').addEventListener('click', () => {
            sfx.click();
            phaseStep++;
            if (phaseStep <= dispatches.length) {
              emitStep(`Inteligencia ${phaseStep}/${dispatches.length}`);
              renderDispatch();
            } else {
              const pct = Math.round((totalOk / Math.max(1, totalUnits)) * 100);
              finishActivity(pct, `Clasificaste indicadores IOC/IOA y coordinaste inteligencia con CISA AIS, Cisco Talos y PSIRT (${totalOk}/${totalUnits} aciertos).`);
            }
          });
        });
      });
    }

    renderIndicators();
  };
})(window);
