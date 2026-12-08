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

  // =========================================================================
  // 8. C4 M3 · INSPECTOR DE ENCABEZADOS IPV4 E IPV6 (`c4_header_inspector`)
  // =========================================================================
  registry.c4_header_inspector = function runC4HeaderInspector(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const v4Targets = (spec.ipv4Fields || []).map((f, i) => ({ ...f, fid: `v4_${i}` }));
    const v4Chips = shuffle(
      v4Targets.map((f) => ({ fid: f.fid, label: f.label })),
      prevOrder.order?.v4Chips || null,
      (x) => x.fid
    );
    const v6Targets = (spec.ipv6Pairs || []).map((p, i) => ({ ...p, pid: `v6_${i}` }));
    const v6Chips = shuffle(
      v6Targets.map((p) => ({ pid: p.pid, label: p.v6Label })),
      prevOrder.order?.v6Chips || null,
      (x) => x.pid
    );
    nextOrder.order.v4Chips = v4Chips.map((x) => x.fid);
    nextOrder.order.v6Chips = v6Chips.map((x) => x.pid);
    persistOrder();

    let part1ScoreRatio = 0;
    updateHud(0, 2, 'Encabezados IP');
    emitStep('Parte 1/2 · IPv4 (20B)');

    function renderPart1() {
      const slotMap = {};
      let selectedFid = null;
      let activeSlot = null;
      let checked = false;

      const slotByKey = {};
      v4Targets.forEach((t) => { slotByKey[t.slotKey] = t; });

      function paint() {
        const used = new Set(Object.values(slotMap));
        const avail = v4Chips.filter((c) => !used.has(c.fid));
        const allFilled = avail.length === 0;

        function renderSlot(slotKey, spanClass, hint) {
          const target = slotByKey[slotKey];
          const assignedFid = slotMap[target.fid];
          const assignedChip = assignedFid ? v4Chips.find((x) => x.fid === assignedFid) : null;
          const isOk = checked && assignedFid === target.fid;
          const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedChip ? 'filled' : activeSlot === target.fid ? 'active' : '');
          const mark = checked ? (isOk ? '✓ ' : '✕ ') : '';
          return `
            <button type="button" class="c4-hdr-cell ${spanClass} ${cls}" data-v4-slot="${esc(target.fid)}" ${checked ? 'disabled' : ''}>
              <span>${assignedChip ? `${mark}${esc(assignedChip.label)}` : `+ ${esc(hint)}`}</span>
              <span style="font-size:0.68rem;color:var(--muted);">${esc(target.bits)}</span>
            </button>
          `;
        }

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 1 de 2 · Diagrama Interactivo del Encabezado IPv4 (20 Bytes Base)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Selecciona un campo del banco (o arrástralo) y colócalo en su posición exacta dentro del diagrama de 32 bits por fila del encabezado <strong>IPv4</strong>:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedFid === c.fid ? 'selected' : ''}" data-v4-chip="${esc(c.fid)}">${esc(c.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">6 campos IPv4 ubicados. Presiona "Verificar diagrama IPv4".</span>'}
          </div>
          <div class="c4-hdr-frame" style="margin-bottom:12px;">
            <div class="c4-hdr-title">
              <span>Encabezado IPv4 · Escala de 32 bits (4 bytes por fila)</span>
              <span class="mono" style="font-size:0.74rem;color:var(--muted);">Bits 0 — 31</span>
            </div>
            <div class="c4-hdr-grid">
              ${renderSlot('version', '', '4 bits · Versión')}
              <div class="c4-hdr-cell static-field"><span>IHL (Long. Encab.)</span><span style="font-size:0.68rem;">4 bits</span></div>
              ${renderSlot('diffserv', '', '8 bits · QoS')}
              <div class="c4-hdr-cell static-field"><span>Longitud Total</span><span style="font-size:0.68rem;">16 bits</span></div>

              <div class="c4-hdr-cell static-field span-2"><span>Identificación</span><span style="font-size:0.68rem;">16 bits</span></div>
              ${renderSlot('flags', 'span-2', '16 bits · Fragmentación')}

              ${renderSlot('ttl', '', '8 bits · Saltos')}
              ${renderSlot('protocol', '', '8 bits · Carga útil')}
              ${renderSlot('checksum', 'span-2', '16 bits · Integridad')}

              <div class="c4-hdr-cell static-field span-4"><span>Dirección IPv4 de Origen (32 bits)</span></div>
              <div class="c4-hdr-cell static-field span-4"><span>Dirección IPv4 de Destino (32 bits)</span></div>
            </div>
          </div>
          <div id="hi1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="hi1-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="hi1-check" class="btn btn-primary" ${!allFilled || checked ? 'disabled' : ''}>Verificar diagrama IPv4</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-v4-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-v4-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const fid = b.getAttribute('data-v4-chip');
            if (activeSlot) {
              slotMap[activeSlot] = fid;
              activeSlot = null;
              selectedFid = null;
            } else {
              selectedFid = selectedFid === fid ? null : fid;
            }
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-v4-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const fid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (fid) {
              slotMap[slot.getAttribute('data-v4-slot')] = fid;
              selectedFid = null;
              activeSlot = null;
              sfx.click();
              paint();
            }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const targetFid = slot.getAttribute('data-v4-slot');
            if (selectedFid) {
              slotMap[targetFid] = selectedFid;
              selectedFid = null;
              activeSlot = null;
            } else if (slotMap[targetFid]) {
              delete slotMap[targetFid];
              activeSlot = null;
            } else {
              activeSlot = activeSlot === targetFid ? null : targetFid;
            }
            sfx.click();
            paint();
          });
        });

        document.getElementById('hi1-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(slotMap).forEach((k) => delete slotMap[k]);
          selectedFid = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('hi1-check').addEventListener('click', () => {
          if (checked || !allFilled) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          v4Targets.forEach((t) => { if (slotMap[t.fid] === t.fid) ok++; });
          part1ScoreRatio = ok / v4Targets.length;
          if (ok === v4Targets.length) recordCorrect('¡Encabezado IPv4 identificado sin errores (6/6)!');
          else recordWrong(`Ubicaste ${ok} de ${v4Targets.length} campos en el encabezado IPv4.`);
          updateHud(1, 2, 'Encabezados IP');
          paint();
          document.getElementById('hi1-fb').innerHTML = `
            <div class="feedback-banner ${ok === v4Targets.length ? 'ok' : 'bad'}">
              <strong>Parte 1 (${ok}/${v4Targets.length}):</strong> IPv4 usa Versión <code>0100</code>, DiffServ (DSCP/ECN), Flags/Fragmentación, TTL, Protocolo y Checksum.
            </div>
            <div class="c2-next-row">
              <button type="button" id="hi1-next" class="btn btn-gold">Ir a Parte 2: Equivalentes en IPv6 →</button>
            </div>
          `;
          document.getElementById('hi1-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Parte 2/2 · IPv6 (40B)');
            renderPart2();
          });
        });
      }

      paint();
    }

    function renderPart2() {
      const pairMap = {};
      let selectedPid = null;
      let activeSlot = null;
      let checked = false;

      function paint() {
        const used = new Set(Object.values(pairMap));
        const avail = v6Chips.filter((c) => !used.has(c.pid));
        const allFilled = avail.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 2 de 2 · Empareja Campos IPv4 con su Equivalente Oficial en IPv6 (40 Bytes Fijos)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Selecciona un campo o atributo <strong>IPv6</strong> y emparéjalo con la referencia <strong>IPv4 / Arquitectura</strong> en el diagrama comparativo:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedPid === c.pid ? 'selected' : ''}" data-v6-chip="${esc(c.pid)}">${esc(c.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">6 equivalentes IPv6 asignados. Presiona "Verificar equivalencia IPv6".</span>'}
          </div>
          <div class="c4-hdr-compare">
            <div class="c4-hdr-frame">
              <div class="c4-hdr-title"><span>Referencia IPv4 → Equivalente IPv6</span><span class="mono" style="font-size:0.74rem;color:var(--muted);">40B Fijos</span></div>
              <div style="display:grid;gap:8px;">
                ${v6Targets.map((row) => {
                  const assignedPid = pairMap[row.pid];
                  const assignedObj = assignedPid ? v6Chips.find((x) => x.pid === assignedPid) : null;
                  const isOk = checked && assignedPid === row.pid;
                  const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : activeSlot === row.pid ? 'selected' : '');
                  return `
                    <div class="c4-arch-row" style="grid-template-columns:minmax(145px, 1fr) minmax(0, 1.2fr);">
                      <div class="c4-arch-mech">
                        <span>${esc(row.v4Ref)}</span>
                        <small style="color:var(--muted);font-size:0.74rem;font-weight:600;">${esc(row.hint)}</small>
                      </div>
                      <button type="button" class="c4-slot-btn ${cls}" data-v6-slot="${esc(row.pid)}" ${checked ? 'disabled' : ''}>
                        ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj.label)}` : '+ Elegir equivalente IPv6'}
                      </button>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
            <div class="c4-hdr-frame">
              <div class="c4-hdr-title"><span>Vista Rápida · Encabezado IPv6 Simplificado</span><span class="mono" style="font-size:0.74rem;color:var(--muted);">Sin Checksum ni Frag. en Ruta</span></div>
              <div class="c4-hdr-grid">
                <div class="c4-hdr-cell static-field"><span>Versión (0110)</span><span style="font-size:0.68rem;">4 bits</span></div>
                <div class="c4-hdr-cell static-field"><span>Clase de Tráfico</span><span style="font-size:0.68rem;">8 bits</span></div>
                <div class="c4-hdr-cell static-field span-2"><span>Etiqueta de Flujo</span><span style="font-size:0.68rem;">20 bits</span></div>
                <div class="c4-hdr-cell static-field span-2"><span>Longitud de Carga Útil</span><span style="font-size:0.68rem;">16 bits</span></div>
                <div class="c4-hdr-cell static-field"><span>Próximo Encab.</span><span style="font-size:0.68rem;">8 bits</span></div>
                <div class="c4-hdr-cell static-field"><span>Límite de Saltos</span><span style="font-size:0.68rem;">8 bits</span></div>
                <div class="c4-hdr-cell static-field span-4"><span>Dirección IPv6 de Origen (128 bits)</span></div>
                <div class="c4-hdr-cell static-field span-4"><span>Dirección IPv6 de Destino (128 bits)</span></div>
              </div>
            </div>
          </div>
          <div id="hi2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="hi2-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="hi2-check" class="btn btn-primary" ${!allFilled || checked ? 'disabled' : ''}>Verificar equivalencia IPv6</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-v6-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-v6-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const pid = b.getAttribute('data-v6-chip');
            if (activeSlot) {
              pairMap[activeSlot] = pid;
              activeSlot = null;
              selectedPid = null;
            } else {
              selectedPid = selectedPid === pid ? null : pid;
            }
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-v6-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const pid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (pid) {
              pairMap[slot.getAttribute('data-v6-slot')] = pid;
              selectedPid = null;
              activeSlot = null;
              sfx.click();
              paint();
            }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowPid = slot.getAttribute('data-v6-slot');
            if (selectedPid) {
              pairMap[rowPid] = selectedPid;
              selectedPid = null;
              activeSlot = null;
            } else if (pairMap[rowPid]) {
              delete pairMap[rowPid];
              activeSlot = null;
            } else {
              activeSlot = activeSlot === rowPid ? null : rowPid;
            }
            sfx.click();
            paint();
          });
        });

        document.getElementById('hi2-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(pairMap).forEach((k) => delete pairMap[k]);
          selectedPid = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('hi2-check').addEventListener('click', () => {
          if (checked || !allFilled) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          v6Targets.forEach((t) => { if (pairMap[t.pid] === t.pid) ok++; });
          const part2Ratio = ok / v6Targets.length;
          const totalScore = Math.round((part1ScoreRatio * 50) + (part2Ratio * 50));
          if (ok === v6Targets.length) recordCorrect('¡Equivalencias IPv4 ↔ IPv6 completadas (6/6)!');
          else recordWrong(`Acertaste ${ok} de ${v6Targets.length} equivalencias en IPv6.`);
          updateHud(2, 2, 'Encabezados IP');
          paint();
          document.getElementById('hi2-fb').innerHTML = `
            <div class="feedback-banner ${ok === v6Targets.length ? 'ok' : 'bad'}">
              <strong>Parte 2 (${ok}/${v6Targets.length}):</strong> Calificación global: ${totalScore}/100.
            </div>
            <div class="c2-next-row">
              <button type="button" id="hi2-finish" class="btn btn-gold">Ver resultado final</button>
            </div>
          `;
          document.getElementById('hi2-finish').addEventListener('click', () => {
            sfx.click();
            finishActivity(totalScore, 'Inspeccionaste el encabezado IPv4 de 20 bytes y emparejaste cada campo clave con su evolución en IPv6.');
          });
        });
      }

      paint();
    }

    renderPart1();
  };

  // =========================================================================
  // 9. C4 M3 · SIMULADOR DE ATAQUES IP E ICMP (`c4_ip_icmp_sim`)
  // =========================================================================
  registry.c4_ip_icmp_sim = function runC4IpIcmpSim(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const scenarios = shuffle(
      (spec.scenarios || []).map((sc, i) => {
        const sid = `${spec.id}_ip_${i}`;
        const diag = shuffleOptionsWithIds(sc.diagOptions, sc.diagAnswer, `${sid}_dg`, prevOrder, nextOrder, shuffle);
        const mech = shuffleOptionsWithIds(sc.mechOptions, sc.mechAnswer, `${sid}_mc`, prevOrder, nextOrder, shuffle);
        return { ...sc, sid, diag, mech };
      }),
      prevOrder.questions || null,
      (x) => x.sid
    );
    nextOrder.questions = scenarios.map((x) => x.sid);
    persistOrder();

    let idx = 0;
    let scoreAcc = 0;
    updateHud(0, scenarios.length, 'Tráfico IP/ICMP');
    emitStep(`Escenario 1/${scenarios.length}`);

    function renderScenario() {
      const sc = scenarios[idx];
      let pickDiag = null;
      let pickMech = null;
      let checked = false;
      const letters = ['A', 'B', 'C', 'D'];

      function paint() {
        stageBody.innerHTML = `
          <div class="c2-kicker">Escenario ${idx + 1} de ${scenarios.length} · ${esc(sc.protocolBadge)}</div>
          <div class="c4-traffic-diagram">
            <div style="font-weight:800;font-size:0.96rem;color:#FDE68A;">${esc(sc.title)}</div>
            <div style="font-size:0.84rem;color:#E2E8F0;margin-top:4px;">${esc(sc.symptom)}</div>
            <div class="c4-net-flow">
              <div class="c4-net-node threat"><strong>Origen / Atacante</strong><span>${esc(sc.srcNode)}</span></div>
              <div class="c4-net-node"><strong>Medio / Tránsito</strong><span>${esc(sc.midNode)}</span></div>
              <div class="c4-net-node target"><strong>Destino / Víctima</strong><span>${esc(sc.dstNode)}</span></div>
            </div>
            <div class="c4-pkt-bar">${esc(sc.packetTrace)}</div>
          </div>

          <div class="c4-two-col">
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">1. Diagnóstico del ataque observado</div>
              <div class="options-grid">
                ${sc.diag.options.map((o, i) => {
                  let cls = pickDiag === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === sc.diag.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickDiag) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-ip-dg="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span>
                    <span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>

            <div class="c4-subpanel">
              <div class="c4-subpanel-title">2. Mecanismo o impacto técnico clave</div>
              <div class="options-grid">
                ${sc.mech.options.map((o, i) => {
                  let cls = pickMech === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === sc.mech.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickMech) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-ip-mc="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span>
                    <span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
          </div>

          <div id="ip-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="ip-check" class="btn btn-primary" ${checked || !pickDiag || !pickMech ? 'disabled' : ''}>Confirmar diagnóstico de tráfico</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-ip-dg]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickDiag = b.getAttribute('data-ip-dg');
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-ip-mc]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickMech = b.getAttribute('data-ip-mc');
            sfx.click();
            paint();
          });
        });

        document.getElementById('ip-check').addEventListener('click', () => {
          if (checked || !pickDiag || !pickMech) return;
          ensureStarted();
          checked = true;
          const dOk = pickDiag === sc.diag.correctOid;
          const mOk = pickMech === sc.mech.correctOid;
          scoreAcc += ((dOk ? 0.5 : 0) + (mOk ? 0.5 : 0)) * (100 / scenarios.length);
          if (dOk && mOk) recordCorrect('¡Ataque y mecanismo IP/ICMP diagnosticados!');
          else recordWrong('Revisa la traza de paquetes para distinguir el ataque y su efecto técnico.');
          updateHud(idx + 1, scenarios.length, 'Tráfico IP/ICMP');
          paint();
          document.getElementById('ip-fb').innerHTML = `
            <div class="feedback-banner ${dOk && mOk ? 'ok' : 'bad'}">
              <strong>${dOk && mOk ? '✓ Correcto:' : '✗ Observación:'}</strong> ${esc(sc.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="ip-next" class="btn btn-gold">${idx + 1 < scenarios.length ? 'Siguiente diagrama de tráfico →' : 'Finalizar Simulador IP/ICMP'}</button>
            </div>
          `;
          document.getElementById('ip-next').addEventListener('click', () => {
            sfx.click();
            idx++;
            if (idx < scenarios.length) {
              emitStep(`Escenario ${idx + 1}/${scenarios.length}`);
              renderScenario();
            } else {
              finishActivity(scoreAcc, 'Diagnosticaste ataques de ICMP Echo, Unreachable, Redirect, Smurf, Spoofing IP y suplantación MAC en tabla CAM.');
            }
          });
        });
      }

      paint();
    }

    renderScenario();
  };

  // =========================================================================
  // 10. C4 M3 · SECUENCIADOR TCP Y ANOMALÍAS (`c4_tcp_sequencer`)
  // =========================================================================
  registry.c4_tcp_sequencer = function runC4TcpSequencer(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const hsSteps = (spec.handshakeSteps || []).map((s, i) => ({ ...s, sid: `hs_${i}` }));
    const hsPoolInit = shuffle(hsSteps, prevOrder.order?.hsPool || null, (x) => x.sid);
    const finSteps = (spec.finSteps || []).map((s, i) => ({ ...s, sid: `fn_${i}` }));
    const finPoolInit = shuffle(finSteps, prevOrder.order?.finPool || null, (x) => x.sid);
    const anomalies = shuffle(
      (spec.anomalies || []).map((a, i) => {
        const aid = `${spec.id}_an_${i}`;
        const opts = shuffleOptionsWithIds(a.options, a.answer, `${aid}_opt`, prevOrder, nextOrder, shuffle);
        return { ...a, aid, opts };
      }),
      prevOrder.questions || null,
      (x) => x.aid
    );

    nextOrder.order.hsPool = hsPoolInit.map((x) => x.sid);
    nextOrder.order.finPool = finPoolInit.map((x) => x.sid);
    nextOrder.questions = anomalies.map((x) => x.aid);
    persistOrder();

    let hsRatio = 0;
    let finRatio = 0;
    let anomIdx = 0;
    let anomOk = 0;

    updateHud(0, 2 + anomalies.length, 'Secuenciador TCP');
    emitStep('Paso 1 · Enlace 3 Vías');

    function renderSequencePhase(title, hint, targetList, poolList, nextLabel, stepTag, onComplete) {
      const slots = new Array(targetList.length).fill(null);
      let selectedSid = null;
      let checked = false;

      function paint() {
        const used = new Set(slots.filter(Boolean));
        const avail = poolList.filter((item) => !used.has(item.sid));
        const allFilled = slots.every(Boolean);

        stageBody.innerHTML = `
          <div class="c2-kicker">${esc(title)}</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">${esc(hint)}</p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedSid === c.sid ? 'selected' : ''}" data-seq-chip="${esc(c.sid)}">${esc(c.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">Secuencia completa. Presiona "Verificar secuencia TCP".</span>'}
          </div>
          <div class="c4-seq-track">
            ${slots.map((sid, i) => {
              const obj = sid ? targetList.find((x) => x.sid === sid) : null;
              const isOk = checked && sid === targetList[i].sid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (obj ? 'filled' : '');
              const mk = checked ? (isOk ? '✓ ' : '✕ ') : '';
              return `
                <button type="button" class="c4-seq-slot ${cls}" data-seq-slot="${i}" ${checked ? 'disabled' : ''}>
                  <span style="font-size:0.72rem;font-weight:800;color:var(--muted);">Paso ${i + 1}</span>
                  <span><strong>${obj ? `${mk}${esc(obj.label)}` : '+ Colocar segmento'}</strong></span>
                </button>
              `;
            }).join('')}
          </div>
          <div id="seq-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="seq-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="seq-check" class="btn btn-primary" ${!allFilled || checked ? 'disabled' : ''}>Verificar secuencia TCP</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-seq-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-seq-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const sid = b.getAttribute('data-seq-chip');
            const firstEmpty = slots.findIndex((v) => v === null);
            if (selectedSid === sid) selectedSid = null;
            else if (firstEmpty >= 0 && selectedSid === null) {
              // Select chip so user can pick or click slot; also support direct click to next empty slot? Keeping explicit select or slot placement:
              selectedSid = sid;
            } else {
              selectedSid = sid;
            }
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-seq-slot]').forEach((slotEl) => {
          slotEl.addEventListener('dragover', (e) => { e.preventDefault(); });
          slotEl.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const sid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            const pos = Number(slotEl.getAttribute('data-seq-slot'));
            if (sid) {
              for (let j = 0; j < slots.length; j++) if (slots[j] === sid) slots[j] = null;
              slots[pos] = sid;
              selectedSid = null;
              sfx.click();
              paint();
            }
          });
          slotEl.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const pos = Number(slotEl.getAttribute('data-seq-slot'));
            if (selectedSid) {
              for (let j = 0; j < slots.length; j++) if (slots[j] === selectedSid) slots[j] = null;
              slots[pos] = selectedSid;
              selectedSid = null;
            } else if (slots[pos]) {
              slots[pos] = null;
            }
            sfx.click();
            paint();
          });
        });

        document.getElementById('seq-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          for (let j = 0; j < slots.length; j++) slots[j] = null;
          selectedSid = null;
          sfx.click();
          paint();
        });

        document.getElementById('seq-check').addEventListener('click', () => {
          if (checked || !allFilled) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          targetList.forEach((t, i) => { if (slots[i] === t.sid) ok++; });
          const ratio = ok / targetList.length;
          if (ok === targetList.length) recordCorrect(`¡${stepTag} ordenado exactamente (${ok}/${targetList.length})!`);
          else recordWrong(`Acertaste ${ok} de ${targetList.length} pasos en ${stepTag}.`);
          paint();
          document.getElementById('seq-fb').innerHTML = `
            <div class="feedback-banner ${ok === targetList.length ? 'ok' : 'bad'}">
              <strong>${esc(stepTag)} (${ok}/${targetList.length}):</strong> Orden oficial: ${targetList.map((t) => t.label).join(' → ')}.
            </div>
            <div class="c2-next-row">
              <button type="button" id="seq-next" class="btn btn-gold">${esc(nextLabel)}</button>
            </div>
          `;
          document.getElementById('seq-next').addEventListener('click', () => {
            sfx.click();
            onComplete(ratio);
          });
        });
      }

      paint();
    }

    function renderAnomaly() {
      const a = anomalies[anomIdx];
      let done = false;
      const letters = ['A', 'B', 'C', 'D'];

      stageBody.innerHTML = `
        <div class="c2-kicker">Caso Visual TCP ${anomIdx + 1} de ${anomalies.length} · Detección de Anomalías</div>
        <div class="c4-traffic-diagram">
          <div style="font-weight:800;color:#FDE68A;">${esc(a.title)}</div>
          <div style="font-size:0.84rem;color:#E2E8F0;margin-top:4px;">${esc(a.prompt)}</div>
          <div class="c4-pkt-bar">${esc(a.capture)}</div>
        </div>
        <div class="options-grid">
          ${a.opts.options.map((o, i) => `
            <button type="button" class="option-btn" data-an-oid="${esc(o.oid)}">
              <span class="option-key">${letters[i]}</span>
              <span>${esc(o.text)}</span>
            </button>
          `).join('')}
        </div>
        <div id="an-fb"></div>
      `;

      stageBody.querySelectorAll('[data-an-oid]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (done) return;
          ensureStarted();
          done = true;
          const chosen = btn.getAttribute('data-an-oid');
          const isOk = chosen === a.opts.correctOid;
          stageBody.querySelectorAll('[data-an-oid]').forEach((b) => {
            const oid = b.getAttribute('data-an-oid');
            b.disabled = true;
            if (oid === a.opts.correctOid) b.classList.add('correct');
            else if (oid === chosen && !isOk) b.classList.add('wrong');
          });
          if (isOk) { anomOk++; recordCorrect('Anomalía TCP identificada con precisión.'); }
          else recordWrong('Observa las banderas TCP y números SEQ/ACK en la captura.');
          updateHud(2 + anomIdx + 1, 2 + anomalies.length, 'Secuenciador TCP');
          document.getElementById('an-fb').innerHTML = `
            <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
              <strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(a.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="an-next" class="btn btn-gold">${anomIdx + 1 < anomalies.length ? 'Siguiente anomalía TCP →' : 'Finalizar Secuenciador TCP'}</button>
            </div>
          `;
          document.getElementById('an-next').addEventListener('click', () => {
            sfx.click();
            anomIdx++;
            if (anomIdx < anomalies.length) {
              emitStep(`Anomalía ${anomIdx + 1}/${anomalies.length}`);
              renderAnomaly();
            } else {
              const anomRatio = anomOk / anomalies.length;
              const finalScore = Math.round((hsRatio * 30) + (finRatio * 30) + (anomRatio * 40));
              finishActivity(finalScore, 'Armaste el enlace de 3 vías, el cierre de 4 vías y detectaste saturación SYN, TCP Reset y secuestro de sesión.');
            }
          });
        });
      });
    }

    renderSequencePhase(
      'Fase 1 · Enlace de 3 Vías (TCP 3-Way Handshake)',
      'Selecciona o arrastra las fichas desordenadas para construir la secuencia exacta de establecimiento de sesión TCP:',
      hsSteps,
      hsPoolInit,
      'Ir a Terminación de 4 Vías →',
      'Enlace de 3 Vías',
      (ratio) => {
        hsRatio = ratio;
        updateHud(1, 2 + anomalies.length, 'Secuenciador TCP');
        emitStep('Paso 2 · Cierre 4 Vías');
        renderSequencePhase(
          'Fase 2 · Terminación de 4 Vías (Cierre Ordenado TCP)',
          'Ordena los 4 segmentos para cerrar correctamente ambos sentidos de la sesión TCP:',
          finSteps,
          finPoolInit,
          'Ir a Casos Visuales de Anomalías →',
          'Cierre de 4 Vías',
          (r2) => {
            finRatio = r2;
            updateHud(2, 2 + anomalies.length, 'Secuenciador TCP');
            emitStep(`Anomalía 1/${anomalies.length}`);
            renderAnomaly();
          }
        );
      }
    );
  };

  // =========================================================================
  // 11. C4 M3 · COMPARADOR TCP VS. UDP Y SATURACIÓN (`c4_tcp_udp_flood`)
  // =========================================================================
  registry.c4_tcp_udp_flood = function runC4TcpUdpFlood(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const services = shuffle(
      (spec.services || []).map((s, i) => ({ ...s, uid: `srv_${i}` })),
      prevOrder.zones?.services || null,
      (x) => x.uid
    );
    const protoZones = shuffle(
      (spec.zones || []).map((z) => ({ ...z })),
      prevOrder.zones?.protoBins || null,
      (z) => z.id
    );
    const floodQs = shuffle(
      (spec.floodDiagnostics || []).map((q, i) => {
        const qid = `${spec.id}_fl_${i}`;
        const opts = shuffleOptionsWithIds(q.options, q.answer, `${qid}_opt`, prevOrder, nextOrder, shuffle);
        return { ...q, qid, opts };
      }),
      prevOrder.questions || null,
      (x) => x.qid
    );

    nextOrder.zones.services = services.map((x) => x.uid);
    nextOrder.zones.protoBins = protoZones.map((x) => x.id);
    nextOrder.questions = floodQs.map((x) => x.qid);
    persistOrder();

    let part1Ratio = 0;
    let qIdx = 0;
    let qOk = 0;

    updateHud(0, 1 + floodQs.length, 'TCP vs UDP');
    emitStep('Parte 1 · Clasificador');

    function renderClassifier() {
      const placements = {};
      let selectedUid = null;
      let checked = false;

      function paint() {
        const unassigned = services.filter((s) => !placements[s.uid]);
        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 1 · Clasificador Rápido de Servicios por Protocolo (UDP vs. TCP)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Arrastra o selecciona cada servicio hacia el protocolo de transporte que utiliza de forma predominante/estándar (<strong>DNS, DHCP, TFTP, NFS, SNMP, VoIP</strong> vs. <strong>HTTP, HTTPS, SSH</strong>):
          </p>
          <div class="token-pool">
            ${unassigned.length
              ? unassigned.map((s) => `<button type="button" draggable="true" class="chip-item ${selectedUid === s.uid ? 'selected' : ''}" data-uid="${esc(s.uid)}">${esc(s.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">9 servicios clasificados. Presiona "Verificar clasificación TCP/UDP".</span>'}
          </div>
          <div class="zones-grid">
            ${protoZones.map((z) => {
              const placed = services.filter((s) => placements[s.uid] === z.id);
              return `
                <div class="zone-box" data-zone="${esc(z.id)}">
                  <div class="zone-title">${esc(z.label)}</div>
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
          <div id="tu1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="tu1-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="tu1-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar clasificación TCP/UDP</button>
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

        document.getElementById('tu1-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(placements).forEach((k) => delete placements[k]);
          selectedUid = null;
          sfx.click();
          paint();
        });

        document.getElementById('tu1-check').addEventListener('click', () => {
          if (checked || unassigned.length > 0) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          services.forEach((s) => { if (placements[s.uid] === s.zone) ok++; });
          part1Ratio = ok / services.length;
          if (ok === services.length) recordCorrect('¡Todos los servicios TCP y UDP clasificados!');
          else recordWrong(`Acertaste ${ok} de ${services.length} servicios.`);
          updateHud(1, 1 + floodQs.length, 'TCP vs UDP');
          paint();
          document.getElementById('tu1-fb').innerHTML = `
            <div class="feedback-banner ${ok === services.length ? 'ok' : 'bad'}">
              <strong>Parte 1 (${ok}/${services.length}):</strong> Ahora analiza cómo la saturación UDP desencadena avalanchas ICMP Port Unreachable.
            </div>
            <div class="c2-next-row">
              <button type="button" id="tu1-next" class="btn btn-gold">Ir a Diagnóstico de Inundación UDP →</button>
            </div>
          `;
          document.getElementById('tu1-next').addEventListener('click', () => {
            sfx.click();
            emitStep(`Saturación ${qIdx + 1}/${floodQs.length}`);
            renderFloodQ();
          });
        });
      }

      paint();
    }

    function renderFloodQ() {
      const q = floodQs[qIdx];
      let done = false;
      const letters = ['A', 'B', 'C', 'D'];

      stageBody.innerHTML = `
        <div class="c2-kicker">Diagnóstico de Saturación UDP ${qIdx + 1} de ${floodQs.length}</div>
        <div class="c4-traffic-diagram">
          <div style="font-weight:800;color:#FDE68A;">${esc(q.contextTitle)}</div>
          <div class="c4-pkt-bar">${esc(q.telemetry)}</div>
        </div>
        <div class="scenario-prompt">${esc(q.prompt)}</div>
        <div class="options-grid">
          ${q.opts.options.map((o, i) => `
            <button type="button" class="option-btn" data-fl-oid="${esc(o.oid)}">
              <span class="option-key">${letters[i]}</span>
              <span>${esc(o.text)}</span>
            </button>
          `).join('')}
        </div>
        <div id="tu2-fb"></div>
      `;

      stageBody.querySelectorAll('[data-fl-oid]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (done) return;
          ensureStarted();
          done = true;
          const chosen = btn.getAttribute('data-fl-oid');
          const isOk = chosen === q.opts.correctOid;
          stageBody.querySelectorAll('[data-fl-oid]').forEach((b) => {
            const oid = b.getAttribute('data-fl-oid');
            b.disabled = true;
            if (oid === q.opts.correctOid) b.classList.add('correct');
            else if (oid === chosen && !isOk) b.classList.add('wrong');
          });
          if (isOk) { qOk++; recordCorrect('Diagnóstico de inundación UDP correcto.'); }
          else recordWrong('Revisa la interacción entre puertos UDP cerrados e ICMP Port Unreachable.');
          updateHud(1 + qIdx + 1, 1 + floodQs.length, 'TCP vs UDP');
          document.getElementById('tu2-fb').innerHTML = `
            <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
              <strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="tu2-next" class="btn btn-gold">${qIdx + 1 < floodQs.length ? 'Siguiente diagnóstico →' : 'Finalizar Comparador'}</button>
            </div>
          `;
          document.getElementById('tu2-next').addEventListener('click', () => {
            sfx.click();
            qIdx++;
            if (qIdx < floodQs.length) {
              emitStep(`Saturación ${qIdx + 1}/${floodQs.length}`);
              renderFloodQ();
            } else {
              const part2Ratio = qOk / floodQs.length;
              const totalScore = Math.round((part1Ratio * 60) + (part2Ratio * 40));
              finishActivity(totalScore, 'Clasificaste servicios UDP/TCP y diagnosticaste la avalancha de ICMP Port Unreachable en una inundación UDP.');
            }
          });
        });
      });
    }

    renderClassifier();
  };

  // =========================================================================
  // 12. C4 M4 · TOPOLOGÍA DE SERVICIOS IP (ARP, DHCP Y DNS) (`c4_ip_services_topo`)
  // =========================================================================
  registry.c4_ip_services_topo = function runC4IpServicesTopo(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const arpOptA = shuffleOptionsWithIds(spec.arpStage.q1Options, spec.arpStage.q1Answer, `${spec.id}_arp1`, prevOrder, nextOrder, shuffle);
    const arpOptB = shuffleOptionsWithIds(spec.arpStage.q2Options, spec.arpStage.q2Answer, `${spec.id}_arp2`, prevOrder, nextOrder, shuffle);

    const doraTarget = (spec.dhcpStage.doraSteps || []).map((s, i) => ({ ...s, did: `dora_${i}` }));
    const doraPool = shuffle(doraTarget, prevOrder.order?.doraPool || null, (x) => x.did);
    const dhcpOpt = shuffleOptionsWithIds(spec.dhcpStage.rogueOptions, spec.dhcpStage.rogueAnswer, `${spec.id}_dhcp`, prevOrder, nextOrder, shuffle);

    const dnsRows = shuffle(
      (spec.dnsStage.techniques || []).map((t, i) => ({ ...t, tid: `dns_${i}` })),
      prevOrder.order?.dnsRows || null,
      (x) => x.tid
    );
    const dnsChips = shuffle(
      dnsRows.map((t) => ({ tid: t.tid, name: t.name })),
      prevOrder.order?.dnsChips || null,
      (x) => x.tid
    );

    nextOrder.order.doraPool = doraPool.map((x) => x.did);
    nextOrder.order.dnsRows = dnsRows.map((x) => x.tid);
    nextOrder.order.dnsChips = dnsChips.map((x) => x.tid);
    persistOrder();

    let arpRatio = 0;
    let dhcpRatio = 0;
    updateHud(0, 3, 'Servicios IP LAN');
    emitStep('Incidente 1/3 · ARP');

    function renderArpStage() {
      let pick1 = null;
      let pick2 = null;
      let checked = false;
      const letters = ['A', 'B', 'C', 'D'];

      function paint() {
        stageBody.innerHTML = `
          <div class="c2-kicker">Incidente 1 de 3 · ARP Gratuito Suplantado hacia la Puerta de Enlace</div>
          <div class="c4-traffic-diagram">
            <div style="font-weight:800;color:#FDE68A;">${esc(spec.arpStage.title)}</div>
            <div class="c4-net-flow">
              <div class="c4-net-node"><strong>Host Víctima</strong><span>192.168.10.25 · Tabla ARP envenenada apunta GW al atacante</span></div>
              <div class="c4-net-node threat"><strong>Atacante LAN</strong><span>Envía Gratuitous ARP Reply: "192.168.10.1 está en AA:BB:CC:DE:AD:99"</span></div>
              <div class="c4-net-node target"><strong>Default Gateway</strong><span>192.168.10.1 · MAC real CC:11:22:33:44:55</span></div>
            </div>
            <div class="c4-pkt-bar">${esc(spec.arpStage.trace)}</div>
          </div>

          <div class="c4-two-col">
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">1. Clasificación: Escucha pasiva vs. ataque activo</div>
              <div class="options-grid">
                ${arpOptA.options.map((o, i) => {
                  let cls = pick1 === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === arpOptA.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pick1) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-a1="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">2. Control en switch contra envenenamiento ARP</div>
              <div class="options-grid">
                ${arpOptB.options.map((o, i) => {
                  let cls = pick2 === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === arpOptB.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pick2) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-a2="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
          </div>
          <div id="sv1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="sv1-check" class="btn btn-primary" ${checked || !pick1 || !pick2 ? 'disabled' : ''}>Verificar incidente ARP</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-a1]').forEach((b) => {
          b.addEventListener('click', () => { if (!checked) { ensureStarted(); pick1 = b.getAttribute('data-a1'); sfx.click(); paint(); } });
        });
        stageBody.querySelectorAll('[data-a2]').forEach((b) => {
          b.addEventListener('click', () => { if (!checked) { ensureStarted(); pick2 = b.getAttribute('data-a2'); sfx.click(); paint(); } });
        });

        document.getElementById('sv1-check').addEventListener('click', () => {
          if (checked || !pick1 || !pick2) return;
          ensureStarted();
          checked = true;
          const ok1 = pick1 === arpOptA.correctOid;
          const ok2 = pick2 === arpOptB.correctOid;
          arpRatio = (ok1 ? 0.5 : 0) + (ok2 ? 0.5 : 0);
          if (ok1 && ok2) recordCorrect('Incidente ARP diagnosticado y bloqueado con DAI.');
          else recordWrong('Revisa el comportamiento activo del ARP gratuito y DAI.');
          updateHud(1, 3, 'Servicios IP LAN');
          paint();
          document.getElementById('sv1-fb').innerHTML = `
            <div class="feedback-banner ${ok1 && ok2 ? 'ok' : 'bad'}">
              <strong>Incidente ARP:</strong> ${esc(spec.arpStage.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="sv1-next" class="btn btn-gold">Ir a Incidente 2: Rogue DHCP (DORA) →</button>
            </div>
          `;
          document.getElementById('sv1-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Incidente 2/3 · DHCP');
            renderDhcpStage();
          });
        });
      }

      paint();
    }

    function renderDhcpStage() {
      const slots = new Array(doraTarget.length).fill(null);
      let selectedDid = null;
      let pickRogue = null;
      let checked = false;
      const letters = ['A', 'B', 'C', 'D'];

      function paint() {
        const used = new Set(slots.filter(Boolean));
        const avail = doraPool.filter((d) => !used.has(d.did));
        const ready = slots.every(Boolean) && Boolean(pickRogue);

        stageBody.innerHTML = `
          <div class="c2-kicker">Incidente 2 de 3 · Servidor DHCP Pirata (Rogue DHCP) en la Carrera DORA</div>
          <div class="c4-traffic-diagram">
            <div style="font-weight:800;color:#FDE68A;">${esc(spec.dhcpStage.title)}</div>
            <div class="c4-pkt-bar">${esc(spec.dhcpStage.trace)}</div>
          </div>

          <p style="margin:0 0 8px;color:var(--muted);font-size:0.9rem;">
            <strong>A) Ordena las 4 fases DORA</strong> en que el Rogue DHCP gana la carrera entregando puerta de enlace y DNS falsos:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((d) => `<button type="button" draggable="true" class="chip-item ${selectedDid === d.did ? 'selected' : ''}" data-dora-chip="${esc(d.did)}">${esc(d.label)}</button>`).join('')
              : '<span style="font-size:0.84rem;color:var(--muted);">4 fases DORA ordenadas.</span>'}
          </div>
          <div class="c4-seq-track">
            ${slots.map((did, i) => {
              const obj = did ? doraTarget.find((x) => x.did === did) : null;
              const isOk = checked && did === doraTarget[i].did;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (obj ? 'filled' : '');
              return `<button type="button" class="c4-seq-slot ${cls}" data-dora-slot="${i}" ${checked ? 'disabled' : ''}>
                <span style="font-size:0.72rem;font-weight:800;color:var(--muted);">Paso ${i + 1}</span>
                <span><strong>${obj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(obj.label)}` : '+ Fase DORA'}</strong></span>
              </button>`;
            }).join('')}
          </div>

          <div class="c4-subpanel" style="margin-bottom:12px;">
            <div class="c4-subpanel-title">B) Impacto y defensa contra el servidor DHCP no autorizado</div>
            <div class="options-grid">
              ${dhcpOpt.options.map((o, i) => {
                let cls = pickRogue === o.oid ? 'selected' : '';
                let k = letters[i];
                if (checked) {
                  if (o.oid === dhcpOpt.correctOid) { cls = 'correct'; k = '✓'; }
                  else if (o.oid === pickRogue) { cls = 'wrong'; k = '✕'; }
                  else cls = '';
                }
                return `<button type="button" class="option-btn ${cls}" data-dh-opt="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                  <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                </button>`;
              }).join('')}
            </div>
          </div>

          <div id="sv2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="sv2-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="sv2-check" class="btn btn-primary" ${!ready || checked ? 'disabled' : ''}>Verificar incidente DHCP</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-dora-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-dora-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const did = b.getAttribute('data-dora-chip');
            selectedDid = selectedDid === did ? null : did;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-dora-slot]').forEach((slotEl) => {
          slotEl.addEventListener('dragover', (e) => { e.preventDefault(); });
          slotEl.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const did = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            const pos = Number(slotEl.getAttribute('data-dora-slot'));
            if (did) {
              for (let j = 0; j < slots.length; j++) if (slots[j] === did) slots[j] = null;
              slots[pos] = did;
              selectedDid = null;
              sfx.click();
              paint();
            }
          });
          slotEl.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const pos = Number(slotEl.getAttribute('data-dora-slot'));
            if (selectedDid) {
              for (let j = 0; j < slots.length; j++) if (slots[j] === selectedDid) slots[j] = null;
              slots[pos] = selectedDid;
              selectedDid = null;
            } else if (slots[pos]) {
              slots[pos] = null;
            }
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-dh-opt]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickRogue = b.getAttribute('data-dh-opt');
            sfx.click();
            paint();
          });
        });

        document.getElementById('sv2-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          for (let j = 0; j < slots.length; j++) slots[j] = null;
          selectedDid = null;
          pickRogue = null;
          sfx.click();
          paint();
        });

        document.getElementById('sv2-check').addEventListener('click', () => {
          if (checked || !ready) return;
          ensureStarted();
          checked = true;
          let doraOk = 0;
          doraTarget.forEach((t, i) => { if (slots[i] === t.did) doraOk++; });
          const rogueOk = pickRogue === dhcpOpt.correctOid ? 1 : 0;
          dhcpRatio = ((doraOk / doraTarget.length) * 0.5) + (rogueOk * 0.5);
          if (doraOk === doraTarget.length && rogueOk) recordCorrect('Carrera DORA y bloqueo DHCP Snooping correctos.');
          else recordWrong('Revisa el orden Discover -> Offer -> Request -> ACK y DHCP Snooping.');
          updateHud(2, 3, 'Servicios IP LAN');
          paint();
          document.getElementById('sv2-fb').innerHTML = `
            <div class="feedback-banner ${doraOk === doraTarget.length && rogueOk ? 'ok' : 'bad'}">
              <strong>Incidente DHCP:</strong> ${esc(spec.dhcpStage.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="sv2-next" class="btn btn-gold">Ir a Incidente 3: Emparejador DNS →</button>
            </div>
          `;
          document.getElementById('sv2-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Incidente 3/3 · DNS');
            renderDnsStage();
          });
        });
      }

      paint();
    }

    function renderDnsStage() {
      const linkMap = {};
      let selectedTid = null;
      let activeSlot = null;
      let checked = false;

      function paint() {
        const used = new Set(Object.values(linkMap));
        const avail = dnsChips.filter((c) => !used.has(c.tid));
        const allLinked = avail.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">Incidente 3 de 3 · Emparejador de 6 Técnicas de Ataque y Tunelización DNS</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Asigna cada técnica DNS (<strong>Envenenamiento de caché</strong>, <strong>Fast Flux</strong>, <strong>Double IP Flux</strong>, <strong>DGA</strong>, <strong>Domain Shadowing</strong>, <strong>Tunelización DNS TXT / Cisco Umbrella</strong>) con su descripción operativa:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedTid === c.tid ? 'selected' : ''}" data-dns-chip="${esc(c.tid)}">${esc(c.name)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">6 técnicas DNS asignadas. Presiona "Verificar técnicas DNS".</span>'}
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px;">
            ${dnsRows.map((row) => {
              const assignedTid = linkMap[row.tid];
              const assignedObj = assignedTid ? dnsChips.find((x) => x.tid === assignedTid) : null;
              const isOk = checked && assignedTid === row.tid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : activeSlot === row.tid ? 'selected' : '');
              return `
                <div class="c4-arch-row" style="grid-template-columns:minmax(220px, 1.3fr) minmax(0, 1fr);">
                  <div class="c4-arch-mech">
                    <span style="font-weight:600;">${esc(row.desc)}</span>
                  </div>
                  <button type="button" class="c4-slot-btn ${cls}" data-dns-slot="${esc(row.tid)}" ${checked ? 'disabled' : ''}>
                    ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj.name)}` : '+ Asignar técnica DNS'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div id="sv3-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="sv3-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="sv3-check" class="btn btn-primary" ${!allLinked || checked ? 'disabled' : ''}>Verificar técnicas DNS</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-dns-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-dns-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const tid = b.getAttribute('data-dns-chip');
            if (activeSlot) {
              linkMap[activeSlot] = tid;
              activeSlot = null;
              selectedTid = null;
            } else {
              selectedTid = selectedTid === tid ? null : tid;
            }
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-dns-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const tid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (tid) {
              linkMap[slot.getAttribute('data-dns-slot')] = tid;
              selectedTid = null;
              activeSlot = null;
              sfx.click();
              paint();
            }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowTid = slot.getAttribute('data-dns-slot');
            if (selectedTid) {
              linkMap[rowTid] = selectedTid;
              selectedTid = null;
              activeSlot = null;
            } else if (linkMap[rowTid]) {
              delete linkMap[rowTid];
              activeSlot = null;
            } else {
              activeSlot = activeSlot === rowTid ? null : rowTid;
            }
            sfx.click();
            paint();
          });
        });

        document.getElementById('sv3-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(linkMap).forEach((k) => delete linkMap[k]);
          selectedTid = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('sv3-check').addEventListener('click', () => {
          if (checked || !allLinked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          dnsRows.forEach((r) => { if (linkMap[r.tid] === r.tid) ok++; });
          const dnsRatio = ok / dnsRows.length;
          const finalScore = Math.round((arpRatio * 30) + (dhcpRatio * 30) + (dnsRatio * 40));
          if (ok === dnsRows.length) recordCorrect('¡6 técnicas DNS y bloqueo con Cisco Umbrella verificadas!');
          else recordWrong(`Acertaste ${ok} de ${dnsRows.length} técnicas DNS.`);
          updateHud(3, 3, 'Servicios IP LAN');
          paint();
          document.getElementById('sv3-fb').innerHTML = `
            <div class="feedback-banner ${ok === dnsRows.length ? 'ok' : 'bad'}">
              <strong>Incidente DNS (${ok}/${dnsRows.length}):</strong> Calificación total de topología: ${finalScore}/100.
            </div>
            <div class="c2-next-row">
              <button type="button" id="sv3-finish" class="btn btn-gold">Ver resultado final</button>
            </div>
          `;
          document.getElementById('sv3-finish').addEventListener('click', () => {
            sfx.click();
            finishActivity(finalScore, 'Simulaste ARP gratuito suplantado, la carrera DORA de un Rogue DHCP y 6 técnicas avanzadas de ataque DNS.');
          });
        });
      }

      paint();
    }

    renderArpStage();
  };

  // =========================================================================
  // 13. C4 M4 · AUDITOR DE REGISTROS HTTP Y CADENA WEB (`c4_http_auditor`)
  // =========================================================================
  registry.c4_http_auditor = function runC4HttpAuditor(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const logs = shuffle(
      (spec.logs || []).map((l, i) => ({ ...l, lid: `log_${i}` })),
      prevOrder.order?.logs || null,
      (x) => x.lid
    );
    const families = shuffle(
      (spec.families || []).map((f) => ({ ...f })),
      prevOrder.order?.families || null,
      (x) => x.id
    );
    const chainTarget = (spec.chainStages || []).map((s, i) => ({ ...s, cid: `ch_${i}` }));
    const chainPool = shuffle(chainTarget, prevOrder.order?.chainPool || null, (x) => x.cid);

    nextOrder.order.logs = logs.map((x) => x.lid);
    nextOrder.order.families = families.map((x) => x.id);
    nextOrder.order.chainPool = chainPool.map((x) => x.cid);
    persistOrder();

    let part1Ratio = 0;
    updateHud(0, 2, 'Auditor HTTP');
    emitStep('Parte 1/2 · Códigos HTTP');

    function renderLogPart() {
      const picks = {};
      let checked = false;

      function paint() {
        const allPicked = logs.every((l) => Boolean(picks[l.lid]));
        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 1 de 2 · Inspector de Registros HTTP (Familias 1xx a 5xx)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Audita cada línea del registro del proxy web y clasifica el código de estado HTTP en su categoría oficial:
          </p>
          <div style="display:grid;gap:10px;margin-bottom:14px;">
            ${logs.map((l, i) => `
              <div class="c4-dossier-card" style="margin-bottom:0;">
                <div class="c4-log-box" style="margin-bottom:8px;padding:8px 10px;">
                  <span style="color:#94A3B8;">[Línea ${i + 1}]</span> ${esc(l.line)}
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:6px;">
                  ${families.map((fam) => {
                    const isPicked = picks[l.lid] === fam.id;
                    let cls = isPicked ? 'selected' : '';
                    let mark = '';
                    if (checked) {
                      if (fam.id === l.familyId) { cls = 'correct'; mark = '✓ '; }
                      else if (isPicked) { cls = 'wrong'; mark = '✕ '; }
                      else cls = '';
                    }
                    return `<button type="button" class="chip-item ${cls}" data-log="${esc(l.lid)}" data-fam="${esc(fam.id)}" ${checked ? 'disabled' : ''}>${mark}${esc(fam.label)}</button>`;
                  }).join('')}
                </div>
                ${checked ? `<div style="font-size:0.8rem;color:var(--muted);margin-top:6px;">${esc(l.note)}</div>` : ''}
              </div>
            `).join('')}
          </div>
          <div id="ha1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="ha1-check" class="btn btn-primary" ${!allPicked || checked ? 'disabled' : ''}>Auditar códigos HTTP</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-log]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            picks[b.getAttribute('data-log')] = b.getAttribute('data-fam');
            sfx.click();
            paint();
          });
        });

        document.getElementById('ha1-check').addEventListener('click', () => {
          if (checked || !allPicked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          logs.forEach((l) => { if (picks[l.lid] === l.familyId) ok++; });
          part1Ratio = ok / logs.length;
          if (ok === logs.length) recordCorrect('¡Todas las familias de códigos HTTP 1xx–5xx auditadas!');
          else recordWrong(`Acertaste ${ok} de ${logs.length} códigos HTTP en el registro.`);
          updateHud(1, 2, 'Auditor HTTP');
          paint();
          document.getElementById('ha1-fb').innerHTML = `
            <div class="feedback-banner ${ok === logs.length ? 'ok' : 'bad'}">
              <strong>Auditoría HTTP (${ok}/${logs.length}):</strong> 1xx informativo, 2xx exitoso, 3xx redirección, 4xx error cliente y 5xx error servidor.
            </div>
            <div class="c2-next-row">
              <button type="button" id="ha1-next" class="btn btn-gold">Ir a Parte 2: Cadena de Redirección Web →</button>
            </div>
          `;
          document.getElementById('ha1-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Parte 2/2 · Cadena Web');
            renderChainPart();
          });
        });
      }

      paint();
    }

    function renderChainPart() {
      const slots = new Array(chainTarget.length).fill(null);
      let selectedCid = null;
      let checked = false;

      function paint() {
        const used = new Set(slots.filter(Boolean));
        const avail = chainPool.filter((c) => !used.has(c.cid));
        const allFilled = slots.every(Boolean);

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 2 de 2 · Cadena de Redirección Web Maliciosa (5 Etapas)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Ordena cronológicamente cómo un usuario que visita un portal legítimo termina comprometido por un kit de explotación:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedCid === c.cid ? 'selected' : ''}" data-ch-chip="${esc(c.cid)}">${esc(c.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">5 etapas colocadas. Presiona "Verificar cadena web".</span>'}
          </div>
          <div class="c4-seq-track">
            ${slots.map((cid, i) => {
              const obj = cid ? chainTarget.find((x) => x.cid === cid) : null;
              const isOk = checked && cid === chainTarget[i].cid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (obj ? 'filled' : '');
              return `<button type="button" class="c4-seq-slot ${cls}" data-ch-slot="${i}" ${checked ? 'disabled' : ''}>
                <span style="font-size:0.72rem;font-weight:800;color:var(--muted);">Etapa ${i + 1}</span>
                <span><strong>${obj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(obj.label)}` : '+ Colocar etapa'}</strong></span>
              </button>`;
            }).join('')}
          </div>
          <div id="ha2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="ha2-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="ha2-check" class="btn btn-primary" ${!allFilled || checked ? 'disabled' : ''}>Verificar cadena web</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-ch-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-ch-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const cid = b.getAttribute('data-ch-chip');
            selectedCid = selectedCid === cid ? null : cid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-ch-slot]').forEach((slotEl) => {
          slotEl.addEventListener('dragover', (e) => { e.preventDefault(); });
          slotEl.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const cid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            const pos = Number(slotEl.getAttribute('data-ch-slot'));
            if (cid) {
              for (let j = 0; j < slots.length; j++) if (slots[j] === cid) slots[j] = null;
              slots[pos] = cid;
              selectedCid = null;
              sfx.click();
              paint();
            }
          });
          slotEl.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const pos = Number(slotEl.getAttribute('data-ch-slot'));
            if (selectedCid) {
              for (let j = 0; j < slots.length; j++) if (slots[j] === selectedCid) slots[j] = null;
              slots[pos] = selectedCid;
              selectedCid = null;
            } else if (slots[pos]) {
              slots[pos] = null;
            }
            sfx.click();
            paint();
          });
        });

        document.getElementById('ha2-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          for (let j = 0; j < slots.length; j++) slots[j] = null;
          selectedCid = null;
          sfx.click();
          paint();
        });

        document.getElementById('ha2-check').addEventListener('click', () => {
          if (checked || !allFilled) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          chainTarget.forEach((t, i) => { if (slots[i] === t.cid) ok++; });
          const part2Ratio = ok / chainTarget.length;
          const totalScore = Math.round((part1Ratio * 50) + (part2Ratio * 50));
          if (ok === chainTarget.length) recordCorrect('¡Cadena maliciosa de 5 etapas reconstruida con exactitud!');
          else recordWrong(`Acertaste ${ok} de ${chainTarget.length} etapas de redirección web.`);
          updateHud(2, 2, 'Auditor HTTP');
          paint();
          document.getElementById('ha2-fb').innerHTML = `
            <div class="feedback-banner ${ok === chainTarget.length ? 'ok' : 'bad'}">
              <strong>Cadena Web (${ok}/${chainTarget.length}):</strong> Calificación total: ${totalScore}/100.
            </div>
            <div class="c2-next-row">
              <button type="button" id="ha2-finish" class="btn btn-gold">Ver resultado final</button>
            </div>
          `;
          document.getElementById('ha2-finish').addEventListener('click', () => {
            sfx.click();
            finishActivity(totalScore, 'Auditaste códigos de estado HTTP 1xx–5xx y ordenaste la cadena de redirección web maliciosa.');
          });
        });
      }

      paint();
    }

    renderLogPart();
  };

  // =========================================================================
  // 14. C4 M4 · DEFENSA DE SERVICIOS EMPRESARIALES (`c4_services_defense`)
  // =========================================================================
  registry.c4_services_defense = function runC4ServicesDefense(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const cases = shuffle(
      (spec.cases || []).map((c, i) => {
        const cid = `${spec.id}_sd_${i}`;
        const atk = shuffleOptionsWithIds(c.attackOptions, c.attackAnswer, `${cid}_atk`, prevOrder, nextOrder, shuffle);
        const def = shuffleOptionsWithIds(c.defenseOptions, c.defenseAnswer, `${cid}_def`, prevOrder, nextOrder, shuffle);
        return { ...c, cid, atk, def };
      }),
      prevOrder.questions || null,
      (x) => x.cid
    );
    nextOrder.questions = cases.map((x) => x.cid);
    persistOrder();

    let idx = 0;
    let scoreAcc = 0;
    updateHud(0, cases.length, 'Consola Defensa');
    emitStep(`Caso 1/${cases.length}`);

    function renderCase() {
      const c = cases[idx];
      let pickAtk = null;
      let pickDef = null;
      let checked = false;
      const letters = ['A', 'B', 'C', 'D'];

      function paint() {
        stageBody.innerHTML = `
          <div class="c2-kicker">Caso Empresarial ${idx + 1} de ${cases.length} · ${esc(c.serviceArea)}</div>
          <div class="c4-dossier-card">
            <div class="c4-dossier-meta"><span>Servicio: ${esc(c.serviceArea)}</span><span>·</span><span>Evidencia en Consola</span></div>
            <div style="font-weight:700;margin-bottom:8px;">${esc(c.symptom)}</div>
            <div class="c4-log-box" style="margin-bottom:0;">${esc(c.evidence)}</div>
          </div>

          <div class="c4-two-col">
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">1. Diagnóstico exacto de la amenaza</div>
              <div class="options-grid">
                ${c.atk.options.map((o, i) => {
                  let cls = pickAtk === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === c.atk.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickAtk) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-sd-atk="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">2. Control y defensa exacta recomendada</div>
              <div class="options-grid">
                ${c.def.options.map((o, i) => {
                  let cls = pickDef === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === c.def.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickDef) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-sd-def="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
          </div>

          <div id="sd-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="sd-check" class="btn btn-primary" ${checked || !pickAtk || !pickDef ? 'disabled' : ''}>Aplicar defensa al servicio</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-sd-atk]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickAtk = b.getAttribute('data-sd-atk');
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-sd-def]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickDef = b.getAttribute('data-sd-def');
            sfx.click();
            paint();
          });
        });

        document.getElementById('sd-check').addEventListener('click', () => {
          if (checked || !pickAtk || !pickDef) return;
          ensureStarted();
          checked = true;
          const aOk = pickAtk === c.atk.correctOid;
          const dOk = pickDef === c.def.correctOid;
          scoreAcc += ((aOk ? 0.5 : 0) + (dOk ? 0.5 : 0)) * (100 / cases.length);
          if (aOk && dOk) recordCorrect('Amenaza y defensa de servicio aplicadas con precisión.');
          else recordWrong('Revisa la evidencia de consola para elegir la técnica y el control exacto.');
          updateHud(idx + 1, cases.length, 'Consola Defensa');
          paint();
          document.getElementById('sd-fb').innerHTML = `
            <div class="feedback-banner ${aOk && dOk ? 'ok' : 'bad'}">
              <strong>${aOk && dOk ? '✓ Mitigado:' : '✗ Observación:'}</strong> ${esc(c.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="sd-next" class="btn btn-gold">${idx + 1 < cases.length ? 'Siguiente incidente de servicio →' : 'Finalizar Consola Defensa'}</button>
            </div>
          `;
          document.getElementById('sd-next').addEventListener('click', () => {
            sfx.click();
            idx++;
            if (idx < cases.length) {
              emitStep(`Caso ${idx + 1}/${cases.length}`);
              renderCase();
            } else {
              finishActivity(scoreAcc, 'Diagnosticaste ataques de correo/homógrafos, SQLi/código y XSS almacenado vs. reflejado con Cisco ESA, Umbrella, IPS, proxy web y validación de entradas.');
            }
          });
        });
      }

      paint();
    }

    renderCase();
  };

  // =========================================================================
  // 15. C4 M4 · CENTRO DE RESPUESTA A GUSANOS Y MITIGACIÓN (`c4_worm_mitigation`)
  // =========================================================================
  registry.c4_worm_mitigation = function runC4WormMitigation(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const wormPhases = (spec.wormPhases || []).map((p, i) => ({ ...p, wid: `wp_${i}` }));
    const phasePool = shuffle(wormPhases, prevOrder.order?.phasePool || null, (x) => x.wid);
    const actionPool = shuffle(
      wormPhases.map((p) => ({ wid: p.wid, action: p.action })),
      prevOrder.order?.actionPool || null,
      (x) => x.wid
    );

    const mitRows = shuffle(
      (spec.mitigations || []).map((m, i) => ({ ...m, mid: `mt_${i}` })),
      prevOrder.order?.mitRows || null,
      (x) => x.mid
    );
    const mitChips = shuffle(
      mitRows.map((m) => ({ mid: m.mid, control: m.control })),
      prevOrder.order?.mitChips || null,
      (x) => x.mid
    );

    nextOrder.order.phasePool = phasePool.map((x) => x.wid);
    nextOrder.order.actionPool = actionPool.map((x) => x.wid);
    nextOrder.order.mitRows = mitRows.map((x) => x.mid);
    nextOrder.order.mitChips = mitChips.map((x) => x.mid);
    persistOrder();

    let part1Ratio = 0;
    updateHud(0, 2, 'Respuesta Gusanos');
    emitStep('Parte 1/2 · 4 Fases');

    function renderWormPart() {
      const phaseSlots = new Array(wormPhases.length).fill(null);
      const actionSlots = new Array(wormPhases.length).fill(null);
      let selItem = null; // { kind: 'phase' | 'action', wid }
      let checked = false;

      function paint() {
        const usedP = new Set(phaseSlots.filter(Boolean));
        const usedA = new Set(actionSlots.filter(Boolean));
        const availP = phasePool.filter((p) => !usedP.has(p.wid));
        const availA = actionPool.filter((a) => !usedA.has(a.wid));
        const allFilled = phaseSlots.every(Boolean) && actionSlots.every(Boolean);

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 1 de 2 · Respuesta Táctica de 4 Fases ante Brote de Gusano en la Red</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Ordena las <strong>4 fases oficiales de respuesta</strong> en secuencia y asigna la <strong>maniobra táctica exacta</strong> ejecutada en cada fase:
          </p>

          <div class="c4-two-col" style="margin-bottom:10px;">
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">Banco de Fases (Orden 1 → 4)</div>
              <div class="token-pool" style="margin-bottom:0;">
                ${availP.length
                  ? availP.map((p) => `<button type="button" draggable="true" class="chip-item ${selItem?.kind === 'phase' && selItem.wid === p.wid ? 'selected' : ''}" data-wkind="phase" data-wid="${esc(p.wid)}">${esc(p.phaseName)}</button>`).join('')
                  : '<span style="font-size:0.82rem;color:var(--muted);">4 fases ubicadas</span>'}
              </div>
            </div>
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">Banco de Maniobras Tácticas</div>
              <div class="token-pool" style="margin-bottom:0;">
                ${availA.length
                  ? availA.map((a) => `<button type="button" draggable="true" class="chip-item ${selItem?.kind === 'action' && selItem.wid === a.wid ? 'selected' : ''}" data-wkind="action" data-wid="${esc(a.wid)}">${esc(a.action)}</button>`).join('')
                  : '<span style="font-size:0.82rem;color:var(--muted);">4 maniobras ubicadas</span>'}
              </div>
            </div>
          </div>

          <div class="c4-phase-track">
            ${wormPhases.map((wp, i) => {
              const pWid = phaseSlots[i];
              const aWid = actionSlots[i];
              const pObj = pWid ? wormPhases.find((x) => x.wid === pWid) : null;
              const aObj = aWid ? actionPool.find((x) => x.wid === aWid) : null;
              const pOk = checked && pWid === wp.wid;
              const aOk = checked && aWid === wp.wid;
              return `
                <div class="c4-phase-step ${checked ? (pOk && aOk ? 'done' : '') : (pObj && aObj ? 'active' : '')}">
                  <div style="font-size:0.74rem;font-weight:800;color:var(--muted);margin-bottom:6px;">FASE ${i + 1}</div>
                  <button type="button" class="c4-slot-btn ${checked ? (pOk ? 'ok' : 'bad') : (pObj ? 'filled' : '')}" style="margin-bottom:6px;" data-wslot-kind="phase" data-wslot-idx="${i}" ${checked ? 'disabled' : ''}>
                    ${pObj ? `${checked ? (pOk ? '✓ ' : '✕ ') : ''}${esc(pObj.phaseName)}` : '+ Nombre de fase'}
                  </button>
                  <button type="button" class="c4-slot-btn ${checked ? (aOk ? 'ok' : 'bad') : (aObj ? 'filled' : '')}" data-wslot-kind="action" data-wslot-idx="${i}" ${checked ? 'disabled' : ''}>
                    ${aObj ? `${checked ? (aOk ? '✓ ' : '✕ ') : ''}${esc(aObj.action)}` : '+ Maniobra táctica'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>

          <div id="wm1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="wm1-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="wm1-check" class="btn btn-primary" ${!allFilled || checked ? 'disabled' : ''}>Ejecutar plan de 4 fases</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-wkind]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) {
              e.dataTransfer.setData('text/plain', JSON.stringify({
                kind: b.getAttribute('data-wkind'),
                wid: b.getAttribute('data-wid'),
              }));
            }
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const kind = b.getAttribute('data-wkind');
            const wid = b.getAttribute('data-wid');
            selItem = (selItem && selItem.kind === kind && selItem.wid === wid) ? null : { kind, wid };
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-wslot-kind]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            try {
              const payload = JSON.parse(e.dataTransfer.getData('text/plain') || '{}');
              const sKind = slot.getAttribute('data-wslot-kind');
              const idxPos = Number(slot.getAttribute('data-wslot-idx'));
              if (payload.kind === sKind && payload.wid) {
                const arr = sKind === 'phase' ? phaseSlots : actionSlots;
                for (let j = 0; j < arr.length; j++) if (arr[j] === payload.wid) arr[j] = null;
                arr[idxPos] = payload.wid;
                selItem = null;
                sfx.click();
                paint();
              }
            } catch {}
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const sKind = slot.getAttribute('data-wslot-kind');
            const idxPos = Number(slot.getAttribute('data-wslot-idx'));
            const arr = sKind === 'phase' ? phaseSlots : actionSlots;
            if (selItem && selItem.kind === sKind) {
              for (let j = 0; j < arr.length; j++) if (arr[j] === selItem.wid) arr[j] = null;
              arr[idxPos] = selItem.wid;
              selItem = null;
            } else if (arr[idxPos]) {
              arr[idxPos] = null;
            }
            sfx.click();
            paint();
          });
        });

        document.getElementById('wm1-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          for (let j = 0; j < wormPhases.length; j++) { phaseSlots[j] = null; actionSlots[j] = null; }
          selItem = null;
          sfx.click();
          paint();
        });

        document.getElementById('wm1-check').addEventListener('click', () => {
          if (checked || !allFilled) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          wormPhases.forEach((wp, i) => {
            if (phaseSlots[i] === wp.wid) ok++;
            if (actionSlots[i] === wp.wid) ok++;
          });
          const maxScore = wormPhases.length * 2;
          part1Ratio = ok / maxScore;
          if (ok === maxScore) recordCorrect('¡Plan de respuesta a gusanos en 4 fases ejecutado sin errores!');
          else recordWrong(`Acertaste ${ok} de ${maxScore} elementos del plan de respuesta a gusanos.`);
          updateHud(1, 2, 'Respuesta Gusanos');
          paint();
          document.getElementById('wm1-fb').innerHTML = `
            <div class="feedback-banner ${ok === maxScore ? 'ok' : 'bad'}">
              <strong>Secuencia Oficial (${ok}/${maxScore}):</strong> 1. Contención (segmentación/ACLs) → 2. Inoculación (parches) → 3. Cuarentena (aislar infectados) → 4. Tratamiento (desinfección).
            </div>
            <div class="c2-next-row">
              <button type="button" id="wm1-next" class="btn btn-gold">Ir a Parte 2: Selector de Mitigación →</button>
            </div>
          `;
          document.getElementById('wm1-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Parte 2/2 · Mitigación');
            renderMitigationPart();
          });
        });
      }

      paint();
    }

    function renderMitigationPart() {
      const linkMap = {};
      let selectedMid = null;
      let activeSlot = null;
      let checked = false;

      function paint() {
        const used = new Set(Object.values(linkMap));
        const avail = mitChips.filter((c) => !used.has(c.mid));
        const allLinked = avail.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 2 de 2 · Selector de Mitigación para Reconocimiento, Acceso y DoS (6 Controles)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Enlaza cada vector de ataque en red o acceso con su mitigación exacta (<strong>Confianza mínima</strong>, <strong>MFA</strong>, <strong>DHCP Snooping</strong>, <strong>DAI</strong>, <strong>IP Source Guard</strong>, <strong>Seguridad de puertos</strong>):
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedMid === c.mid ? 'selected' : ''}" data-mt-chip="${esc(c.mid)}">${esc(c.control)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">6 controles asignados. Presiona "Verificar mitigaciones".</span>'}
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px;">
            ${mitRows.map((row) => {
              const assignedMid = linkMap[row.mid];
              const assignedObj = assignedMid ? mitChips.find((x) => x.mid === assignedMid) : null;
              const isOk = checked && assignedMid === row.mid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : activeSlot === row.mid ? 'selected' : '');
              return `
                <div class="c4-arch-row" style="grid-template-columns:minmax(220px, 1.3fr) minmax(0, 1fr);">
                  <div class="c4-arch-mech">
                    <span>${esc(row.attack)}</span>
                    <small style="color:var(--muted);font-size:0.74rem;font-weight:600;">${esc(row.scope)}</small>
                  </div>
                  <button type="button" class="c4-slot-btn ${cls}" data-mt-slot="${esc(row.mid)}" ${checked ? 'disabled' : ''}>
                    ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj.control)}` : '+ Asignar mitigación'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div id="wm2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="wm2-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="wm2-check" class="btn btn-primary" ${!allLinked || checked ? 'disabled' : ''}>Verificar mitigaciones</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-mt-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-mt-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const mid = b.getAttribute('data-mt-chip');
            if (activeSlot) {
              linkMap[activeSlot] = mid;
              activeSlot = null;
              selectedMid = null;
            } else {
              selectedMid = selectedMid === mid ? null : mid;
            }
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-mt-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const mid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (mid) {
              linkMap[slot.getAttribute('data-mt-slot')] = mid;
              selectedMid = null;
              activeSlot = null;
              sfx.click();
              paint();
            }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowMid = slot.getAttribute('data-mt-slot');
            if (selectedMid) {
              linkMap[rowMid] = selectedMid;
              selectedMid = null;
              activeSlot = null;
            } else if (linkMap[rowMid]) {
              delete linkMap[rowMid];
              activeSlot = null;
            } else {
              activeSlot = activeSlot === rowMid ? null : rowMid;
            }
            sfx.click();
            paint();
          });
        });

        document.getElementById('wm2-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(linkMap).forEach((k) => delete linkMap[k]);
          selectedMid = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('wm2-check').addEventListener('click', () => {
          if (checked || !allLinked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          mitRows.forEach((r) => { if (linkMap[r.mid] === r.mid) ok++; });
          const part2Ratio = ok / mitRows.length;
          const finalScore = Math.round((part1Ratio * 50) + (part2Ratio * 50));
          if (ok === mitRows.length) recordCorrect('¡Todos los controles de mitigación en red y acceso enlazados!');
          else recordWrong(`Acertaste ${ok} de ${mitRows.length} controles de mitigación.`);
          updateHud(2, 2, 'Respuesta Gusanos');
          paint();
          document.getElementById('wm2-fb').innerHTML = `
            <div class="feedback-banner ${ok === mitRows.length ? 'ok' : 'bad'}">
              <strong>Mitigaciones (${ok}/${mitRows.length}):</strong> Calificación total: ${finalScore}/100.
            </div>
            <div class="c2-next-row">
              <button type="button" id="wm2-finish" class="btn btn-gold">Ver resultado final</button>
            </div>
          `;
          document.getElementById('wm2-finish').addEventListener('click', () => {
            sfx.click();
            finishActivity(finalScore, 'Aplicaste las 4 fases de respuesta a gusanos y seleccionaste mitigaciones LAN y de acceso (MFA, confianza mínima, DHCP Snooping, DAI, IP Source Guard y seguridad de puertos).');
          });
        });
      }

      paint();
    }

    renderWormPart();
  };

  // =========================================================================
  // 16. C4 M5 · CONSTRUCTOR DE TRAMA 802.11 Y CSMA/CA (`c4_wlan_frame_csma`)
  // =========================================================================
  registry.c4_wlan_frame_csma = function runC4WlanFrameCsma(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const csmaTarget = (spec.csmaSteps || []).map((s, i) => ({ ...s, cid: `csma_${i}` }));
    const csmaPool = shuffle(csmaTarget, prevOrder.order?.csmaPool || null, (x) => x.cid);

    const frameTargets = (spec.frameFields || []).map((f, i) => ({ ...f, fid: `f802_${i}` }));
    const frameChips = shuffle(
      frameTargets.map((f) => ({ fid: f.fid, label: f.label })),
      prevOrder.order?.frameChips || null,
      (x) => x.fid
    );

    const diagQs = shuffle(
      (spec.discoveryQs || []).map((q, i) => {
        const qid = `${spec.id}_wd_${i}`;
        const opts = shuffleOptionsWithIds(q.options, q.answer, `${qid}_opt`, prevOrder, nextOrder, shuffle);
        return { ...q, qid, opts };
      }),
      prevOrder.questions || null,
      (x) => x.qid
    );

    nextOrder.order.csmaPool = csmaPool.map((x) => x.cid);
    nextOrder.order.frameChips = frameChips.map((x) => x.fid);
    nextOrder.questions = diagQs.map((x) => x.qid);
    persistOrder();

    let part1Ratio = 0;
    let part2Ratio = 0;
    let qIdx = 0;
    let qOk = 0;

    updateHud(0, 2 + diagQs.length, '802.11 / CSMA-CA');
    emitStep('Parte 1 · Ciclo CSMA/CA');

    function renderCsmaPart() {
      const slots = new Array(csmaTarget.length).fill(null);
      let selectedCid = null;
      let checked = false;

      function paint() {
        const used = new Set(slots.filter(Boolean));
        const avail = csmaPool.filter((c) => !used.has(c.cid));
        const allFilled = slots.every(Boolean);

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 1 de 3 · Secuenciador del Ciclo CSMA/CA en Redes Wi-Fi (5 Pasos)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Ordena las fichas desordenadas para completar la contención de acceso al medio inalámbrico mediante <strong>CSMA/CA (con RTS/CTS)</strong>:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedCid === c.cid ? 'selected' : ''}" data-csma-chip="${esc(c.cid)}">${esc(c.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">5 pasos CSMA/CA ordenados. Presiona "Verificar ciclo CSMA/CA".</span>'}
          </div>
          <div class="c4-seq-track">
            ${slots.map((cid, i) => {
              const obj = cid ? csmaTarget.find((x) => x.cid === cid) : null;
              const isOk = checked && cid === csmaTarget[i].cid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (obj ? 'filled' : '');
              return `<button type="button" class="c4-seq-slot ${cls}" data-csma-slot="${i}" ${checked ? 'disabled' : ''}>
                <span style="font-size:0.72rem;font-weight:800;color:var(--muted);">Paso ${i + 1}</span>
                <span><strong>${obj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(obj.label)}` : '+ Colocar acción'}</strong></span>
              </button>`;
            }).join('')}
          </div>
          <div id="wc1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="wc1-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="wc1-check" class="btn btn-primary" ${!allFilled || checked ? 'disabled' : ''}>Verificar ciclo CSMA/CA</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-csma-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-csma-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const cid = b.getAttribute('data-csma-chip');
            selectedCid = selectedCid === cid ? null : cid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-csma-slot]').forEach((slotEl) => {
          slotEl.addEventListener('dragover', (e) => { e.preventDefault(); });
          slotEl.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const cid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            const pos = Number(slotEl.getAttribute('data-csma-slot'));
            if (cid) {
              for (let j = 0; j < slots.length; j++) if (slots[j] === cid) slots[j] = null;
              slots[pos] = cid;
              selectedCid = null;
              sfx.click();
              paint();
            }
          });
          slotEl.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const pos = Number(slotEl.getAttribute('data-csma-slot'));
            if (selectedCid) {
              for (let j = 0; j < slots.length; j++) if (slots[j] === selectedCid) slots[j] = null;
              slots[pos] = selectedCid;
              selectedCid = null;
            } else if (slots[pos]) {
              slots[pos] = null;
            }
            sfx.click();
            paint();
          });
        });

        document.getElementById('wc1-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          for (let j = 0; j < slots.length; j++) slots[j] = null;
          selectedCid = null;
          sfx.click();
          paint();
        });

        document.getElementById('wc1-check').addEventListener('click', () => {
          if (checked || !allFilled) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          csmaTarget.forEach((t, i) => { if (slots[i] === t.cid) ok++; });
          part1Ratio = ok / csmaTarget.length;
          if (ok === csmaTarget.length) recordCorrect('¡Ciclo CSMA/CA con RTS/CTS y ACK ordenado correctamente!');
          else recordWrong(`Acertaste ${ok} de ${csmaTarget.length} pasos del ciclo CSMA/CA.`);
          updateHud(1, 2 + diagQs.length, '802.11 / CSMA-CA');
          paint();
          document.getElementById('wc1-fb').innerHTML = `
            <div class="feedback-banner ${ok === csmaTarget.length ? 'ok' : 'bad'}">
              <strong>CSMA/CA (${ok}/${csmaTarget.length}):</strong> Escuchar canal → Enviar RTS → Recibir CTS → Transmitir datos → Recibir ACK.
            </div>
            <div class="c2-next-row">
              <button type="button" id="wc1-next" class="btn btn-gold">Ir a Parte 2: Diagrama de Trama 802.11 →</button>
            </div>
          `;
          document.getElementById('wc1-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Parte 2 · Trama 802.11');
            renderFramePart();
          });
        });
      }

      paint();
    }

    function renderFramePart() {
      const slotMap = {};
      let selectedFid = null;
      let activeSlot = null;
      let checked = false;

      const slotByKey = {};
      frameTargets.forEach((t) => { slotByKey[t.slotKey] = t; });

      function paint() {
        const used = new Set(Object.values(slotMap));
        const avail = frameChips.filter((c) => !used.has(c.fid));
        const allFilled = avail.length === 0;

        function renderSlot(slotKey, spanClass, hint) {
          const t = slotByKey[slotKey];
          const assignedFid = slotMap[t.fid];
          const assignedChip = assignedFid ? frameChips.find((x) => x.fid === assignedFid) : null;
          const isOk = checked && assignedFid === t.fid;
          const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedChip ? 'filled' : activeSlot === t.fid ? 'active' : '');
          return `<button type="button" class="c4-hdr-cell ${spanClass} ${cls}" data-w802-slot="${esc(t.fid)}" ${checked ? 'disabled' : ''}>
            <span>${assignedChip ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedChip.label)}` : `+ ${esc(hint)}`}</span>
            <span style="font-size:0.68rem;color:var(--muted);">${esc(t.bytes)}</span>
          </button>`;
        }

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 2 de 3 · Diagrama Interactivo de Trama IEEE 802.11 (7 Campos Clave)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Ubica los 7 campos oficiales de la trama inalámbrica 802.11 (<strong>Control de trama</strong>, <strong>Duración</strong>, <strong>Direcciones 1–4</strong> y <strong>FCS</strong>):
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedFid === c.fid ? 'selected' : ''}" data-w802-chip="${esc(c.fid)}">${esc(c.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">7 campos 802.11 colocados. Presiona "Verificar trama 802.11".</span>'}
          </div>
          <div class="c4-hdr-frame" style="margin-bottom:12px;">
            <div class="c4-hdr-title"><span>Estructura de Trama MAC IEEE 802.11</span><span class="mono" style="font-size:0.74rem;color:var(--muted);">Encabezado + Carga + FCS</span></div>
            <div class="c4-hdr-grid">
              ${renderSlot('fc', '', '2 Bytes · Control')}
              ${renderSlot('dur', '', '2 Bytes · NAV/ID')}
              ${renderSlot('addr1', '', '6 Bytes · Receptor')}
              ${renderSlot('addr2', '', '6 Bytes · Transmisor')}
              ${renderSlot('addr3', 'span-2', '6 Bytes · Destino/BSSID')}
              <div class="c4-hdr-cell static-field"><span>Control de Secuencia</span><span style="font-size:0.68rem;">2 Bytes</span></div>
              ${renderSlot('addr4', '', '6 Bytes · WDS/Puente')}
              <div class="c4-hdr-cell static-field span-3"><span>Cuerpo de Trama / Datos Cifrados (0–2304 Bytes)</span></div>
              ${renderSlot('fcs', '', '4 Bytes · Integridad')}
            </div>
          </div>
          <div id="wc2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="wc2-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="wc2-check" class="btn btn-primary" ${!allFilled || checked ? 'disabled' : ''}>Verificar trama 802.11</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-w802-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-w802-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const fid = b.getAttribute('data-w802-chip');
            if (activeSlot) { slotMap[activeSlot] = fid; activeSlot = null; selectedFid = null; }
            else selectedFid = selectedFid === fid ? null : fid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-w802-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const fid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (fid) { slotMap[slot.getAttribute('data-w802-slot')] = fid; selectedFid = null; activeSlot = null; sfx.click(); paint(); }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowFid = slot.getAttribute('data-w802-slot');
            if (selectedFid) { slotMap[rowFid] = selectedFid; selectedFid = null; activeSlot = null; }
            else if (slotMap[rowFid]) { delete slotMap[rowFid]; activeSlot = null; }
            else activeSlot = activeSlot === rowFid ? null : rowFid;
            sfx.click();
            paint();
          });
        });

        document.getElementById('wc2-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(slotMap).forEach((k) => delete slotMap[k]);
          selectedFid = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('wc2-check').addEventListener('click', () => {
          if (checked || !allFilled) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          frameTargets.forEach((t) => { if (slotMap[t.fid] === t.fid) ok++; });
          part2Ratio = ok / frameTargets.length;
          if (ok === frameTargets.length) recordCorrect('¡Trama 802.11 completa (7/7 campos)!');
          else recordWrong(`Ubicaste ${ok} de ${frameTargets.length} campos de la trama 802.11.`);
          updateHud(2, 2 + diagQs.length, '802.11 / CSMA-CA');
          paint();
          document.getElementById('wc2-fb').innerHTML = `
            <div class="feedback-banner ${ok === frameTargets.length ? 'ok' : 'bad'}">
              <strong>Trama 802.11 (${ok}/${frameTargets.length}):</strong> Ahora evalúa el descubrimiento pasivo/activo y la arquitectura LWAP + WLC.
            </div>
            <div class="c2-next-row">
              <button type="button" id="wc2-next" class="btn btn-gold">Ir a Descubrimiento y Arquitectura WLC →</button>
            </div>
          `;
          document.getElementById('wc2-next').addEventListener('click', () => {
            sfx.click();
            emitStep(`Arquitectura 1/${diagQs.length}`);
            renderDiscoveryQ();
          });
        });
      }

      paint();
    }

    function renderDiscoveryQ() {
      const q = diagQs[qIdx];
      let done = false;
      const letters = ['A', 'B', 'C', 'D'];

      stageBody.innerHTML = `
        <div class="c2-kicker">Parte 3 de 3 · Descubrimiento WLAN y Arquitectura LWAP + WLC (${qIdx + 1}/${diagQs.length})</div>
        <div class="c4-dossier-card">
          <div class="c4-dossier-meta"><span>${esc(q.topic)}</span></div>
          <div class="scenario-prompt" style="margin-bottom:0;">${esc(q.prompt)}</div>
        </div>
        <div class="options-grid">
          ${q.opts.options.map((o, i) => `
            <button type="button" class="option-btn" data-wdiag-oid="${esc(o.oid)}">
              <span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span>
            </button>
          `).join('')}
        </div>
        <div id="wc3-fb"></div>
      `;

      stageBody.querySelectorAll('[data-wdiag-oid]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (done) return;
          ensureStarted();
          done = true;
          const chosen = btn.getAttribute('data-wdiag-oid');
          const isOk = chosen === q.opts.correctOid;
          stageBody.querySelectorAll('[data-wdiag-oid]').forEach((b) => {
            const oid = b.getAttribute('data-wdiag-oid');
            b.disabled = true;
            if (oid === q.opts.correctOid) b.classList.add('correct');
            else if (oid === chosen && !isOk) b.classList.add('wrong');
          });
          if (isOk) { qOk++; recordCorrect('Concepto WLAN validado.'); }
          else recordWrong('Revisa la diferencia entre Beacon, Probe Request/Response y LWAP+WLC.');
          updateHud(2 + qIdx + 1, 2 + diagQs.length, '802.11 / CSMA-CA');
          document.getElementById('wc3-fb').innerHTML = `
            <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
              <strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="wc3-next" class="btn btn-gold">${qIdx + 1 < diagQs.length ? 'Siguiente pregunta →' : 'Finalizar Constructor 802.11'}</button>
            </div>
          `;
          document.getElementById('wc3-next').addEventListener('click', () => {
            sfx.click();
            qIdx++;
            if (qIdx < diagQs.length) {
              emitStep(`Arquitectura ${qIdx + 1}/${diagQs.length}`);
              renderDiscoveryQ();
            } else {
              const part3Ratio = qOk / diagQs.length;
              const score = Math.round((part1Ratio * 35) + (part2Ratio * 40) + (part3Ratio * 25));
              finishActivity(score, 'Dominaste el ciclo CSMA/CA, los campos de la trama 802.11, el descubrimiento Beacon/Probe y la arquitectura LWAP + WLC.');
            }
          });
        });
      });
    }

    renderCsmaPart();
  };

  // =========================================================================
  // 17. C4 M5 · DETECTOR DE AMENAZAS WLAN (`c4_wlan_threat_map`)
  // =========================================================================
  registry.c4_wlan_threat_map = function runC4WlanThreatMap(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const incidents = shuffle(
      (spec.incidents || []).map((inc, i) => {
        const iid = `${spec.id}_wl_${i}`;
        const diag = shuffleOptionsWithIds(inc.diagOptions, inc.diagAnswer, `${iid}_dg`, prevOrder, nextOrder, shuffle);
        const mit = shuffleOptionsWithIds(inc.mitOptions, inc.mitAnswer, `${iid}_mt`, prevOrder, nextOrder, shuffle);
        return { ...inc, iid, diag, mit };
      }),
      prevOrder.questions || null,
      (x) => x.iid
    );
    nextOrder.questions = incidents.map((x) => x.iid);
    persistOrder();

    let idx = 0;
    let scoreAcc = 0;
    const clearedRooms = new Set();
    updateHud(0, incidents.length, 'Mapa WLAN');
    emitStep(`Zona 1/${incidents.length}`);

    function renderIncident() {
      const inc = incidents[idx];
      let pickDiag = null;
      let pickMit = null;
      let checked = false;
      const letters = ['A', 'B', 'C', 'D'];

      function paint() {
        stageBody.innerHTML = `
          <div class="c2-kicker">Mapa Interactivo de Oficina WLAN · Incidente ${idx + 1} de ${incidents.length}</div>
          <div class="c4-floorplan">
            ${(spec.rooms || []).map((rm) => {
              const isAlert = rm.id === inc.roomId;
              const isCleared = clearedRooms.has(rm.id) && !isAlert;
              const cls = isAlert ? 'alert' : isCleared ? 'cleared' : '';
              const badge = isAlert ? '⚠ ALERTA ACTIVA' : isCleared ? '✓ AUDITADO' : 'Monitoreo RF';
              return `
                <div class="c4-floor-room ${cls}">
                  <strong>${esc(rm.name)}</strong>
                  <div style="font-size:0.71rem;opacity:0.9;">${esc(badge)}</div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="c4-radar-banner">
            <div style="font-weight:800;color:#FDE68A;">${esc(inc.headline)}</div>
            <div style="font-size:0.86rem;color:#E2E8F0;margin-top:4px;">${esc(inc.symptom)}</div>
            <div class="c4-pkt-bar">${esc(inc.rfTelemetry)}</div>
          </div>

          <div class="c4-two-col">
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">1. Diagnóstico de la amenaza inalámbrica</div>
              <div class="options-grid">
                ${inc.diag.options.map((o, i) => {
                  let cls = pickDiag === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === inc.diag.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickDiag) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-wt-dg="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">2. Impacto técnico y acción correctiva</div>
              <div class="options-grid">
                ${inc.mit.options.map((o, i) => {
                  let cls = pickMit === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === inc.mit.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickMit) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-wt-mt="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
          </div>

          <div id="wt-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="wt-check" class="btn btn-primary" ${checked || !pickDiag || !pickMit ? 'disabled' : ''}>Diagnosticar zona de oficina</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-wt-dg]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickDiag = b.getAttribute('data-wt-dg');
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-wt-mt]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickMit = b.getAttribute('data-wt-mt');
            sfx.click();
            paint();
          });
        });

        document.getElementById('wt-check').addEventListener('click', () => {
          if (checked || !pickDiag || !pickMit) return;
          ensureStarted();
          checked = true;
          clearedRooms.add(inc.roomId);
          const dOk = pickDiag === inc.diag.correctOid;
          const mOk = pickMit === inc.mit.correctOid;
          scoreAcc += ((dOk ? 0.5 : 0) + (mOk ? 0.5 : 0)) * (100 / incidents.length);
          if (dOk && mOk) recordCorrect('Amenaza WLAN detectada y mitigada en el plano.');
          else recordWrong('Revisa la telemetría de radiofrecuencia y banda 2.4/5 GHz.');
          updateHud(idx + 1, incidents.length, 'Mapa WLAN');
          paint();
          document.getElementById('wt-fb').innerHTML = `
            <div class="feedback-banner ${dOk && mOk ? 'ok' : 'bad'}">
              <strong>${dOk && mOk ? '✓ Zona asegurada:' : '✗ Revisión:'}</strong> ${esc(inc.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="wt-next" class="btn btn-gold">${idx + 1 < incidents.length ? 'Siguiente zona de oficina →' : 'Finalizar Detector WLAN'}</button>
            </div>
          `;
          document.getElementById('wt-next').addEventListener('click', () => {
            sfx.click();
            idx++;
            if (idx < incidents.length) {
              emitStep(`Zona ${idx + 1}/${incidents.length}`);
              renderIncident();
            } else {
              finishActivity(scoreAcc, 'Detectaste intercepción de datos, interferencia 2.4 vs. 5 GHz, DoS, Rogue AP y Evil Twin MitM en el mapa de oficina.');
            }
          });
        });
      }

      paint();
    }

    renderIncident();
  };

  // =========================================================================
  // 18. C4 M5 · CONFIGURADOR DE SEGURIDAD WI-FI (`c4_wifi_security_sim`)
  // =========================================================================
  registry.c4_wifi_security_sim = function runC4WifiSecuritySim(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const scenarios = shuffle(
      (spec.scenarios || []).map((sc, i) => {
        const sid = `${spec.id}_wf_${i}`;
        const cfg = shuffleOptionsWithIds(sc.cfgOptions, sc.cfgAnswer, `${sid}_cfg`, prevOrder, nextOrder, shuffle);
        const ev = shuffleOptionsWithIds(sc.evalOptions, sc.evalAnswer, `${sid}_ev`, prevOrder, nextOrder, shuffle);
        return { ...sc, sid, cfg, ev };
      }),
      prevOrder.questions || null,
      (x) => x.sid
    );
    nextOrder.questions = scenarios.map((x) => x.sid);
    persistOrder();

    let idx = 0;
    let scoreAcc = 0;
    updateHud(0, scenarios.length, 'Panel WLC/Router');
    emitStep(`Perfil 1/${scenarios.length}`);

    function renderScenario() {
      const sc = scenarios[idx];
      let pickCfg = null;
      let pickEv = null;
      let checked = false;
      const letters = ['A', 'B', 'C', 'D'];

      function paint() {
        stageBody.innerHTML = `
          <div class="c2-kicker">Simulador de Router / Controlador WLC · Escenario ${idx + 1} de ${scenarios.length}</div>
          <div class="c4-wlc-panel">
            <div class="c4-wlc-header">
              <span>WLC / Router Configurator · ${esc(sc.profileName)}</span>
              <span class="mono" style="font-size:0.74rem;color:#86EFAC;">${esc(sc.badge)}</span>
            </div>
            <div style="font-size:0.88rem;color:#E2E8F0;margin-bottom:8px;">${esc(sc.requirement)}</div>
            <div class="c4-pkt-bar" style="margin-top:0;">${esc(sc.currentConfig)}</div>
          </div>

          <div class="c4-two-col">
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">1. Configuración de seguridad / cifrado</div>
              <div class="options-grid">
                ${sc.cfg.options.map((o, i) => {
                  let cls = pickCfg === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === sc.cfg.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickCfg) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-wf-cfg="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">2. Evaluación técnica y puertos / limitaciones</div>
              <div class="options-grid">
                ${sc.ev.options.map((o, i) => {
                  let cls = pickEv === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === sc.ev.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickEv) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-wf-ev="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
          </div>

          <div id="wf-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="wf-check" class="btn btn-primary" ${checked || !pickCfg || !pickEv ? 'disabled' : ''}>Aplicar política Wi-Fi</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-wf-cfg]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickCfg = b.getAttribute('data-wf-cfg');
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-wf-ev]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickEv = b.getAttribute('data-wf-ev');
            sfx.click();
            paint();
          });
        });

        document.getElementById('wf-check').addEventListener('click', () => {
          if (checked || !pickCfg || !pickEv) return;
          ensureStarted();
          checked = true;
          const cOk = pickCfg === sc.cfg.correctOid;
          const eOk = pickEv === sc.ev.correctOid;
          scoreAcc += ((cOk ? 0.5 : 0) + (eOk ? 0.5 : 0)) * (100 / scenarios.length);
          if (cOk && eOk) recordCorrect('Política inalámbrica aplicada en el controlador.');
          else recordWrong('Revisa los cifrados RC4/TKIP/AES-CCMP, PMF y puertos RADIUS 1812/1813.');
          updateHud(idx + 1, scenarios.length, 'Panel WLC/Router');
          paint();
          document.getElementById('wf-fb').innerHTML = `
            <div class="feedback-banner ${cOk && eOk ? 'ok' : 'bad'}">
              <strong>${cOk && eOk ? '✓ Aplicado:' : '✗ Observación:'}</strong> ${esc(sc.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="wf-next" class="btn btn-gold">${idx + 1 < scenarios.length ? 'Siguiente perfil Wi-Fi →' : 'Finalizar Configurador Wi-Fi'}</button>
            </div>
          `;
          document.getElementById('wf-next').addEventListener('click', () => {
            sfx.click();
            idx++;
            if (idx < scenarios.length) {
              emitStep(`Perfil ${idx + 1}/${scenarios.length}`);
              renderScenario();
            } else {
              finishActivity(scoreAcc, 'Configuraste WEP/WPA/WPA2/WPA3, PSK vs. 802.1X/RADIUS (UDP 1812/1813) y evaluaste SSID oculto y filtrado MAC.');
            }
          });
        });
      }

      paint();
    }

    renderScenario();
  };

  // =========================================================================
  // 19. C4 M6 · ARQUITECTO DE FIREWALLS Y ZONAS (`c4_firewall_architect`)
  // =========================================================================
  registry.c4_firewall_architect = function runC4FirewallArchitect(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const flows = shuffle(
      (spec.topoFlows || []).map((fl, i) => ({ ...fl, flid: `fl_${i}` })),
      prevOrder.order?.flows || null,
      (x) => x.flid
    );
    const fwTypes = shuffle(
      (spec.firewallTypes || []).map((t, i) => ({ ...t, ftid: `fwt_${i}` })),
      prevOrder.order?.fwTypes || null,
      (x) => x.ftid
    );
    const fwChips = shuffle(
      fwTypes.map((t) => ({ ftid: t.ftid, name: t.name })),
      prevOrder.order?.fwChips || null,
      (x) => x.ftid
    );

    nextOrder.order.flows = flows.map((x) => x.flid);
    nextOrder.order.fwTypes = fwTypes.map((x) => x.ftid);
    nextOrder.order.fwChips = fwChips.map((x) => x.ftid);
    persistOrder();

    let part1Ratio = 0;
    updateHud(0, 2, 'Arquitecto FW');
    emitStep('Parte 1/2 · Zonas y Flujos');

    function renderFlowPart() {
      const picks = {};
      let checked = false;

      function paint() {
        const allPicked = flows.every((f) => Boolean(picks[f.flid]));
        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 1 de 2 · Simulador de Flujos en Privado/Público, DMZ (3 Interfaces) y ZPF</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Configura cada flujo como <strong>Permitir</strong> o <strong>Bloquear</strong> según las reglas oficiales de arquitecturas Privado/Público, DMZ de 3 interfaces y Firewall Basado en Zonas (ZPF):
          </p>
          <div style="display:grid;gap:8px;margin-bottom:14px;">
            ${flows.map((f) => {
              const cur = picks[f.flid];
              const ok = checked && cur === f.expected;
              return `
                <div class="c4-flow-row" style="${checked ? (ok ? 'border-color:var(--success);background:var(--success-bg);' : 'border-color:var(--error);background:var(--error-bg);') : ''}">
                  <div>
                    <div style="font-size:0.73rem;font-weight:800;color:var(--muted);">${esc(f.archLabel)}</div>
                    <div style="font-weight:700;font-size:0.88rem;">${esc(f.flowLabel)}</div>
                    ${checked ? `<div style="font-size:0.78rem;color:var(--muted);margin-top:3px;">${ok ? '✓ ' : '✕ '}${esc(f.note)}</div>` : ''}
                  </div>
                  <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
                    <button type="button" class="chip-item ${cur === 'allow' ? (checked ? (f.expected === 'allow' ? 'correct' : 'wrong') : 'selected') : ''}" data-fw-flow="${esc(f.flid)}" data-fw-act="allow" ${checked ? 'disabled' : ''}>Permitir</button>
                    <button type="button" class="chip-item ${cur === 'deny' ? (checked ? (f.expected === 'deny' ? 'correct' : 'wrong') : 'selected') : ''}" data-fw-flow="${esc(f.flid)}" data-fw-act="deny" ${checked ? 'disabled' : ''}>Bloquear</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
          <div id="fw1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="fw1-check" class="btn btn-primary" ${!allPicked || checked ? 'disabled' : ''}>Aplicar reglas de zona</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-fw-flow]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            picks[b.getAttribute('data-fw-flow')] = b.getAttribute('data-fw-act');
            sfx.click();
            paint();
          });
        });

        document.getElementById('fw1-check').addEventListener('click', () => {
          if (checked || !allPicked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          flows.forEach((f) => { if (picks[f.flid] === f.expected) ok++; });
          part1Ratio = ok / flows.length;
          if (ok === flows.length) recordCorrect('¡Flujos Privado/Público, DMZ y ZPF configurados sin fallas!');
          else recordWrong(`Acertaste ${ok} de ${flows.length} reglas de flujo entre zonas.`);
          updateHud(1, 2, 'Arquitecto FW');
          paint();
          document.getElementById('fw1-fb').innerHTML = `
            <div class="feedback-banner ${ok === flows.length ? 'ok' : 'bad'}">
              <strong>Topologías (${ok}/${flows.length}):</strong> En ZPF el tráfico intra-zona es libre, inter-zona se bloquea por defecto salvo política, y la self-zone es la excepción permitida.
            </div>
            <div class="c2-next-row">
              <button type="button" id="fw1-next" class="btn btn-gold">Ir a Parte 2: Emparejador de 7 Tipos de Firewall →</button>
            </div>
          `;
          document.getElementById('fw1-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Parte 2/2 · Tipos Firewall');
            renderTypesPart();
          });
        });
      }

      paint();
    }

    function renderTypesPart() {
      const linkMap = {};
      let selectedFtid = null;
      let activeSlot = null;
      let checked = false;

      function paint() {
        const used = new Set(Object.values(linkMap));
        const avail = fwChips.filter((c) => !used.has(c.ftid));
        const allLinked = avail.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 2 de 2 · Emparejador de 7 Tipos de Firewall</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Asigna cada arquitectura de firewall (<strong>Sin estado L3–4</strong>, <strong>Con estado L3–5</strong>, <strong>Proxy/Gateway L3–7</strong>, <strong>NGFW</strong>, <strong>Transparente</strong>, <strong>Híbrido</strong> y <strong>Basado en host</strong>) con su descripción técnica:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedFtid === c.ftid ? 'selected' : ''}" data-fwt-chip="${esc(c.ftid)}">${esc(c.name)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">7 tipos de firewall asignados. Presiona "Verificar tipos de firewall".</span>'}
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px;">
            ${fwTypes.map((row) => {
              const assignedFtid = linkMap[row.ftid];
              const assignedObj = assignedFtid ? fwChips.find((x) => x.ftid === assignedFtid) : null;
              const isOk = checked && assignedFtid === row.ftid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : activeSlot === row.ftid ? 'selected' : '');
              return `
                <div class="c4-arch-row" style="grid-template-columns:minmax(220px, 1.35fr) minmax(0, 1fr);">
                  <div class="c4-arch-mech">
                    <span style="font-weight:600;">${esc(row.desc)}</span>
                  </div>
                  <button type="button" class="c4-slot-btn ${cls}" data-fwt-slot="${esc(row.ftid)}" ${checked ? 'disabled' : ''}>
                    ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj.name)}` : '+ Asignar tipo de firewall'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div id="fw2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="fw2-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="fw2-check" class="btn btn-primary" ${!allLinked || checked ? 'disabled' : ''}>Verificar tipos de firewall</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-fwt-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-fwt-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const ftid = b.getAttribute('data-fwt-chip');
            if (activeSlot) { linkMap[activeSlot] = ftid; activeSlot = null; selectedFtid = null; }
            else selectedFtid = selectedFtid === ftid ? null : ftid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-fwt-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const ftid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (ftid) { linkMap[slot.getAttribute('data-fwt-slot')] = ftid; selectedFtid = null; activeSlot = null; sfx.click(); paint(); }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowFtid = slot.getAttribute('data-fwt-slot');
            if (selectedFtid) { linkMap[rowFtid] = selectedFtid; selectedFtid = null; activeSlot = null; }
            else if (linkMap[rowFtid]) { delete linkMap[rowFtid]; activeSlot = null; }
            else activeSlot = activeSlot === rowFtid ? null : rowFtid;
            sfx.click();
            paint();
          });
        });

        document.getElementById('fw2-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(linkMap).forEach((k) => delete linkMap[k]);
          selectedFtid = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('fw2-check').addEventListener('click', () => {
          if (checked || !allLinked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          fwTypes.forEach((r) => { if (linkMap[r.ftid] === r.ftid) ok++; });
          const part2Ratio = ok / fwTypes.length;
          const totalScore = Math.round((part1Ratio * 50) + (part2Ratio * 50));
          if (ok === fwTypes.length) recordCorrect('¡Los 7 tipos de firewall emparejados con exactitud!');
          else recordWrong(`Acertaste ${ok} de ${fwTypes.length} tipos de firewall.`);
          updateHud(2, 2, 'Arquitecto FW');
          paint();
          document.getElementById('fw2-fb').innerHTML = `
            <div class="feedback-banner ${ok === fwTypes.length ? 'ok' : 'bad'}">
              <strong>Tipos de Firewall (${ok}/${fwTypes.length}):</strong> Calificación total: ${totalScore}/100.
            </div>
            <div class="c2-next-row">
              <button type="button" id="fw2-finish" class="btn btn-gold">Ver resultado final</button>
            </div>
          `;
          document.getElementById('fw2-finish').addEventListener('click', () => {
            sfx.click();
            finishActivity(totalScore, 'Configuraste flujos Privado/Público, DMZ y ZPF y distinguiste los 7 tipos de firewall.');
          });
        });
      }

      paint();
    }

    renderFlowPart();
  };

  // =========================================================================
  // 20. C4 M6 · MATRIZ IDS VS. IPS Y DISPOSITIVOS CISCO (`c4_ids_ips_matrix`)
  // =========================================================================
  registry.c4_ids_ips_matrix = function runC4IdsIpsMatrix(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const traits = shuffle(
      (spec.idsIpsTraits || []).map((t, i) => ({ ...t, uid: `tr_${i}` })),
      prevOrder.zones?.traits || null,
      (x) => x.uid
    );
    const zones = shuffle(
      (spec.zones || []).map((z) => ({ ...z })),
      prevOrder.zones?.bins || null,
      (z) => z.id
    );
    const hipsQs = shuffle(
      (spec.hipsQuestions || []).map((q, i) => {
        const qid = `${spec.id}_hp_${i}`;
        const opts = shuffleOptionsWithIds(q.options, q.answer, `${qid}_opt`, prevOrder, nextOrder, shuffle);
        return { ...q, qid, opts };
      }),
      prevOrder.questions || null,
      (x) => x.qid
    );
    const ciscoRows = shuffle(
      (spec.ciscoDevices || []).map((d, i) => ({ ...d, cscId: `csc_${i}` })),
      prevOrder.order?.ciscoRows || null,
      (x) => x.cscId
    );
    const ciscoChips = shuffle(
      ciscoRows.map((d) => ({ cscId: d.cscId, name: d.name })),
      prevOrder.order?.ciscoChips || null,
      (x) => x.cscId
    );

    nextOrder.zones.traits = traits.map((x) => x.uid);
    nextOrder.zones.bins = zones.map((x) => x.id);
    nextOrder.questions = hipsQs.map((x) => x.qid);
    nextOrder.order.ciscoRows = ciscoRows.map((x) => x.cscId);
    nextOrder.order.ciscoChips = ciscoChips.map((x) => x.cscId);
    persistOrder();

    let part1Ratio = 0;
    let qIdx = 0;
    let qOk = 0;
    updateHud(0, 2 + hipsQs.length, 'IDS vs IPS');
    emitStep('Parte 1 · Matriz IDS/IPS');

    function renderMatrixPart() {
      const placements = {};
      let selectedUid = null;
      let checked = false;

      function paint() {
        const unassigned = traits.filter((t) => !placements[t.uid]);
        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 1 de 3 · Tablero Comparativo: Ventajas y Desventajas de IDS vs. IPS</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Clasifica cada característica operativa entre <strong>IDS (Sensor fuera de banda)</strong> e <strong>IPS (Prevención en línea)</strong>:
          </p>
          <div class="token-pool">
            ${unassigned.length
              ? unassigned.map((t) => `<button type="button" draggable="true" class="chip-item ${selectedUid === t.uid ? 'selected' : ''}" data-uid="${esc(t.uid)}">${esc(t.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">7 características clasificadas. Presiona "Verificar matriz IDS/IPS".</span>'}
          </div>
          <div class="zones-grid">
            ${zones.map((z) => {
              const placed = traits.filter((t) => placements[t.uid] === z.id);
              return `
                <div class="zone-box" data-zone="${esc(z.id)}">
                  <div class="zone-title">${esc(z.label)}</div>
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
          <div id="ii1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="ii1-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="ii1-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar matriz IDS/IPS</button>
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

        document.getElementById('ii1-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(placements).forEach((k) => delete placements[k]);
          selectedUid = null;
          sfx.click();
          paint();
        });

        document.getElementById('ii1-check').addEventListener('click', () => {
          if (checked || unassigned.length > 0) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          traits.forEach((t) => { if (placements[t.uid] === t.zone) ok++; });
          part1Ratio = ok / traits.length;
          if (ok === traits.length) recordCorrect('¡Matriz comparativa IDS vs. IPS completada (7/7)!');
          else recordWrong(`Acertaste ${ok} de ${traits.length} características IDS vs. IPS.`);
          updateHud(1, 2 + hipsQs.length, 'IDS vs IPS');
          paint();
          document.getElementById('ii1-fb').innerHTML = `
            <div class="feedback-banner ${ok === traits.length ? 'ok' : 'bad'}">
              <strong>Matriz (${ok}/${traits.length}):</strong> IDS observa copias fuera de banda sin latencia; IPS actúa en línea, normaliza transmisiones y bloquea paquetes.
            </div>
            <div class="c2-next-row">
              <button type="button" id="ii1-next" class="btn btn-gold">Ir a Parte 2: HIPS y Patrones de Firma →</button>
            </div>
          `;
          document.getElementById('ii1-next').addEventListener('click', () => {
            sfx.click();
            emitStep(`Firmas 1/${hipsQs.length}`);
            renderHipsQ();
          });
        });
      }

      paint();
    }

    function renderHipsQ() {
      const q = hipsQs[qIdx];
      let done = false;
      const letters = ['A', 'B', 'C', 'D'];

      stageBody.innerHTML = `
        <div class="c2-kicker">Parte 2 de 3 · HIPS vs. IPS de Red y Firmas (${qIdx + 1}/${hipsQs.length})</div>
        <div class="c4-dossier-card">
          <div class="c4-dossier-meta"><span>${esc(q.context)}</span></div>
          <div class="scenario-prompt" style="margin-bottom:0;">${esc(q.prompt)}</div>
        </div>
        <div class="options-grid">
          ${q.opts.options.map((o, i) => `
            <button type="button" class="option-btn" data-hips-oid="${esc(o.oid)}">
              <span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span>
            </button>
          `).join('')}
        </div>
        <div id="ii2-fb"></div>
      `;

      stageBody.querySelectorAll('[data-hips-oid]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (done) return;
          ensureStarted();
          done = true;
          const chosen = btn.getAttribute('data-hips-oid');
          const isOk = chosen === q.opts.correctOid;
          stageBody.querySelectorAll('[data-hips-oid]').forEach((b) => {
            const oid = b.getAttribute('data-hips-oid');
            b.disabled = true;
            if (oid === q.opts.correctOid) b.classList.add('correct');
            else if (oid === chosen && !isOk) b.classList.add('wrong');
          });
          if (isOk) { qOk++; recordCorrect('Análisis HIPS / firmas acertado.'); }
          else recordWrong('Revisa la diferencia entre HIPS, IPS de red y firmas atómicas vs. compuestas.');
          updateHud(1 + qIdx + 1, 2 + hipsQs.length, 'IDS vs IPS');
          document.getElementById('ii2-fb').innerHTML = `
            <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
              <strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="ii2-next" class="btn btn-gold">${qIdx + 1 < hipsQs.length ? 'Siguiente análisis →' : 'Ir a Parte 3: Dispositivos Cisco →'}</button>
            </div>
          `;
          document.getElementById('ii2-next').addEventListener('click', () => {
            sfx.click();
            qIdx++;
            if (qIdx < hipsQs.length) {
              emitStep(`Firmas ${qIdx + 1}/${hipsQs.length}`);
              renderHipsQ();
            } else {
              emitStep('Parte 3 · Soluciones Cisco');
              renderCiscoPart();
            }
          });
        });
      });
    }

    function renderCiscoPart() {
      const linkMap = {};
      let selectedCsc = null;
      let activeSlot = null;
      let checked = false;

      function paint() {
        const used = new Set(Object.values(linkMap));
        const avail = ciscoChips.filter((c) => !used.has(c.cscId));
        const allLinked = avail.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 3 de 3 · Emparejador de Dispositivos y Ecosistema Cisco (AMP, WSA, ESA y Talos)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Conecta cada plataforma Cisco con su función oficial en la defensa contra amenazas avanzadas:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedCsc === c.cscId ? 'selected' : ''}" data-csc-chip="${esc(c.cscId)}">${esc(c.name)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">4 soluciones Cisco enlazadas. Presiona "Finalizar Matriz".</span>'}
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px;">
            ${ciscoRows.map((row) => {
              const assignedId = linkMap[row.cscId];
              const assignedObj = assignedId ? ciscoChips.find((x) => x.cscId === assignedId) : null;
              const isOk = checked && assignedId === row.cscId;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : activeSlot === row.cscId ? 'selected' : '');
              return `
                <div class="c4-arch-row" style="grid-template-columns:minmax(220px, 1.35fr) minmax(0, 1fr);">
                  <div class="c4-arch-mech">
                    <span style="font-weight:600;">${esc(row.role)}</span>
                  </div>
                  <button type="button" class="c4-slot-btn ${cls}" data-csc-slot="${esc(row.cscId)}" ${checked ? 'disabled' : ''}>
                    ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj.name)}` : '+ Asignar solución Cisco'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div id="ii3-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="ii3-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="ii3-check" class="btn btn-primary" ${!allLinked || checked ? 'disabled' : ''}>Verificar soluciones Cisco</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-csc-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-csc-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const cid = b.getAttribute('data-csc-chip');
            if (activeSlot) { linkMap[activeSlot] = cid; activeSlot = null; selectedCsc = null; }
            else selectedCsc = selectedCsc === cid ? null : cid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-csc-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const cid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (cid) { linkMap[slot.getAttribute('data-csc-slot')] = cid; selectedCsc = null; activeSlot = null; sfx.click(); paint(); }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowId = slot.getAttribute('data-csc-slot');
            if (selectedCsc) { linkMap[rowId] = selectedCsc; selectedCsc = null; activeSlot = null; }
            else if (linkMap[rowId]) { delete linkMap[rowId]; activeSlot = null; }
            else activeSlot = activeSlot === rowId ? null : rowId;
            sfx.click();
            paint();
          });
        });

        document.getElementById('ii3-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(linkMap).forEach((k) => delete linkMap[k]);
          selectedCsc = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('ii3-check').addEventListener('click', () => {
          if (checked || !allLinked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          ciscoRows.forEach((r) => { if (linkMap[r.cscId] === r.cscId) ok++; });
          const part2Ratio = qOk / hipsQs.length;
          const part3Ratio = ok / ciscoRows.length;
          const totalScore = Math.round((part1Ratio * 40) + (part2Ratio * 30) + (part3Ratio * 30));
          if (ok === ciscoRows.length) recordCorrect('¡Plataformas Cisco AMP, WSA, ESA y Talos enlazadas!');
          else recordWrong(`Acertaste ${ok} de ${ciscoRows.length} soluciones Cisco.`);
          updateHud(2 + hipsQs.length, 2 + hipsQs.length, 'IDS vs IPS');
          paint();
          document.getElementById('ii3-fb').innerHTML = `
            <div class="feedback-banner ${ok === ciscoRows.length ? 'ok' : 'bad'}">
              <strong>Soluciones Cisco (${ok}/${ciscoRows.length}):</strong> Calificación final: ${totalScore}/100.
            </div>
            <div class="c2-next-row">
              <button type="button" id="ii3-finish" class="btn btn-gold">Ver resultado final</button>
            </div>
          `;
          document.getElementById('ii3-finish').addEventListener('click', () => {
            sfx.click();
            finishActivity(totalScore, 'Comparaste IDS vs. IPS, HIPS, patrones atómicos/compuestos y soluciones Cisco AMP, WSA, ESA y Talos.');
          });
        });
      }

      paint();
    }

    renderMatrixPart();
  };

  // =========================================================================
  // 21. C4 M6 · CONSTRUCTOR DE ACLS IPV4 (`c4_acl_builder`)
  // =========================================================================
  registry.c4_acl_builder = function runC4AclBuilder(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const packets = shuffle(
      (spec.packets || []).map((p, i) => {
        const pid = `${spec.id}_pk_${i}`;
        const tOpts = shuffleOptionsWithIds(p.typeOptions, p.typeAnswer, `${pid}_tp`, prevOrder, nextOrder, shuffle);
        const rOpts = shuffleOptionsWithIds(p.ruleOptions, p.ruleAnswer, `${pid}_rl`, prevOrder, nextOrder, shuffle);
        return { ...p, pid, tOpts, rOpts };
      }),
      prevOrder.questions || null,
      (x) => x.pid
    );
    nextOrder.questions = packets.map((x) => x.pid);
    persistOrder();

    let idx = 0;
    let scoreAcc = 0;
    updateHud(0, packets.length, 'ACLs IPv4');
    emitStep(`Paquete 1/${packets.length}`);

    function renderPacket() {
      const p = packets[idx];
      let pickType = null;
      let pickRule = null;
      let checked = false;
      const letters = ['A', 'B', 'C', 'D'];

      function paint() {
        stageBody.innerHTML = `
          <div class="c2-kicker">Simulador de Filtrado IPv4 · Paquete Entrante ${idx + 1} de ${packets.length}</div>
          <div class="c4-wlc-panel">
            <div class="c4-wlc-header">
              <span>${esc(p.policyGoal)}</span>
              <span class="mono" style="font-size:0.74rem;color:#FDE68A;">${esc(p.interfaceNote)}</span>
            </div>
            <div class="c4-acl-pkt">
              <div class="c4-acl-kv"><span>Protocolo</span><strong>${esc(p.proto)}</strong></div>
              <div class="c4-acl-kv"><span>IP Origen</span><strong>${esc(p.srcIp)}</strong></div>
              <div class="c4-acl-kv"><span>IP Destino</span><strong>${esc(p.dstIp)}</strong></div>
              <div class="c4-acl-kv"><span>Puerto Dest.</span><strong>${esc(p.dstPort)}</strong></div>
              <div class="c4-acl-kv"><span>Banderas TCP</span><strong>${esc(p.flags)}</strong></div>
            </div>
          </div>

          <div class="c4-two-col">
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">1. Tipo de ACL requerida (Estándar vs. Extendida)</div>
              <div class="options-grid">
                ${p.tOpts.options.map((o, i) => {
                  let cls = pickType === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === p.tOpts.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickType) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-acl-tp="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">2. Sentencia ACE y decisión Permit / Deny</div>
              <div class="options-grid">
                ${p.rOpts.options.map((o, i) => {
                  let cls = pickRule === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === p.rOpts.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickRule) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-acl-rl="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
          </div>

          <div id="acl-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="acl-check" class="btn btn-primary" ${checked || !pickType || !pickRule ? 'disabled' : ''}>Evaluar paquete contra ACL</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-acl-tp]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickType = b.getAttribute('data-acl-tp');
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-acl-rl]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickRule = b.getAttribute('data-acl-rl');
            sfx.click();
            paint();
          });
        });

        document.getElementById('acl-check').addEventListener('click', () => {
          if (checked || !pickType || !pickRule) return;
          ensureStarted();
          checked = true;
          const tOk = pickType === p.tOpts.correctOid;
          const rOk = pickRule === p.rOpts.correctOid;
          scoreAcc += ((tOk ? 0.5 : 0) + (rOk ? 0.5 : 0)) * (100 / packets.length);
          if (tOk && rOk) recordCorrect('Regla ACL IPv4 aplicada con exactitud.');
          else recordWrong('Recuerda: ACL estándar solo filtra IP origen; extendida filtra L3/L4 y ACK/RST (established).');
          updateHud(idx + 1, packets.length, 'ACLs IPv4');
          paint();
          document.getElementById('acl-fb').innerHTML = `
            <div class="feedback-banner ${tOk && rOk ? 'ok' : 'bad'}">
              <strong>${tOk && rOk ? '✓ Filtrado correcto:' : '✗ Observación:'}</strong> ${esc(p.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="acl-next" class="btn btn-gold">${idx + 1 < packets.length ? 'Siguiente paquete entrante →' : 'Finalizar Constructor ACLs'}</button>
            </div>
          `;
          document.getElementById('acl-next').addEventListener('click', () => {
            sfx.click();
            idx++;
            if (idx < packets.length) {
              emitStep(`Paquete ${idx + 1}/${packets.length}`);
              renderPacket();
            } else {
              finishActivity(scoreAcc, 'Evaluaste 6 paquetes entrantes eligiendo entre ACLs estándar y extendidas, puertos TCP/UDP y sesiones established (ACK/RST).');
            }
          });
        });
      }

      paint();
    }

    renderPacket();
  };

  // =========================================================================
  // 22. C4 M6 · CONSOLA DE SERVICIOS DE SEGURIDAD (`c4_security_services`)
  // =========================================================================
  registry.c4_security_services = function runC4SecurityServices(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const srvRows = shuffle(
      (spec.services7 || []).map((s, i) => ({ ...s, s7id: `s7_${i}` })),
      prevOrder.order?.srvRows || null,
      (x) => x.s7id
    );
    const srvChips = shuffle(
      srvRows.map((s) => ({ s7id: s.s7id, name: s.name })),
      prevOrder.order?.srvChips || null,
      (x) => x.s7id
    );
    const aaaTraits = shuffle(
      (spec.aaaTraits || []).map((t, i) => ({ ...t, uid: `aaa_${i}` })),
      prevOrder.zones?.aaaTraits || null,
      (x) => x.uid
    );
    const aaaZones = shuffle(
      (spec.aaaZones || []).map((z) => ({ ...z })),
      prevOrder.zones?.aaaBins || null,
      (z) => z.id
    );

    nextOrder.order.srvRows = srvRows.map((x) => x.s7id);
    nextOrder.order.srvChips = srvChips.map((x) => x.s7id);
    nextOrder.zones.aaaTraits = aaaTraits.map((x) => x.uid);
    nextOrder.zones.aaaBins = aaaZones.map((x) => x.id);
    persistOrder();

    let part1Ratio = 0;
    updateHud(0, 2, 'Servicios Red');
    emitStep('Parte 1/2 · 7 Servicios');

    function renderServicesPart() {
      const linkMap = {};
      let selectedS7 = null;
      let activeSlot = null;
      let checked = false;

      function paint() {
        const used = new Set(Object.values(linkMap));
        const avail = srvChips.filter((c) => !used.has(c.s7id));
        const allLinked = avail.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 1 de 2 · Emparejador Técnico de 7 Servicios de Monitoreo, Control y Túneles</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Conecta los 7 servicios clave (<strong>SNMP</strong>, <strong>NetFlow</strong>, <strong>SPAN</strong>, <strong>Syslog</strong>, <strong>NTP</strong>, <strong>AAA</strong>, <strong>VPN</strong>) con su arquitectura técnica exacta:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedS7 === c.s7id ? 'selected' : ''}" data-srv7-chip="${esc(c.s7id)}">${esc(c.name)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">7 servicios asignados. Presiona "Verificar 7 servicios".</span>'}
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px;">
            ${srvRows.map((row) => {
              const assignedId = linkMap[row.s7id];
              const assignedObj = assignedId ? srvChips.find((x) => x.s7id === assignedId) : null;
              const isOk = checked && assignedId === row.s7id;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : activeSlot === row.s7id ? 'selected' : '');
              return `
                <div class="c4-arch-row" style="grid-template-columns:minmax(220px, 1.35fr) minmax(0, 1fr);">
                  <div class="c4-arch-mech">
                    <span style="font-weight:600;">${esc(row.desc)}</span>
                  </div>
                  <button type="button" class="c4-slot-btn ${cls}" data-srv7-slot="${esc(row.s7id)}" ${checked ? 'disabled' : ''}>
                    ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj.name)}` : '+ Asignar servicio'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div id="ss1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="ss1-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="ss1-check" class="btn btn-primary" ${!allLinked || checked ? 'disabled' : ''}>Verificar 7 servicios</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-srv7-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-srv7-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const sid = b.getAttribute('data-srv7-chip');
            if (activeSlot) { linkMap[activeSlot] = sid; activeSlot = null; selectedS7 = null; }
            else selectedS7 = selectedS7 === sid ? null : sid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-srv7-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const sid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (sid) { linkMap[slot.getAttribute('data-srv7-slot')] = sid; selectedS7 = null; activeSlot = null; sfx.click(); paint(); }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowId = slot.getAttribute('data-srv7-slot');
            if (selectedS7) { linkMap[rowId] = selectedS7; selectedS7 = null; activeSlot = null; }
            else if (linkMap[rowId]) { delete linkMap[rowId]; activeSlot = null; }
            else activeSlot = activeSlot === rowId ? null : rowId;
            sfx.click();
            paint();
          });
        });

        document.getElementById('ss1-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(linkMap).forEach((k) => delete linkMap[k]);
          selectedS7 = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('ss1-check').addEventListener('click', () => {
          if (checked || !allLinked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          srvRows.forEach((r) => { if (linkMap[r.s7id] === r.s7id) ok++; });
          part1Ratio = ok / srvRows.length;
          if (ok === srvRows.length) recordCorrect('¡Los 7 servicios de seguridad y monitoreo emparejados (7/7)!');
          else recordWrong(`Acertaste ${ok} de ${srvRows.length} servicios técnicos.`);
          updateHud(1, 2, 'Servicios Red');
          paint();
          document.getElementById('ss1-fb').innerHTML = `
            <div class="feedback-banner ${ok === srvRows.length ? 'ok' : 'bad'}">
              <strong>Servicios (${ok}/${srvRows.length}):</strong> Ahora compara los protocolos AAA: TACACS+ frente a RADIUS.
            </div>
            <div class="c2-next-row">
              <button type="button" id="ss1-next" class="btn btn-gold">Ir a Parte 2: TACACS+ vs. RADIUS →</button>
            </div>
          `;
          document.getElementById('ss1-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Parte 2/2 · TACACS+ vs RADIUS');
            renderAaaPart();
          });
        });
      }

      paint();
    }

    function renderAaaPart() {
      const placements = {};
      let selectedUid = null;
      let checked = false;

      function paint() {
        const unassigned = aaaTraits.filter((t) => !placements[t.uid]);
        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 2 de 2 · Comparador AAA: TACACS+ (Cisco) vs. RADIUS (RFC Abierto)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Clasifica los 6 atributos entre <strong>TACACS+</strong> y <strong>RADIUS</strong> (transporte, cifrado, autorización de comandos y contabilidad):
          </p>
          <div class="token-pool">
            ${unassigned.length
              ? unassigned.map((t) => `<button type="button" draggable="true" class="chip-item ${selectedUid === t.uid ? 'selected' : ''}" data-uid="${esc(t.uid)}">${esc(t.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">6 atributos AAA clasificados. Presiona "Verificar TACACS+ vs. RADIUS".</span>'}
          </div>
          <div class="zones-grid">
            ${aaaZones.map((z) => {
              const placed = aaaTraits.filter((t) => placements[t.uid] === z.id);
              return `
                <div class="zone-box" data-zone="${esc(z.id)}">
                  <div class="zone-title">${esc(z.label)}</div>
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
          <div id="ss2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="ss2-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="ss2-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar TACACS+ vs. RADIUS</button>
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

        document.getElementById('ss2-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(placements).forEach((k) => delete placements[k]);
          selectedUid = null;
          sfx.click();
          paint();
        });

        document.getElementById('ss2-check').addEventListener('click', () => {
          if (checked || unassigned.length > 0) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          aaaTraits.forEach((t) => { if (placements[t.uid] === t.zone) ok++; });
          const part2Ratio = ok / aaaTraits.length;
          const totalScore = Math.round((part1Ratio * 55) + (part2Ratio * 45));
          if (ok === aaaTraits.length) recordCorrect('¡Comparativa TACACS+ vs. RADIUS sin errores!');
          else recordWrong(`Acertaste ${ok} de ${aaaTraits.length} atributos entre TACACS+ y RADIUS.`);
          updateHud(2, 2, 'Servicios Red');
          paint();
          document.getElementById('ss2-fb').innerHTML = `
            <div class="feedback-banner ${ok === aaaTraits.length ? 'ok' : 'bad'}">
              <strong>TACACS+ vs. RADIUS (${ok}/${aaaTraits.length}):</strong> Calificación total: ${totalScore}/100.
            </div>
            <div class="c2-next-row">
              <button type="button" id="ss2-finish" class="btn btn-gold">Ver resultado final</button>
            </div>
          `;
          document.getElementById('ss2-finish').addEventListener('click', () => {
            sfx.click();
            finishActivity(totalScore, 'Emparejaste SNMP, NetFlow, SPAN, Syslog, NTP, AAA (TACACS+ vs. RADIUS) y VPN.');
          });
        });
      }

      paint();
    }

    renderServicesPart();
  };

  // =========================================================================
  // 23. C4 M7 · EXPLORADOR DE ARQUITECTURA, ARRANQUE Y NTFS (`c4_win_arch_boot`)
  // =========================================================================
  registry.c4_win_arch_boot = function runC4WinArchBoot(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const archItems = shuffle(
      (spec.archItems || []).map((it, i) => ({ ...it, uid: `wa_${i}` })),
      prevOrder.zones?.archItems || null,
      (x) => x.uid
    );
    const archZones = shuffle(
      (spec.archZones || []).map((z) => ({ ...z })),
      prevOrder.zones?.archBins || null,
      (z) => z.id
    );
    const ntfsRows = shuffle(
      (spec.ntfsItems || []).map((n, i) => ({ ...n, nid: `ntfs_${i}` })),
      prevOrder.order?.ntfsRows || null,
      (x) => x.nid
    );
    const ntfsChips = shuffle(
      ntfsRows.map((n) => ({ nid: n.nid, name: n.name })),
      prevOrder.order?.ntfsChips || null,
      (x) => x.nid
    );
    const bootTarget = (spec.bootSteps || []).map((s, i) => ({ ...s, bid: `bt_${i}` }));
    const bootPool = shuffle(bootTarget, prevOrder.order?.bootPool || null, (x) => x.bid);

    nextOrder.zones.archItems = archItems.map((x) => x.uid);
    nextOrder.zones.archBins = archZones.map((z) => z.id);
    nextOrder.order.ntfsRows = ntfsRows.map((x) => x.nid);
    nextOrder.order.ntfsChips = ntfsChips.map((x) => x.nid);
    nextOrder.order.bootPool = bootPool.map((x) => x.bid);
    persistOrder();

    let part1aRatio = 0;
    let part1bRatio = 0;

    updateHud(0, 3, 'Windows NTFS');
    emitStep('Paso 1a · HAL y Modos');

    function renderArchPart() {
      const placements = {};
      let selectedUid = null;
      let checked = false;

      function paint() {
        const unassigned = archItems.filter((it) => !placements[it.uid]);
        stageBody.innerHTML = `
          <div class="c2-kicker">Paso 1 de 3 · Arquitectura Windows: HAL, Modo Usuario y Modo Kernel</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Clasifica cada componente operativo entre <strong>Modo Usuario (restringido)</strong>, <strong>Modo Kernel (acceso directo)</strong> y <strong>HAL</strong>:
          </p>
          <div class="token-pool">
            ${unassigned.length
              ? unassigned.map((it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${esc(it.uid)}">${esc(it.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">5 componentes clasificados. Presiona "Verificar arquitectura".</span>'}
          </div>
          <div class="c4-zones-dense">
            ${archZones.map((z) => {
              const placed = archItems.filter((it) => placements[it.uid] === z.id);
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
          <div id="wa1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="wa1-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="wa1-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar arquitectura</button>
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

        document.getElementById('wa1-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(placements).forEach((k) => delete placements[k]);
          selectedUid = null;
          sfx.click();
          paint();
        });

        document.getElementById('wa1-check').addEventListener('click', () => {
          if (checked || unassigned.length > 0) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          archItems.forEach((it) => { if (placements[it.uid] === it.zone) ok++; });
          part1aRatio = ok / archItems.length;
          if (ok === archItems.length) recordCorrect('¡Arquitectura HAL, Modo Usuario y Modo Kernel dominada!');
          else recordWrong(`Acertaste ${ok} de ${archItems.length} componentes de arquitectura.`);
          updateHud(1, 3, 'Windows NTFS');
          paint();
          document.getElementById('wa1-fb').innerHTML = `
            <div class="feedback-banner ${ok === archItems.length ? 'ok' : 'bad'}">
              <strong>Arquitectura (${ok}/${archItems.length}):</strong> Modo Usuario opera restringido; Modo Kernel accede directo al hardware y HAL aísla el kernel del hardware físico.
            </div>
            <div class="c2-next-row">
              <button type="button" id="wa1-next" class="btn btn-gold">Ir a Estructuras NTFS (ADS) →</button>
            </div>
          `;
          document.getElementById('wa1-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Paso 1b · Estructuras NTFS');
            renderNtfsPart();
          });
        });
      }

      paint();
    }

    function renderNtfsPart() {
      const linkMap = {};
      let selectedNid = null;
      let activeSlot = null;
      let checked = false;

      function paint() {
        const used = new Set(Object.values(linkMap));
        const avail = ntfsChips.filter((c) => !used.has(c.nid));
        const allLinked = avail.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">Paso 2 de 3 · Estructuras Clave del Sistema de Archivos NTFS</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Enlaza cada estructura NTFS (<strong>Sector de arranque</strong>, <strong>MFT</strong>, <strong>Archivos del sistema</strong> y <strong>Flujos de Datos Alternativos archivo.txt:ADS</strong>) con su función:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedNid === c.nid ? 'selected' : ''}" data-ntfs-chip="${esc(c.nid)}">${esc(c.name)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">4 estructuras NTFS enlazadas. Presiona "Verificar estructuras NTFS".</span>'}
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px;">
            ${ntfsRows.map((row) => {
              const assignedNid = linkMap[row.nid];
              const assignedObj = assignedNid ? ntfsChips.find((x) => x.nid === assignedNid) : null;
              const isOk = checked && assignedNid === row.nid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : activeSlot === row.nid ? 'selected' : '');
              return `
                <div class="c4-arch-row" style="grid-template-columns:minmax(220px, 1.35fr) minmax(0, 1fr);">
                  <div class="c4-arch-mech">
                    <span style="font-weight:600;">${esc(row.desc)}</span>
                  </div>
                  <button type="button" class="c4-slot-btn ${cls}" data-ntfs-slot="${esc(row.nid)}" ${checked ? 'disabled' : ''}>
                    ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj.name)}` : '+ Asignar estructura NTFS'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div id="wa2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="wa2-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="wa2-check" class="btn btn-primary" ${!allLinked || checked ? 'disabled' : ''}>Verificar estructuras NTFS</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-ntfs-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-ntfs-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const nid = b.getAttribute('data-ntfs-chip');
            if (activeSlot) { linkMap[activeSlot] = nid; activeSlot = null; selectedNid = null; }
            else selectedNid = selectedNid === nid ? null : nid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-ntfs-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const nid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (nid) { linkMap[slot.getAttribute('data-ntfs-slot')] = nid; selectedNid = null; activeSlot = null; sfx.click(); paint(); }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowNid = slot.getAttribute('data-ntfs-slot');
            if (selectedNid) { linkMap[rowNid] = selectedNid; selectedNid = null; activeSlot = null; }
            else if (linkMap[rowNid]) { delete linkMap[rowNid]; activeSlot = null; }
            else activeSlot = activeSlot === rowNid ? null : rowNid;
            sfx.click();
            paint();
          });
        });

        document.getElementById('wa2-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(linkMap).forEach((k) => delete linkMap[k]);
          selectedNid = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('wa2-check').addEventListener('click', () => {
          if (checked || !allLinked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          ntfsRows.forEach((r) => { if (linkMap[r.nid] === r.nid) ok++; });
          part1bRatio = ok / ntfsRows.length;
          if (ok === ntfsRows.length) recordCorrect('¡Estructuras NTFS y ADS enlazadas sin errores!');
          else recordWrong(`Acertaste ${ok} de ${ntfsRows.length} estructuras NTFS.`);
          updateHud(2, 3, 'Windows NTFS');
          paint();
          document.getElementById('wa2-fb').innerHTML = `
            <div class="feedback-banner ${ok === ntfsRows.length ? 'ok' : 'bad'}">
              <strong>NTFS (${ok}/${ntfsRows.length}):</strong> Ahora ordena la secuencia oficial de arranque de Windows.
            </div>
            <div class="c2-next-row">
              <button type="button" id="wa2-next" class="btn btn-gold">Ir a Paso 2: Secuencia de Arranque →</button>
            </div>
          `;
          document.getElementById('wa2-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Paso 2 · Arranque Windows');
            renderBootPart();
          });
        });
      }

      paint();
    }

    function renderBootPart() {
      const slots = new Array(bootTarget.length).fill(null);
      let selectedBid = null;
      let checked = false;

      function paint() {
        const used = new Set(slots.filter(Boolean));
        const avail = bootPool.filter((b) => !used.has(b.bid));
        const allFilled = slots.every(Boolean);

        stageBody.innerHTML = `
          <div class="c2-kicker">Paso 3 de 3 · Secuenciador de Arranque de Windows (7 Etapas)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Ordena las fichas barajadas desde el encendido de firmware hasta el inicio de sesión del usuario:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedBid === c.bid ? 'selected' : ''}" data-bt-chip="${esc(c.bid)}">${esc(c.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">7 fases de arranque colocadas. Presiona "Verificar arranque".</span>'}
          </div>
          <div class="c4-seq-track">
            ${slots.map((bid, i) => {
              const obj = bid ? bootTarget.find((x) => x.bid === bid) : null;
              const isOk = checked && bid === bootTarget[i].bid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (obj ? 'filled' : '');
              return `<button type="button" class="c4-seq-slot ${cls}" data-bt-slot="${i}" ${checked ? 'disabled' : ''}>
                <span style="font-size:0.72rem;font-weight:800;color:var(--muted);">Etapa ${i + 1}</span>
                <span><strong>${obj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(obj.label)}` : '+ Colocar etapa'}</strong></span>
              </button>`;
            }).join('')}
          </div>
          <div id="wa3-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="wa3-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="wa3-check" class="btn btn-primary" ${!allFilled || checked ? 'disabled' : ''}>Verificar arranque</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-bt-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-bt-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const bid = b.getAttribute('data-bt-chip');
            selectedBid = selectedBid === bid ? null : bid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-bt-slot]').forEach((slotEl) => {
          slotEl.addEventListener('dragover', (e) => { e.preventDefault(); });
          slotEl.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const bid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            const pos = Number(slotEl.getAttribute('data-bt-slot'));
            if (bid) {
              for (let j = 0; j < slots.length; j++) if (slots[j] === bid) slots[j] = null;
              slots[pos] = bid;
              selectedBid = null;
              sfx.click();
              paint();
            }
          });
          slotEl.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const pos = Number(slotEl.getAttribute('data-bt-slot'));
            if (selectedBid) {
              for (let j = 0; j < slots.length; j++) if (slots[j] === selectedBid) slots[j] = null;
              slots[pos] = selectedBid;
              selectedBid = null;
            } else if (slots[pos]) {
              slots[pos] = null;
            }
            sfx.click();
            paint();
          });
        });

        document.getElementById('wa3-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          for (let j = 0; j < slots.length; j++) slots[j] = null;
          selectedBid = null;
          sfx.click();
          paint();
        });

        document.getElementById('wa3-check').addEventListener('click', () => {
          if (checked || !allFilled) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          bootTarget.forEach((t, i) => { if (slots[i] === t.bid) ok++; });
          const part2Ratio = ok / bootTarget.length;
          const totalScore = Math.round((part1aRatio * 30) + (part1bRatio * 30) + (part2Ratio * 40));
          if (ok === bootTarget.length) recordCorrect('¡Proceso completo de arranque Windows ordenado (7/7)!');
          else recordWrong(`Acertaste ${ok} de ${bootTarget.length} pasos del arranque.`);
          updateHud(3, 3, 'Windows NTFS');
          paint();
          document.getElementById('wa3-fb').innerHTML = `
            <div class="feedback-banner ${ok === bootTarget.length ? 'ok' : 'bad'}">
              <strong>Arranque (${ok}/${bootTarget.length}):</strong> Calificación final: ${totalScore}/100.
            </div>
            <div class="c2-next-row">
              <button type="button" id="wa3-finish" class="btn btn-gold">Ver resultado final</button>
            </div>
          `;
          document.getElementById('wa3-finish').addEventListener('click', () => {
            sfx.click();
            finishActivity(totalScore, 'Exploraste HAL, Modo Usuario vs. Kernel, estructuras NTFS (incluyendo ADS) y el flujo completo de arranque de Windows.');
          });
        });
      }

      paint();
    }

    renderArchPart();
  };

  // =========================================================================
  // 24. C4 M7 · INSPECTOR DEL REGISTRO Y MSCONFIG (`c4_win_registry_msconfig`)
  // =========================================================================
  registry.c4_win_registry_msconfig = function runC4WinRegistryMsconfig(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const hiveRows = shuffle(
      (spec.hives || []).map((h, i) => ({ ...h, hid: `hv_${i}` })),
      prevOrder.order?.hiveRows || null,
      (x) => x.hid
    );
    const hiveChips = shuffle(
      hiveRows.map((h) => ({ hid: h.hid, name: h.name })),
      prevOrder.order?.hiveChips || null,
      (x) => x.hid
    );
    const regRows = shuffle(
      (spec.regEntries || []).map((r, i) => ({ ...r, reid: `rg_${i}` })),
      prevOrder.order?.regRows || null,
      (x) => x.reid
    );
    const regChips = shuffle(
      regRows.map((r) => ({ reid: r.reid, name: r.name })),
      prevOrder.order?.regChips || null,
      (x) => x.reid
    );
    const msCases = shuffle(
      (spec.msconfigCases || []).map((q, i) => {
        const qid = `${spec.id}_ms_${i}`;
        const opts = shuffleOptionsWithIds(q.options, q.answer, `${qid}_opt`, prevOrder, nextOrder, shuffle);
        return { ...q, qid, opts };
      }),
      prevOrder.questions || null,
      (x) => x.qid
    );

    nextOrder.order.hiveRows = hiveRows.map((x) => x.hid);
    nextOrder.order.hiveChips = hiveChips.map((x) => x.hid);
    nextOrder.order.regRows = regRows.map((x) => x.reid);
    nextOrder.order.regChips = regChips.map((x) => x.reid);
    nextOrder.questions = msCases.map((x) => x.qid);
    persistOrder();

    let p1Ratio = 0;
    let p2Ratio = 0;
    let qIdx = 0;
    let qOk = 0;

    updateHud(0, 2 + msCases.length, 'Registro & msconfig');
    emitStep('Parte 1 · 5 Colmenas');

    function renderHivePart() {
      const linkMap = {};
      let selectedHid = null;
      let activeSlot = null;
      let checked = false;

      function paint() {
        const used = new Set(Object.values(linkMap));
        const avail = hiveChips.filter((c) => !used.has(c.hid));
        const allLinked = avail.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 1 de 3 · Las 5 Colmenas Principales del Registro de Windows</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Asigna cada colmena (<strong>HKCU, HKU, HKCR, HKLM, HKCC</strong>) al tipo de configuración que almacena:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedHid === c.hid ? 'selected' : ''}" data-hv-chip="${esc(c.hid)}">${esc(c.name)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">5 colmenas asignadas. Presiona "Verificar colmenas".</span>'}
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px;">
            ${hiveRows.map((row) => {
              const assignedId = linkMap[row.hid];
              const assignedObj = assignedId ? hiveChips.find((x) => x.hid === assignedId) : null;
              const isOk = checked && assignedId === row.hid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : activeSlot === row.hid ? 'selected' : '');
              return `
                <div class="c4-arch-row" style="grid-template-columns:minmax(220px, 1.35fr) minmax(0, 1fr);">
                  <div class="c4-arch-mech"><span style="font-weight:600;">${esc(row.desc)}</span></div>
                  <button type="button" class="c4-slot-btn ${cls}" data-hv-slot="${esc(row.hid)}" ${checked ? 'disabled' : ''}>
                    ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj.name)}` : '+ Asignar colmena'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div id="rg1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="rg1-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="rg1-check" class="btn btn-primary" ${!allLinked || checked ? 'disabled' : ''}>Verificar colmenas</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-hv-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-hv-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const hid = b.getAttribute('data-hv-chip');
            if (activeSlot) { linkMap[activeSlot] = hid; activeSlot = null; selectedHid = null; }
            else selectedHid = selectedHid === hid ? null : hid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-hv-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const hid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (hid) { linkMap[slot.getAttribute('data-hv-slot')] = hid; selectedHid = null; activeSlot = null; sfx.click(); paint(); }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowHid = slot.getAttribute('data-hv-slot');
            if (selectedHid) { linkMap[rowHid] = selectedHid; selectedHid = null; activeSlot = null; }
            else if (linkMap[rowHid]) { delete linkMap[rowHid]; activeSlot = null; }
            else activeSlot = activeSlot === rowHid ? null : rowHid;
            sfx.click();
            paint();
          });
        });

        document.getElementById('rg1-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(linkMap).forEach((k) => delete linkMap[k]);
          selectedHid = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('rg1-check').addEventListener('click', () => {
          if (checked || !allLinked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          hiveRows.forEach((r) => { if (linkMap[r.hid] === r.hid) ok++; });
          p1Ratio = ok / hiveRows.length;
          if (ok === hiveRows.length) recordCorrect('¡5 colmenas del Registro identificadas!');
          else recordWrong(`Acertaste ${ok} de ${hiveRows.length} colmenas del Registro.`);
          updateHud(1, 2 + msCases.length, 'Registro & msconfig');
          paint();
          document.getElementById('rg1-fb').innerHTML = `
            <div class="feedback-banner ${ok === hiveRows.length ? 'ok' : 'bad'}">
              <strong>Colmenas (${ok}/${hiveRows.length}):</strong> Ahora distingue tipos de valor y claves de persistencia automática.
            </div>
            <div class="c2-next-row">
              <button type="button" id="rg1-next" class="btn btn-gold">Ir a Parte 2: Valores y Claves Run →</button>
            </div>
          `;
          document.getElementById('rg1-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Parte 2 · Valores e Inicio');
            renderRegPart();
          });
        });
      }

      paint();
    }

    function renderRegPart() {
      const linkMap = {};
      let selectedReid = null;
      let activeSlot = null;
      let checked = false;

      function paint() {
        const used = new Set(Object.values(linkMap));
        const avail = regChips.filter((c) => !used.has(c.reid));
        const allLinked = avail.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 2 de 3 · Tipos de Valor (REG_SZ, REG_DWORD, REG_BINARY) y Claves de Inicio</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Conecta cada tipo de dato y clave de persistencia (<strong>Run, RunOnce, Userinit</strong>) con su comportamiento técnico:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedReid === c.reid ? 'selected' : ''}" data-rg-chip="${esc(c.reid)}">${esc(c.name)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">6 entradas asignadas. Presiona "Verificar entradas".</span>'}
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px;">
            ${regRows.map((row) => {
              const assignedId = linkMap[row.reid];
              const assignedObj = assignedId ? regChips.find((x) => x.reid === assignedId) : null;
              const isOk = checked && assignedId === row.reid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : activeSlot === row.reid ? 'selected' : '');
              return `
                <div class="c4-arch-row" style="grid-template-columns:minmax(220px, 1.35fr) minmax(0, 1fr);">
                  <div class="c4-arch-mech"><span style="font-weight:600;">${esc(row.desc)}</span></div>
                  <button type="button" class="c4-slot-btn ${cls}" data-rg-slot="${esc(row.reid)}" ${checked ? 'disabled' : ''}>
                    ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj.name)}` : '+ Asignar tipo o clave'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div id="rg2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="rg2-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="rg2-check" class="btn btn-primary" ${!allLinked || checked ? 'disabled' : ''}>Verificar entradas</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-rg-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-rg-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const reid = b.getAttribute('data-rg-chip');
            if (activeSlot) { linkMap[activeSlot] = reid; activeSlot = null; selectedReid = null; }
            else selectedReid = selectedReid === reid ? null : reid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-rg-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const reid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (reid) { linkMap[slot.getAttribute('data-rg-slot')] = reid; selectedReid = null; activeSlot = null; sfx.click(); paint(); }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowReid = slot.getAttribute('data-rg-slot');
            if (selectedReid) { linkMap[rowReid] = selectedReid; selectedReid = null; activeSlot = null; }
            else if (linkMap[rowReid]) { delete linkMap[rowReid]; activeSlot = null; }
            else activeSlot = activeSlot === rowReid ? null : rowReid;
            sfx.click();
            paint();
          });
        });

        document.getElementById('rg2-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(linkMap).forEach((k) => delete linkMap[k]);
          selectedReid = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('rg2-check').addEventListener('click', () => {
          if (checked || !allLinked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          regRows.forEach((r) => { if (linkMap[r.reid] === r.reid) ok++; });
          p2Ratio = ok / regRows.length;
          if (ok === regRows.length) recordCorrect('¡Tipos de valor y claves de persistencia correctos!');
          else recordWrong(`Acertaste ${ok} de ${regRows.length} entradas del Registro.`);
          updateHud(2, 2 + msCases.length, 'Registro & msconfig');
          paint();
          document.getElementById('rg2-fb').innerHTML = `
            <div class="feedback-banner ${ok === regRows.length ? 'ok' : 'bad'}">
              <strong>Entradas (${ok}/${regRows.length}):</strong> Ahora configura los modos de arranque en msconfig.
            </div>
            <div class="c2-next-row">
              <button type="button" id="rg2-next" class="btn btn-gold">Ir a Parte 3: Modos msconfig →</button>
            </div>
          `;
          document.getElementById('rg2-next').addEventListener('click', () => {
            sfx.click();
            emitStep(`msconfig 1/${msCases.length}`);
            renderMsCase();
          });
        });
      }

      paint();
    }

    function renderMsCase() {
      const q = msCases[qIdx];
      let done = false;
      const letters = ['A', 'B', 'C', 'D'];

      stageBody.innerHTML = `
        <div class="c2-kicker">Parte 3 de 3 · Pestañas y Modos de msconfig (${qIdx + 1}/${msCases.length})</div>
        <div class="c4-dossier-card">
          <div class="c4-dossier-meta"><span>${esc(q.context)}</span></div>
          <div class="scenario-prompt" style="margin-bottom:0;">${esc(q.prompt)}</div>
        </div>
        <div class="options-grid">
          ${q.opts.options.map((o, i) => `
            <button type="button" class="option-btn" data-ms-oid="${esc(o.oid)}">
              <span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span>
            </button>
          `).join('')}
        </div>
        <div id="rg3-fb"></div>
      `;

      stageBody.querySelectorAll('[data-ms-oid]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (done) return;
          ensureStarted();
          done = true;
          const chosen = btn.getAttribute('data-ms-oid');
          const isOk = chosen === q.opts.correctOid;
          stageBody.querySelectorAll('[data-ms-oid]').forEach((b) => {
            const oid = b.getAttribute('data-ms-oid');
            b.disabled = true;
            if (oid === q.opts.correctOid) b.classList.add('correct');
            else if (oid === chosen && !isOk) b.classList.add('wrong');
          });
          if (isOk) { qOk++; recordCorrect('Modo de msconfig aplicado.'); }
          else recordWrong('Revisa las diferencias entre Inicio Normal, Con diagnóstico y Selectivo.');
          updateHud(2 + qIdx + 1, 2 + msCases.length, 'Registro & msconfig');
          document.getElementById('rg3-fb').innerHTML = `
            <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
              <strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="rg3-next" class="btn btn-gold">${qIdx + 1 < msCases.length ? 'Siguiente caso msconfig →' : 'Finalizar Inspector'}</button>
            </div>
          `;
          document.getElementById('rg3-next').addEventListener('click', () => {
            sfx.click();
            qIdx++;
            if (qIdx < msCases.length) {
              emitStep(`msconfig ${qIdx + 1}/${msCases.length}`);
              renderMsCase();
            } else {
              const p3Ratio = qOk / msCases.length;
              const score = Math.round((p1Ratio * 35) + (p2Ratio * 35) + (p3Ratio * 30));
              finishActivity(score, 'Dominaste las 5 colmenas del Registro, REG_SZ/REG_DWORD/REG_BINARY, Run/RunOnce/Userinit y los modos de msconfig.');
            }
          });
        });
      });
    }

    renderHivePart();
  };

  // =========================================================================
  // 25. C4 M7 · CONSOLA WINDOWS (CMD, NET, POWERSHELL Y NETSTAT) (`c4_win_console_triage`)
  // =========================================================================
  registry.c4_win_console_triage = function runC4WinConsoleTriage(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const tasks = shuffle(
      (spec.tasks || []).map((t, i) => {
        const tid = `${spec.id}_wc_${i}`;
        const cmdOpts = shuffleOptionsWithIds(t.cmdOptions, t.cmdAnswer, `${tid}_cmd`, prevOrder, nextOrder, shuffle);
        const triOpts = shuffleOptionsWithIds(t.triageOptions, t.triageAnswer, `${tid}_tri`, prevOrder, nextOrder, shuffle);
        return { ...t, tid, cmdOpts, triOpts };
      }),
      prevOrder.questions || null,
      (x) => x.tid
    );
    nextOrder.questions = tasks.map((x) => x.tid);
    persistOrder();

    let idx = 0;
    let scoreAcc = 0;
    updateHud(0, tasks.length, 'Consola Windows');
    emitStep(`Tarea 1/${tasks.length}`);

    function renderTask() {
      const t = tasks[idx];
      let pickCmd = null;
      let pickTri = null;
      let executed = false;
      let terminalOut = 'Esperando comando... Escribe en la línea o selecciona un comando abajo para ejecutarlo.';
      let typedText = '';
      let checked = false;
      const letters = ['A', 'B', 'C', 'D'];

      function runCmdText(raw) {
        const norm = String(raw || '').trim().toLowerCase();
        if (!norm) return;
        const accepted = (t.acceptedCmds || []).some((a) => norm === a.toLowerCase() || norm.startsWith(a.toLowerCase() + ' '));
        executed = true;
        if (accepted) {
          pickCmd = t.cmdOpts.correctOid;
          terminalOut = t.simOutput;
        } else {
          const matchedOpt = t.cmdOpts.options.find((o) => o.text.toLowerCase() === norm);
          pickCmd = matchedOpt ? matchedOpt.oid : t.cmdOpts.options.find((o) => o.oid !== t.cmdOpts.correctOid).oid;
          terminalOut = `${t.shellLabel} ${raw}\n[Salida inesperada o insuficiente para el diagnóstico de esta tarea]`;
        }
      }

      function paint() {
        stageBody.innerHTML = `
          <div class="c2-kicker">Consola Interactiva Windows · Tarea ${idx + 1} de ${tasks.length}</div>
          <div class="c4-dossier-card">
            <div class="c4-dossier-meta"><span>${esc(t.title)}</span><span>·</span><span>Triaje CLI</span></div>
            <div style="font-weight:700;font-size:0.92rem;">${esc(t.goal)}</div>
          </div>

          <div class="c4-cli-box">
            <div class="c4-cli-bar">
              <span>Terminal Windows (cmd / PowerShell)</span>
              <span>${executed ? 'EJECUTADO' : 'LISTO'}</span>
            </div>
            <div class="c4-cli-out">${esc(terminalOut)}</div>
            <div class="c4-cli-input-row">
              <span class="c4-cli-prompt">${esc(t.shellLabel)}</span>
              <input type="text" id="wcli-input" class="c4-cli-input" value="${esc(typedText)}" placeholder="Escribe el comando o elige una ficha abajo..." ${checked ? 'disabled' : ''} />
              <button type="button" id="wcli-run" class="btn btn-outline" ${checked ? 'disabled' : ''}>Ejecutar</button>
            </div>
          </div>

          <div class="c4-two-col">
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">1. Comando exacto en consola</div>
              <div class="options-grid">
                ${t.cmdOpts.options.map((o, i) => {
                  let cls = pickCmd === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === t.cmdOpts.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickCmd) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-wcmd-oid="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span class="mono">${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">2. Interpretación y triaje de salida</div>
              <div class="options-grid">
                ${t.triOpts.options.map((o, i) => {
                  let cls = pickTri === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === t.triOpts.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickTri) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-wtri-oid="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
          </div>

          <div id="wc-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="wc-check" class="btn btn-primary" ${checked || !pickCmd || !pickTri ? 'disabled' : ''}>Confirmar tarea CLI</button>
          </div>
        `;

        const inp = document.getElementById('wcli-input');
        if (inp) {
          inp.addEventListener('input', (e) => {
            ensureStarted();
            typedText = e.target.value;
          });
          inp.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !checked) {
              ensureStarted();
              typedText = inp.value;
              runCmdText(typedText);
              sfx.click();
              paint();
            }
          });
        }

        const runBtn = document.getElementById('wcli-run');
        if (runBtn) {
          runBtn.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            typedText = inp ? inp.value : typedText;
            runCmdText(typedText);
            sfx.click();
            paint();
          });
        }

        stageBody.querySelectorAll('[data-wcmd-oid]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const oid = b.getAttribute('data-wcmd-oid');
            pickCmd = oid;
            executed = true;
            const chosenObj = t.cmdOpts.options.find((x) => x.oid === oid);
            typedText = chosenObj ? chosenObj.text : '';
            terminalOut = oid === t.cmdOpts.correctOid
              ? t.simOutput
              : `${t.shellLabel} ${typedText}\n[El comando no produce la telemetría requerida para resolver esta tarea]`;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-wtri-oid]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickTri = b.getAttribute('data-wtri-oid');
            sfx.click();
            paint();
          });
        });

        document.getElementById('wc-check').addEventListener('click', () => {
          if (checked || !pickCmd || !pickTri) return;
          ensureStarted();
          checked = true;
          const cOk = pickCmd === t.cmdOpts.correctOid;
          const tOk = pickTri === t.triOpts.correctOid;
          scoreAcc += ((cOk ? 0.5 : 0) + (tOk ? 0.5 : 0)) * (100 / tasks.length);
          if (cOk && tOk) recordCorrect('¡Comando Windows ejecutado y triaje resuelto!');
          else recordWrong('Revisa la sintaxis del comando y la interpretación de salida.');
          updateHud(idx + 1, tasks.length, 'Consola Windows');
          paint();
          document.getElementById('wc-fb').innerHTML = `
            <div class="feedback-banner ${cOk && tOk ? 'ok' : 'bad'}">
              <strong>${cOk && tOk ? '✓ Correcto:' : '✗ Observación:'}</strong> ${esc(t.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="wc-next" class="btn btn-gold">${idx + 1 < tasks.length ? 'Siguiente tarea CLI →' : 'Finalizar Consola Windows'}</button>
            </div>
          `;
          document.getElementById('wc-next').addEventListener('click', () => {
            sfx.click();
            idx++;
            if (idx < tasks.length) {
              emitStep(`Tarea ${idx + 1}/${tasks.length}`);
              renderTask();
            } else {
              finishActivity(scoreAcc, 'Resolviste 6 tareas de triaje Windows con net, nslookup, netstat -abno (cruce de PID), cmdlets .ps1 y WMI.');
            }
          });
        });
      }

      paint();
    }

    renderTask();
  };

  // =========================================================================
  // 26. C4 M7 · PANEL DE MONITOREO Y SEGURIDAD WINDOWS (`c4_win_security_panel`)
  // =========================================================================
  registry.c4_win_security_panel = function runC4WinSecurityPanel(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const scenarios = shuffle(
      (spec.scenarios || []).map((sc, i) => {
        const sid = `${spec.id}_wp_${i}`;
        const tools = shuffleOptionsWithIds(sc.toolOptions, sc.toolAnswer, `${sid}_tl`, prevOrder, nextOrder, shuffle);
        const acts = shuffleOptionsWithIds(sc.actionOptions, sc.actionAnswer, `${sid}_ac`, prevOrder, nextOrder, shuffle);
        return { ...sc, sid, tools, acts };
      }),
      prevOrder.questions || null,
      (x) => x.sid
    );
    nextOrder.questions = scenarios.map((x) => x.sid);
    persistOrder();

    let idx = 0;
    let scoreAcc = 0;
    updateHud(0, scenarios.length, 'Seguridad Windows');
    emitStep(`Escenario 1/${scenarios.length}`);

    function renderScenario() {
      const sc = scenarios[idx];
      let pickTool = null;
      let pickAct = null;
      let checked = false;
      const letters = ['A', 'B', 'C', 'D'];

      function paint() {
        stageBody.innerHTML = `
          <div class="c2-kicker">Panel de Monitoreo y Seguridad Windows · Escenario ${idx + 1} de ${scenarios.length}</div>
          <div class="c4-dossier-card">
            <div class="c4-dossier-meta"><span>${esc(sc.category)}</span><span>·</span><span>Windows Endpoint</span></div>
            <div style="font-weight:700;margin-bottom:6px;">${esc(sc.symptom)}</div>
            <div style="font-size:0.84rem;color:var(--muted);">Pista operativa: ${esc(sc.clue)}</div>
          </div>

          <div class="c4-two-col">
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">1. Herramienta o recurso oficial de Windows</div>
              <div class="options-grid">
                ${sc.tools.options.map((o, i) => {
                  let cls = pickTool === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === sc.tools.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickTool) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-wp-tl="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">2. Acción o parámetro de monitoreo/control</div>
              <div class="options-grid">
                ${sc.acts.options.map((o, i) => {
                  let cls = pickAct === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === sc.acts.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickAct) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-wp-ac="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
          </div>

          <div id="wsp-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="wsp-check" class="btn btn-primary" ${checked || !pickTool || !pickAct ? 'disabled' : ''}>Confirmar acción Windows</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-wp-tl]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickTool = b.getAttribute('data-wp-tl');
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-wp-ac]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickAct = b.getAttribute('data-wp-ac');
            sfx.click();
            paint();
          });
        });

        document.getElementById('wsp-check').addEventListener('click', () => {
          if (checked || !pickTool || !pickAct) return;
          ensureStarted();
          checked = true;
          const tOk = pickTool === sc.tools.correctOid;
          const aOk = pickAct === sc.acts.correctOid;
          scoreAcc += ((tOk ? 0.5 : 0) + (aOk ? 0.5 : 0)) * (100 / scenarios.length);
          if (tOk && aOk) recordCorrect('Herramienta y control Windows seleccionados con precisión.');
          else recordWrong('Revisa la función de cada consola nativa de seguridad y monitoreo Windows.');
          updateHud(idx + 1, scenarios.length, 'Seguridad Windows');
          paint();
          document.getElementById('wsp-fb').innerHTML = `
            <div class="feedback-banner ${tOk && aOk ? 'ok' : 'bad'}">
              <strong>${tOk && aOk ? '✓ Correcto:' : '✗ Observación:'}</strong> ${esc(sc.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="wsp-next" class="btn btn-gold">${idx + 1 < scenarios.length ? 'Siguiente escenario Windows →' : 'Finalizar Panel Windows'}</button>
            </div>
          `;
          document.getElementById('wsp-next').addEventListener('click', () => {
            sfx.click();
            idx++;
            if (idx < scenarios.length) {
              emitStep(`Escenario ${idx + 1}/${scenarios.length}`);
              renderScenario();
            } else {
              finishActivity(scoreAcc, 'Operaste Administrador de tareas, Monitor de recursos, Visor de eventos, Directiva de seguridad local (AppLocker/Bloqueo), Defender, Firewall y UNC SMB.');
            }
          });
        });
      }

      paint();
    }

    renderScenario();
  };

  // =========================================================================
  // 27. C4 M8 · TERMINAL CLI DE LINUX Y PIPING (`c4_linux_cli_pipe`)
  // =========================================================================
  registry.c4_linux_cli_pipe = function runC4LinuxCliPipe(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const challenges = shuffle(
      (spec.challenges || []).map((c, i) => {
        const cid = `${spec.id}_lx_${i}`;
        const cmdOpts = shuffleOptionsWithIds(c.cmdOptions, c.cmdAnswer, `${cid}_cmd`, prevOrder, nextOrder, shuffle);
        const triOpts = shuffleOptionsWithIds(c.triageOptions, c.triageAnswer, `${cid}_tri`, prevOrder, nextOrder, shuffle);
        return { ...c, cid, cmdOpts, triOpts };
      }),
      prevOrder.questions || null,
      (x) => x.cid
    );
    nextOrder.questions = challenges.map((x) => x.cid);
    persistOrder();

    let idx = 0;
    let scoreAcc = 0;
    updateHud(0, challenges.length, 'CLI Linux');
    emitStep(`Reto 1/${challenges.length}`);

    function renderChallenge() {
      const c = challenges[idx];
      let pickCmd = null;
      let pickTri = null;
      let executed = false;
      let terminalOut = 'Terminal Bash lista. Escribe el comando o selecciona una opción abajo para ejecutarlo...';
      let typedText = '';
      let checked = false;
      const letters = ['A', 'B', 'C', 'D'];

      function runBash(raw) {
        const norm = String(raw || '').trim().toLowerCase();
        if (!norm) return;
        const accepted = (c.acceptedCmds || []).some((a) => norm === a.toLowerCase());
        executed = true;
        if (accepted) {
          pickCmd = c.cmdOpts.correctOid;
          terminalOut = c.simOutput;
        } else {
          const matchedOpt = c.cmdOpts.options.find((o) => o.text.toLowerCase() === norm);
          pickCmd = matchedOpt ? matchedOpt.oid : c.cmdOpts.options.find((o) => o.oid !== c.cmdOpts.correctOid).oid;
          terminalOut = `${c.promptLabel} ${raw}\nbash: salida no válida o comando incorrecto para el reto actual`;
        }
      }

      function paint() {
        stageBody.innerHTML = `
          <div class="c2-kicker">Terminal CLI Linux y Piping · Reto ${idx + 1} de ${challenges.length}</div>
          <div class="c4-dossier-card">
            <div class="c4-dossier-meta"><span>${esc(c.title)}</span><span>·</span><span>Shell Bash</span></div>
            <div style="font-weight:700;font-size:0.92rem;">${esc(c.goal)}</div>
          </div>

          <div class="c4-cli-box">
            <div class="c4-cli-bar">
              <span>bash — Consola de Administración Linux</span>
              <span>${executed ? 'EJECUTADO' : 'EN ESPERA'}</span>
            </div>
            <div class="c4-cli-out">${esc(terminalOut)}</div>
            <div class="c4-cli-input-row">
              <span class="c4-cli-prompt">${esc(c.promptLabel)}</span>
              <input type="text" id="lcli-input" class="c4-cli-input" value="${esc(typedText)}" placeholder="Escribe comando Bash (con pipe | si aplica) o elige abajo..." ${checked ? 'disabled' : ''} />
              <button type="button" id="lcli-run" class="btn btn-outline" ${checked ? 'disabled' : ''}>Ejecutar</button>
            </div>
          </div>

          <div class="c4-two-col">
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">1. Comando Linux / tubería exacta</div>
              <div class="options-grid">
                ${c.cmdOpts.options.map((o, i) => {
                  let cls = pickCmd === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === c.cmdOpts.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickCmd) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-lcmd-oid="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span class="mono">${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">2. Análisis de comportamiento en Linux</div>
              <div class="options-grid">
                ${c.triOpts.options.map((o, i) => {
                  let cls = pickTri === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === c.triOpts.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickTri) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-ltri-oid="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
          </div>

          <div id="lx-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="lx-check" class="btn btn-primary" ${checked || !pickCmd || !pickTri ? 'disabled' : ''}>Confirmar reto Bash</button>
          </div>
        `;

        const inp = document.getElementById('lcli-input');
        if (inp) {
          inp.addEventListener('input', (e) => {
            ensureStarted();
            typedText = e.target.value;
          });
          inp.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !checked) {
              ensureStarted();
              typedText = inp.value;
              runBash(typedText);
              sfx.click();
              paint();
            }
          });
        }

        const runBtn = document.getElementById('lcli-run');
        if (runBtn) {
          runBtn.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            typedText = inp ? inp.value : typedText;
            runBash(typedText);
            sfx.click();
            paint();
          });
        }

        stageBody.querySelectorAll('[data-lcmd-oid]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const oid = b.getAttribute('data-lcmd-oid');
            pickCmd = oid;
            executed = true;
            const chosenObj = c.cmdOpts.options.find((x) => x.oid === oid);
            typedText = chosenObj ? chosenObj.text : '';
            terminalOut = oid === c.cmdOpts.correctOid
              ? c.simOutput
              : `${c.promptLabel} ${typedText}\nbash: ese comando no resuelve el objetivo operativo del reto`;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-ltri-oid]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickTri = b.getAttribute('data-ltri-oid');
            sfx.click();
            paint();
          });
        });

        document.getElementById('lx-check').addEventListener('click', () => {
          if (checked || !pickCmd || !pickTri) return;
          ensureStarted();
          checked = true;
          const cOk = pickCmd === c.cmdOpts.correctOid;
          const tOk = pickTri === c.triOpts.correctOid;
          scoreAcc += ((cOk ? 0.5 : 0) + (tOk ? 0.5 : 0)) * (100 / challenges.length);
          if (cOk && tOk) recordCorrect('¡Reto Linux CLI y análisis completados!');
          else recordWrong('Revisa los comandos de administración y tuberías en Linux.');
          updateHud(idx + 1, challenges.length, 'CLI Linux');
          paint();
          document.getElementById('lx-fb').innerHTML = `
            <div class="feedback-banner ${cOk && tOk ? 'ok' : 'bad'}">
              <strong>${cOk && tOk ? '✓ Correcto:' : '✗ Observación:'}</strong> ${esc(c.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="lx-next" class="btn btn-gold">${idx + 1 < challenges.length ? 'Siguiente reto Bash →' : 'Finalizar Terminal Linux'}</button>
            </div>
          `;
          document.getElementById('lx-next').addEventListener('click', () => {
            sfx.click();
            idx++;
            if (idx < challenges.length) {
              emitStep(`Reto ${idx + 1}/${challenges.length}`);
              renderChallenge();
            } else {
              finishActivity(scoreAcc, 'Practicaste mv, chmod, chown, pwd, ps, top, kill, grep, cat, ifconfig, sudo nano /etc/hosts, apt-get, chkrootkit y pipe (|).');
            }
          });
        });
      }

      paint();
    }

    renderChallenge();
  };

  // =========================================================================
  // 28. C4 M8 · CALCULADORA DE PERMISOS OCTALES Y ENLACES (`c4_linux_perms_links`)
  // =========================================================================
  registry.c4_linux_perms_links = function runC4LinuxPermsLinks(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const permChallenges = shuffle(
      (spec.permChallenges || []).map((c, i) => ({ ...c, pcid: `pc_${i}` })),
      prevOrder.questions || null,
      (x) => x.pcid
    );
    const lsRows = shuffle(
      (spec.lsFields || []).map((f, i) => ({ ...f, lid: `ls_${i}` })),
      prevOrder.order?.lsRows || null,
      (x) => x.lid
    );
    const lsChips = shuffle(
      lsRows.map((f) => ({ lid: f.lid, token: f.token })),
      prevOrder.order?.lsChips || null,
      (x) => x.lid
    );
    const linkTraits = shuffle(
      (spec.linkTraits || []).map((t, i) => ({ ...t, uid: `lnk_${i}` })),
      prevOrder.zones?.linkTraits || null,
      (x) => x.uid
    );
    const linkZones = shuffle(
      (spec.linkZones || []).map((z) => ({ ...z })),
      prevOrder.zones?.linkBins || null,
      (z) => z.id
    );

    nextOrder.questions = permChallenges.map((x) => x.pcid);
    nextOrder.order.lsRows = lsRows.map((x) => x.lid);
    nextOrder.order.lsChips = lsChips.map((x) => x.lid);
    nextOrder.zones.linkTraits = linkTraits.map((x) => x.uid);
    nextOrder.zones.linkBins = linkZones.map((z) => z.id);
    persistOrder();

    let pIdx = 0;
    let pOk = 0;
    let part2Ratio = 0;
    updateHud(0, permChallenges.length + 2, 'Permisos Linux');
    emitStep(`Octal 1/${permChallenges.length}`);

    function computeTriplet(bits) {
      const sym = (bits[0] ? 'r' : '-') + (bits[1] ? 'w' : '-') + (bits[2] ? 'x' : '-');
      const bin = (bits[0] ? '1' : '0') + (bits[1] ? '1' : '0') + (bits[2] ? '1' : '0');
      const oct = (bits[0] ? 4 : 0) + (bits[1] ? 2 : 0) + (bits[2] ? 1 : 0);
      return { sym, bin, oct };
    }

    function renderPermChallenge() {
      const ch = permChallenges[pIdx];
      const matrix = {
        u: [0, 0, 0],
        g: [0, 0, 0],
        o: [0, 0, 0],
      };
      let checked = false;

      function paint() {
        const tu = computeTriplet(matrix.u);
        const tg = computeTriplet(matrix.g);
        const to = computeTriplet(matrix.o);
        const curSym = `${tu.sym}${tg.sym}${to.sym}`;
        const curBin = `${tu.bin} ${tg.bin} ${to.bin}`;
        const curOct = `${tu.oct}${tg.oct}${to.oct}`;
        const groups = [
          { key: 'u', title: 'Propietario (User · u)', t: tu },
          { key: 'g', title: 'Grupo (Group · g)', t: tg },
          { key: 'o', title: 'Otros (Others · o)', t: to },
        ];
        const bitMeta = [
          { idx: 0, lbl: 'r (4)', name: 'Lectura' },
          { idx: 1, lbl: 'w (2)', name: 'Escritura' },
          { idx: 2, lbl: 'x (1)', name: 'Ejecución' },
        ];

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 1 de 3 · Calculadora Interactiva rwx / Binario / Octal (${pIdx + 1}/${permChallenges.length})</div>
          <div class="c4-dossier-card">
            <div class="c4-dossier-meta"><span>Meta requerida: Octal <strong>${esc(ch.targetOctal)}</strong></span><span>·</span><span>Simbólico <strong>${esc(ch.targetSymbolic)}</strong></span></div>
            <div style="font-weight:700;">${esc(ch.title)}</div>
          </div>

          <div class="c4-perm-grid">
            ${groups.map((grp) => `
              <div class="c4-perm-col">
                <div style="font-weight:800;font-size:0.84rem;color:var(--green-deep);">${esc(grp.title)}</div>
                <div class="c4-perm-toggles">
                  ${bitMeta.map((bm) => {
                    const isOn = matrix[grp.key][bm.idx] === 1;
                    return `<button type="button" class="c4-perm-btn ${isOn ? 'on' : ''}" data-pgrp="${grp.key}" data-pbit="${bm.idx}" ${checked ? 'disabled' : ''}>
                      <span>${bm.lbl}</span>
                      <span style="font-size:0.68rem;font-weight:600;opacity:0.9;">${bm.name}</span>
                    </button>`;
                  }).join('')}
                </div>
                <div class="mono" style="font-size:0.78rem;color:var(--muted);text-align:center;">
                  ${grp.t.sym} · ${grp.t.bin} · <strong>${grp.t.oct}</strong>
                </div>
              </div>
            `).join('')}
          </div>

          <div class="c4-wlc-panel" style="margin-bottom:12px;">
            <div class="c4-acl-pkt" style="margin-top:0;">
              <div class="c4-acl-kv"><span>Simbólico actual</span><strong id="pm-sym">${esc(curSym)}</strong></div>
              <div class="c4-acl-kv"><span>Binario actual</span><strong id="pm-bin">${esc(curBin)}</strong></div>
              <div class="c4-acl-kv"><span>Octal actual (chmod)</span><strong id="pm-oct">${esc(curOct)}</strong></div>
            </div>
          </div>

          <div id="pm-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="pm-check" class="btn btn-primary" ${checked ? 'disabled' : ''}>Aplicar chmod ${esc(curOct)}</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-pgrp]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const g = b.getAttribute('data-pgrp');
            const bit = Number(b.getAttribute('data-pbit'));
            matrix[g][bit] = matrix[g][bit] ? 0 : 1;
            sfx.click();
            paint();
          });
        });

        document.getElementById('pm-check').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          checked = true;
          const isOk = curOct === ch.targetOctal;
          if (isOk) { pOk++; recordCorrect(`Permiso octal ${ch.targetOctal} (${ch.targetSymbolic}) calculado exacto.`); }
          else recordWrong(`Construiste ${curOct} (${curSym}); se requería ${ch.targetOctal} (${ch.targetSymbolic}).`);
          updateHud(pIdx + 1, permChallenges.length + 2, 'Permisos Linux');
          paint();
          document.getElementById('pm-fb').innerHTML = `
            <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
              <strong>${isOk ? '✓ Correcto:' : '✗ Desglose:'}</strong> ${esc(ch.note)} (Binario: <code>${esc(ch.targetBinary)}</code>).
            </div>
            <div class="c2-next-row">
              <button type="button" id="pm-next" class="btn btn-gold">${pIdx + 1 < permChallenges.length ? 'Siguiente conversión octal →' : 'Ir a Parte 2: 7 Campos de ls -l →'}</button>
            </div>
          `;
          document.getElementById('pm-next').addEventListener('click', () => {
            sfx.click();
            pIdx++;
            if (pIdx < permChallenges.length) {
              emitStep(`Octal ${pIdx + 1}/${permChallenges.length}`);
              renderPermChallenge();
            } else {
              emitStep('Parte 2 · Campos ls -l');
              renderLsPart();
            }
          });
        });
      }

      paint();
    }

    function renderLsPart() {
      const linkMap = {};
      let selectedLid = null;
      let activeSlot = null;
      let checked = false;

      function paint() {
        const used = new Set(Object.values(linkMap));
        const avail = lsChips.filter((c) => !used.has(c.lid));
        const allLinked = avail.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 2 de 3 · Anatomía de la Salida de ls -l (7 Campos)</div>
          <div class="c4-ls-strip">
            ${(spec.lsExampleTokens || []).map((tk) => `<span class="c4-ls-token">${esc(tk)}</span>`).join('')}
          </div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Asigna cada fragmento del listado superior <code>ls -l</code> con su significado oficial:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedLid === c.lid ? 'selected' : ''}" data-ls-chip="${esc(c.lid)}">${esc(c.token)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">7 campos asignados. Presiona "Verificar ls -l".</span>'}
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px;">
            ${lsRows.map((row) => {
              const assignedId = linkMap[row.lid];
              const assignedObj = assignedId ? lsChips.find((x) => x.lid === assignedId) : null;
              const isOk = checked && assignedId === row.lid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : activeSlot === row.lid ? 'selected' : '');
              return `
                <div class="c4-arch-row" style="grid-template-columns:minmax(220px, 1.35fr) minmax(0, 1fr);">
                  <div class="c4-arch-mech"><span style="font-weight:600;">${esc(row.meaning)}</span></div>
                  <button type="button" class="c4-slot-btn ${cls}" data-ls-slot="${esc(row.lid)}" ${checked ? 'disabled' : ''}>
                    ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj.token)}` : '+ Asignar campo ls -l'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div id="ls-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="ls-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="ls-check" class="btn btn-primary" ${!allLinked || checked ? 'disabled' : ''}>Verificar ls -l</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-ls-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-ls-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const lid = b.getAttribute('data-ls-chip');
            if (activeSlot) { linkMap[activeSlot] = lid; activeSlot = null; selectedLid = null; }
            else selectedLid = selectedLid === lid ? null : lid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-ls-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const lid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (lid) { linkMap[slot.getAttribute('data-ls-slot')] = lid; selectedLid = null; activeSlot = null; sfx.click(); paint(); }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowLid = slot.getAttribute('data-ls-slot');
            if (selectedLid) { linkMap[rowLid] = selectedLid; selectedLid = null; activeSlot = null; }
            else if (linkMap[rowLid]) { delete linkMap[rowLid]; activeSlot = null; }
            else activeSlot = activeSlot === rowLid ? null : rowLid;
            sfx.click();
            paint();
          });
        });

        document.getElementById('ls-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(linkMap).forEach((k) => delete linkMap[k]);
          selectedLid = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('ls-check').addEventListener('click', () => {
          if (checked || !allLinked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          lsRows.forEach((r) => { if (linkMap[r.lid] === r.lid) ok++; });
          part2Ratio = ok / lsRows.length;
          if (ok === lsRows.length) recordCorrect('¡Los 7 campos de ls -l identificados!');
          else recordWrong(`Acertaste ${ok} de ${lsRows.length} campos de ls -l.`);
          updateHud(permChallenges.length + 1, permChallenges.length + 2, 'Permisos Linux');
          paint();
          document.getElementById('ls-fb').innerHTML = `
            <div class="feedback-banner ${ok === lsRows.length ? 'ok' : 'bad'}">
              <strong>ls -l (${ok}/${lsRows.length}):</strong> Ahora diferencia enlaces físicos (ln) y simbólicos (ln -s).
            </div>
            <div class="c2-next-row">
              <button type="button" id="ls-next" class="btn btn-gold">Ir a Parte 3: Enlaces ln vs. ln -s →</button>
            </div>
          `;
          document.getElementById('ls-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Parte 3 · Enlaces ln');
            renderLinksPart();
          });
        });
      }

      paint();
    }

    function renderLinksPart() {
      const placements = {};
      let selectedUid = null;
      let checked = false;

      function paint() {
        const unassigned = linkTraits.filter((t) => !placements[t.uid]);
        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 3 de 3 · Diferenciador: Enlace Físico (ln) vs. Enlace Simbólico (ln -s)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Clasifica los 6 atributos entre <strong>Enlace Físico (Hard Link: ln)</strong> y <strong>Enlace Simbólico (Soft Link: ln -s)</strong>:
          </p>
          <div class="token-pool">
            ${unassigned.length
              ? unassigned.map((t) => `<button type="button" draggable="true" class="chip-item ${selectedUid === t.uid ? 'selected' : ''}" data-uid="${esc(t.uid)}">${esc(t.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">6 atributos clasificados. Presiona "Verificar enlaces".</span>'}
          </div>
          <div class="zones-grid">
            ${linkZones.map((z) => {
              const placed = linkTraits.filter((t) => placements[t.uid] === z.id);
              return `
                <div class="zone-box" data-zone="${esc(z.id)}">
                  <div class="zone-title">${esc(z.label)}</div>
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
          <div id="lnk-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="lnk-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="lnk-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar enlaces</button>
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

        document.getElementById('lnk-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(placements).forEach((k) => delete placements[k]);
          selectedUid = null;
          sfx.click();
          paint();
        });

        document.getElementById('lnk-check').addEventListener('click', () => {
          if (checked || unassigned.length > 0) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          linkTraits.forEach((t) => { if (placements[t.uid] === t.zone) ok++; });
          const part1Ratio = pOk / permChallenges.length;
          const part3Ratio = ok / linkTraits.length;
          const totalScore = Math.round((part1Ratio * 35) + (part2Ratio * 35) + (part3Ratio * 30));
          if (ok === linkTraits.length) recordCorrect('¡Diferencias entre ln físico y ln -s simbólico verificadas!');
          else recordWrong(`Acertaste ${ok} de ${linkTraits.length} atributos de enlaces.`);
          updateHud(permChallenges.length + 2, permChallenges.length + 2, 'Permisos Linux');
          paint();
          document.getElementById('lnk-fb').innerHTML = `
            <div class="feedback-banner ${ok === linkTraits.length ? 'ok' : 'bad'}">
              <strong>Enlaces (${ok}/${linkTraits.length}):</strong> Calificación total: ${totalScore}/100.
            </div>
            <div class="c2-next-row">
              <button type="button" id="lnk-finish" class="btn btn-gold">Ver resultado final</button>
            </div>
          `;
          document.getElementById('lnk-finish').addEventListener('click', () => {
            sfx.click();
            finishActivity(totalScore, 'Calculaste permisos rwx/binario/octal, identificaste los 7 campos de ls -l y diferenciaste enlaces físicos (ln) de simbólicos (ln -s).');
          });
        });
      }

      paint();
    }

    renderPermChallenge();
  };

  // =========================================================================
  // 29. C4 M8 · INSPECTOR DE PUERTOS, LOGS (/var/log) Y FS (`c4_linux_ports_logs_fs`)
  // =========================================================================
  registry.c4_linux_ports_logs_fs = function runC4LinuxPortsLogsFs(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const portRows = shuffle(
      (spec.ports || []).map((p, i) => ({ ...p, pid: `pt_${i}` })),
      prevOrder.order?.portRows || null,
      (x) => x.pid
    );
    const portChips = shuffle(
      portRows.map((p) => ({ pid: p.pid, port: p.port })),
      prevOrder.order?.portChips || null,
      (x) => x.pid
    );
    const fsRows = shuffle(
      (spec.fsItems || []).map((f, i) => ({ ...f, fid: `fs_${i}` })),
      prevOrder.order?.fsRows || null,
      (x) => x.fid
    );
    const fsChips = shuffle(
      fsRows.map((f) => ({ fid: f.fid, name: f.name })),
      prevOrder.order?.fsChips || null,
      (x) => x.fid
    );
    const logRows = shuffle(
      (spec.logItems || []).map((l, i) => ({ ...l, lgid: `lg_${i}` })),
      prevOrder.order?.logRows || null,
      (x) => x.lgid
    );
    const logChips = shuffle(
      logRows.map((l) => ({ lgid: l.lgid, file: l.file })),
      prevOrder.order?.logChips || null,
      (x) => x.lgid
    );

    nextOrder.order.portRows = portRows.map((x) => x.pid);
    nextOrder.order.portChips = portChips.map((x) => x.pid);
    nextOrder.order.fsRows = fsRows.map((x) => x.fid);
    nextOrder.order.fsChips = fsChips.map((x) => x.fid);
    nextOrder.order.logRows = logRows.map((x) => x.lgid);
    nextOrder.order.logChips = logChips.map((x) => x.lgid);
    persistOrder();

    let p1Ratio = 0;
    let p2Ratio = 0;
    updateHud(0, 3, 'Puertos & /var/log');
    emitStep('Parte 1 · 10 Puertos');

    function renderMatcherPart(opts) {
      const { kicker, introText, rows, chips, idKey, labelKey, descKey, btnCheckLabel, nextLabel, stepNum, onDone } = opts;
      const linkMap = {};
      let selectedId = null;
      let activeSlot = null;
      let checked = false;

      function paint() {
        const used = new Set(Object.values(linkMap));
        const avail = chips.filter((c) => !used.has(c[idKey]));
        const allLinked = avail.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">${esc(kicker)}</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">${esc(introText)}</p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedId === c[idKey] ? 'selected' : ''}" data-plf-chip="${esc(c[idKey])}">${esc(c[labelKey])}</button>`).join('')
              : `<span style="font-size:0.86rem;color:var(--muted);">Todos los elementos asignados. Presiona "${esc(btnCheckLabel)}".</span>`}
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px;">
            ${rows.map((row) => {
              const assigned = linkMap[row[idKey]];
              const assignedObj = assigned ? chips.find((x) => x[idKey] === assigned) : null;
              const isOk = checked && assigned === row[idKey];
              const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : activeSlot === row[idKey] ? 'selected' : '');
              return `
                <div class="c4-arch-row" style="grid-template-columns:minmax(220px, 1.35fr) minmax(0, 1fr);">
                  <div class="c4-arch-mech"><span style="font-weight:600;">${esc(row[descKey])}</span></div>
                  <button type="button" class="c4-slot-btn ${cls}" data-plf-slot="${esc(row[idKey])}" ${checked ? 'disabled' : ''}>
                    ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj[labelKey])}` : '+ Seleccionar ficha'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div id="plf-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="plf-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="plf-check" class="btn btn-primary" ${!allLinked || checked ? 'disabled' : ''}>${esc(btnCheckLabel)}</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-plf-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-plf-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const cid = b.getAttribute('data-plf-chip');
            if (activeSlot) { linkMap[activeSlot] = cid; activeSlot = null; selectedId = null; }
            else selectedId = selectedId === cid ? null : cid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-plf-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const cid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (cid) { linkMap[slot.getAttribute('data-plf-slot')] = cid; selectedId = null; activeSlot = null; sfx.click(); paint(); }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowId = slot.getAttribute('data-plf-slot');
            if (selectedId) { linkMap[rowId] = selectedId; selectedId = null; activeSlot = null; }
            else if (linkMap[rowId]) { delete linkMap[rowId]; activeSlot = null; }
            else activeSlot = activeSlot === rowId ? null : rowId;
            sfx.click();
            paint();
          });
        });

        document.getElementById('plf-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(linkMap).forEach((k) => delete linkMap[k]);
          selectedId = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('plf-check').addEventListener('click', () => {
          if (checked || !allLinked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          rows.forEach((r) => { if (linkMap[r[idKey]] === r[idKey]) ok++; });
          const ratio = ok / rows.length;
          if (ok === rows.length) recordCorrect(`Bloque completado sin errores (${ok}/${rows.length}).`);
          else recordWrong(`Acertaste ${ok} de ${rows.length} emparejamientos.`);
          updateHud(stepNum, 3, 'Puertos & /var/log');
          paint();
          document.getElementById('plf-fb').innerHTML = `
            <div class="feedback-banner ${ok === rows.length ? 'ok' : 'bad'}">
              <strong>Resultado (${ok}/${rows.length}):</strong> ${ok === rows.length ? '¡Emparejamiento perfecto!' : 'Revisa las fichas marcadas en rojo.'}
            </div>
            <div class="c2-next-row">
              <button type="button" id="plf-next" class="btn btn-gold">${esc(nextLabel)}</button>
            </div>
          `;
          document.getElementById('plf-next').addEventListener('click', () => {
            sfx.click();
            onDone(ratio);
          });
        });
      }

      paint();
    }

    renderMatcherPart({
      kicker: 'Parte 1 de 3 · Emparejador SOC de 10 Puertos Conocidos',
      introText: 'Asocia cada puerto oficial (20/21 FTP, 22 SSH, 23 Telnet, 25 SMTP, 53 DNS, 67/68 DHCP, 80 HTTP, 123 NTP, 161/162 SNMP, 443 HTTPS) con su descripción:',
      rows: portRows,
      chips: portChips,
      idKey: 'pid',
      labelKey: 'port',
      descKey: 'desc',
      btnCheckLabel: 'Verificar 10 puertos',
      nextLabel: 'Ir a Parte 2: Sistemas de Archivos y Montaje →',
      stepNum: 1,
      onDone: (r1) => {
        p1Ratio = r1;
        emitStep('Parte 2 · Sistemas de Archivos');
        renderMatcherPart({
          kicker: 'Parte 2 de 3 · Sistemas de Archivos y Montaje en Linux',
          introText: 'Conecta ext2/ext3/ext4, NFS, swap y el árbol raíz (/) / mount con su definición técnica:',
          rows: fsRows,
          chips: fsChips,
          idKey: 'fid',
          labelKey: 'name',
          descKey: 'desc',
          btnCheckLabel: 'Verificar sistemas de archivos',
          nextLabel: 'Ir a Parte 3: Evidencias en /var/log →',
          stepNum: 2,
          onDone: (r2) => {
            p2Ratio = r2;
            emitStep('Parte 3 · Bitácoras /var/log');
            renderMatcherPart({
              kicker: 'Parte 3 de 3 · Inspector Forense de Bitácoras (/var/log)',
              introText: 'Ubica cada evidencia de auditoría y arranque en su archivo oficial (/var/log/auth.log, /var/log/secure, /var/log/dmesg, /var/log/messages, /var/log/cron):',
              rows: logRows,
              chips: logChips,
              idKey: 'lgid',
              labelKey: 'file',
              descKey: 'desc',
              btnCheckLabel: 'Verificar logs /var/log',
              nextLabel: 'Finalizar Inspector SOC',
              stepNum: 3,
              onDone: (r3) => {
                const score = Math.round((p1Ratio * 35) + (p2Ratio * 30) + (r3 * 35));
                finishActivity(score, 'Asociaste los 10 puertos conocidos, sistemas de archivos (ext2/3/4, NFS, swap, mount en /) y bitácoras críticas en /var/log.');
              },
            });
          },
        });
      },
    });
  };

  // =========================================================================
  // 30. C4 M8 · CHECKLIST DE HARDENING Y SOC LINUX (`c4_linux_hardening_soc`)
  // =========================================================================
  registry.c4_linux_hardening_soc = function runC4LinuxHardeningSoc(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const checks = shuffle(
      (spec.hardeningChecks || []).map((c, i) => {
        const hid = `${spec.id}_hd_${i}`;
        const opts = shuffleOptionsWithIds(c.options, c.answer, `${hid}_opt`, prevOrder, nextOrder, shuffle);
        return { ...c, hid, opts };
      }),
      prevOrder.questions || null,
      (x) => x.hid
    );
    const toolRows = shuffle(
      (spec.socTools || []).map((t, i) => ({ ...t, stid: `st_${i}` })),
      prevOrder.order?.toolRows || null,
      (x) => x.stid
    );
    const toolChips = shuffle(
      toolRows.map((t) => ({ stid: t.stid, name: t.name })),
      prevOrder.order?.toolChips || null,
      (x) => x.stid
    );

    nextOrder.questions = checks.map((x) => x.hid);
    nextOrder.order.toolRows = toolRows.map((x) => x.stid);
    nextOrder.order.toolChips = toolChips.map((x) => x.stid);
    persistOrder();

    let part1Ratio = 0;
    updateHud(0, 2, 'Hardening & SOC');
    emitStep('Parte 1/2 · Checklist Hardening');

    function renderChecklistPart() {
      const picks = {};
      let checked = false;

      function paint() {
        const allPicked = checks.every((c) => Boolean(picks[c.hid]));
        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 1 de 2 · Auditoría Interactiva de Hardening en Servidor Linux (5 Controles)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Selecciona la remediación de endurecimiento correcta para cada hallazgo detectado en el servidor:
          </p>
          <div style="display:grid;gap:10px;margin-bottom:14px;">
            ${checks.map((c, idx) => {
              const chosenOid = picks[c.hid];
              const ok = checked && chosenOid === c.opts.correctOid;
              const cls = checked ? (ok ? 'ok' : 'bad') : '';
              return `
                <div class="c4-audit-row ${cls}">
                  <div style="font-size:0.84rem;font-weight:800;color:var(--green-deep);">Hallazgo ${idx + 1}: ${esc(c.finding)}</div>
                  <div style="display:grid;gap:6px;">
                    ${c.opts.options.map((o) => {
                      const isPick = chosenOid === o.oid;
                      let bCls = isPick ? 'selected' : '';
                      let mk = '';
                      if (checked) {
                        if (o.oid === c.opts.correctOid) { bCls = 'correct'; mk = '✓ '; }
                        else if (isPick) { bCls = 'wrong'; mk = '✕ '; }
                        else bCls = '';
                      }
                      return `<button type="button" class="option-btn ${bCls}" style="min-height:40px;padding:8px 12px;" data-hd-id="${esc(c.hid)}" data-hd-oid="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                        <span>${mk}${esc(o.text)}</span>
                      </button>`;
                    }).join('')}
                  </div>
                  ${checked ? `<div style="font-size:0.8rem;color:var(--muted);">${esc(c.note)}</div>` : ''}
                </div>
              `;
            }).join('')}
          </div>
          <div id="hd1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="hd1-check" class="btn btn-primary" ${!allPicked || checked ? 'disabled' : ''}>Aplicar checklist de hardening</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-hd-id]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            picks[b.getAttribute('data-hd-id')] = b.getAttribute('data-hd-oid');
            sfx.click();
            paint();
          });
        });

        document.getElementById('hd1-check').addEventListener('click', () => {
          if (checked || !allPicked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          checks.forEach((c) => { if (picks[c.hid] === c.opts.correctOid) ok++; });
          part1Ratio = ok / checks.length;
          if (ok === checks.length) recordCorrect('¡Checklist de hardening Linux aplicado sin fallas (5/5)!');
          else recordWrong(`Aplicaste ${ok} de ${checks.length} controles de endurecimiento.`);
          updateHud(1, 2, 'Hardening & SOC');
          paint();
          document.getElementById('hd1-fb').innerHTML = `
            <div class="feedback-banner ${ok === checks.length ? 'ok' : 'bad'}">
              <strong>Hardening (${ok}/${checks.length}):</strong> Minimizar paquetes, bloquear root SSH, deshabilitar Telnet con UFW y vigilar con chkrootkit refuerzan el host Linux.
            </div>
            <div class="c2-next-row">
              <button type="button" id="hd1-next" class="btn btn-gold">Ir a Parte 2: Herramientas del SOC →</button>
            </div>
          `;
          document.getElementById('hd1-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Parte 2/2 · Herramientas SOC');
            renderSocToolsPart();
          });
        });
      }

      paint();
    }

    function renderSocToolsPart() {
      const linkMap = {};
      let selectedStid = null;
      let activeSlot = null;
      let checked = false;

      function paint() {
        const used = new Set(Object.values(linkMap));
        const avail = toolChips.filter((c) => !used.has(c.stid));
        const allLinked = avail.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 2 de 2 · Clasificador de Herramientas del SOC (6 Plataformas Clave)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Conecta cada herramienta del Centro de Operaciones de Seguridad (<strong>Security Onion/Sguil</strong>, <strong>Wireshark</strong>, <strong>SIEM</strong>, <strong>Gestores de registros</strong>, <strong>Sistemas de tickets</strong> y <strong>Kali Linux</strong>) con su rol:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedStid === c.stid ? 'selected' : ''}" data-st-chip="${esc(c.stid)}">${esc(c.name)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">6 herramientas clasificadas. Presiona "Verificar herramientas SOC".</span>'}
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px;">
            ${toolRows.map((row) => {
              const assignedId = linkMap[row.stid];
              const assignedObj = assignedId ? toolChips.find((x) => x.stid === assignedId) : null;
              const isOk = checked && assignedId === row.stid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : activeSlot === row.stid ? 'selected' : '');
              return `
                <div class="c4-arch-row" style="grid-template-columns:minmax(220px, 1.35fr) minmax(0, 1fr);">
                  <div class="c4-arch-mech"><span style="font-weight:600;">${esc(row.desc)}</span></div>
                  <button type="button" class="c4-slot-btn ${cls}" data-st-slot="${esc(row.stid)}" ${checked ? 'disabled' : ''}>
                    ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj.name)}` : '+ Asignar herramienta SOC'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div id="hd2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="hd2-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="hd2-check" class="btn btn-primary" ${!allLinked || checked ? 'disabled' : ''}>Verificar herramientas SOC</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-st-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-st-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const stid = b.getAttribute('data-st-chip');
            if (activeSlot) { linkMap[activeSlot] = stid; activeSlot = null; selectedStid = null; }
            else selectedStid = selectedStid === stid ? null : stid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-st-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const stid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (stid) { linkMap[slot.getAttribute('data-st-slot')] = stid; selectedStid = null; activeSlot = null; sfx.click(); paint(); }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowId = slot.getAttribute('data-st-slot');
            if (selectedStid) { linkMap[rowId] = selectedStid; selectedStid = null; activeSlot = null; }
            else if (linkMap[rowId]) { delete linkMap[rowId]; activeSlot = null; }
            else activeSlot = activeSlot === rowId ? null : rowId;
            sfx.click();
            paint();
          });
        });

        document.getElementById('hd2-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(linkMap).forEach((k) => delete linkMap[k]);
          selectedStid = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('hd2-check').addEventListener('click', () => {
          if (checked || !allLinked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          toolRows.forEach((r) => { if (linkMap[r.stid] === r.stid) ok++; });
          const part2Ratio = ok / toolRows.length;
          const totalScore = Math.round((part1Ratio * 50) + (part2Ratio * 50));
          if (ok === toolRows.length) recordCorrect('¡6 herramientas del SOC clasificadas con exactitud!');
          else recordWrong(`Acertaste ${ok} de ${toolRows.length} herramientas SOC.`);
          updateHud(2, 2, 'Hardening & SOC');
          paint();
          document.getElementById('hd2-fb').innerHTML = `
            <div class="feedback-banner ${ok === toolRows.length ? 'ok' : 'bad'}">
              <strong>Herramientas SOC (${ok}/${toolRows.length}):</strong> Calificación total: ${totalScore}/100.
            </div>
            <div class="c2-next-row">
              <button type="button" id="hd2-finish" class="btn btn-gold">Ver resultado final</button>
            </div>
          `;
          document.getElementById('hd2-finish').addEventListener('click', () => {
            sfx.click();
            finishActivity(totalScore, 'Completaste la auditoría de hardening Linux (UFW, SSH, paquetes mínimos, chkrootkit) y clasificaste las herramientas esenciales del SOC.');
          });
        });
      }

      paint();
    }

    renderChecklistPart();
  };

  // =========================================================================
  // 31. C4 M9 · AUDITORÍA DE HARDENING, CIFRADO Y ARRANQUE (`c4_endpoint_hardening_boot`)
  // =========================================================================
  registry.c4_endpoint_hardening_boot = function runC4EndpointHardeningBoot(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const decisions = shuffle(
      (spec.decisions || []).map((d, i) => {
        const did = `${spec.id}_dec_${i}`;
        const opts = shuffleOptionsWithIds(d.options, d.answer, `${did}_opt`, prevOrder, nextOrder, shuffle);
        return { ...d, did, opts };
      }),
      prevOrder.questions || null,
      (x) => x.did
    );
    const ctrlRows = shuffle(
      (spec.controlMatches || []).map((m, i) => ({ ...m, cmid: `cm_${i}` })),
      prevOrder.order?.ctrlRows || null,
      (x) => x.cmid
    );
    const ctrlChips = shuffle(
      ctrlRows.map((m) => ({ cmid: m.cmid, name: m.name })),
      prevOrder.order?.ctrlChips || null,
      (x) => x.cmid
    );

    nextOrder.questions = decisions.map((x) => x.did);
    nextOrder.order.ctrlRows = ctrlRows.map((x) => x.cmid);
    nextOrder.order.ctrlChips = ctrlChips.map((x) => x.cmid);
    persistOrder();

    let part1Ratio = 0;
    updateHud(0, 2, 'Hardening & Arranque');
    emitStep('Paso 1/2 · Tablero Decisiones');

    function renderBoardPart() {
      const picks = {};
      let checked = false;

      function paint() {
        const allPicked = decisions.every((d) => Boolean(picks[d.did]));
        stageBody.innerHTML = `
          <div class="c2-kicker">Paso 1 de 2 · Tablero de Decisiones de Endurecimiento, Parches y Arranque (${decisions.length} casos)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Selecciona la decisión correcta sobre línea base del SO, pruebas piloto y apps de terceros (Java, Chrome, Acrobat), cifrado EFS/BitLocker, UEFI y controles físicos:
          </p>
          <div style="display:grid;gap:10px;margin-bottom:14px;">
            ${decisions.map((d, idx) => {
              const chosenOid = picks[d.did];
              const isOk = checked && chosenOid === d.opts.correctOid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : '';
              return `
                <div class="c4-audit-row ${cls}">
                  <div style="font-size:0.78rem;font-weight:800;color:var(--muted);">Caso ${idx + 1} · ${esc(d.area)}</div>
                  <div style="font-size:0.9rem;font-weight:700;color:var(--ink);">${esc(d.scenario)}</div>
                  <div style="display:grid;gap:6px;">
                    ${d.opts.options.map((o) => {
                      const isPick = chosenOid === o.oid;
                      let bCls = isPick ? 'selected' : '';
                      let mk = '';
                      if (checked) {
                        if (o.oid === d.opts.correctOid) { bCls = 'correct'; mk = '✓ '; }
                        else if (isPick) { bCls = 'wrong'; mk = '✕ '; }
                        else bCls = '';
                      }
                      return `<button type="button" class="option-btn ${bCls}" style="min-height:40px;padding:8px 12px;" data-ehb-id="${esc(d.did)}" data-ehb-oid="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                        <span>${mk}${esc(o.text)}</span>
                      </button>`;
                    }).join('')}
                  </div>
                  ${checked ? `<div style="font-size:0.8rem;color:var(--muted);">${esc(d.note)}</div>` : ''}
                </div>
              `;
            }).join('')}
          </div>
          <div id="ehb1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="ehb1-check" class="btn btn-primary" ${!allPicked || checked ? 'disabled' : ''}>Confirmar tablero de decisiones</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-ehb-id]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            picks[b.getAttribute('data-ehb-id')] = b.getAttribute('data-ehb-oid');
            sfx.click();
            paint();
          });
        });

        document.getElementById('ehb1-check').addEventListener('click', () => {
          if (checked || !allPicked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          decisions.forEach((d) => { if (picks[d.did] === d.opts.correctOid) ok++; });
          part1Ratio = ok / decisions.length;
          if (ok === decisions.length) recordCorrect('¡Tablero de decisiones de hardening completado (6/6)!');
          else recordWrong(`Acertaste ${ok} de ${decisions.length} decisiones técnicas.`);
          updateHud(1, 2, 'Hardening & Arranque');
          paint();
          document.getElementById('ehb1-fb').innerHTML = `
            <div class="feedback-banner ${ok === decisions.length ? 'ok' : 'bad'}">
              <strong>Tablero (${ok}/${decisions.length}):</strong> Ahora conecta cada mecanismo de cifrado, arranque UEFI y control físico con su función exacta.
            </div>
            <div class="c2-next-row">
              <button type="button" id="ehb1-next" class="btn btn-gold">Ir a Paso 2: Cifrado, Arranque y Físico →</button>
            </div>
          `;
          document.getElementById('ehb1-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Paso 2/2 · Cifrado y Físico');
            renderMatchPart();
          });
        });
      }

      paint();
    }

    function renderMatchPart() {
      const linkMap = {};
      let selectedId = null;
      let activeSlot = null;
      let checked = false;

      function paint() {
        const used = new Set(Object.values(linkMap));
        const avail = ctrlChips.filter((c) => !used.has(c.cmid));
        const allLinked = avail.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">Paso 2 de 2 · Emparejador de Cifrado (EFS/BitLocker), Arranque UEFI y Controles Físicos</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Asigna cada control técnico (<strong>EFS</strong>, <strong>BitLocker + TPM</strong>, <strong>BitLocker To Go</strong>, <strong>Secure/Measured Boot</strong>, <strong>Jaula de Faraday</strong> y <strong>Cerradura cifrada/RFID</strong>) a su descripción:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedId === c.cmid ? 'selected' : ''}" data-ehb-chip="${esc(c.cmid)}">${esc(c.name)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">6 controles enlazados. Presiona "Verificar controles".</span>'}
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px;">
            ${ctrlRows.map((row) => {
              const assignedId = linkMap[row.cmid];
              const assignedObj = assignedId ? ctrlChips.find((x) => x.cmid === assignedId) : null;
              const isOk = checked && assignedId === row.cmid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : activeSlot === row.cmid ? 'selected' : '');
              return `
                <div class="c4-arch-row" style="grid-template-columns:minmax(220px, 1.35fr) minmax(0, 1fr);">
                  <div class="c4-arch-mech"><span style="font-weight:600;">${esc(row.desc)}</span></div>
                  <button type="button" class="c4-slot-btn ${cls}" data-ehb-slot="${esc(row.cmid)}" ${checked ? 'disabled' : ''}>
                    ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj.name)}` : '+ Asignar control'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div id="ehb2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="ehb2-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="ehb2-check" class="btn btn-primary" ${!allLinked || checked ? 'disabled' : ''}>Verificar controles</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-ehb-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-ehb-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const id = b.getAttribute('data-ehb-chip');
            if (activeSlot) { linkMap[activeSlot] = id; activeSlot = null; selectedId = null; }
            else selectedId = selectedId === id ? null : id;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-ehb-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const id = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (id) { linkMap[slot.getAttribute('data-ehb-slot')] = id; selectedId = null; activeSlot = null; sfx.click(); paint(); }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowId = slot.getAttribute('data-ehb-slot');
            if (selectedId) { linkMap[rowId] = selectedId; selectedId = null; activeSlot = null; }
            else if (linkMap[rowId]) { delete linkMap[rowId]; activeSlot = null; }
            else activeSlot = activeSlot === rowId ? null : rowId;
            sfx.click();
            paint();
          });
        });

        document.getElementById('ehb2-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(linkMap).forEach((k) => delete linkMap[k]);
          selectedId = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('ehb2-check').addEventListener('click', () => {
          if (checked || !allLinked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          ctrlRows.forEach((r) => { if (linkMap[r.cmid] === r.cmid) ok++; });
          const part2Ratio = ok / ctrlRows.length;
          const totalScore = Math.round((part1Ratio * 55) + (part2Ratio * 45));
          if (ok === ctrlRows.length) recordCorrect('¡Controles de cifrado, UEFI y seguridad física dominados!');
          else recordWrong(`Acertaste ${ok} de ${ctrlRows.length} controles técnicos.`);
          updateHud(2, 2, 'Hardening & Arranque');
          paint();
          document.getElementById('ehb2-fb').innerHTML = `
            <div class="feedback-banner ${ok === ctrlRows.length ? 'ok' : 'bad'}">
              <strong>Controles (${ok}/${ctrlRows.length}):</strong> Calificación total: ${totalScore}/100.
            </div>
            <div class="c2-next-row">
              <button type="button" id="ehb2-finish" class="btn btn-gold">Ver resultado final</button>
            </div>
          `;
          const finBtn = document.getElementById('ehb2-finish');
          finBtn.addEventListener('click', () => {
            finBtn.disabled = true;
            sfx.click();
            finishActivity(totalScore, 'Auditaste línea base de SO, parcheo centralizado piloto y apps de terceros, EFS vs. BitLocker TPM/To Go, Arranque Seguro vs. Medido y controles físicos.');
          });
        });
      }

      paint();
    }

    renderBoardPart();
  };

  // =========================================================================
  // 32. C4 M9 · ECOSISTEMA APPLE Y CONTROLES DE HOST (`c4_apple_endpoint_matrix`)
  // =========================================================================
  registry.c4_apple_endpoint_matrix = function runC4AppleEndpointMatrix(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const appleRows = shuffle(
      (spec.appleTools || []).map((t, i) => ({ ...t, aid: `ap_${i}` })),
      prevOrder.order?.appleRows || null,
      (x) => x.aid
    );
    const appleChips = shuffle(
      appleRows.map((t) => ({ aid: t.aid, name: t.name })),
      prevOrder.order?.appleChips || null,
      (x) => x.aid
    );
    const epRows = shuffle(
      (spec.endpointControls || []).map((t, i) => ({ ...t, eid: `ep_${i}` })),
      prevOrder.order?.epRows || null,
      (x) => x.eid
    );
    const epChips = shuffle(
      epRows.map((t) => ({ eid: t.eid, name: t.name })),
      prevOrder.order?.epChips || null,
      (x) => x.eid
    );
    const fwRows = shuffle(
      (spec.hostFirewalls || []).map((t, i) => ({ ...t, fid: `fw_${i}` })),
      prevOrder.order?.fwRows || null,
      (x) => x.fid
    );
    const fwChips = shuffle(
      fwRows.map((t) => ({ fid: t.fid, name: t.name })),
      prevOrder.order?.fwChips || null,
      (x) => x.fid
    );

    nextOrder.order.appleRows = appleRows.map((x) => x.aid);
    nextOrder.order.appleChips = appleChips.map((x) => x.aid);
    nextOrder.order.epRows = epRows.map((x) => x.eid);
    nextOrder.order.epChips = epChips.map((x) => x.eid);
    nextOrder.order.fwRows = fwRows.map((x) => x.fid);
    nextOrder.order.fwChips = fwChips.map((x) => x.fid);
    persistOrder();

    let p1Ratio = 0;
    let p2Ratio = 0;
    updateHud(0, 3, 'Apple & Endpoints');
    emitStep('Parte 1/3 · Seguridad macOS');

    function renderGroupMatcher(opts) {
      const { kicker, introText, rows, chips, idKey, btnCheckLabel, nextLabel, stepNum, onDone } = opts;
      const linkMap = {};
      let selectedId = null;
      let activeSlot = null;
      let checked = false;

      function paint() {
        const used = new Set(Object.values(linkMap));
        const avail = chips.filter((c) => !used.has(c[idKey]));
        const allLinked = avail.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">${esc(kicker)}</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">${esc(introText)}</p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedId === c[idKey] ? 'selected' : ''}" data-aep-chip="${esc(c[idKey])}">${esc(c.name)}</button>`).join('')
              : `<span style="font-size:0.86rem;color:var(--muted);">Todos asignados. Presiona "${esc(btnCheckLabel)}".</span>`}
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px;">
            ${rows.map((row) => {
              const assigned = linkMap[row[idKey]];
              const assignedObj = assigned ? chips.find((x) => x[idKey] === assigned) : null;
              const isOk = checked && assigned === row[idKey];
              const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : activeSlot === row[idKey] ? 'selected' : '');
              return `
                <div class="c4-arch-row" style="grid-template-columns:minmax(220px, 1.35fr) minmax(0, 1fr);">
                  <div class="c4-arch-mech"><span style="font-weight:600;">${esc(row.desc)}</span></div>
                  <button type="button" class="c4-slot-btn ${cls}" data-aep-slot="${esc(row[idKey])}" ${checked ? 'disabled' : ''}>
                    ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj.name)}` : '+ Asignar herramienta'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div id="aep-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="aep-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="aep-check" class="btn btn-primary" ${!allLinked || checked ? 'disabled' : ''}>${esc(btnCheckLabel)}</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-aep-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-aep-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const cid = b.getAttribute('data-aep-chip');
            if (activeSlot) { linkMap[activeSlot] = cid; activeSlot = null; selectedId = null; }
            else selectedId = selectedId === cid ? null : cid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-aep-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const cid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (cid) { linkMap[slot.getAttribute('data-aep-slot')] = cid; selectedId = null; activeSlot = null; sfx.click(); paint(); }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowId = slot.getAttribute('data-aep-slot');
            if (selectedId) { linkMap[rowId] = selectedId; selectedId = null; activeSlot = null; }
            else if (linkMap[rowId]) { delete linkMap[rowId]; activeSlot = null; }
            else activeSlot = activeSlot === rowId ? null : rowId;
            sfx.click();
            paint();
          });
        });

        document.getElementById('aep-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(linkMap).forEach((k) => delete linkMap[k]);
          selectedId = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('aep-check').addEventListener('click', () => {
          if (checked || !allLinked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          rows.forEach((r) => { if (linkMap[r[idKey]] === r[idKey]) ok++; });
          const ratio = ok / rows.length;
          if (ok === rows.length) recordCorrect(`Bloque exacto (${ok}/${rows.length}).`);
          else recordWrong(`Acertaste ${ok} de ${rows.length} herramientas.`);
          updateHud(stepNum, 3, 'Apple & Endpoints');
          paint();
          document.getElementById('aep-fb').innerHTML = `
            <div class="feedback-banner ${ok === rows.length ? 'ok' : 'bad'}">
              <strong>Resultado (${ok}/${rows.length}):</strong> ${ok === rows.length ? '¡Clasificación sin errores!' : 'Revisa los elementos marcados en rojo.'}
            </div>
            <div class="c2-next-row">
              <button type="button" id="aep-next" class="btn btn-gold">${esc(nextLabel)}</button>
            </div>
          `;
          const nextBtn = document.getElementById('aep-next');
          nextBtn.addEventListener('click', () => {
            nextBtn.disabled = true;
            sfx.click();
            onDone(ratio);
          });
        });
      }

      paint();
    }

    renderGroupMatcher({
      kicker: 'Parte 1 de 3 · Ecosistema de Seguridad Apple (macOS / Secure Enclave)',
      introText: 'Asigna FileVault, Find My Mac, XProtect, MRT, Gatekeeper y Datos biométricos aislados con su función exacta:',
      rows: appleRows,
      chips: appleChips,
      idKey: 'aid',
      btnCheckLabel: 'Verificar macOS',
      nextLabel: 'Ir a Parte 2: HIDS, HIPS, EDR, DLP y NGFW →',
      stepNum: 1,
      onDone: (r1) => {
        p1Ratio = r1;
        emitStep('Parte 2/3 · Soluciones Endpoint');
        renderGroupMatcher({
          kicker: 'Parte 2 de 3 · Detección, Prevención y Protección de Datos en Endpoint',
          introText: 'Conecta HIDS, HIPS, EDR, DLP y NGFW con su alcance operativo en dispositivos finales y red:',
          rows: epRows,
          chips: epChips,
          idKey: 'eid',
          btnCheckLabel: 'Verificar controles endpoint',
          nextLabel: 'Ir a Parte 3: Firewalls de Host y TCP Wrappers →',
          stepNum: 2,
          onDone: (r2) => {
            p2Ratio = r2;
            emitStep('Parte 3/3 · Firewalls de Host');
            renderGroupMatcher({
              kicker: 'Parte 3 de 3 · Filtrado en Host Windows y Linux',
              introText: 'Distingue Firewall de Windows Defender, iptables, nftables y TCP Wrappers (hosts.allow / hosts.deny):',
              rows: fwRows,
              chips: fwChips,
              idKey: 'fid',
              btnCheckLabel: 'Verificar firewalls de host',
              nextLabel: 'Finalizar Matriz Host',
              stepNum: 3,
              onDone: (r3) => {
                const score = Math.round((p1Ratio * 40) + (p2Ratio * 35) + (r3 * 25));
                finishActivity(score, 'Clasificaste herramientas nativas de Apple/macOS junto con HIDS, HIPS, EDR, DLP, NGFW, Firewall de Windows Defender, iptables, nftables y TCP Wrappers.');
              },
            });
          },
        });
      },
    });
  };

  // =========================================================================
  // 33. C4 M9 · ANALIZADOR ANTIMALWARE Y DEFENSA DE RED (`c4_antimalware_net_analyzer`)
  // =========================================================================
  registry.c4_antimalware_net_analyzer = function runC4AntimalwareNetAnalyzer(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const cases = shuffle(
      (spec.cases || []).map((c, i) => {
        const cid = `${spec.id}_am_${i}`;
        const ctrlOpts = shuffleOptionsWithIds(c.controlOptions, c.controlAnswer, `${cid}_c`, prevOrder, nextOrder, shuffle);
        const rsnOpts = shuffleOptionsWithIds(c.reasonOptions, c.reasonAnswer, `${cid}_r`, prevOrder, nextOrder, shuffle);
        return { ...c, cid, ctrlOpts, rsnOpts };
      }),
      prevOrder.questions || null,
      (x) => x.cid
    );
    nextOrder.questions = cases.map((x) => x.cid);
    persistOrder();

    let idx = 0;
    let scoreAcc = 0;
    updateHud(0, cases.length, 'Antimalware & Red');
    emitStep(`Caso 1/${cases.length}`);

    function renderCase() {
      const c = cases[idx];
      let pickCtrl = null;
      let pickRsn = null;
      let checked = false;
      const letters = ['A', 'B', 'C'];

      function paint() {
        stageBody.innerHTML = `
          <div class="c2-kicker">Analizador Antimalware y Defensa de Red · Caso ${idx + 1} de ${cases.length}</div>
          <div class="c4-telemetry-strip">
            <div style="color:#FDE68A;font-weight:800;margin-bottom:4px;">${esc(c.tag)}</div>
            <div>TELEMETRÍA: ${esc(c.telemetry)}</div>
          </div>
          <div class="c4-dossier-card">
            <div style="font-weight:700;font-size:0.94rem;">${esc(c.question)}</div>
          </div>

          <div class="c4-two-col">
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">1. Motor antimalware o control de red Cisco/NAC</div>
              <div class="options-grid">
                ${c.ctrlOpts.options.map((o, i) => {
                  let cls = pickCtrl === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === c.ctrlOpts.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickCtrl) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-am-ctrl="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">2. Justificación técnica de detección o evasión</div>
              <div class="options-grid">
                ${c.rsnOpts.options.map((o, i) => {
                  let cls = pickRsn === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === c.rsnOpts.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickRsn) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-am-rsn="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
          </div>

          <div id="am-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="am-check" class="btn btn-primary" ${checked || !pickCtrl || !pickRsn ? 'disabled' : ''}>Confirmar diagnóstico</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-am-ctrl]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickCtrl = b.getAttribute('data-am-ctrl');
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-am-rsn]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickRsn = b.getAttribute('data-am-rsn');
            sfx.click();
            paint();
          });
        });

        document.getElementById('am-check').addEventListener('click', () => {
          if (checked || !pickCtrl || !pickRsn) return;
          ensureStarted();
          checked = true;
          const cOk = pickCtrl === c.ctrlOpts.correctOid;
          const rOk = pickRsn === c.rsnOpts.correctOid;
          scoreAcc += ((cOk ? 0.5 : 0) + (rOk ? 0.5 : 0)) * (100 / cases.length);
          if (cOk && rOk) recordCorrect('¡Motor/control de red y fundamento técnico exactos!');
          else recordWrong('Revisa cómo operan firmas, heurística, comportamiento y controles Cisco/NAC.');
          updateHud(idx + 1, cases.length, 'Antimalware & Red');
          paint();
          document.getElementById('am-fb').innerHTML = `
            <div class="feedback-banner ${cOk && rOk ? 'ok' : 'bad'}">
              <strong>${cOk && rOk ? '✓ Correcto:' : '✗ Análisis:'}</strong> ${esc(c.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="am-next" class="btn btn-gold">${idx + 1 < cases.length ? 'Siguiente escenario →' : 'Finalizar Analizador'}</button>
            </div>
          `;
          const nxt = document.getElementById('am-next');
          nxt.addEventListener('click', () => {
            nxt.disabled = true;
            sfx.click();
            idx++;
            if (idx < cases.length) {
              emitStep(`Caso ${idx + 1}/${cases.length}`);
              renderCase();
            } else {
              finishActivity(Math.round(scoreAcc), 'Analizaste detección por firmas, heurística y comportamiento (incluyendo ataques fileless con PowerShell y polimorfismo), junto con Cisco AMP, ESA, WSA y NAC.');
            }
          });
        });
      }

      paint();
    }

    renderCase();
  };

  // =========================================================================
  // 34. C4 M9 · LABORATORIO DE SANDBOXING Y SUPERFICIE DE ATAQUE (`c4_sandbox_sans_lab`)
  // =========================================================================
  registry.c4_sandbox_sans_lab = function runC4SandboxSansLab(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const sansItems = shuffle(
      (spec.sansItems || []).map((it, i) => ({ ...it, uid: `sn_${i}` })),
      prevOrder.zones?.sansItems || null,
      (x) => x.uid
    );
    const sansZones = shuffle(
      (spec.sansZones || []).map((z) => ({ ...z })),
      prevOrder.zones?.sansBins || null,
      (z) => z.id
    );
    const listCases = shuffle(
      (spec.listCases || []).map((q, i) => {
        const qid = `${spec.id}_lc_${i}`;
        const opts = shuffleOptionsWithIds(q.options, q.answer, `${qid}_opt`, prevOrder, nextOrder, shuffle);
        return { ...q, qid, opts };
      }),
      prevOrder.questions || null,
      (x) => x.qid
    );
    const sbTarget = (spec.sandboxSteps || []).map((s, i) => ({ ...s, sid: `sb_${i}` }));
    const sbPool = shuffle(sbTarget, prevOrder.order?.sbPool || null, (x) => x.sid);

    nextOrder.zones.sansItems = sansItems.map((x) => x.uid);
    nextOrder.zones.sansBins = sansZones.map((z) => z.id);
    nextOrder.questions = listCases.map((x) => x.qid);
    nextOrder.order.sbPool = sbPool.map((x) => x.sid);
    persistOrder();

    let p1Ratio = 0;
    let p2Ratio = 0;
    updateHud(0, 3, 'Sandbox & SANS');
    emitStep('Paso 1/3 · Superficie SANS');

    function renderSansPart() {
      const placements = {};
      let selectedUid = null;
      let checked = false;

      function paint() {
        const unassigned = sansItems.filter((it) => !placements[it.uid]);
        stageBody.innerHTML = `
          <div class="c2-kicker">Paso 1 de 3 · Los 3 Componentes SANS de la Superficie de Ataque</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Asigna cada amenaza al componente SANS correspondiente (<strong>Superficie de Red</strong>, <strong>Superficie de Software</strong> o <strong>Superficie Humana</strong>):
          </p>
          <div class="token-pool">
            ${unassigned.length
              ? unassigned.map((it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${esc(it.uid)}">${esc(it.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">6 amenazas clasificadas. Presiona "Verificar superficie SANS".</span>'}
          </div>
          <div class="c4-triple-zones">
            ${sansZones.map((z) => {
              const placed = sansItems.filter((it) => placements[it.uid] === z.id);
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
          <div id="sb1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="sb1-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="sb1-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar superficie SANS</button>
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

        document.getElementById('sb1-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(placements).forEach((k) => delete placements[k]);
          selectedUid = null;
          sfx.click();
          paint();
        });

        document.getElementById('sb1-check').addEventListener('click', () => {
          if (checked || unassigned.length > 0) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          sansItems.forEach((it) => { if (placements[it.uid] === it.zone) ok++; });
          p1Ratio = ok / sansItems.length;
          if (ok === sansItems.length) recordCorrect('¡Superficie de ataque SANS (Red, Software, Humano) clasificada!');
          else recordWrong(`Acertaste ${ok} de ${sansItems.length} amenazas SANS.`);
          updateHud(1, 3, 'Sandbox & SANS');
          paint();
          document.getElementById('sb1-fb').innerHTML = `
            <div class="feedback-banner ${ok === sansItems.length ? 'ok' : 'bad'}">
              <strong>SANS (${ok}/${sansItems.length}):</strong> Ahora aplica listas de bloqueo y de permitidos en casos reales.
            </div>
            <div class="c2-next-row">
              <button type="button" id="sb1-next" class="btn btn-gold">Ir a Paso 2: Listas Bloqueo / Permitidos →</button>
            </div>
          `;
          document.getElementById('sb1-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Paso 2/3 · Listas Bloqueo/Permitidos');
            renderListsPart();
          });
        });
      }

      paint();
    }

    function renderListsPart() {
      const picks = {};
      let checked = false;

      function paint() {
        const allPicked = listCases.every((q) => Boolean(picks[q.qid]));
        stageBody.innerHTML = `
          <div class="c2-kicker">Paso 2 de 3 · Aplicación de Listas de Bloqueo (Blocklist) y Listas de Permitidos (Allowlist)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Elige el enfoque de control de ejecución/acceso más adecuado para cada situación operativa:
          </p>
          <div style="display:grid;gap:10px;margin-bottom:14px;">
            ${listCases.map((q, i) => {
              const chosen = picks[q.qid];
              const isOk = checked && chosen === q.opts.correctOid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : '';
              return `
                <div class="c4-audit-row ${cls}">
                  <div style="font-size:0.88rem;font-weight:700;">Escenario ${i + 1}: ${esc(q.prompt)}</div>
                  <div style="display:grid;gap:6px;">
                    ${q.opts.options.map((o) => {
                      const isPick = chosen === o.oid;
                      let bCls = isPick ? 'selected' : '';
                      let mk = '';
                      if (checked) {
                        if (o.oid === q.opts.correctOid) { bCls = 'correct'; mk = '✓ '; }
                        else if (isPick) { bCls = 'wrong'; mk = '✕ '; }
                        else bCls = '';
                      }
                      return `<button type="button" class="option-btn ${bCls}" style="min-height:40px;padding:8px 12px;" data-lc-id="${esc(q.qid)}" data-lc-oid="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                        <span>${mk}${esc(o.text)}</span>
                      </button>`;
                    }).join('')}
                  </div>
                  ${checked ? `<div style="font-size:0.8rem;color:var(--muted);">${esc(q.note)}</div>` : ''}
                </div>
              `;
            }).join('')}
          </div>
          <div id="sb2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="sb2-check" class="btn btn-primary" ${!allPicked || checked ? 'disabled' : ''}>Verificar listas de control</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-lc-id]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            picks[b.getAttribute('data-lc-id')] = b.getAttribute('data-lc-oid');
            sfx.click();
            paint();
          });
        });

        document.getElementById('sb2-check').addEventListener('click', () => {
          if (checked || !allPicked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          listCases.forEach((q) => { if (picks[q.qid] === q.opts.correctOid) ok++; });
          p2Ratio = ok / listCases.length;
          if (ok === listCases.length) recordCorrect('¡Listas de permitidos y bloqueo aplicadas sin errores!');
          else recordWrong(`Acertaste ${ok} de ${listCases.length} criterios de listas.`);
          updateHud(2, 3, 'Sandbox & SANS');
          paint();
          document.getElementById('sb2-fb').innerHTML = `
            <div class="feedback-banner ${ok === listCases.length ? 'ok' : 'bad'}">
              <strong>Listas (${ok}/${listCases.length}):</strong> Ahora ordena la secuencia segura de análisis en sandbox (Cuckoo / ANY.RUN).
            </div>
            <div class="c2-next-row">
              <button type="button" id="sb2-next" class="btn btn-gold">Ir a Paso 3: Secuencia en Sandbox →</button>
            </div>
          `;
          document.getElementById('sb2-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Paso 3/3 · Flujo Sandbox VM');
            renderSandboxSeqPart();
          });
        });
      }

      paint();
    }

    function renderSandboxSeqPart() {
      const slots = new Array(sbTarget.length).fill(null);
      let selectedSid = null;
      let checked = false;

      function paint() {
        const used = new Set(slots.filter(Boolean));
        const avail = sbPool.filter((x) => !used.has(x.sid));
        const allFilled = slots.every(Boolean);

        stageBody.innerHTML = `
          <div class="c2-kicker">Paso 3 de 3 · Flujo Seguro de Análisis en Sandbox (Cuckoo / ANY.RUN + VM)</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Ordena las 6 fases desde la preparación limpia e inspección estática hasta el análisis dinámico con <strong>Process Monitor</strong>, <strong>Process Explorer</strong>, snapshot de registro y <strong>Wireshark</strong>:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedSid === c.sid ? 'selected' : ''}" data-sb-chip="${esc(c.sid)}">${esc(c.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">6 pasos colocados. Presiona "Verificar flujo sandbox".</span>'}
          </div>
          <div class="c4-seq-track">
            ${slots.map((sid, i) => {
              const obj = sid ? sbTarget.find((x) => x.sid === sid) : null;
              const isOk = checked && sid === sbTarget[i].sid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (obj ? 'filled' : '');
              return `<button type="button" class="c4-seq-slot ${cls}" data-sb-slot="${i}" ${checked ? 'disabled' : ''}>
                <span style="font-size:0.72rem;font-weight:800;color:var(--muted);">Paso ${i + 1}</span>
                <span><strong>${obj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(obj.label)}` : '+ Colocar paso'}</strong></span>
              </button>`;
            }).join('')}
          </div>
          <div id="sb3-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="sb3-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="sb3-check" class="btn btn-primary" ${!allFilled || checked ? 'disabled' : ''}>Verificar flujo sandbox</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-sb-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-sb-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const sid = b.getAttribute('data-sb-chip');
            selectedSid = selectedSid === sid ? null : sid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-sb-slot]').forEach((slotEl) => {
          slotEl.addEventListener('dragover', (e) => { e.preventDefault(); });
          slotEl.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const sid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            const pos = Number(slotEl.getAttribute('data-sb-slot'));
            if (sid) {
              for (let j = 0; j < slots.length; j++) if (slots[j] === sid) slots[j] = null;
              slots[pos] = sid;
              selectedSid = null;
              sfx.click();
              paint();
            }
          });
          slotEl.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const pos = Number(slotEl.getAttribute('data-sb-slot'));
            if (selectedSid) {
              for (let j = 0; j < slots.length; j++) if (slots[j] === selectedSid) slots[j] = null;
              slots[pos] = selectedSid;
              selectedSid = null;
            } else if (slots[pos]) {
              slots[pos] = null;
            }
            sfx.click();
            paint();
          });
        });

        document.getElementById('sb3-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          for (let j = 0; j < slots.length; j++) slots[j] = null;
          selectedSid = null;
          sfx.click();
          paint();
        });

        document.getElementById('sb3-check').addEventListener('click', () => {
          if (checked || !allFilled) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          sbTarget.forEach((t, i) => { if (slots[i] === t.sid) ok++; });
          const p3Ratio = ok / sbTarget.length;
          const totalScore = Math.round((p1Ratio * 35) + (p2Ratio * 30) + (p3Ratio * 35));
          if (ok === sbTarget.length) recordCorrect('¡Flujo completo de análisis seguro en sandbox ordenado (6/6)!');
          else recordWrong(`Acertaste ${ok} de ${sbTarget.length} pasos en sandbox.`);
          updateHud(3, 3, 'Sandbox & SANS');
          paint();
          document.getElementById('sb3-fb').innerHTML = `
            <div class="feedback-banner ${ok === sbTarget.length ? 'ok' : 'bad'}">
              <strong>Sandbox (${ok}/${sbTarget.length}):</strong> Calificación total: ${totalScore}/100.
            </div>
            <div class="c2-next-row">
              <button type="button" id="sb3-finish" class="btn btn-gold">Ver resultado final</button>
            </div>
          `;
          const finBtn = document.getElementById('sb3-finish');
          finBtn.addEventListener('click', () => {
            finBtn.disabled = true;
            sfx.click();
            finishActivity(totalScore, 'Clasificaste amenazas en los 3 componentes SANS, aplicaste listas de bloqueo/permitidos y ordenaste el análisis estático y dinámico en sandbox.');
          });
        });
      }

      paint();
    }

    renderSansPart();
  };

  // =========================================================================
  // 35. C4 M10 · CONSTRUCTOR DEL CUBO DE CIBERSEGURIDAD (`c4_cyber_cube_builder`)
  // =========================================================================
  registry.c4_cyber_cube_builder = function runC4CyberCubeBuilder(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const measureItems = shuffle(
      (spec.measureItems || []).map((it, i) => ({ ...it, uid: `cb_${i}` })),
      prevOrder.zones?.measureItems || null,
      (x) => x.uid
    );
    const measureZones = shuffle(
      (spec.measureZones || []).map((z) => ({ ...z })),
      prevOrder.zones?.measureBins || null,
      (z) => z.id
    );
    const ctrlRows = shuffle(
      (spec.cubeControls || []).map((c, i) => ({ ...c, ccid: `cc_${i}` })),
      prevOrder.order?.ctrlRows || null,
      (x) => x.ccid
    );
    const ctrlChips = shuffle(
      ctrlRows.map((c) => ({ ccid: c.ccid, name: c.name })),
      prevOrder.order?.ctrlChips || null,
      (x) => x.ccid
    );

    nextOrder.zones.measureItems = measureItems.map((x) => x.uid);
    nextOrder.zones.measureBins = measureZones.map((z) => z.id);
    nextOrder.order.ctrlRows = ctrlRows.map((x) => x.ccid);
    nextOrder.order.ctrlChips = ctrlChips.map((x) => x.ccid);
    persistOrder();

    let p1Ratio = 0;
    updateHud(0, 2, 'Cubo de Ciberseguridad');
    emitStep('Parte 1/2 · Medidas del Cubo');

    function cubeBannerHtml() {
      return `
        <div class="c4-cube-grid">
          <div class="c4-cube-axis">
            <div class="c4-cube-axis-title">Dimensión 1 · Principios CIA</div>
            <div class="c4-cube-axis-list">Confidencialidad · Integridad · Disponibilidad</div>
          </div>
          <div class="c4-cube-axis">
            <div class="c4-cube-axis-title">Dimensión 2 · Estados de Datos</div>
            <div class="c4-cube-axis-list">En almacenamiento (reposo) · En tránsito · En procesamiento</div>
          </div>
          <div class="c4-cube-axis">
            <div class="c4-cube-axis-title">Dimensión 3 · Medidas / Controles</div>
            <div class="c4-cube-axis-list">Tecnología · Políticas y Prácticas · Educación y Concienciación</div>
          </div>
        </div>
      `;
    }

    function renderMeasurePart() {
      const placements = {};
      let selectedUid = null;
      let checked = false;

      function paint() {
        const unassigned = measureItems.filter((it) => !placements[it.uid]);
        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 1 de 2 · Las 3 Dimensiones y Medidas del Cubo de Ciberseguridad</div>
          ${cubeBannerHtml()}
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Asigna cada práctica hacia su contramedida del Cubo (<strong>Tecnología</strong>, <strong>Políticas y Prácticas</strong> o <strong>Educación, Capacitación y Concienciación</strong>):
          </p>
          <div class="token-pool">
            ${unassigned.length
              ? unassigned.map((it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${esc(it.uid)}">${esc(it.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">6 prácticas clasificadas. Presiona "Verificar medidas del Cubo".</span>'}
          </div>
          <div class="c4-triple-zones">
            ${measureZones.map((z) => {
              const placed = measureItems.filter((it) => placements[it.uid] === z.id);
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
          <div id="cb1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="cb1-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="cb1-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar medidas del Cubo</button>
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

        document.getElementById('cb1-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(placements).forEach((k) => delete placements[k]);
          selectedUid = null;
          sfx.click();
          paint();
        });

        document.getElementById('cb1-check').addEventListener('click', () => {
          if (checked || unassigned.length > 0) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          measureItems.forEach((it) => { if (placements[it.uid] === it.zone) ok++; });
          p1Ratio = ok / measureItems.length;
          if (ok === measureItems.length) recordCorrect('¡Eje de Medidas del Cubo de Ciberseguridad completado!');
          else recordWrong(`Acertaste ${ok} de ${measureItems.length} prácticas.`);
          updateHud(1, 2, 'Cubo de Ciberseguridad');
          paint();
          document.getElementById('cb1-fb').innerHTML = `
            <div class="feedback-banner ${ok === measureItems.length ? 'ok' : 'bad'}">
              <strong>Medidas (${ok}/${measureItems.length}):</strong> Ahora conecta Tokenización, DRM, IRM, Hash y Pruebas de respaldo con su principio CIA.
            </div>
            <div class="c2-next-row">
              <button type="button" id="cb1-next" class="btn btn-gold">Ir a Parte 2: Controles CIA y Tokenización →</button>
            </div>
          `;
          document.getElementById('cb1-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Parte 2/2 · Controles CIA');
            renderControlsPart();
          });
        });
      }

      paint();
    }

    function renderControlsPart() {
      const linkMap = {};
      let selectedId = null;
      let activeSlot = null;
      let checked = false;

      function paint() {
        const used = new Set(Object.values(linkMap));
        const avail = ctrlChips.filter((c) => !used.has(c.ccid));
        const allLinked = avail.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 2 de 2 · Tokenización, DRM vs. IRM, Hashing e Integridad/Disponibilidad</div>
          ${cubeBannerHtml()}
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Conecta cada mecanismo con su principio CIA y definición exacta:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedId === c.ccid ? 'selected' : ''}" data-cb-chip="${esc(c.ccid)}">${esc(c.name)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">6 mecanismos asignados. Presiona "Verificar controles CIA".</span>'}
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px;">
            ${ctrlRows.map((row) => {
              const assignedId = linkMap[row.ccid];
              const assignedObj = assignedId ? ctrlChips.find((x) => x.ccid === assignedId) : null;
              const isOk = checked && assignedId === row.ccid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : activeSlot === row.ccid ? 'selected' : '');
              return `
                <div class="c4-arch-row" style="grid-template-columns:minmax(220px, 1.35fr) minmax(0, 1fr);">
                  <div class="c4-arch-mech"><span style="font-weight:600;">${esc(row.desc)}</span></div>
                  <button type="button" class="c4-slot-btn ${cls}" data-cb-slot="${esc(row.ccid)}" ${checked ? 'disabled' : ''}>
                    ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj.name)}` : '+ Asignar mecanismo'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div id="cb2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="cb2-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="cb2-check" class="btn btn-primary" ${!allLinked || checked ? 'disabled' : ''}>Verificar controles CIA</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-cb-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-cb-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const cid = b.getAttribute('data-cb-chip');
            if (activeSlot) { linkMap[activeSlot] = cid; activeSlot = null; selectedId = null; }
            else selectedId = selectedId === cid ? null : cid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-cb-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const cid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (cid) { linkMap[slot.getAttribute('data-cb-slot')] = cid; selectedId = null; activeSlot = null; sfx.click(); paint(); }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowId = slot.getAttribute('data-cb-slot');
            if (selectedId) { linkMap[rowId] = selectedId; selectedId = null; activeSlot = null; }
            else if (linkMap[rowId]) { delete linkMap[rowId]; activeSlot = null; }
            else activeSlot = activeSlot === rowId ? null : rowId;
            sfx.click();
            paint();
          });
        });

        document.getElementById('cb2-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(linkMap).forEach((k) => delete linkMap[k]);
          selectedId = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('cb2-check').addEventListener('click', () => {
          if (checked || !allLinked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          ctrlRows.forEach((r) => { if (linkMap[r.ccid] === r.ccid) ok++; });
          const p2Ratio = ok / ctrlRows.length;
          const totalScore = Math.round((p1Ratio * 45) + (p2Ratio * 55));
          if (ok === ctrlRows.length) recordCorrect('¡Tokenización, DRM vs. IRM, hash y pruebas de respaldo verificados!');
          else recordWrong(`Acertaste ${ok} de ${ctrlRows.length} mecanismos del Cubo.`);
          updateHud(2, 2, 'Cubo de Ciberseguridad');
          paint();
          document.getElementById('cb2-fb').innerHTML = `
            <div class="feedback-banner ${ok === ctrlRows.length ? 'ok' : 'bad'}">
              <strong>Controles (${ok}/${ctrlRows.length}):</strong> Calificación total: ${totalScore}/100.
            </div>
            <div class="c2-next-row">
              <button type="button" id="cb2-finish" class="btn btn-gold">Ver resultado final</button>
            </div>
          `;
          const finBtn = document.getElementById('cb2-finish');
          finBtn.addEventListener('click', () => {
            finBtn.disabled = true;
            sfx.click();
            finishActivity(totalScore, 'Construiste el Cubo de Ciberseguridad clasificando Tecnología, Políticas y Educación junto con Tokenización, DRM/IRM, hashing y pruebas de respaldo.');
          });
        });
      }

      paint();
    }

    renderMeasurePart();
  };

  // =========================================================================
  // 36. C4 M10 · PROTECTOR DE ESTADOS DE LOS DATOS (`c4_data_states_protector`)
  // =========================================================================
  registry.c4_data_states_protector = function runC4DataStatesProtector(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const storRows = shuffle(
      (spec.storageMatches || []).map((s, i) => ({ ...s, sid: `st_${i}` })),
      prevOrder.order?.storRows || null,
      (x) => x.sid
    );
    const storChips = shuffle(
      storRows.map((s) => ({ sid: s.sid, name: s.name })),
      prevOrder.order?.storChips || null,
      (x) => x.sid
    );
    const scenarios = shuffle(
      (spec.stateScenarios || []).map((sc, i) => {
        const scid = `${spec.id}_ds_${i}`;
        const stgOpts = shuffleOptionsWithIds(sc.stageOptions, sc.stageAnswer, `${scid}_s`, prevOrder, nextOrder, shuffle);
        const ctlOpts = shuffleOptionsWithIds(sc.controlOptions, sc.controlAnswer, `${scid}_c`, prevOrder, nextOrder, shuffle);
        return { ...sc, scid, stgOpts, ctlOpts };
      }),
      prevOrder.questions || null,
      (x) => x.scid
    );

    nextOrder.order.storRows = storRows.map((x) => x.sid);
    nextOrder.order.storChips = storChips.map((x) => x.sid);
    nextOrder.questions = scenarios.map((x) => x.scid);
    persistOrder();

    let p1Ratio = 0;
    let scIdx = 0;
    let scAcc = 0;
    updateHud(0, 1 + scenarios.length, 'Estados de Datos');
    emitStep('Parte 1 · Almacenamiento Reposo');

    function renderStoragePart() {
      const linkMap = {};
      let selectedId = null;
      let activeSlot = null;
      let checked = false;

      function paint() {
        const used = new Set(Object.values(linkMap));
        const avail = storChips.filter((c) => !used.has(c.sid));
        const allLinked = avail.length === 0;

        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 1 de 2 · Datos En Reposo: Arquitecturas DAS vs. RAID, NAS, SAN y Nube</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Asocia cada arquitectura de almacenamiento en reposo con su funcionamiento técnico:
          </p>
          <div class="token-pool">
            ${avail.length
              ? avail.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedId === c.sid ? 'selected' : ''}" data-ds-chip="${esc(c.sid)}">${esc(c.name)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">5 tecnologías asignadas. Presiona "Verificar almacenamiento".</span>'}
          </div>
          <div style="display:grid;gap:8px;margin-bottom:12px;">
            ${storRows.map((row) => {
              const assignedId = linkMap[row.sid];
              const assignedObj = assignedId ? storChips.find((x) => x.sid === assignedId) : null;
              const isOk = checked && assignedId === row.sid;
              const cls = checked ? (isOk ? 'ok' : 'bad') : (assignedObj ? 'filled' : activeSlot === row.sid ? 'selected' : '');
              return `
                <div class="c4-arch-row" style="grid-template-columns:minmax(220px, 1.35fr) minmax(0, 1fr);">
                  <div class="c4-arch-mech"><span style="font-weight:600;">${esc(row.desc)}</span></div>
                  <button type="button" class="c4-slot-btn ${cls}" data-ds-slot="${esc(row.sid)}" ${checked ? 'disabled' : ''}>
                    ${assignedObj ? `${checked ? (isOk ? '✓ ' : '✕ ') : ''}${esc(assignedObj.name)}` : '+ Asignar almacenamiento'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
          <div id="ds1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="ds1-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="ds1-check" class="btn btn-primary" ${!allLinked || checked ? 'disabled' : ''}>Verificar almacenamiento</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-ds-chip]').forEach((b) => {
          b.addEventListener('dragstart', (e) => {
            ensureStarted();
            if (e.dataTransfer) e.dataTransfer.setData('text/plain', b.getAttribute('data-ds-chip'));
          });
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const cid = b.getAttribute('data-ds-chip');
            if (activeSlot) { linkMap[activeSlot] = cid; activeSlot = null; selectedId = null; }
            else selectedId = selectedId === cid ? null : cid;
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-ds-slot]').forEach((slot) => {
          slot.addEventListener('dragover', (e) => { e.preventDefault(); });
          slot.addEventListener('drop', (e) => {
            e.preventDefault();
            if (checked) return;
            ensureStarted();
            const cid = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
            if (cid) { linkMap[slot.getAttribute('data-ds-slot')] = cid; selectedId = null; activeSlot = null; sfx.click(); paint(); }
          });
          slot.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const rowId = slot.getAttribute('data-ds-slot');
            if (selectedId) { linkMap[rowId] = selectedId; selectedId = null; activeSlot = null; }
            else if (linkMap[rowId]) { delete linkMap[rowId]; activeSlot = null; }
            else activeSlot = activeSlot === rowId ? null : rowId;
            sfx.click();
            paint();
          });
        });

        document.getElementById('ds1-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(linkMap).forEach((k) => delete linkMap[k]);
          selectedId = null;
          activeSlot = null;
          sfx.click();
          paint();
        });

        document.getElementById('ds1-check').addEventListener('click', () => {
          if (checked || !allLinked) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          storRows.forEach((r) => { if (linkMap[r.sid] === r.sid) ok++; });
          p1Ratio = ok / storRows.length;
          if (ok === storRows.length) recordCorrect('¡Arquitecturas DAS, RAID, NAS, SAN y Nube conectadas!');
          else recordWrong(`Acertaste ${ok} de ${storRows.length} arquitecturas de almacenamiento.`);
          updateHud(1, 1 + scenarios.length, 'Estados de Datos');
          paint();
          document.getElementById('ds1-fb').innerHTML = `
            <div class="feedback-banner ${ok === storRows.length ? 'ok' : 'bad'}">
              <strong>En reposo (${ok}/${storRows.length}):</strong> Ahora protege datos en Reposo, en Tránsito y en Proceso en 6 escenarios.
            </div>
            <div class="c2-next-row">
              <button type="button" id="ds1-next" class="btn btn-gold">Ir a Parte 2: Escenarios por Estado →</button>
            </div>
          `;
          document.getElementById('ds1-next').addEventListener('click', () => {
            sfx.click();
            emitStep(`Escenario 1/${scenarios.length}`);
            renderStateScenario();
          });
        });
      }

      paint();
    }

    function renderStateScenario() {
      const sc = scenarios[scIdx];
      let pickStg = null;
      let pickCtl = null;
      let checked = false;
      const letters = ['A', 'B', 'C'];

      function paint() {
        stageBody.innerHTML = `
          <div class="c2-kicker">Parte 2 de 2 · Escenario ${scIdx + 1} de ${scenarios.length} (${esc(sc.state)})</div>
          <div class="c4-dossier-card">
            <div class="c4-dossier-meta"><span>Estado del dato: ${esc(sc.state)}</span></div>
            <div style="font-weight:700;font-size:0.93rem;">${esc(sc.situation)}</div>
          </div>

          <div class="c4-two-col">
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">1. Principio CIA o etapa afectada</div>
              <div class="options-grid">
                ${sc.stgOpts.options.map((o, i) => {
                  let cls = pickStg === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === sc.stgOpts.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickStg) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-ds-stg="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
            <div class="c4-subpanel">
              <div class="c4-subpanel-title">2. Control de protección exacto</div>
              <div class="options-grid">
                ${sc.ctlOpts.options.map((o, i) => {
                  let cls = pickCtl === o.oid ? 'selected' : '';
                  let k = letters[i];
                  if (checked) {
                    if (o.oid === sc.ctlOpts.correctOid) { cls = 'correct'; k = '✓'; }
                    else if (o.oid === pickCtl) { cls = 'wrong'; k = '✕'; }
                    else cls = '';
                  }
                  return `<button type="button" class="option-btn ${cls}" data-ds-ctl="${esc(o.oid)}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${k}</span><span>${esc(o.text)}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
          </div>

          <div id="ds2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="ds2-check" class="btn btn-primary" ${checked || !pickStg || !pickCtl ? 'disabled' : ''}>Confirmar protección del estado</button>
          </div>
        `;

        stageBody.querySelectorAll('[data-ds-stg]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickStg = b.getAttribute('data-ds-stg');
            sfx.click();
            paint();
          });
        });

        stageBody.querySelectorAll('[data-ds-ctl]').forEach((b) => {
          b.addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pickCtl = b.getAttribute('data-ds-ctl');
            sfx.click();
            paint();
          });
        });

        document.getElementById('ds2-check').addEventListener('click', () => {
          if (checked || !pickStg || !pickCtl) return;
          ensureStarted();
          checked = true;
          const sOk = pickStg === sc.stgOpts.correctOid;
          const cOk = pickCtl === sc.ctlOpts.correctOid;
          scAcc += ((sOk ? 0.5 : 0) + (cOk ? 0.5 : 0)) / scenarios.length;
          if (sOk && cOk) recordCorrect('¡Estado del dato protegido con el control exacto!');
          else recordWrong('Revisa qué salvaguarda protege cada estado (Reposo, Tránsito, Proceso).');
          updateHud(1 + scIdx + 1, 1 + scenarios.length, 'Estados de Datos');
          paint();
          document.getElementById('ds2-fb').innerHTML = `
            <div class="feedback-banner ${sOk && cOk ? 'ok' : 'bad'}">
              <strong>${sOk && cOk ? '✓ Correcto:' : '✗ Observación:'}</strong> ${esc(sc.explanation)}
            </div>
            <div class="c2-next-row">
              <button type="button" id="ds2-next" class="btn btn-gold">${scIdx + 1 < scenarios.length ? 'Siguiente escenario →' : 'Finalizar Protector'}</button>
            </div>
          `;
          const nxt = document.getElementById('ds2-next');
          nxt.addEventListener('click', () => {
            nxt.disabled = true;
            sfx.click();
            scIdx++;
            if (scIdx < scenarios.length) {
              emitStep(`Escenario ${scIdx + 1}/${scenarios.length}`);
              renderStateScenario();
            } else {
              const totalScore = Math.round((p1Ratio * 35) + (scAcc * 65));
              finishActivity(totalScore, 'Protegiste los 3 estados de los datos: En reposo (DAS/RAID/NAS/SAN/Nube), En tránsito (VPN/SSL/IPsec, hashing, autenticación mutua) y En proceso (entrada, modificación y salida).');
            }
          });
        });
      }

      paint();
    }

    renderStoragePart();
  };

  // =========================================================================
  // 37. C4 M10 · ARQUITECTO DE GOBERNANZA Y CONTRAMEDIDAS (`c4_governance_countermeasures`)
  // =========================================================================
  registry.c4_governance_countermeasures = function runC4GovernanceCountermeasures(ctx) {
    const {
      spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder,
      updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx,
    } = ctx;

    const cmItems = shuffle(
      (spec.cmItems || []).map((it, i) => ({ ...it, uid: `cm_${i}` })),
      prevOrder.zones?.cmItems || null,
      (x) => x.uid
    );
    const cmZones = shuffle(
      (spec.cmZones || []).map((z) => ({ ...z })),
      prevOrder.zones?.cmBins || null,
      (z) => z.id
    );
    const govItems = shuffle(
      (spec.govItems || []).map((it, i) => ({ ...it, uid: `gv_${i}` })),
      prevOrder.zones?.govItems || null,
      (x) => x.uid
    );
    const govZones = shuffle(
      (spec.govZones || []).map((z) => ({ ...z })),
      prevOrder.zones?.govBins || null,
      (z) => z.id
    );

    nextOrder.zones.cmItems = cmItems.map((x) => x.uid);
    nextOrder.zones.cmBins = cmZones.map((z) => z.id);
    nextOrder.zones.govItems = govItems.map((x) => x.uid);
    nextOrder.zones.govBins = govZones.map((z) => z.id);
    persistOrder();

    let p1Ratio = 0;
    updateHud(0, 2, 'Gobernanza & Controles');
    emitStep('Fase 1/2 · Software vs. Hardware');

    function renderCountermeasuresPart() {
      const placements = {};
      let selectedUid = null;
      let checked = false;

      function paint() {
        const unassigned = cmItems.filter((it) => !placements[it.uid]);
        stageBody.innerHTML = `
          <div class="c2-kicker">Fase 1 de 2 · Contramedidas basadas en Software vs. Hardware</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Clasifica los 8 controles entre <strong>Contramedida basada en Software</strong> (escáneres de puertos/vulnerabilidades, analizadores de protocolos, HIDS) y <strong>Contramedida basada en Hardware</strong> (proxy físico enmascarando IP, biométricos, switches, firewall físico):
          </p>
          <div class="token-pool">
            ${unassigned.length
              ? unassigned.map((it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${esc(it.uid)}">${esc(it.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">8 contramedidas clasificadas. Presiona "Verificar contramedidas".</span>'}
          </div>
          <div class="zones-grid">
            ${cmZones.map((z) => {
              const placed = cmItems.filter((it) => placements[it.uid] === z.id);
              return `
                <div class="zone-box" data-zone="${esc(z.id)}">
                  <div class="zone-title">${esc(z.label)}</div>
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
          <div id="gv1-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="gv1-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="gv1-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar contramedidas</button>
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

        document.getElementById('gv1-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(placements).forEach((k) => delete placements[k]);
          selectedUid = null;
          sfx.click();
          paint();
        });

        document.getElementById('gv1-check').addEventListener('click', () => {
          if (checked || unassigned.length > 0) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          cmItems.forEach((it) => { if (placements[it.uid] === it.zone) ok++; });
          p1Ratio = ok / cmItems.length;
          if (ok === cmItems.length) recordCorrect('¡Contramedidas basadas en Software y Hardware clasificadas!');
          else recordWrong(`Acertaste ${ok} de ${cmItems.length} contramedidas.`);
          updateHud(1, 2, 'Gobernanza & Controles');
          paint();
          document.getElementById('gv1-fb').innerHTML = `
            <div class="feedback-banner ${ok === cmItems.length ? 'ok' : 'bad'}">
              <strong>Contramedidas (${ok}/${cmItems.length}):</strong> Ahora diferencia Políticas, Estándares y Pautas de gobernanza.
            </div>
            <div class="c2-next-row">
              <button type="button" id="gv1-next" class="btn btn-gold">Ir a Fase 2: Políticas, Estándares y Pautas →</button>
            </div>
          `;
          document.getElementById('gv1-next').addEventListener('click', () => {
            sfx.click();
            emitStep('Fase 2/2 · Gobernanza');
            renderGovernancePart();
          });
        });
      }

      paint();
    }

    function renderGovernancePart() {
      const placements = {};
      let selectedUid = null;
      let checked = false;

      function paint() {
        const unassigned = govItems.filter((it) => !placements[it.uid]);
        stageBody.innerHTML = `
          <div class="c2-kicker">Fase 2 de 2 · Jerarquía de Gobernanza: Políticas vs. Estándares vs. Pautas</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
            Clasifica los 9 documentos y requisitos en <strong>Políticas</strong> (AUP, incidentes, acceso remoto), <strong>Estándares</strong> (uniformidad técnica obligatoria como historial de 12 contraseñas) o <strong>Pautas</strong> (NIST, NSA, Criterios Comunes):
          </p>
          <div class="token-pool">
            ${unassigned.length
              ? unassigned.map((it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${esc(it.uid)}">${esc(it.label)}</button>`).join('')
              : '<span style="font-size:0.86rem;color:var(--muted);">9 elementos de gobernanza clasificados. Presiona "Verificar gobernanza".</span>'}
          </div>
          <div class="c4-triple-zones">
            ${govZones.map((z) => {
              const placed = govItems.filter((it) => placements[it.uid] === z.id);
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
          <div id="gv2-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="gv2-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
            <button type="button" id="gv2-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar gobernanza</button>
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

        document.getElementById('gv2-reset').addEventListener('click', () => {
          if (checked) return;
          ensureStarted();
          Object.keys(placements).forEach((k) => delete placements[k]);
          selectedUid = null;
          sfx.click();
          paint();
        });

        document.getElementById('gv2-check').addEventListener('click', () => {
          if (checked || unassigned.length > 0) return;
          ensureStarted();
          checked = true;
          let ok = 0;
          govItems.forEach((it) => { if (placements[it.uid] === it.zone) ok++; });
          const p2Ratio = ok / govItems.length;
          const totalScore = Math.round((p1Ratio * 45) + (p2Ratio * 55));
          if (ok === govItems.length) recordCorrect('¡Políticas, Estándares y Pautas clasificados con exactitud (9/9)!');
          else recordWrong(`Acertaste ${ok} de ${govItems.length} artefactos de gobernanza.`);
          updateHud(2, 2, 'Gobernanza & Controles');
          paint();
          document.getElementById('gv2-fb').innerHTML = `
            <div class="feedback-banner ${ok === govItems.length ? 'ok' : 'bad'}">
              <strong>Gobernanza (${ok}/${govItems.length}):</strong> Calificación total: ${totalScore}/100.
            </div>
            <div class="c2-next-row">
              <button type="button" id="gv2-finish" class="btn btn-gold">Ver resultado final</button>
            </div>
          `;
          const finBtn = document.getElementById('gv2-finish');
          finBtn.addEventListener('click', () => {
            finBtn.disabled = true;
            sfx.click();
            finishActivity(totalScore, 'Distinguiste contramedidas basadas en software frente a hardware y clasificaste Políticas (AUP/incidentes/remoto), Estándares técnicos y Pautas (NIST, NSA, Criterios Comunes).');
          });
        });
      }

      paint();
    }

    renderCountermeasuresPart();
  };
})(window);
