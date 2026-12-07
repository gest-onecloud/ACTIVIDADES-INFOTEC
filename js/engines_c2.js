(function (global) {
  'use strict';

  function registerC2Engines() {
    const registry = {};

    // =========================================================================
    // 1. BIT & ASCII / IPV4 OCTET CONVERTER (`bit_ascii`)
    // =========================================================================
    registry.bit_ascii = function runBitAsciiEngine(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const mode = spec.convMode || 'ascii_byte';

      if (mode === 'ipv4_octets') {
        const challenges = shuffle((spec.challenges || []).map((c, i) => ({ ...c, cid: `${spec.id}_oct_${i}` })), prevOrder.cases || null, (c) => c.cid);
        nextOrder.cases = challenges.map((c) => c.cid);
        persistOrder();

        let idx = 0;
        let correctCount = 0;
        const weights = [128, 64, 32, 16, 8, 4, 2, 1];
        updateHud(0, challenges.length, 'Conversión IPv4');
        emitStep(`Octeto 1/${challenges.length}`);

        function renderStep() {
          const ch = challenges[idx];
          if (ch.kind === 'mcq') {
            const norm = normalizeMcq(ch, ch.cid, prevOrder.options?.[ch.cid] || null);
            nextOrder.options[ch.cid] = norm.options.map((o) => o.id);
            persistOrder();
            let answered = false;
            const letters = ['A', 'B', 'C', 'D'];
            stageBody.innerHTML = `
              <div class="c2-kicker">Paso ${idx + 1} de ${challenges.length} · ${esc(ch.topic || 'Agrupación de 32 bits')}</div>
              <div class="scenario-prompt">${esc(ch.prompt)}</div>
              ${ch.bitString ? `<div class="case-evidence mono" style="font-size:1.05rem;letter-spacing:0.06em;">${esc(ch.bitString)}</div>` : ''}
              <div class="options-grid">
                ${norm.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
              </div>
              <div id="c2-oct-fb"></div>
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
                  correctCount++;
                  recordCorrect('Agrupación de octetos correcta.');
                } else {
                  recordWrong('Recuerda: 32 bits se agrupan en 4 octetos de 8 bits.');
                }
                updateHud(idx + 1, challenges.length, 'Conversión IPv4');
                document.getElementById('c2-oct-fb').innerHTML = `
                  <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(ch.explanation)}</div>
                  <div class="c2-next-row"><button type="button" id="c2-oct-next" class="btn btn-gold">${idx + 1 < challenges.length ? 'Siguiente reto →' : 'Finalizar conversor'}</button></div>
                `;
                document.getElementById('c2-oct-next').addEventListener('click', () => {
                  sfx.click();
                  idx++;
                  if (idx < challenges.length) {
                    emitStep(`Octeto ${idx + 1}/${challenges.length}`);
                    renderStep();
                  } else {
                    finishActivity((correctCount / challenges.length) * 100, `Completaste ${correctCount} de ${challenges.length} conversiones de 32 bits e IPv4.`);
                  }
                });
              });
            });
            return;
          }

          if (ch.kind === 'bit_toggle') {
            let bits = [0, 0, 0, 0, 0, 0, 0, 0];
            let submitted = false;
            function paintBits() {
              const dec = bits.reduce((acc, b, i) => acc + (b ? weights[i] : 0), 0);
              const bin = bits.join('');
              stageBody.innerHTML = `
                <div class="c2-kicker">Paso ${idx + 1} de ${challenges.length} · ${esc(ch.topic || 'Bits a Decimal')}</div>
                <div class="scenario-prompt">${esc(ch.prompt)}</div>
                <div class="bit-board">
                  <div class="bit-cells">
                    ${weights.map((w, i) => `
                      <button type="button" class="bit-cell ${bits[i] ? 'on' : ''}" data-bi="${i}" ${submitted ? 'disabled' : ''}>
                        <span class="bit-weight">${w}</span>
                        <span class="bit-val mono tabular-nums">${bits[i]}</span>
                      </button>
                    `).join('')}
                  </div>
                  <div class="bit-readout">
                    <div><span class="bit-lbl">Binario</span> <strong class="mono tabular-nums">${bin}</strong></div>
                    <div><span class="bit-lbl">Decimal actual</span> <strong class="mono tabular-nums">${dec}</strong></div>
                  </div>
                </div>
                <div id="c2-oct-fb"></div>
                <div class="c2-next-row">
                  <button type="button" id="c2-bit-verify" class="btn btn-primary" ${submitted ? 'disabled' : ''}>Verificar octeto</button>
                </div>
              `;
              stageBody.querySelectorAll('.bit-cell').forEach((btn) => {
                btn.addEventListener('click', () => {
                  if (submitted) return;
                  ensureStarted();
                  const bi = Number(btn.getAttribute('data-bi'));
                  bits[bi] = bits[bi] ? 0 : 1;
                  sfx.click();
                  paintBits();
                });
              });
              document.getElementById('c2-bit-verify').addEventListener('click', () => {
                if (submitted) return;
                ensureStarted();
                submitted = true;
                const val = bits.reduce((acc, b, i) => acc + (b ? weights[i] : 0), 0);
                const isOk = val === Number(ch.expectedDecimal);
                if (isOk) {
                  correctCount++;
                  recordCorrect(`¡Exacto! ${bits.join('')} equivale a ${ch.expectedDecimal}.`);
                } else {
                  recordWrong(`Sumaste ${val}; se esperaba ${ch.expectedDecimal} (${ch.expectedBinary}).`);
                }
                updateHud(idx + 1, challenges.length, 'Conversión IPv4');
                document.getElementById('c2-oct-fb').innerHTML = `
                  <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
                    <strong>${isOk ? '✓ Exacto:' : '✗ Revisa las potencias de 2:'}</strong> ${esc(ch.explanation)}
                  </div>
                  <div class="c2-next-row"><button type="button" id="c2-oct-next" class="btn btn-gold">${idx + 1 < challenges.length ? 'Siguiente reto →' : 'Finalizar conversor'}</button></div>
                `;
                document.getElementById('c2-oct-next').addEventListener('click', () => {
                  sfx.click();
                  idx++;
                  if (idx < challenges.length) {
                    emitStep(`Octeto ${idx + 1}/${challenges.length}`);
                    renderStep();
                  } else {
                    finishActivity((correctCount / challenges.length) * 100, `Completaste ${correctCount} de ${challenges.length} conversiones de octetos.`);
                  }
                });
              });
            }
            paintBits();
            return;
          }

          // Full 4-octet binary -> dotted decimal converter
          let submitted = false;
          const octets = ch.binaryOctets || ['11010001', '10100101', '11001000', '00000001'];
          const expectedDec = ch.expectedDecimals || octets.map((b) => parseInt(b, 2));
          stageBody.innerHTML = `
            <div class="c2-kicker">Paso ${idx + 1} de ${challenges.length} · ${esc(ch.topic || 'Conversor de 4 Octetos')}</div>
            <div class="scenario-prompt">${esc(ch.prompt)}</div>
            <div class="octet-grid">
              ${octets.map((bin, oi) => `
                <div class="octet-card">
                  <div class="octet-title">Octeto ${oi + 1}</div>
                  <div class="octet-bin mono tabular-nums">${esc(bin)}</div>
                  <div class="octet-weights mono">128·64·32·16·8·4·2·1</div>
                  <input type="number" min="0" max="255" class="form-input mono tabular-nums octet-input" id="oct-in-${oi}" placeholder="0–255" />
                </div>
              `).join('')}
            </div>
            <div id="c2-oct-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="c2-4oct-verify" class="btn btn-primary">Comprobar dirección IPv4</button>
            </div>
          `;
          document.getElementById('c2-4oct-verify').addEventListener('click', () => {
            if (submitted) return;
            ensureStarted();
            submitted = true;
            let okOcts = 0;
            octets.forEach((_, oi) => {
              const inp = document.getElementById(`oct-in-${oi}`);
              const v = Number(inp.value);
              inp.disabled = true;
              if (inp.value !== '' && v === expectedDec[oi]) {
                okOcts++;
                inp.style.borderColor = 'var(--success)';
              } else {
                inp.style.borderColor = 'var(--error)';
              }
            });
            const isFull = okOcts === 4;
            if (isFull) {
              correctCount++;
              recordCorrect(`¡Conversión exacta: ${expectedDec.join('.')}!`);
            } else {
              correctCount += okOcts / 4;
              recordWrong(`Acertaste ${okOcts}/4 octetos. La IP correcta es ${expectedDec.join('.')}.`);
            }
            updateHud(idx + 1, challenges.length, 'Conversión IPv4');
            document.getElementById('c2-oct-fb').innerHTML = `
              <div class="feedback-banner ${isFull ? 'ok' : 'bad'}">
                <strong>Resultado (${okOcts}/4 octetos):</strong> <span class="mono">${expectedDec.join('.')}</span> · ${esc(ch.explanation)}
              </div>
              <div class="c2-next-row"><button type="button" id="c2-oct-next" class="btn btn-gold">${idx + 1 < challenges.length ? 'Siguiente reto →' : 'Finalizar conversor'}</button></div>
            `;
            document.getElementById('c2-oct-next').addEventListener('click', () => {
              sfx.click();
              idx++;
              if (idx < challenges.length) {
                emitStep(`Octeto ${idx + 1}/${challenges.length}`);
                renderStep();
              } else {
                finishActivity((correctCount / challenges.length) * 100, `Completaste el laboratorio de conversión de 32 bits en ${challenges.length} pasos.`);
              }
            });
          });
        }

        renderStep();
        return;
      }

      if (mode === 'c3_positional_calc') {
        const weights = [128, 64, 32, 16, 8, 4, 2, 1];
        const randomPool = (spec.randomOctetPool || [42, 99, 137, 172, 198, 209, 224, 240, 254, 165, 200, 77]).map((val, i) => ({
          id: `rand_oct_${val}_${i}`,
          decimal: val,
        }));
        const pickedRandoms = shuffle(randomPool, prevOrder.order?.randPick || null, (o) => o.id).slice(0, spec.randomCount || 4);
        nextOrder.order.randPick = pickedRandoms.map((o) => o.id);
        persistOrder();

        const targetIp = spec.officialIp || '192.168.10.11';
        const targetOctets = targetIp.split('.').map((n) => Number(n));
        const totalSteps = 1 + pickedRandoms.length;
        let stepIdx = 0;
        let earnedPts = 0;

        updateHud(0, totalSteps, 'Tabla Posicional');
        emitStep(`Tabla 1/${totalSteps}`);

        function toBin8(num) {
          return Number(num).toString(2).padStart(8, '0');
        }

        function renderOfficialIpBoard() {
          const octBits = [
            [0, 0, 0, 0, 0, 0, 0, 0],
            [0, 0, 0, 0, 0, 0, 0, 0],
            [0, 0, 0, 0, 0, 0, 0, 0],
            [0, 0, 0, 0, 0, 0, 0, 0],
          ];
          let submitted = false;

          function paint() {
            const decs = octBits.map((arr) => arr.reduce((acc, b, i) => acc + (b ? weights[i] : 0), 0));
            const bins = octBits.map((arr) => arr.join(''));
            stageBody.innerHTML = `
              <div class="c2-kicker">Paso 1 de ${totalSteps} · Ejemplo Oficial 32 Bits (${esc(targetIp)})</div>
              <div class="scenario-prompt">
                Enciende los interruptores de la tabla posicional (<span class="mono">128 · 64 · 32 · 16 · 8 · 4 · 2 · 1</span>) en los 4 octetos para formar exactamente la dirección IPv4 <strong>${esc(targetIp)}</strong>:
              </div>
              <div class="bit-readout" style="margin-bottom:12px;">
                <div><span class="bit-lbl">IPv4 Decimal Actual</span> <strong class="mono tabular-nums">${decs.join('.')}</strong></div>
                <div><span class="bit-lbl">Binario 32 Bits</span> <strong class="mono tabular-nums" style="font-size:0.95rem;">${bins.join('.')}</strong></div>
              </div>
              <div class="pos4-wrap">
                ${octBits.map((arr, oi) => `
                  <div class="pos4-row">
                    <div class="pos4-row-head">
                      <strong>Octeto ${oi + 1} · Meta: <span class="mono">${targetOctets[oi]}</span></strong>
                      <span class="mono tabular-nums">Actual: <strong>${decs[oi]}</strong> (${bins[oi]})</span>
                    </div>
                    <div class="pos4-bits">
                      ${weights.map((w, bi) => `
                        <button type="button" class="pos4-bit-btn ${arr[bi] ? 'on' : ''}" data-oi="${oi}" data-bi="${bi}" ${submitted ? 'disabled' : ''}>
                          <span class="pos4-bit-w">${w}</span>
                          <span class="pos4-bit-v mono tabular-nums">${arr[bi]}</span>
                        </button>
                      `).join('')}
                    </div>
                  </div>
                `).join('')}
              </div>
              <div id="pos4-fb"></div>
              <div class="c2-next-row">
                <button type="button" id="pos4-reset" class="btn btn-outline" ${submitted ? 'disabled' : ''}>Apagar todo (0.0.0.0)</button>
                <button type="button" id="pos4-check" class="btn btn-primary" ${submitted ? 'disabled' : ''}>Verificar 192.168.10.11</button>
              </div>
            `;

            stageBody.querySelectorAll('.pos4-bit-btn').forEach((btn) => {
              btn.addEventListener('click', () => {
                if (submitted) return;
                ensureStarted();
                const oi = Number(btn.getAttribute('data-oi'));
                const bi = Number(btn.getAttribute('data-bi'));
                octBits[oi][bi] = octBits[oi][bi] ? 0 : 1;
                sfx.click();
                paint();
              });
            });

            document.getElementById('pos4-reset').addEventListener('click', () => {
              if (submitted) return;
              ensureStarted();
              for (let o = 0; o < 4; o++) octBits[o].fill(0);
              sfx.click();
              paint();
            });

            document.getElementById('pos4-check').addEventListener('click', () => {
              if (submitted) return;
              ensureStarted();
              submitted = true;
              const curDecs = octBits.map((arr) => arr.reduce((acc, b, i) => acc + (b ? weights[i] : 0), 0));
              let okOcts = 0;
              curDecs.forEach((v, i) => { if (v === targetOctets[i]) okOcts++; });
              earnedPts += (okOcts / 4) * (100 / totalSteps);
              const allOk = okOcts === 4;
              if (allOk) recordCorrect(`¡Exacto! ${targetIp} = ${targetOctets.map(toBin8).join('.')}`);
              else recordWrong(`Acertaste ${okOcts}/4 octetos (${curDecs.join('.')}). Se esperaba ${targetIp}.`);
              updateHud(1, totalSteps, 'Tabla Posicional');
              document.getElementById('pos4-fb').innerHTML = `
                <div class="feedback-banner ${allOk ? 'ok' : 'bad'}">
                  <strong>${allOk ? '✓ IPv4 exacta:' : `Acertaste ${okOcts}/4 octetos:`}</strong>
                  <span class="mono">${targetIp}</span> = <span class="mono">${targetOctets.map(toBin8).join('.')}</span>.
                </div>
                <div class="c2-next-row"><button type="button" id="pos4-next" class="btn btn-gold">Ir a los ${pickedRandoms.length} octetos aleatorios →</button></div>
              `;
              document.getElementById('pos4-next').addEventListener('click', () => {
                sfx.click();
                stepIdx = 1;
                emitStep(`Octeto ${stepIdx + 1}/${totalSteps}`);
                renderRandomOctet();
              });
            });
          }
          paint();
        }

        function renderRandomOctet() {
          const item = pickedRandoms[stepIdx - 1];
          const bits = [0, 0, 0, 0, 0, 0, 0, 0];
          let submitted = false;

          function paint() {
            const dec = bits.reduce((acc, b, i) => acc + (b ? weights[i] : 0), 0);
            stageBody.innerHTML = `
              <div class="c2-kicker">Paso ${stepIdx + 1} de ${totalSteps} · Octeto Aleatorio (${stepIdx} de ${pickedRandoms.length})</div>
              <div class="scenario-prompt">
                Activa los bits exactos de la tabla posicional (<span class="mono">128 · 64 · 32 · 16 · 8 · 4 · 2 · 1</span>) para construir el valor decimal <strong>${item.decimal}</strong>:
              </div>
              <div class="bit-board">
                <div class="bit-cells">
                  ${weights.map((w, i) => `
                    <button type="button" class="bit-cell ${bits[i] ? 'on' : ''}" data-bi="${i}" ${submitted ? 'disabled' : ''}>
                      <span class="bit-weight">${w}</span>
                      <span class="bit-val mono tabular-nums">${bits[i]}</span>
                      <span class="bit-state">${bits[i] ? 'ON (1)' : 'OFF (0)'}</span>
                    </button>
                  `).join('')}
                </div>
                <div class="bit-readout">
                  <div><span class="bit-lbl">Binario actual</span> <strong class="mono tabular-nums">${bits.join('')}</strong></div>
                  <div><span class="bit-lbl">Suma decimal</span> <strong class="mono tabular-nums">${dec}</strong></div>
                </div>
              </div>
              <div id="posr-fb"></div>
              <div class="c2-next-row">
                <button type="button" id="posr-reset" class="btn btn-outline" ${submitted ? 'disabled' : ''}>Limpiar</button>
                <button type="button" id="posr-check" class="btn btn-primary" ${submitted ? 'disabled' : ''}>Comprobar octeto</button>
              </div>
            `;
            stageBody.querySelectorAll('.bit-cell').forEach((b) => {
              b.addEventListener('click', () => {
                if (submitted) return;
                ensureStarted();
                const bi = Number(b.getAttribute('data-bi'));
                bits[bi] = bits[bi] ? 0 : 1;
                sfx.click();
                paint();
              });
            });
            document.getElementById('posr-reset').addEventListener('click', () => {
              if (submitted) return;
              ensureStarted();
              bits.fill(0);
              sfx.click();
              paint();
            });
            document.getElementById('posr-check').addEventListener('click', () => {
              if (submitted) return;
              ensureStarted();
              submitted = true;
              const val = bits.reduce((acc, b, i) => acc + (b ? weights[i] : 0), 0);
              const isOk = val === item.decimal;
              if (isOk) {
                earnedPts += 100 / totalSteps;
                recordCorrect(`¡Exacto! ${item.decimal} = ${toBin8(item.decimal)}.`);
              } else {
                recordWrong(`Sumaste ${val}; el valor pedido ${item.decimal} es ${toBin8(item.decimal)}.`);
              }
              updateHud(stepIdx + 1, totalSteps, 'Tabla Posicional');
              document.getElementById('posr-fb').innerHTML = `
                <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
                  <strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${item.decimal} en binario de 8 bits es <span class="mono">${toBin8(item.decimal)}</span>.
                </div>
                <div class="c2-next-row"><button type="button" id="posr-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente octeto →' : 'Finalizar calculadora'}</button></div>
              `;
              document.getElementById('posr-next').addEventListener('click', () => {
                sfx.click();
                stepIdx++;
                if (stepIdx < totalSteps) {
                  emitStep(`Octeto ${stepIdx + 1}/${totalSteps}`);
                  renderRandomOctet();
                } else {
                  finishActivity(earnedPts, `Completaste el ejemplo oficial ${targetIp} y los ${pickedRandoms.length} octetos posicionales aleatorios.`);
                }
              });
            });
          }
          paint();
        }

        renderOfficialIpBoard();
        return;
      }

      if (mode === 'c3_bin_to_dec_rush') {
        const weights = [128, 64, 32, 16, 8, 4, 2, 1];
        const rawPool = (spec.challenges || []).map((c, i) => ({ ...c, cid: `${spec.id}_br_${i}` }));
        const challenges = shuffle(rawPool, prevOrder.cases || null, (c) => c.cid).slice(0, spec.pickCount || 6);
        nextOrder.cases = challenges.map((c) => c.cid);
        persistOrder();

        let idx = 0;
        let scoreAcc = 0;
        updateHud(0, challenges.length, 'Reto Binario');
        emitStep(`Reto 1/${challenges.length}`);

        function renderRush() {
          const ch = challenges[idx];
          let submitted = false;
          if (ch.kind === 'dotted4') {
            const octs = ch.binaryOctets;
            const exp = octs.map((b) => parseInt(b, 2));
            stageBody.innerHTML = `
              <div class="c2-kicker">Reto ${idx + 1} de ${challenges.length} · ${esc(ch.topic || 'Binario → IPv4 Punteada')}</div>
              <div class="scenario-prompt">${esc(ch.prompt)}</div>
              <div class="octet-grid">
                ${octs.map((bin, oi) => `
                  <div class="octet-card">
                    <div class="octet-title">Octeto ${oi + 1}</div>
                    <div class="octet-bin mono tabular-nums">${esc(bin)}</div>
                    <div class="octet-weights mono">128·64·32·16·8·4·2·1</div>
                    <input type="number" min="0" max="255" class="form-input mono tabular-nums octet-input" id="br-oct-${oi}" placeholder="0–255" />
                  </div>
                `).join('')}
              </div>
              <div id="br-fb"></div>
              <div class="c2-next-row"><button type="button" id="br-verify" class="btn btn-primary">Comprobar decimal punteado</button></div>
            `;
            document.getElementById('br-verify').addEventListener('click', () => {
              if (submitted) return;
              ensureStarted();
              submitted = true;
              let hits = 0;
              octs.forEach((_, oi) => {
                const inp = document.getElementById(`br-oct-${oi}`);
                const v = Number(inp.value);
                inp.disabled = true;
                if (inp.value !== '' && v === exp[oi]) { hits++; inp.style.borderColor = 'var(--success)'; }
                else inp.style.borderColor = 'var(--error)';
              });
              scoreAcc += (hits / 4) * (100 / challenges.length);
              if (hits === 4) recordCorrect(`¡Conversión exacta: ${exp.join('.')}!`);
              else recordWrong(`Acertaste ${hits}/4 octetos (${exp.join('.')}).`);
              updateHud(idx + 1, challenges.length, 'Reto Binario');
              document.getElementById('br-fb').innerHTML = `
                <div class="feedback-banner ${hits === 4 ? 'ok' : 'bad'}">
                  <strong>Resultado (${hits}/4):</strong> <span class="mono">${exp.join('.')}</span> · ${esc(ch.explanation)}
                </div>
                <div class="c2-next-row"><button type="button" id="br-next" class="btn btn-gold">${idx + 1 < challenges.length ? 'Siguiente reto →' : 'Finalizar reto'}</button></div>
              `;
              document.getElementById('br-next').addEventListener('click', () => {
                sfx.click();
                idx++;
                if (idx < challenges.length) { emitStep(`Reto ${idx + 1}/${challenges.length}`); renderRush(); }
                else finishActivity(scoreAcc, `Convertiste ${challenges.length} retos de binario a decimal punteado.`);
              });
            });
            return;
          }

          const bits = String(ch.binary).split('');
          const expectedDec = parseInt(ch.binary, 2);
          stageBody.innerHTML = `
            <div class="c2-kicker">Reto ${idx + 1} de ${challenges.length} · ${esc(ch.topic || 'Octeto de 8 bits → Decimal')}</div>
            <div class="scenario-prompt">${esc(ch.prompt || 'Convierte este octeto binario de 8 bits a su valor decimal (0–255):')}</div>
            <div class="pos-rush-grid">
              ${bits.map((b, i) => `
                <div class="pos-rush-col">
                  <span class="w mono">${weights[i]}</span>
                  <span class="b mono tabular-nums">${esc(b)}</span>
                </div>
              `).join('')}
            </div>
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px;">
              <label for="br-dec-in" style="font-weight:800;font-size:0.9rem;">Valor decimal:</label>
              <input type="number" min="0" max="255" id="br-dec-in" class="form-input mono tabular-nums" style="max-width:160px;font-weight:800;" placeholder="0–255" />
              <button type="button" id="br-verify" class="btn btn-primary">Verificar</button>
            </div>
            <div id="br-fb"></div>
          `;
          const inp = document.getElementById('br-dec-in');
          const verBtn = document.getElementById('br-verify');
          function checkSingle() {
            if (submitted) return;
            if (inp.value.trim() === '') return;
            ensureStarted();
            submitted = true;
            const userVal = Number(inp.value.trim());
            inp.disabled = true;
            verBtn.disabled = true;
            const isOk = userVal === expectedDec;
            if (isOk) {
              scoreAcc += 100 / challenges.length;
              recordCorrect(`¡Exacto! ${ch.binary} = ${expectedDec}.`);
            } else {
              recordWrong(`Ingresaste ${userVal}; ${ch.binary} equivale a ${expectedDec}.`);
            }
            updateHud(idx + 1, challenges.length, 'Reto Binario');
            document.getElementById('br-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
                <strong>${isOk ? '✓ Exacto:' : '✗ Incorrecto:'}</strong> <span class="mono">${esc(ch.binary)}</span> = <strong>${expectedDec}</strong> (${esc(ch.explanation)})
              </div>
              <div class="c2-next-row"><button type="button" id="br-next" class="btn btn-gold">${idx + 1 < challenges.length ? 'Siguiente octeto →' : 'Finalizar reto'}</button></div>
            `;
            document.getElementById('br-next').addEventListener('click', () => {
              sfx.click();
              idx++;
              if (idx < challenges.length) { emitStep(`Reto ${idx + 1}/${challenges.length}`); renderRush(); }
              else finishActivity(scoreAcc, `Convertiste ${challenges.length} octetos binarios en el reto rápido.`);
            });
          }
          verBtn.addEventListener('click', checkSingle);
          inp.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); checkSingle(); }
          });
        }
        renderRush();
        return;
      }

      // Default mode: 'ascii_byte' (8-bit LED toggle + ASCII decode + signal zones)
      const byteTasks = shuffle((spec.byteTasks || []).map((t, i) => ({ ...t, tid: `${spec.id}_bt_${i}` })), prevOrder.cases || null, (t) => t.tid);
      nextOrder.cases = byteTasks.map((t) => t.tid);
      const signalItems = shuffle((spec.signalItems || []).map((it, i) => ({ ...it, uid: `sig_${i}` })), prevOrder.zones?.sig || null, (it) => it.uid);
      nextOrder.zones.sig = signalItems.map((it) => it.uid);
      persistOrder();

      const weights = [128, 64, 32, 16, 8, 4, 2, 1];
      const totalSteps = byteTasks.length + (signalItems.length ? 1 : 0);
      let stepIdx = 0;
      let earnedPts = 0;

      updateHud(0, totalSteps, 'Laboratorio Bit/ASCII');
      emitStep(`Bit/ASCII 1/${totalSteps}`);

      function renderByteTask() {
        const task = byteTasks[stepIdx];
        let bits = [0, 0, 0, 0, 0, 0, 0, 0];
        let submitted = false;

        function paint() {
          const val = bits.reduce((acc, b, i) => acc + (b ? weights[i] : 0), 0);
          const asciiChar = val >= 32 && val <= 126 ? String.fromCharCode(val) : 'Control / Nulo';
          const bin = bits.join('');
          stageBody.innerHTML = `
            <div class="c2-kicker">Reto ${stepIdx + 1} de ${totalSteps} · ${esc(task.title)}</div>
            <div class="scenario-prompt">${esc(task.prompt)}</div>
            <div class="bit-board">
              <div class="bit-cells">
                ${weights.map((w, i) => `
                  <button type="button" class="bit-cell ${bits[i] ? 'on' : ''}" data-bi="${i}" ${submitted ? 'disabled' : ''}>
                    <span class="bit-weight">${w}</span>
                    <span class="bit-val mono tabular-nums">${bits[i]}</span>
                    <span class="bit-state">${bits[i] ? 'ON (1)' : 'OFF (0)'}</span>
                  </button>
                `).join('')}
              </div>
              <div class="bit-readout">
                <div><span class="bit-lbl">Byte (8 bits)</span> <strong class="mono tabular-nums">${bin}</strong></div>
                <div><span class="bit-lbl">Decimal</span> <strong class="mono tabular-nums">${val}</strong></div>
                <div><span class="bit-lbl">Carácter ASCII</span> <strong class="mono">${esc(asciiChar)}</strong></div>
              </div>
            </div>
            <div id="bit-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="btn-bit-reset" class="btn btn-outline" ${submitted ? 'disabled' : ''}>Apagar todo (0)</button>
              <button type="button" id="btn-bit-check" class="btn btn-primary" ${submitted ? 'disabled' : ''}>Comprobar byte</button>
            </div>
          `;

          stageBody.querySelectorAll('.bit-cell').forEach((b) => {
            b.addEventListener('click', () => {
              if (submitted) return;
              ensureStarted();
              const bi = Number(b.getAttribute('data-bi'));
              bits[bi] = bits[bi] ? 0 : 1;
              sfx.click();
              paint();
            });
          });
          document.getElementById('btn-bit-reset').addEventListener('click', () => {
            if (submitted) return;
            ensureStarted();
            bits = [0, 0, 0, 0, 0, 0, 0, 0];
            sfx.click();
            paint();
          });
          document.getElementById('btn-bit-check').addEventListener('click', () => {
            if (submitted) return;
            ensureStarted();
            submitted = true;
            const curVal = bits.reduce((acc, b, i) => acc + (b ? weights[i] : 0), 0);
            const ok = curVal === Number(task.expectedCode);
            if (ok) {
              earnedPts += 100 / totalSteps;
              recordCorrect(`¡Byte exacto! ${bits.join('')} = '${task.expectedChar}' (${task.expectedCode}).`);
            } else {
              recordWrong(`Formaste ${bits.join('')} (${curVal}); el valor oficial es ${task.expectedBinary} (${task.expectedChar}).`);
            }
            updateHud(stepIdx + 1, totalSteps, 'Laboratorio Bit/ASCII');
            document.getElementById('bit-fb').innerHTML = `
              <div class="feedback-banner ${ok ? 'ok' : 'bad'}">
                <strong>${ok ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(task.explanation)}
              </div>
              <div class="c2-next-row">
                <button type="button" id="btn-bit-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente reto →' : 'Finalizar'}</button>
              </div>
            `;
            document.getElementById('btn-bit-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < byteTasks.length) {
                emitStep(`Bit/ASCII ${stepIdx + 1}/${totalSteps}`);
                renderByteTask();
              } else if (signalItems.length) {
                emitStep(`Señales ${stepIdx + 1}/${totalSteps}`);
                renderSignals();
              } else {
                finishActivity(earnedPts, 'Completaste el Laboratorio del Bit y ASCII.');
              }
            });
          });
        }
        paint();
      }

      function renderSignals() {
        const zones = spec.signalZones || [];
        const placements = {};
        let selectedUid = null;
        let checked = false;

        function paintSig() {
          const unassigned = signalItems.filter((it) => !placements[it.uid]);
          stageBody.innerHTML = `
            <div class="c2-kicker">Reto ${totalSteps} de ${totalSteps} · Clasificación de Señales Físicas</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.92rem;">
              Clasifica cada tipo de transmisión según el medio físico por el que viajan los bits (toca o arrastra).
            </p>
            <div class="token-pool">
              ${unassigned.length ? unassigned.map((it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${it.uid}">${esc(it.label)}</button>`).join('') : '<span style="color:var(--muted);font-size:0.86rem;">Todas las señales clasificadas.</span>'}
            </div>
            <div class="zones-grid">
              ${zones.map((z) => {
                const placed = signalItems.filter((it) => placements[it.uid] === z.id);
                return `<div class="zone-box" data-zone="${esc(z.id)}">
                  <div class="zone-title">${esc(z.label)}</div>
                  <div style="font-size:0.78rem;color:var(--muted);margin-bottom:8px;">${esc(z.hint || '')}</div>
                  <div style="display:flex;flex-wrap:wrap;gap:6px;">
                    ${placed.map((it) => `<button type="button" draggable="true" class="chip-item" data-uid="${it.uid}">${esc(it.label)} ✕</button>`).join('')}
                  </div>
                </div>`;
              }).join('')}
            </div>
            <div id="sig-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="btn-sig-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar señales</button>
            </div>
          `;
          stageBody.querySelectorAll('.chip-item').forEach((c) => {
            c.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', c.getAttribute('data-uid')));
            c.addEventListener('click', (e) => {
              if (checked) return;
              ensureStarted();
              e.stopPropagation();
              const uid = c.getAttribute('data-uid');
              if (placements[uid]) { delete placements[uid]; selectedUid = null; }
              else selectedUid = selectedUid === uid ? null : uid;
              sfx.click();
              paintSig();
            });
          });
          stageBody.querySelectorAll('.zone-box').forEach((box) => {
            box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('drag-over'); });
            box.addEventListener('dragleave', () => box.classList.remove('drag-over'));
            box.addEventListener('drop', (e) => {
              e.preventDefault();
              box.classList.remove('drag-over');
              if (checked) return;
              ensureStarted();
              const uid = e.dataTransfer.getData('text/plain');
              if (uid) { placements[uid] = box.getAttribute('data-zone'); selectedUid = null; sfx.click(); paintSig(); }
            });
            box.addEventListener('click', () => {
              if (checked || !selectedUid) return;
              ensureStarted();
              placements[selectedUid] = box.getAttribute('data-zone');
              selectedUid = null;
              sfx.click();
              paintSig();
            });
          });
          document.getElementById('btn-sig-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            const fixes = [];
            signalItems.forEach((it) => {
              if (placements[it.uid] === it.zone) ok++;
              else fixes.push(`${it.label} → ${zones.find((z) => z.id === it.zone)?.label}`);
            });
            earnedPts += (ok / signalItems.length) * (100 / totalSteps);
            if (fixes.length === 0) recordCorrect('¡Clasificaste señales eléctricas, ópticas e inalámbricas sin errores!');
            else recordWrong('Revisa las correcciones en los medios de transmisión.');
            updateHud(totalSteps, totalSteps, 'Laboratorio Bit/ASCII');
            document.getElementById('sig-fb').innerHTML = `
              <div class="feedback-banner ${fixes.length === 0 ? 'ok' : 'bad'}">
                <strong>Acertaste ${ok}/${signalItems.length} señales.</strong>
                ${fixes.length ? `<div style="margin-top:6px;">${esc(fixes.join(' · '))}</div>` : ''}
              </div>
              <div class="c2-next-row"><button type="button" id="btn-sig-done" class="btn btn-gold">Ver calificación final</button></div>
            `;
            document.getElementById('btn-sig-done').addEventListener('click', () => {
              sfx.click();
              finishActivity(earnedPts, 'Completaste conversiones Bit/ASCII y clasificación de señales de red.');
            });
          });
        }
        paintSig();
      }

      if (byteTasks.length) renderByteTask();
      else renderSignals();
    };

    // =========================================================================
    // 2. HOME ROUTER PORTS INSPECTOR (`router_ports`)
    // =========================================================================
    registry.router_ports = function runRouterPortsEngine(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const tasks = shuffle((spec.tasks || []).map((t, i) => {
        const qid = `${spec.id}_rp_${i}`;
        if (t.options) {
          const norm = normalizeMcq(t, qid, prevOrder.options?.[qid] || null);
          nextOrder.options[qid] = norm.options.map((o) => o.id);
          return Object.assign({}, norm, { tid: qid });
        }
        return Object.assign({}, t, { tid: qid });
      }), prevOrder.cases || null, (t) => t.tid);
      nextOrder.cases = tasks.map((t) => t.tid);
      persistOrder();

      let idx = 0;
      let okCount = 0;
      updateHud(0, tasks.length, 'Inspección');
      emitStep(`Puerto 1/${tasks.length}`);

      function render() {
        const t = tasks[idx];
        let done = false;
        let selectedPort = null;

        const panelHtml = `
          <div class="router-chassis" aria-label="Panel trasero interactivo del enrutador doméstico">
            <div class="router-chassis-head">
              <span>PANEL TRASERO · ENRUTADOR SOHO</span>
              <span class="mono">Lado ISP / WAN ↔ Lado Red Interna LAN</span>
            </div>
            <div class="router-ports-row">
              <button type="button" class="r-port r-port-pwr" data-port="power" ${t.mode !== 'port' ? 'disabled' : ''}>
                <span class="r-port-led"></span>
                <strong>DC 12V</strong>
                <small>Energía</small>
              </button>
              <button type="button" class="r-port r-port-wan" data-port="wan" ${t.mode !== 'port' ? 'disabled' : ''}>
                <span class="r-port-icon">🌐</span>
                <strong>INTERNET (WAN)</strong>
                <small>Puerto Azul RJ-45</small>
              </button>
              <button type="button" class="r-port r-port-lan" data-port="lan1" ${t.mode !== 'port' ? 'disabled' : ''}>
                <span class="r-port-icon">🔌</span>
                <strong>LAN 1</strong>
                <small>Amarillo Switch</small>
              </button>
              <button type="button" class="r-port r-port-lan" data-port="lan2" ${t.mode !== 'port' ? 'disabled' : ''}>
                <span class="r-port-icon">🔌</span>
                <strong>LAN 2</strong>
                <small>Amarillo Switch</small>
              </button>
              <button type="button" class="r-port r-port-lan" data-port="lan3" ${t.mode !== 'port' ? 'disabled' : ''}>
                <span class="r-port-icon">🔌</span>
                <strong>LAN 3</strong>
                <small>Amarillo Switch</small>
              </button>
              <button type="button" class="r-port r-port-lan" data-port="lan4" ${t.mode !== 'port' ? 'disabled' : ''}>
                <span class="r-port-icon">🔌</span>
                <strong>LAN 4</strong>
                <small>Amarillo Switch</small>
              </button>
            </div>
            <div class="router-modems-row">
              <div class="modem-badge">📺 Módem Coaxial (BNC / Tipo F)</div>
              <div class="modem-badge">☎️ Módem DSL (Conector RJ-11)</div>
            </div>
          </div>
        `;

        if (t.mode === 'port') {
          stageBody.innerHTML = `
            <div class="c2-kicker">Inspección ${idx + 1} de ${tasks.length} · ${esc(t.topic)}</div>
            ${panelHtml}
            <div class="scenario-prompt">${esc(t.prompt)}</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.88rem;">Haz clic directamente sobre el puerto correcto en el diagrama del enrutador.</p>
            <div id="rp-fb"></div>
          `;
          stageBody.querySelectorAll('.r-port').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (done) return;
              ensureStarted();
              done = true;
              selectedPort = btn.getAttribute('data-port');
              const accept = Array.isArray(t.acceptPorts) ? t.acceptPorts : [t.expectedPort];
              const isOk = accept.includes(selectedPort);
              stageBody.querySelectorAll('.r-port').forEach((p) => {
                p.disabled = true;
                const pid = p.getAttribute('data-port');
                if (accept.includes(pid)) p.classList.add('port-ok');
                else if (pid === selectedPort && !isOk) p.classList.add('port-bad');
              });
              if (isOk) { okCount++; recordCorrect('¡Conexión física correcta en el panel del router!'); }
              else recordWrong('Verifica la función WAN/Internet vs puertos LAN.');
              updateHud(idx + 1, tasks.length, 'Inspección');
              document.getElementById('rp-fb').innerHTML = `
                <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(t.explanation)}</div>
                <div class="c2-next-row"><button type="button" id="rp-next" class="btn btn-gold">${idx + 1 < tasks.length ? 'Siguiente inspección →' : 'Finalizar'}</button></div>
              `;
              document.getElementById('rp-next').addEventListener('click', () => {
                sfx.click();
                idx++;
                if (idx < tasks.length) { emitStep(`Puerto ${idx + 1}/${tasks.length}`); render(); }
                else finishActivity((okCount / tasks.length) * 100, `Completaste ${okCount}/${tasks.length} inspecciones de puertos del enrutador.`);
              });
            });
          });
        } else {
          const letters = ['A', 'B', 'C', 'D'];
          stageBody.innerHTML = `
            <div class="c2-kicker">Inspección ${idx + 1} de ${tasks.length} · ${esc(t.topic)}</div>
            ${panelHtml}
            <div class="scenario-prompt">${esc(t.prompt)}</div>
            <div class="options-grid">
              ${t.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
            </div>
            <div id="rp-fb"></div>
          `;
          stageBody.querySelectorAll('.option-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (done) return;
              ensureStarted();
              done = true;
              const chosen = btn.getAttribute('data-oid');
              const { isOk } = gradeMcqOption(t, chosen);
              stageBody.querySelectorAll('.option-btn').forEach((b) => {
                const bid = b.getAttribute('data-oid');
                b.disabled = true;
                if (bid === t.correctOptionId) b.classList.add('correct');
                else if (bid === chosen && !isOk) b.classList.add('wrong');
              });
              if (isOk) { okCount++; recordCorrect('Análisis de topología física acertado.'); }
              else recordWrong('Recuerda que el puerto Internet/WAN pertenece a otra red.');
              updateHud(idx + 1, tasks.length, 'Inspección');
              document.getElementById('rp-fb').innerHTML = `
                <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(t.explanation)}</div>
                <div class="c2-next-row"><button type="button" id="rp-next" class="btn btn-gold">${idx + 1 < tasks.length ? 'Siguiente inspección →' : 'Finalizar'}</button></div>
              `;
              document.getElementById('rp-next').addEventListener('click', () => {
                sfx.click();
                idx++;
                if (idx < tasks.length) { emitStep(`Puerto ${idx + 1}/${tasks.length}`); render(); }
                else finishActivity((okCount / tasks.length) * 100, `Completaste ${okCount}/${tasks.length} inspecciones de puertos del enrutador.`);
              });
            });
          });
        }
      }
      render();
    };

    // =========================================================================
    // 3. VIRTUAL WLAN AUDITOR (`wlan_auditor`)
    // =========================================================================
    registry.wlan_auditor = function runWlanAuditorEngine(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const rawQuiz = (spec.quiz || []).map((q, i) => {
        const qid = `${spec.id}_wq_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      });
      const quiz = shuffle(rawQuiz, prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = quiz.map((q) => q.qid);
      persistOrder();

      const totalSteps = 1 + quiz.length;
      let phase = 'panel';
      let qIdx = 0;
      let scoreAcc = 0;

      updateHud(0, totalSteps, 'Auditoría WLAN');
      emitStep(`Panel 1/${totalSteps}`);

      function renderPanel() {
        let band = '2.4';
        let mode = 'ac_only';
        let ssid = 'TP-Link_Casa_2026';
        let broadcast = 'on';
        let security = 'wep';
        let checked = false;

        function paint() {
          const ssidLen = ssid.length;
          const hasBrand = /tp-link|linksys|cisco|netgear|asus|huawei|arris|default/i.test(ssid);
          const lenOk = ssidLen >= 4 && ssidLen <= 32;
          const modeOk = mode === 'mixed';
          const secOk = security === 'wpa2_wpa3';
          const bandOk = band === '2.4_5';
          const allGood = lenOk && !hasBrand && modeOk && secOk && bandOk;

          stageBody.innerHTML = `
            <div class="c2-kicker">Paso 1 de ${totalSteps} · Configurador Virtual de Router 802.11</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Ajusta el enrutador inalámbrico para cumplir con las normas 802.11 del Módulo 4: usa ambas bandas sin licencia, modo compatible para dispositivos antiguos y modernos, SSID propio (máx. 32 caracteres sin marca) y cifrado robusto.
            </p>
            <div class="wlan-console">
              <div class="wlan-row">
                <label class="wlan-lbl" for="wl-band">Bandas sin licencia activas</label>
                <select id="wl-band" class="form-input" ${checked ? 'disabled' : ''}>
                  <option value="2.4" ${band === '2.4' ? 'selected' : ''}>Solo 2.4 GHz</option>
                  <option value="5" ${band === '5' ? 'selected' : ''}>Solo 5 GHz</option>
                  <option value="2.4_5" ${band === '2.4_5' ? 'selected' : ''}>Doble Banda: 2.4 GHz + 5 GHz</option>
                  <option value="60" ${band === '60' ? 'selected' : ''}>Banda licenciada 900 MHz</option>
                </select>
              </div>
              <div class="wlan-row">
                <label class="wlan-lbl" for="wl-mode">Modo Inalámbrico (802.11)</label>
                <select id="wl-mode" class="form-input" ${checked ? 'disabled' : ''}>
                  <option value="ac_only" ${mode === 'ac_only' ? 'selected' : ''}>Solo 802.11ac (rechaza equipos b/g/n)</option>
                  <option value="b_only" ${mode === 'b_only' ? 'selected' : ''}>Solo 802.11b heredado (11 Mbps)</option>
                  <option value="mixed" ${mode === 'mixed' ? 'selected' : ''}>Modo Mixto / Heredado (802.11b/g/n/ac)</option>
                </select>
              </div>
              <div class="wlan-row">
                <label class="wlan-lbl" for="wl-ssid">SSID (sensible a mayúsculas/minúsculas · ≤ 32 car.)</label>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                  <input type="text" id="wl-ssid" class="form-input mono" value="${esc(ssid)}" maxlength="40" ${checked ? 'disabled' : ''} style="flex:1;min-width:210px;" />
                  <span class="score-pill tabular-nums ${lenOk && !hasBrand ? 'high' : 'low'}">${ssidLen}/32 car.</span>
                </div>
              </div>
              <div class="wlan-row">
                <label class="wlan-lbl" for="wl-bcast">Difusión de SSID (Broadcast)</label>
                <select id="wl-bcast" class="form-input" ${checked ? 'disabled' : ''}>
                  <option value="on" ${broadcast === 'on' ? 'selected' : ''}>Habilitada (visible)</option>
                  <option value="off" ${broadcast === 'off' ? 'selected' : ''}>Deshabilitada (oculta)</option>
                </select>
              </div>
              <div class="wlan-row">
                <label class="wlan-lbl" for="wl-sec">Cifrado de Red Inalámbrica</label>
                <select id="wl-sec" class="form-input" ${checked ? 'disabled' : ''}>
                  <option value="open" ${security === 'open' ? 'selected' : ''}>Abierta (Sin cifrado)</option>
                  <option value="wep" ${security === 'wep' ? 'selected' : ''}>WEP (Obsoleto)</option>
                  <option value="wpa2_wpa3" ${security === 'wpa2_wpa3' ? 'selected' : ''}>WPA2-AES / WPA3-Personal</option>
                </select>
              </div>
              <ul class="nist-checks" style="margin-top:10px;">
                <li>${bandOk ? '✅' : '▫️'} Bandas sin licencia correctas (2.4 GHz y 5 GHz)</li>
                <li>${modeOk ? '✅' : '▫️'} Compatibilidad mixta (802.11b/g/n/ac)</li>
                <li>${lenOk && !hasBrand ? '✅' : '❌'} SSID personalizado (4–32 caracteres, sin revelar marca/modelo)</li>
                <li>${secOk ? '✅' : '❌'} Cifrado real WPA2-AES / WPA3 (no confiar en ocultar SSID)</li>
              </ul>
            </div>
            <div id="wl-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="wl-apply" class="btn btn-primary" ${checked ? 'disabled' : ''}>Auditar configuración</button>
            </div>
          `;

          document.getElementById('wl-band').addEventListener('change', (e) => { ensureStarted(); band = e.target.value; sfx.click(); paint(); });
          document.getElementById('wl-mode').addEventListener('change', (e) => { ensureStarted(); mode = e.target.value; sfx.click(); paint(); });
          document.getElementById('wl-bcast').addEventListener('change', (e) => { ensureStarted(); broadcast = e.target.value; sfx.click(); paint(); });
          document.getElementById('wl-sec').addEventListener('change', (e) => { ensureStarted(); security = e.target.value; sfx.click(); paint(); });
          document.getElementById('wl-ssid').addEventListener('input', (e) => { ensureStarted(); ssid = e.target.value; });
          document.getElementById('wl-ssid').addEventListener('blur', () => { if (!checked) paint(); });

          document.getElementById('wl-apply').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const curSsid = document.getElementById('wl-ssid').value;
            ssid = curSsid;
            const curLenOk = ssid.trim().length >= 4 && ssid.length <= 32;
            const curNoBrand = !/tp-link|linksys|cisco|netgear|asus|huawei|arris|default/i.test(ssid);
            const curScore = [band === '2.4_5', mode === 'mixed', curLenOk && curNoBrand, security === 'wpa2_wpa3'].filter(Boolean).length;
            checked = true;
            scoreAcc += (curScore / 4) * (100 / totalSteps);
            if (curScore === 4) recordCorrect('¡Configuración WLAN aprobada!');
            else recordWrong(`Cumpliste ${curScore}/4 reglas WLAN.`);
            updateHud(1, totalSteps, 'Auditoría WLAN');
            document.getElementById('wl-fb').innerHTML = `
              <div class="feedback-banner ${curScore === 4 ? 'ok' : 'bad'}">
                <strong>Auditoría de panel (${curScore}/4 reglas):</strong>
                Las redes WLAN operan en 2.4 GHz y 5 GHz (sin licencia), usan modo mixto para soportar equipos 802.11b/g/n/ac, admiten SSID de hasta 32 caracteres sensibles a mayúsculas y siempre requieren cifrado WPA2/WPA3.
              </div>
              <div class="c2-next-row"><button type="button" id="wl-to-quiz" class="btn btn-gold">Continuar a verificación →</button></div>
            `;
            document.getElementById('wl-to-quiz').addEventListener('click', () => {
              sfx.click();
              phase = 'quiz';
              emitStep(`Auditoría 2/${totalSteps}`);
              renderQuiz();
            });
          });
        }
        paint();
      }

      function renderQuiz() {
        const q = quiz[qIdx];
        let answered = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Paso ${2 + qIdx} de ${totalSteps} · ${esc(q.topic || 'Auditoría 802.11')}</div>
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="wl-q-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (answered) return;
            ensureStarted();
            answered = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Concepto 802.11 verificado.'); }
            else recordWrong('Ocultar SSID nunca sustituye al cifrado.');
            updateHud(2 + qIdx, totalSteps, 'Auditoría WLAN');
            document.getElementById('wl-q-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="wl-q-next" class="btn btn-gold">${qIdx + 1 < quiz.length ? 'Siguiente pregunta →' : 'Finalizar auditoría'}</button></div>
            `;
            document.getElementById('wl-q-next').addEventListener('click', () => {
              sfx.click();
              qIdx++;
              if (qIdx < quiz.length) { emitStep(`Auditoría ${2 + qIdx}/${totalSteps}`); renderQuiz(); }
              else finishActivity(scoreAcc, 'Completaste la auditoría de estándares 802.11, bandas y SSID.');
            });
          });
        });
      }

      if (phase === 'panel') renderPanel();
    };

    // =========================================================================
    // 4. OSI 7-LAYER vs TCP/IP 4-LAYER STACKER (`osi_stacker`)
    // =========================================================================
    registry.osi_stacker = function runOsiStackerEngine(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const osiLayers = [
        { num: 7, id: 'l7', name: '7 · Aplicación', tcpip: 'Aplicación (7, 6, 5)' },
        { num: 6, id: 'l6', name: '6 · Presentación', tcpip: 'Aplicación (7, 6, 5)' },
        { num: 5, id: 'l5', name: '5 · Sesión', tcpip: 'Aplicación (7, 6, 5)' },
        { num: 4, id: 'l4', name: '4 · Transporte', tcpip: 'Transporte (4)' },
        { num: 3, id: 'l3', name: '3 · Red', tcpip: 'Internet (3)' },
        { num: 2, id: 'l2', name: '2 · Enlace de datos', tcpip: 'Acceso a la red (2, 1)' },
        { num: 1, id: 'l1', name: '1 · Física', tcpip: 'Acceso a la red (2, 1)' },
      ];
      const poolLayers = shuffle(osiLayers.map((l) => ({ id: l.id, name: l.name.replace(/^\d+\s*·\s*/, '') })), prevOrder.order?.osi || null, (l) => l.id);
      nextOrder.order.osi = poolLayers.map((l) => l.id);
      const modelMcqs = shuffle((spec.modelChecks || []).map((m, i) => {
        const qid = `${spec.id}_mc_${i}`;
        const norm = normalizeMcq(m, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (m) => m.qid);
      nextOrder.questions = modelMcqs.map((m) => m.qid);
      persistOrder();

      const totalSteps = 1 + modelMcqs.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Apilador OSI/TCP');
      emitStep(`Apilador 1/${totalSteps}`);

      function renderStacker() {
        const slots = {}; // 7..1 -> layerId
        let selectedId = null;
        let checked = false;

        function paint() {
          const placedIds = new Set(Object.values(slots));
          const remaining = poolLayers.filter((l) => !placedIds.has(l.id));
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 1 de ${totalSteps} · Constructor Apilador OSI (7 Capas) ↔ TCP/IP (4 Capas)</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Toca una capa del banco y luego colócala en su nivel exacto (Capa 7 arriba hasta Capa 1 abajo) para alinearla con el bloque equivalente de TCP/IP.
            </p>
            <div class="token-pool">
              ${remaining.length ? remaining.map((l) => `<button type="button" draggable="true" class="chip-item ${selectedId === l.id ? 'selected' : ''}" data-lid="${l.id}">${esc(l.name)}</button>`).join('') : '<span style="color:var(--muted);font-size:0.86rem;">7/7 capas colocadas. Presiona "Verificar pila OSI/TCP-IP".</span>'}
            </div>
            <div class="osi-stack-wrap">
              <div class="osi-col">
                <div class="osi-col-head">Modelo de Referencia OSI (7 Capas)</div>
                ${[7, 6, 5, 4, 3, 2, 1].map((n) => {
                  const placedId = slots[n];
                  const placedObj = poolLayers.find((x) => x.id === placedId);
                  let cls = '';
                  if (checked) cls = placedId === `l${n}` ? 'slot-ok' : 'slot-bad';
                  return `
                    <div class="osi-slot ${cls}" data-slot="${n}">
                      <span class="osi-num">Capa ${n}</span>
                      ${placedObj
                        ? `<button type="button" class="chip-item" data-remove-slot="${n}" ${checked ? 'disabled' : ''}>${esc(placedObj.name)} ✕</button>`
                        : `<span class="osi-placeholder">Colocar capa ${n}</span>`}
                    </div>`;
                }).join('')}
              </div>
              <div class="tcpip-col">
                <div class="osi-col-head">Modelo de Protocolo TCP/IP (4 Capas)</div>
                <div class="tcpip-block tcpip-app"><strong>Aplicación</strong><span>Abarca Capas OSI 7, 6 y 5 (HTTP, DNS, SMTP)</span></div>
                <div class="tcpip-block tcpip-trn"><strong>Transporte</strong><span>Abarca Capa OSI 4 (TCP y UDP)</span></div>
                <div class="tcpip-block tcpip-net"><strong>Internet</strong><span>Abarca Capa OSI 3 (IPv4, IPv6, ICMP)</span></div>
                <div class="tcpip-block tcpip-acc"><strong>Acceso a la red</strong><span>Abarca Capas OSI 2 y 1 (Ethernet, Wi-Fi, Bits)</span></div>
              </div>
            </div>
            <div id="osi-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="osi-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Limpiar pila</button>
              <button type="button" id="osi-check" class="btn btn-primary" ${remaining.length > 0 || checked ? 'disabled' : ''}>Verificar pila OSI/TCP-IP</button>
            </div>
          `;

          stageBody.querySelectorAll('.chip-item[data-lid]').forEach((btn) => {
            btn.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', btn.getAttribute('data-lid')));
            btn.addEventListener('click', (e) => {
              if (checked) return;
              ensureStarted();
              e.stopPropagation();
              const lid = btn.getAttribute('data-lid');
              selectedId = selectedId === lid ? null : lid;
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('[data-remove-slot]').forEach((btn) => {
            btn.addEventListener('click', (e) => {
              if (checked) return;
              ensureStarted();
              e.stopPropagation();
              delete slots[Number(btn.getAttribute('data-remove-slot'))];
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('.osi-slot').forEach((slotEl) => {
            slotEl.addEventListener('dragover', (e) => { e.preventDefault(); slotEl.classList.add('drag-over'); });
            slotEl.addEventListener('dragleave', () => slotEl.classList.remove('drag-over'));
            slotEl.addEventListener('drop', (e) => {
              e.preventDefault();
              slotEl.classList.remove('drag-over');
              if (checked) return;
              ensureStarted();
              const lid = e.dataTransfer.getData('text/plain');
              const num = Number(slotEl.getAttribute('data-slot'));
              if (lid) {
                Object.keys(slots).forEach((k) => { if (slots[k] === lid) delete slots[k]; });
                slots[num] = lid;
                selectedId = null;
                sfx.click();
                paint();
              }
            });
            slotEl.addEventListener('click', () => {
              if (checked || !selectedId) return;
              ensureStarted();
              const num = Number(slotEl.getAttribute('data-slot'));
              Object.keys(slots).forEach((k) => { if (slots[k] === selectedId) delete slots[k]; });
              slots[num] = selectedId;
              selectedId = null;
              sfx.click();
              paint();
            });
          });
          document.getElementById('osi-reset').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            Object.keys(slots).forEach((k) => delete slots[k]);
            selectedId = null;
            sfx.click();
            paint();
          });
          document.getElementById('osi-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            for (let n = 1; n <= 7; n++) {
              if (slots[n] === `l${n}`) ok++;
            }
            scoreAcc += (ok / 7) * (100 / totalSteps);
            if (ok === 7) recordCorrect('¡Alineaste las 7 capas OSI con TCP/IP sin errores!');
            else recordWrong(`Acertaste ${ok}/7 posiciones en la pila OSI.`);
            updateHud(1, totalSteps, 'Apilador OSI/TCP');
            paint();
            document.getElementById('osi-fb').innerHTML = `
              <div class="feedback-banner ${ok === 7 ? 'ok' : 'bad'}">
                <strong>Pila OSI (${ok}/7 exactas):</strong> 7 Aplicación · 6 Presentación · 5 Sesión (→ Aplicación TCP/IP) | 4 Transporte (→ Transporte) | 3 Red (→ Internet) | 2 Enlace · 1 Física (→ Acceso a la red).
              </div>
              <div class="c2-next-row"><button type="button" id="osi-next" class="btn btn-gold">Continuar a comparación de modelos →</button></div>
            `;
            document.getElementById('osi-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 1;
              emitStep(`Modelos 2/${totalSteps}`);
              renderModelMcq();
            });
          });
        }
        paint();
      }

      function renderModelMcq() {
        const q = modelMcqs[stepIdx - 1];
        let answered = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(q.topic)}</div>
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="osi-m-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (answered) return;
            ensureStarted();
            answered = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Diferencia entre Modelo de Protocolo y Referencia acertada.'); }
            else recordWrong('Revisa la diferencia entre TCP/IP (protocolo) y OSI (referencia).');
            updateHud(stepIdx + 1, totalSteps, 'Apilador OSI/TCP');
            document.getElementById('osi-m-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="osi-m-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente pregunta →' : 'Finalizar Apilador'}</button></div>
            `;
            document.getElementById('osi-m-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`Modelos ${stepIdx + 1}/${totalSteps}`); renderModelMcq(); }
              else finishActivity(scoreAcc, 'Dominaste el mapeo OSI (7 capas) vs TCP/IP (4 capas).');
            });
          });
        });
      }

      renderStacker();
    };

    // =========================================================================
    // 5. 4-PORT ETHERNET SWITCH MAC TABLE SIMULATOR (`switch_sim`)
    // =========================================================================
    registry.switch_sim = function runSwitchSimEngine(ctx) {
      const { spec, stageBody, esc, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const steps = spec.steps || [];
      const ports = [
        { p: 'P1', host: 'PC-A', mac: 'AA:11' },
        { p: 'P2', host: 'PC-B', mac: 'BB:22' },
        { p: 'P3', host: 'PC-C', mac: 'CC:33' },
        { p: 'P4', host: 'PC-D', mac: 'DD:44' },
      ];
      let idx = 0;
      let earnedPts = 0;
      const macTable = {}; // mac -> port

      updateHud(0, steps.length, 'Simulador Switch');
      emitStep(`Trama 1/${steps.length}`);

      function renderStep() {
        const st = steps[idx];
        let pickedLearn = '';
        let pickedAction = '';
        let submitted = false;

        function paint(glowPorts = []) {
          const tableRows = Object.entries(macTable);
          stageBody.innerHTML = `
            <div class="c2-kicker">Trama ${idx + 1} de ${steps.length} · ${esc(st.title)}</div>
            <div class="switch-lab-grid">
              <div class="switch-chassis">
                <div class="switch-title">SWITCH ETHERNET 4 PUERTOS (CAPA 2)</div>
                <div class="switch-ports">
                  ${ports.map((po) => {
                    const isSrc = po.p === st.inPort;
                    const isGlow = glowPorts.includes(po.p);
                    return `<div class="sw-port ${isSrc ? 'sw-in' : ''} ${isGlow ? 'sw-out' : ''}">
                      <div class="sw-port-num">${esc(po.p)}</div>
                      <div class="sw-port-host">${esc(po.host)}</div>
                      <div class="sw-port-mac mono">${esc(po.mac)}</div>
                    </div>`;
                  }).join('')}
                </div>
                <div class="switch-frame-bar">
                  <span><strong>Llega en ${esc(st.inPort)}:</strong></span>
                  <span class="mono">MAC Origen: <strong>${esc(st.srcMac)}</strong></span>
                  <span class="mono">MAC Destino: <strong>${esc(st.dstMac)}</strong></span>
                </div>
              </div>
              <div class="cam-table-box">
                <div class="cam-title">Tabla MAC (CAM) actual</div>
                ${tableRows.length
                  ? `<table class="cam-table"><thead><tr><th>Dirección MAC</th><th>Puerto</th></tr></thead><tbody>${tableRows.map(([m, p]) => `<tr><td class="mono">${esc(m)}</td><td class="mono"><strong>${esc(p)}</strong></td></tr>`).join('')}</tbody></table>`
                  : '<div style="font-size:0.84rem;color:var(--muted);padding:10px 0;">Tabla MAC vacía (recién encendido).</div>'}
              </div>
            </div>

            <div class="switch-controls">
              <div>
                <div class="switch-q-label">1. ¿Qué entrada aprende o actualiza el Switch en su Tabla MAC?</div>
                <div class="analyzer-chip-grid">
                  ${[
                    { k: `${st.srcMac}->${st.inPort}`, label: `Aprende ${st.srcMac} en ${st.inPort}` },
                    { k: `${st.dstMac}->${st.inPort}`, label: `Aprende ${st.dstMac} en ${st.inPort}` },
                    { k: 'none', label: 'No aprende nada' },
                  ].map((opt) => `<button type="button" class="analyzer-toggle ${pickedLearn === opt.k ? 'selected' : ''}" data-learn="${esc(opt.k)}" ${submitted ? 'disabled' : ''}>${esc(opt.label)}</button>`).join('')}
                </div>
              </div>
              <div>
                <div class="switch-q-label">2. ¿Cómo reenvía la trama hacia <strong>${esc(st.dstMac)}</strong>?</div>
                <div class="analyzer-chip-grid">
                  ${[
                    { k: 'flood', label: `Inundación (Flooding) por todos excepto ${st.inPort}` },
                    ...ports.filter((po) => po.p !== st.inPort).map((po) => ({ k: `fwd_${po.p}`, label: `Reenvío directo solo a ${po.p}` })),
                  ].map((opt) => `<button type="button" class="analyzer-toggle ${pickedAction === opt.k ? 'selected' : ''}" data-act="${esc(opt.k)}" ${submitted ? 'disabled' : ''}>${esc(opt.label)}</button>`).join('')}
                </div>
              </div>
            </div>

            <div id="sw-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="sw-exec" class="btn btn-primary" ${submitted || !pickedLearn || !pickedAction ? 'disabled' : ''}>Ejecutar conmutación</button>
            </div>
          `;

          stageBody.querySelectorAll('[data-learn]').forEach((b) => {
            b.addEventListener('click', () => {
              if (submitted) return;
              ensureStarted();
              pickedLearn = b.getAttribute('data-learn');
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('[data-act]').forEach((b) => {
            b.addEventListener('click', () => {
              if (submitted) return;
              ensureStarted();
              pickedAction = b.getAttribute('data-act');
              sfx.click();
              paint();
            });
          });
          document.getElementById('sw-exec').addEventListener('click', () => {
            if (submitted) return;
            ensureStarted();
            submitted = true;
            const expLearn = `${st.srcMac}->${st.inPort}`;
            const expAction = st.expectedAction; // 'flood' or 'fwd_P3'
            const okLearn = pickedLearn === expLearn;
            const okAct = pickedAction === expAction;
            const stepScore = ((okLearn ? 1 : 0) + (okAct ? 1 : 0)) / 2;
            earnedPts += stepScore * (100 / steps.length);

            // Apply real switch learning after step
            macTable[st.srcMac] = st.inPort;
            const outPorts = expAction === 'flood'
              ? ports.map((x) => x.p).filter((p) => p !== st.inPort)
              : [expAction.replace('fwd_', '')];

            if (okLearn && okAct) recordCorrect('¡Aprendizaje y conmutación exactos!');
            else recordWrong('Recuerda: siempre se aprende la MAC origen y solo se inunda si se desconoce la MAC destino o es broadcast.');

            updateHud(idx + 1, steps.length, 'Simulador Switch');
            paint(outPorts);
            document.getElementById('sw-fb').innerHTML = `
              <div class="feedback-banner ${okLearn && okAct ? 'ok' : 'bad'}">
                <strong>${okLearn && okAct ? '✓ Conmutación exacta:' : '✗ Revisa la operación del Switch:'}</strong> ${esc(st.explanation)}
              </div>
              <div class="c2-next-row"><button type="button" id="sw-next" class="btn btn-gold">${idx + 1 < steps.length ? 'Siguiente trama →' : 'Finalizar simulador'}</button></div>
            `;
            document.getElementById('sw-next').addEventListener('click', () => {
              sfx.click();
              idx++;
              if (idx < steps.length) { emitStep(`Trama ${idx + 1}/${steps.length}`); renderStep(); }
              else finishActivity(earnedPts, 'Completaste el Laboratorio de Tabla MAC del Switch sin colisiones.');
            });
          });
        }
        paint();
      }
      renderStep();
    };

    // =========================================================================
    // 6. CANVAS ARCADE: "SWITCH MAC RUSH" (`switch_arcade`)
    // =========================================================================
    registry.switch_arcade = function runSwitchArcadeEngine(ctx) {
      const { spec, stageBody, esc, updateHud, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const TOTAL_SEC = spec.timeLimitSec || 270; // 4:30
      const TARGET_SCORE = 1000;

      const MAC_TABLE = {
        'AA:11': { port: 1, label: 'P1' },
        'BB:22': { port: 2, label: 'P2' },
        'CC:33': { port: 3, label: 'P3' },
        'DD:44': { port: 4, label: 'P4' },
      };

      stageBody.innerHTML = `
        <div class="arcade-tip-banner" role="status" aria-live="polite">
          <span class="arcade-tip-badge">Switch MAC Rush</span>
          <span id="smr-tip">Presiona "¡Iniciar Switch MAC Rush!" (4:30). Dirige cada trama al puerto de su MAC, inunda si es desconocida/FF:FF y descarta errores FCS.</span>
        </div>
        <div class="game-stage-grid">
          <div style="display:flex;flex-direction:column;align-items:center;width:100%;">
            <div class="canvas-frame">
              <canvas id="smr-canvas" width="460" height="500" aria-label="Juego Switch MAC Rush"></canvas>
            </div>
            <div class="smr-action-bar" aria-label="Controles rápidos del Switch">
              <button type="button" class="smr-btn" data-cmd="1">[1] P1<br><small class="mono">AA:11</small></button>
              <button type="button" class="smr-btn" data-cmd="2">[2] P2<br><small class="mono">BB:22</small></button>
              <button type="button" class="smr-btn" data-cmd="3">[3] P3<br><small class="mono">CC:33</small></button>
              <button type="button" class="smr-btn" data-cmd="4">[4] P4<br><small class="mono">DD:44</small></button>
              <button type="button" class="smr-btn smr-btn-flood" data-cmd="flood">[F] Inundar<br><small>UNK / FF:FF</small></button>
              <button type="button" class="smr-btn smr-btn-drop" data-cmd="drop">[X] Descartar<br><small>FCS ERR</small></button>
            </div>
          </div>
          <aside class="card panel-card" style="width:100%;">
            <h2 class="panel-title">Consola Switch MAC Rush</h2>
            <div class="smr-stats-grid">
              <div><span>Puntos Arcade</span><strong id="smr-pts" class="tabular-nums">0</strong></div>
              <div><span>Tablero (0–100)</span><strong id="smr-board" class="tabular-nums">0/100</strong></div>
              <div><span>Vidas / Combo</span><strong id="smr-lives" class="tabular-nums">❤️ 8 · x1</strong></div>
              <div><span>Dúplex Completo</span><strong id="smr-duplex">Normal</strong></div>
            </div>
            <div class="cam-table-box" style="margin:12px 0;">
              <div class="cam-title">Tabla CAM del Switch</div>
              <table class="cam-table">
                <thead><tr><th>MAC Destino</th><th>Puerto</th></tr></thead>
                <tbody>
                  <tr><td class="mono">AA:11</td><td><strong>P1</strong></td></tr>
                  <tr><td class="mono">BB:22</td><td><strong>P2</strong></td></tr>
                  <tr><td class="mono">CC:33</td><td><strong>P3</strong></td></tr>
                  <tr><td class="mono">DD:44</td><td><strong>P4</strong></td></tr>
                  <tr><td class="mono">EE:55 / FF:FF</td><td><strong>Inundar (F)</strong></td></tr>
                </tbody>
              </table>
            </div>
            <div style="font-size:0.83rem;color:var(--muted);margin-bottom:12px;">
              <strong>Teclas:</strong> <kbd>1</kbd>–<kbd>4</kbd> Puertos · <kbd>F</kbd> Inundar · <kbd>X</kbd>/<kbd>Espacio</kbd> Descartar FCS ERR. El Power-Up <strong>⚡ Dúplex Completo</strong> bloquea colisiones durante 8 s y duplica puntos.
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" id="smr-start" class="btn btn-primary">¡Iniciar Switch MAC Rush!</button>
              <button type="button" id="smr-pause" class="btn btn-outline" disabled>Pausar</button>
              <button type="button" id="smr-end" class="btn btn-gold" disabled>Finalizar</button>
            </div>
          </aside>
        </div>
      `;

      const canvas = document.getElementById('smr-canvas');
      const gCtx = canvas.getContext('2d');
      const W = canvas.width;
      const H = canvas.height;
      const tipEl = document.getElementById('smr-tip');
      const ptsEl = document.getElementById('smr-pts');
      const boardEl = document.getElementById('smr-board');
      const livesEl = document.getElementById('smr-lives');
      const duplexEl = document.getElementById('smr-duplex');
      const btnStart = document.getElementById('smr-start');
      const btnPause = document.getElementById('smr-pause');
      const btnEnd = document.getElementById('smr-end');

      let running = false;
      let paused = false;
      let gameDone = false;
      let score = 0;
      let lives = 8;
      let combo = 1;
      let streak = 0;
      let duplexTimer = 0;
      let spawnTimer = 0;
      let lastTs = 0;
      let elapsedSec = 0;
      let rafId = null;
      const frames = [];

      function updateDisplay() {
        const boardPts = Math.min(100, Math.round((score / TARGET_SCORE) * 100));
        ptsEl.textContent = String(score);
        boardEl.textContent = `${boardPts}/100`;
        livesEl.textContent = `❤️ ${lives} · x${combo}`;
        duplexEl.textContent = duplexTimer > 0 ? `⚡ Activo (${duplexTimer.toFixed(1)}s)` : 'Normal';
        updateHud(boardPts, 100, 'Switch MAC Rush');
      }

      function spawnFrame() {
        const roll = Math.random();
        const lane = Math.floor(Math.random() * 4);
        const x = 68 + lane * 108;
        let item;
        if (roll < 0.09) {
          item = { kind: 'powerup', dst: 'DÚPLEX', expected: 'powerup', tip: '¡Power-Up Dúplex Completo! Toca cualquier botón [1-4/F] o déjalo entrar al switch.' };
        } else if (roll < 0.24) {
          item = { kind: 'fcs', dst: 'FCS ERR', expected: 'drop', tip: 'Trama corrupta (falló Secuencia de Verificación FCS): presiona [X] Descartar.' };
        } else if (roll < 0.36 && duplexTimer <= 0) {
          item = { kind: 'collision', dst: 'COLISIÓN', expected: 'drop', tip: '¡Ráfaga de colisión semidúplex! Descártala con [X] o activa Dúplex Completo.' };
        } else if (roll < 0.56) {
          const isBcast = Math.random() < 0.5;
          item = {
            kind: 'flood',
            dst: isBcast ? 'FF:FF' : 'EE:55',
            expected: 'flood',
            tip: isBcast ? 'Broadcast FF:FF: presiona [F] para inundar todos los puertos.' : 'MAC desconocida EE:55: no está en tabla CAM → presiona [F] Inundar.',
          };
        } else {
          const keys = Object.keys(MAC_TABLE);
          const dst = keys[Math.floor(Math.random() * keys.length)];
          item = {
            kind: 'unicast',
            dst,
            expected: String(MAC_TABLE[dst].port),
            tip: `Trama unicast para ${dst} → tabla CAM indica Puerto P${MAC_TABLE[dst].port}.`,
          };
        }
        const speed = 58 + Math.min(75, elapsedSec * 0.35);
        frames.push({ ...item, x, y: 42, speed });
      }

      function resolveFront(cmd) {
        if (!running || paused || gameDone || !frames.length) return;
        // Find lowest (closest to switch buffer) frame
        let targetIdx = 0;
        for (let i = 1; i < frames.length; i++) {
          if (frames[i].y > frames[targetIdx].y) targetIdx = i;
        }
        const fr = frames[targetIdx];
        if (fr.kind === 'powerup') {
          frames.splice(targetIdx, 1);
          duplexTimer = 8;
          score += 50;
          sfx.victory();
          tipEl.textContent = '⚡ ¡Dúplex Completo activado por 8 s! Sin colisiones y puntos x2.';
          updateDisplay();
          return;
        }
        frames.splice(targetIdx, 1);
        if (cmd === fr.expected) {
          streak++;
          combo = Math.min(4, 1 + Math.floor(streak / 3));
          const mult = duplexTimer > 0 ? combo * 2 : combo;
          score += 25 * mult;
          sfx.correct(streak);
          tipEl.textContent = `✓ ¡Exacto! ${fr.tip} (+${25 * mult} pts)`;
        } else {
          streak = 0;
          combo = 1;
          lives = Math.max(0, lives - 1);
          score = Math.max(0, score - 15);
          sfx.wrong();
          tipEl.textContent = `✗ Error de reenvío. ${fr.tip}`;
        }
        updateDisplay();
        if (lives <= 0) endGame('Se agotaron las vidas del búfer del switch.');
      }

      function endGame(reason) {
        if (gameDone) return;
        gameDone = true;
        running = false;
        if (rafId) cancelAnimationFrame(rafId);
        global.removeEventListener('keydown', onKey);
        const boardPts = Math.min(100, Math.round((score / TARGET_SCORE) * 100));
        finishActivity(boardPts, `${reason} Alcanzaste ${score} pts arcade (${boardPts}/100 pts de tablero).`);
      }

      function draw() {
        gCtx.clearRect(0, 0, W, H);
        // Dark network grid background
        gCtx.fillStyle = '#071F17';
        gCtx.fillRect(0, 0, W, H);
        gCtx.strokeStyle = 'rgba(201, 162, 39, 0.14)';
        gCtx.lineWidth = 1;
        for (let x = 14; x < W; x += 108) {
          gCtx.beginPath();
          gCtx.moveTo(x, 0);
          gCtx.lineTo(x, H - 64);
          gCtx.stroke();
        }
        // Switch Bar at bottom
        gCtx.fillStyle = duplexTimer > 0 ? '#14532D' : '#0B3D2E';
        gCtx.fillRect(10, H - 64, W - 20, 54);
        gCtx.strokeStyle = '#C9A227';
        gCtx.lineWidth = 2;
        gCtx.strokeRect(10, H - 64, W - 20, 54);
        gCtx.fillStyle = '#F6F2EA';
        gCtx.font = 'bold 13px monospace';
        gCtx.textAlign = 'center';
        ['P1 AA:11', 'P2 BB:22', 'P3 CC:33', 'P4 DD:44'].forEach((lbl, i) => {
          gCtx.fillText(lbl, 68 + i * 108, H - 33);
        });

        // Highlight front-most target frame
        let frontIdx = -1;
        let maxY = -1;
        frames.forEach((f, i) => { if (f.y > maxY) { maxY = f.y; frontIdx = i; } });

        frames.forEach((f, i) => {
          const isFront = i === frontIdx;
          gCtx.save();
          const bw = 92;
          const bh = 38;
          gCtx.fillStyle = f.kind === 'fcs' || f.kind === 'collision' ? '#7F1D1D' : f.kind === 'powerup' ? '#B45309' : f.kind === 'flood' ? '#1E3A8A' : '#0F5132';
          gCtx.strokeStyle = isFront ? '#FDE68A' : 'rgba(255,255,255,0.4)';
          gCtx.lineWidth = isFront ? 3 : 1.5;
          gCtx.beginPath();
          gCtx.roundRect(f.x - bw / 2, f.y - bh / 2, bw, bh, 8);
          gCtx.fill();
          gCtx.stroke();

          gCtx.fillStyle = '#FFFFFF';
          gCtx.font = 'bold 12px monospace';
          gCtx.textAlign = 'center';
          gCtx.fillText(f.dst, f.x, f.y + 4);
          if (isFront) {
            gCtx.fillStyle = '#FDE68A';
            gCtx.font = 'bold 10px sans-serif';
            gCtx.fillText('ACTIVA', f.x, f.y - 23);
          }
          gCtx.restore();
        });
      }

      function loop(ts) {
        if (!running || gameDone) return;
        if (!lastTs) lastTs = ts;
        const dt = Math.min(0.05, (ts - lastTs) / 1000);
        lastTs = ts;

        if (!paused) {
          elapsedSec += dt;
          if (duplexTimer > 0) duplexTimer = Math.max(0, duplexTimer - dt);
          spawnTimer += dt;
          const interval = Math.max(1.15, 2.35 - elapsedSec * 0.005);
          if (spawnTimer >= interval) {
            spawnTimer = 0;
            spawnFrame();
          }

          for (let i = frames.length - 1; i >= 0; i--) {
            const f = frames[i];
            f.y += f.speed * dt;
            if (f.y >= H - 82) {
              frames.splice(i, 1);
              if (f.kind === 'powerup') {
                duplexTimer = 8;
                score += 50;
                sfx.victory();
                tipEl.textContent = '⚡ ¡Dúplex Completo atrapado!';
              } else if (f.kind === 'collision' && duplexTimer > 0) {
                score += 30;
                sfx.correct(2);
                tipEl.textContent = '⚡ Dúplex Completo absorbió una colisión (+30 pts).';
              } else if (f.kind === 'fcs') {
                // Dropping at edge? No, failing to discard corrupt FCS hurts buffer
                lives = Math.max(0, lives - 1);
                streak = 0; combo = 1;
                sfx.wrong();
                tipEl.textContent = '✗ Una trama con error FCS entró al búfer del switch.';
              } else {
                lives = Math.max(0, lives - 1);
                streak = 0; combo = 1;
                sfx.wrong();
                tipEl.textContent = `✗ Se venció la trama ${f.dst} sin conmutar.`;
              }
              updateDisplay();
              if (lives <= 0) {
                endGame('El búfer del switch se desbordó.');
                return;
              }
            }
          }
          if (elapsedSec >= TOTAL_SEC) {
            endGame('¡Tiempo 4:30 completado!');
            return;
          }
          draw();
        }
        rafId = requestAnimationFrame(loop);
      }

      function onKey(e) {
        if (!running || paused || gameDone) return;
        const k = e.key.toLowerCase();
        if (['1', '2', '3', '4'].includes(k)) { e.preventDefault(); resolveFront(k); }
        else if (k === 'f' || k === '5') { e.preventDefault(); resolveFront('flood'); }
        else if (k === 'x' || k === 'd' || k === ' ') { e.preventDefault(); resolveFront('drop'); }
      }

      stageBody.querySelectorAll('.smr-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          ensureStarted();
          resolveFront(btn.getAttribute('data-cmd'));
        });
      });

      btnStart.addEventListener('click', () => {
        ensureStarted();
        if (running || gameDone) return;
        running = true;
        btnStart.disabled = true;
        btnPause.disabled = false;
        btnEnd.disabled = false;
        emitStep('Switch MAC Rush activo');
        global.addEventListener('keydown', onKey);
        spawnFrame();
        lastTs = 0;
        rafId = requestAnimationFrame(loop);
      });

      btnPause.addEventListener('click', () => {
        if (!running || gameDone) return;
        paused = !paused;
        btnPause.textContent = paused ? 'Reanudar' : 'Pausar';
        sfx.click();
      });

      btnEnd.addEventListener('click', () => {
        if (gameDone) return;
        ensureStarted();
        endGame('Misión finalizada por el estudiante.');
      });

      draw();
      updateDisplay();
    };

    // =========================================================================
    // 7. NETWORK vs HOST OCTET INSPECTOR (`redhost_inspector`)
    // =========================================================================
    registry.redhost_inspector = function runRedHostInspector(ctx) {
      const { spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const cases = shuffle((spec.cases || []).map((c, i) => ({ ...c, cid: `${spec.id}_rh_${i}` })), prevOrder.cases || null, (c) => c.cid);
      nextOrder.cases = cases.map((c) => c.cid);
      persistOrder();

      let idx = 0;
      let scoreAcc = 0;
      updateHud(0, cases.length, 'Porción Red/Host');
      emitStep(`IP ${idx + 1}/${cases.length}`);

      function renderCase() {
        const ch = cases[idx];
        const octs = ch.ip.split('.');
        const maskOcts = ch.mask.split('.');
        const roles = ['net', 'net', 'net', 'host']; // initial editable tags
        let sameNetPick = null;
        let submitted = false;

        function paint() {
          stageBody.innerHTML = `
            <div class="c2-kicker">Inspección ${idx + 1} de ${cases.length} · ${esc(ch.title)}</div>
            <div class="scenario-prompt">${esc(ch.prompt)}</div>
            <div class="rh-panel">
              <div class="rh-row-lbl">Haz clic en cada octeto de <strong>${esc(ch.ip)}</strong> (Máscara <span class="mono">${esc(ch.mask)}</span>) para alternar entre Red vs Host:</div>
              <div class="rh-octets">
                ${octs.map((o, i) => `
                  <button type="button" class="rh-oct-btn ${roles[i] === 'net' ? 'is-net' : 'is-host'}" data-oi="${i}" ${submitted ? 'disabled' : ''}>
                    <span class="rh-oct-num mono tabular-nums">${esc(o)}</span>
                    <span class="rh-oct-mask mono">${esc(maskOcts[i])}</span>
                    <span class="rh-oct-tag">${roles[i] === 'net' ? 'RED' : 'HOST'}</span>
                  </button>
                `).join('')}
              </div>
              ${ch.peerIp ? `
                <div class="rh-peer-box">
                  <div style="margin-bottom:8px;"><strong>Equipo destino en la misma red física:</strong> <span class="mono">${esc(ch.peerIp)}</span> (Máscara <span class="mono">${esc(ch.mask)}</span>)</div>
                  <div class="analyzer-chip-grid">
                    <button type="button" class="analyzer-toggle ${sameNetPick === 'same' ? 'selected' : ''}" data-samenet="same" ${submitted ? 'disabled' : ''}>Misma red lógica (comunicación directa)</button>
                    <button type="button" class="analyzer-toggle ${sameNetPick === 'diff' ? 'selected' : ''}" data-samenet="diff" ${submitted ? 'disabled' : ''}>Redes lógicas distintas (necesita router)</button>
                  </div>
                </div>
              ` : ''}
            </div>
            <div id="rh-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="rh-check" class="btn btn-primary" ${submitted || (ch.peerIp && !sameNetPick) ? 'disabled' : ''}>Verificar porciones</button>
            </div>
          `;
          stageBody.querySelectorAll('.rh-oct-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (submitted) return;
              ensureStarted();
              const oi = Number(btn.getAttribute('data-oi'));
              roles[oi] = roles[oi] === 'net' ? 'host' : 'net';
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('[data-samenet]').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (submitted) return;
              ensureStarted();
              sameNetPick = btn.getAttribute('data-samenet');
              sfx.click();
              paint();
            });
          });
          document.getElementById('rh-check').addEventListener('click', () => {
            if (submitted) return;
            ensureStarted();
            submitted = true;
            let octOk = 0;
            for (let i = 0; i < 4; i++) {
              if (roles[i] === ch.expectedRoles[i]) octOk++;
            }
            const peerOk = !ch.peerIp || sameNetPick === ch.expectedSameNet;
            const ptsRatio = ch.peerIp ? (octOk / 4) * 0.6 + (peerOk ? 0.4 : 0) : octOk / 4;
            scoreAcc += ptsRatio * (100 / cases.length);
            const allOk = octOk === 4 && peerOk;
            if (allOk) recordCorrect('¡Porciones de Red y Host identificadas con precisión!');
            else recordWrong('Recuerda: donde la máscara es 255 es porción de Red; donde es 0 es porción de Host.');
            updateHud(idx + 1, cases.length, 'Porción Red/Host');
            document.getElementById('rh-fb').innerHTML = `
              <div class="feedback-banner ${allOk ? 'ok' : 'bad'}">
                <strong>${allOk ? '✓ Exacto:' : `Acertaste ${octOk}/4 octetos.`}</strong> ${esc(ch.explanation)}
              </div>
              <div class="c2-next-row"><button type="button" id="rh-next" class="btn btn-gold">${idx + 1 < cases.length ? 'Siguiente dirección →' : 'Finalizar Inspector'}</button></div>
            `;
            document.getElementById('rh-next').addEventListener('click', () => {
              sfx.click();
              idx++;
              if (idx < cases.length) { emitStep(`IP ${idx + 1}/${cases.length}`); renderCase(); }
              else finishActivity(scoreAcc, `Analizaste ${cases.length} casos de porción de Red vs Host y redes lógicas.`);
            });
          });
        }
        paint();
      }
      renderCase();
    };

    // =========================================================================
    // 8. INTERACTIVE IPV6 COMPRESSOR (`ipv6_compresor`)
    // =========================================================================
    registry.ipv6_compresor = function runIpv6Compresor(ctx) {
      const { spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const items = shuffle((spec.addresses || []).map((a, i) => ({ ...a, aid: `${spec.id}_v6_${i}` })), prevOrder.cases || null, (a) => a.aid);
      nextOrder.cases = items.map((a) => a.aid);
      persistOrder();

      let idx = 0;
      let earned = 0;
      updateHud(0, items.length, 'Compresor IPv6');
      emitStep(`IPv6 1/${items.length}`);

      function normAddr(s) {
        return String(s || '').trim().toLowerCase().replace(/\s+/g, '');
      }

      function renderItem() {
        const it = items[idx];
        let submitted = false;
        const hextets = it.preferred.split(':');
        stageBody.innerHTML = `
          <div class="c2-kicker">Dirección ${idx + 1} de ${items.length} · Formato Preferido → Comprimido</div>
          <div class="scenario-prompt">Aplica las <strong>Reglas 1 y 2</strong> para comprimir esta dirección IPv6 de 128 bits:</div>
          <div class="v6-hextet-strip">
            ${hextets.map((h) => `<span class="v6-hex mono">${esc(h)}</span>`).join('<span class="v6-sep">:</span>')}
          </div>
          <div class="wlan-console">
            <div class="wlan-row">
              <label class="wlan-lbl" for="v6-r1">Paso 1 · Regla 1 (omitir SOLO ceros iniciales de cada hexteto)</label>
              <input type="text" id="v6-r1" class="form-input mono" placeholder="ej. 2001:db8:0:1111:0:0:0:200" autocomplete="off" spellcheck="false" />
            </div>
            <div class="wlan-row">
              <label class="wlan-lbl" for="v6-r2">Paso 2 · Regla 2 (comprimir con :: una sola vez la cadena más larga o la primera si empata)</label>
              <input type="text" id="v6-r2" class="form-input mono" placeholder="ej. 2001:db8:0:1111::200" autocomplete="off" spellcheck="false" />
            </div>
          </div>
          <div id="v6-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="v6-check" class="btn btn-primary">Comprobar compresión</button>
          </div>
        `;
        document.getElementById('v6-check').addEventListener('click', () => {
          if (submitted) return;
          ensureStarted();
          submitted = true;
          const r1El = document.getElementById('v6-r1');
          const r2El = document.getElementById('v6-r2');
          const u1 = normAddr(r1El.value);
          const u2 = normAddr(r2El.value);
          r1El.disabled = true;
          r2El.disabled = true;
          const ok1 = u1 === normAddr(it.rule1);
          const ok2 = u2 === normAddr(it.rule2);
          const ratio = ((ok1 ? 1 : 0) + (ok2 ? 1 : 0)) / 2;
          earned += ratio * (100 / items.length);
          if (ok1 && ok2) recordCorrect(`¡Compresión IPv6 exacta: ${it.rule2}!`);
          else recordWrong(`Regla 1: ${it.rule1} · Regla 2: ${it.rule2}`);
          updateHud(idx + 1, items.length, 'Compresor IPv6');
          document.getElementById('v6-fb').innerHTML = `
            <div class="feedback-banner ${ok1 && ok2 ? 'ok' : 'bad'}">
              <div><strong>Regla 1:</strong> ${ok1 ? '✓' : '✗'} <span class="mono">${esc(it.rule1)}</span></div>
              <div><strong>Regla 2 (Final):</strong> ${ok2 ? '✓' : '✗'} <span class="mono">${esc(it.rule2)}</span></div>
              <div style="margin-top:6px;">${esc(it.explanation)}</div>
            </div>
            <div class="c2-next-row"><button type="button" id="v6-next" class="btn btn-gold">${idx + 1 < items.length ? 'Siguiente IPv6 →' : 'Finalizar laboratorio'}</button></div>
          `;
          document.getElementById('v6-next').addEventListener('click', () => {
            sfx.click();
            idx++;
            if (idx < items.length) { emitStep(`IPv6 ${idx + 1}/${items.length}`); renderItem(); }
            else finishActivity(earned, `Completaste ${items.length} ejercicios de compresión oficial IPv6.`);
          });
        });
      }
      renderItem();
    };

    // =========================================================================
    // 9. IPV6 INVALID ADDRESS HUNTER (`ipv6_auditor`)
    // =========================================================================
    registry.ipv6_auditor = function runIpv6Auditor(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const rawCases = (spec.cases || []).map((c, i) => {
        const qid = `${spec.id}_va_${i}`;
        const norm = normalizeMcq(c, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      });
      const cases = shuffle(rawCases, prevOrder.cases || null, (c) => c.qid);
      nextOrder.cases = cases.map((c) => c.qid);
      persistOrder();

      let idx = 0;
      let okCount = 0;
      updateHud(0, cases.length, 'Auditoría IPv6');
      emitStep(`Auditoría 1/${cases.length}`);

      function render() {
        const c = cases[idx];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Caso ${idx + 1} de ${cases.length} · ${esc(c.topic)}</div>
          <div class="case-evidence mono" style="font-size:1.05rem;">Dirección detectada en configuración: <strong>${esc(c.badAddr)}</strong></div>
          <div class="scenario-prompt">${esc(c.prompt)}</div>
          <div class="options-grid">
            ${c.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="va-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(c, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === c.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { okCount++; recordCorrect('¡Error de sintaxis IPv6 detectado!'); }
            else recordWrong('Revisa las reglas de hexadecimales (0-9, A-F), ceros iniciales y uso único de ::.');
            updateHud(idx + 1, cases.length, 'Auditoría IPv6');
            document.getElementById('va-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(c.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="va-next" class="btn btn-gold">${idx + 1 < cases.length ? 'Siguiente dirección →' : 'Finalizar cazador'}</button></div>
            `;
            document.getElementById('va-next').addEventListener('click', () => {
              sfx.click();
              idx++;
              if (idx < cases.length) { emitStep(`Auditoría ${idx + 1}/${cases.length}`); render(); }
              else finishActivity((okCount / cases.length) * 100, `Detectaste ${okCount} de ${cases.length} errores comunes de IPv6.`);
            });
          });
        });
      }
      render();
    };

    // =========================================================================
    // 10. NAT TRANSLATION SIMULATOR (`nat_sim`)
    // =========================================================================
    registry.nat_sim = function runNatSim(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const steps = (spec.steps || []).map((st, i) => {
        const qid = `${spec.id}_nat_${i}`;
        const norm = normalizeMcq(st, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      });
      persistOrder();

      let idx = 0;
      let okCount = 0;
      updateHud(0, steps.length, 'Simulador NAT');
      emitStep(`Paquete 1/${steps.length}`);

      function render() {
        const st = steps[idx];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Paquete ${idx + 1} de ${steps.length} · ${esc(st.direction)}</div>
          <div class="nat-diagram">
            <div class="nat-node">
              <strong>Host LAN Privada</strong>
              <span class="mono">${esc(st.lanIp)}</span>
            </div>
            <div class="nat-arrow">${st.direction.includes('Salida') ? '→' : '←'}</div>
            <div class="nat-node nat-router">
              <strong>Router Inalámbrico (NAT)</strong>
              <span class="mono">LAN: 192.168.1.1 | WAN: 192.150.45.3</span>
            </div>
            <div class="nat-arrow">${st.direction.includes('Salida') ? '→' : '←'}</div>
            <div class="nat-node">
              <strong>Servidor Internet</strong>
              <span class="mono">${esc(st.wanServerIp)}</span>
            </div>
          </div>
          <div class="case-evidence mono">${esc(st.packetBefore)}</div>
          <div class="scenario-prompt">${esc(st.prompt)}</div>
          <div class="options-grid">
            ${st.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span class="mono">${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="nat-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(st, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === st.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { okCount++; recordCorrect('Traducción NAT ejecutada con éxito.'); }
            else recordWrong('Verifica qué IP se traduce (privada origen al salir, pública destino al volver).');
            updateHud(idx + 1, steps.length, 'Simulador NAT');
            document.getElementById('nat-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(st.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="nat-next" class="btn btn-gold">${idx + 1 < steps.length ? 'Siguiente paquete →' : 'Finalizar NAT'}</button></div>
            `;
            document.getElementById('nat-next').addEventListener('click', () => {
              sfx.click();
              idx++;
              if (idx < steps.length) { emitStep(`Paquete ${idx + 1}/${steps.length}`); render(); }
              else finishActivity((okCount / steps.length) * 100, `Completaste ${okCount}/${steps.length} traducciones NAT de entrada y salida.`);
            });
          });
        });
      }
      render();
    };

    // =========================================================================
    // 11. HOP-BY-HOP PDU ENCAPSULATION SIMULATOR (`hop_pdu_sim`)
    // =========================================================================
    registry.hop_pdu_sim = function runHopPduSim(ctx) {
      const { spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const hops = spec.hops || [];
      let idx = 0;
      let earned = 0;
      updateHud(0, hops.length, 'Salto a Salto');
      emitStep(`Tramo 1/${hops.length}`);

      function renderHop() {
        const h = hops[idx];
        const chipPool = shuffle((h.choices || []).map((c, i) => ({ id: `hc_${idx}_${i}`, val: c })), prevOrder.order?.[`h_${idx}`] || null, (c) => c.id);
        nextOrder.order[`h_${idx}`] = chipPool.map((c) => c.id);
        persistOrder();

        const fields = [
          { key: 'dstMac', label: 'MAC Destino (Capa 2)', expected: h.expected.dstMac },
          { key: 'srcMac', label: 'MAC Origen (Capa 2)', expected: h.expected.srcMac },
          { key: 'srcIp', label: 'IPv4 Origen (Capa 3)', expected: h.expected.srcIp },
          { key: 'dstIp', label: 'IPv4 Destino (Capa 3)', expected: h.expected.dstIp },
        ];
        const filled = { dstMac: '', srcMac: '', srcIp: '', dstIp: '' };
        let activeField = 'dstMac';
        let checked = false;

        function paint() {
          const allFilled = fields.every((f) => Boolean(filled[f.key]));
          stageBody.innerHTML = `
            <div class="c2-kicker">Tramo ${idx + 1} de ${hops.length} · ${esc(h.title)}</div>
            <div class="case-evidence">${esc(h.topology)}</div>
            <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
              ${esc(h.prompt)} Selecciona una casilla de la PDU y luego haz clic en el valor correcto de la red.
            </p>
            <div class="pdu-grid">
              ${fields.map((f) => `
                <button type="button" class="pdu-slot ${activeField === f.key ? 'active' : ''} ${checked ? (filled[f.key] === f.expected ? 'slot-ok' : 'slot-bad') : ''}" data-fkey="${f.key}" ${checked ? 'disabled' : ''}>
                  <span class="pdu-slot-lbl">${esc(f.label)}</span>
                  <strong class="mono">${filled[f.key] ? esc(filled[f.key]) : '— Elegir valor —'}</strong>
                </button>
              `).join('')}
            </div>
            <div class="token-pool" style="margin-top:12px;">
              ${chipPool.map((c) => `<button type="button" class="chip-item mono" data-cval="${esc(c.val)}" ${checked ? 'disabled' : ''}>${esc(c.val)}</button>`).join('')}
            </div>
            <div id="pdu-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="pdu-check" class="btn btn-primary" ${!allFilled || checked ? 'disabled' : ''}>Validar trama del tramo</button>
            </div>
          `;
          stageBody.querySelectorAll('.pdu-slot').forEach((s) => {
            s.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              activeField = s.getAttribute('data-fkey');
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('[data-cval]').forEach((b) => {
            b.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              filled[activeField] = b.getAttribute('data-cval');
              const curIdx = fields.findIndex((f) => f.key === activeField);
              const nextEmpty = fields.find((f, i) => i > curIdx && !filled[f.key]) || fields.find((f) => !filled[f.key]);
              if (nextEmpty) activeField = nextEmpty.key;
              sfx.click();
              paint();
            });
          });
          document.getElementById('pdu-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            fields.forEach((f) => { if (filled[f.key] === f.expected) ok++; });
            earned += (ok / 4) * (100 / hops.length);
            if (ok === 4) recordCorrect('¡PDU exacta! Las IP permanecen fijas y las MAC cambian en cada salto.');
            else recordWrong(`Acertaste ${ok}/4 campos de la PDU.`);
            updateHud(idx + 1, hops.length, 'Salto a Salto');
            paint();
            document.getElementById('pdu-fb').innerHTML = `
              <div class="feedback-banner ${ok === 4 ? 'ok' : 'bad'}">
                <strong>${ok === 4 ? '✓ Exacto (4/4):' : `Acertaste ${ok}/4 campos.`}</strong>
                Esperado → MAC Dst: <span class="mono">${esc(h.expected.dstMac)}</span> | MAC Src: <span class="mono">${esc(h.expected.srcMac)}</span> | IP Src: <span class="mono">${esc(h.expected.srcIp)}</span> | IP Dst: <span class="mono">${esc(h.expected.dstIp)}</span>.
                <div style="margin-top:6px;">${esc(h.explanation)}</div>
              </div>
              <div class="c2-next-row"><button type="button" id="pdu-next" class="btn btn-gold">${idx + 1 < hops.length ? 'Siguiente tramo →' : 'Finalizar simulador'}</button></div>
            `;
            document.getElementById('pdu-next').addEventListener('click', () => {
              sfx.click();
              idx++;
              if (idx < hops.length) { emitStep(`Tramo ${idx + 1}/${hops.length}`); renderHop(); }
              else finishActivity(earned, 'Comprobaste que la IP no cambia de extremo a extremo mientras la MAC cambia en cada salto.');
            });
          });
        }
        paint();
      }
      renderHop();
    };

    // =========================================================================
    // 12. R1 ROUTING TABLE SIMULATOR (`routing_sim`)
    // =========================================================================
    registry.routing_sim = function runRoutingSim(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const rawCases = (spec.cases || []).map((c, i) => {
        const qid = `${spec.id}_rt_${i}`;
        const norm = normalizeMcq(c, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      });
      const cases = shuffle(rawCases, prevOrder.cases || null, (c) => c.qid);
      nextOrder.cases = cases.map((c) => c.qid);
      persistOrder();

      let idx = 0;
      let okCount = 0;
      updateHud(0, cases.length, 'Tabla R1');
      emitStep(`Ruta 1/${cases.length}`);

      function render() {
        const c = cases[idx];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Caso ${idx + 1} de ${cases.length} · ${esc(c.title)}</div>
          <div class="cam-table-box" style="margin-bottom:12px;">
            <div class="cam-title">Tabla de Enrutamiento de R1 ${c.hasDefault ? '(Con Ruta Predeterminada Estática)' : '(Sin Ruta Predeterminada)'}</div>
            <table class="cam-table">
              <thead><tr><th>Código</th><th>Red Destino</th><th>Interfaz / Siguiente Salto</th></tr></thead>
              <tbody>
                <tr><td class="mono"><strong>C</strong></td><td class="mono">10.0.0.0/8</td><td class="mono">Conectada directamente, FastEthernet0/0</td></tr>
                <tr><td class="mono"><strong>C</strong></td><td class="mono">172.16.0.0/16</td><td class="mono">Conectada directamente, FastEthernet0/1</td></tr>
                ${c.hasDefault ? `<tr><td class="mono"><strong>S*</strong></td><td class="mono">0.0.0.0/0</td><td class="mono">Ruta estática predeterminada vía 209.165.200.226</td></tr>` : ''}
              </tbody>
            </table>
          </div>
          <div class="scenario-prompt">${esc(c.prompt)}</div>
          <div class="options-grid">
            ${c.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="rt-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(c, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === c.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { okCount++; recordCorrect('Decisión de enrutamiento exacta.'); }
            else recordWrong('Verifica si la red coincide con C, con S* 0.0.0.0/0 o si debe descartarse.');
            updateHud(idx + 1, cases.length, 'Tabla R1');
            document.getElementById('rt-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(c.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="rt-next" class="btn btn-gold">${idx + 1 < cases.length ? 'Siguiente paquete →' : 'Finalizar simulador'}</button></div>
            `;
            document.getElementById('rt-next').addEventListener('click', () => {
              sfx.click();
              idx++;
              if (idx < cases.length) { emitStep(`Ruta ${idx + 1}/${cases.length}`); render(); }
              else finishActivity((okCount / cases.length) * 100, `Interpretaste ${okCount}/${cases.length} entradas de la tabla de enrutamiento R1.`);
            });
          });
        });
      }
      render();
    };

    // =========================================================================
    // 13. LAN GATEWAY WORKSTATION CONFIGURATOR (`lan_config`)
    // =========================================================================
    registry.lan_config = function runLanConfig(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const hosts = spec.hosts || [];
      const diagItems = shuffle((spec.diagnostics || []).map((d, i) => {
        const qid = `${spec.id}_lc_${i}`;
        const norm = normalizeMcq(d, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.cases || null, (d) => d.qid);
      nextOrder.cases = diagItems.map((d) => d.qid);
      persistOrder();

      const totalSteps = 1 + diagItems.length;
      let step = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Configurador LAN');
      emitStep(`Configuración 1/${totalSteps}`);

      function renderHosts() {
        let submitted = false;
        stageBody.innerHTML = `
          <div class="c2-kicker">Paso 1 de ${totalSteps} · Conecta H1, H2 y H3 frente al Router 192.168.1.254</div>
          <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
            Completa la IPv4 asignada a cada equipo, la máscara <span class="mono">/24</span> (<span class="mono">255.255.255.0</span>) y la puerta de enlace del router (<span class="mono">192.168.1.254</span>).
          </p>
          <div class="lan-host-grid">
            ${hosts.map((h, i) => `
              <div class="lan-host-card">
                <h4>${esc(h.name)} <span class="mono" style="font-size:0.8rem;color:var(--muted);">(${esc(h.assignedIp)})</span></h4>
                <label>IPv4 <input type="text" class="form-input mono" id="lh-ip-${i}" placeholder="ej. ${esc(h.assignedIp)}" /></label>
                <label>Máscara <input type="text" class="form-input mono" id="lh-mask-${i}" placeholder="255.255.255.0" /></label>
                <label>Gateway <input type="text" class="form-input mono" id="lh-gw-${i}" placeholder="192.168.1.254" /></label>
              </div>
            `).join('')}
          </div>
          <div id="lh-fb"></div>
          <div class="c2-next-row"><button type="button" id="lh-save" class="btn btn-primary">Aplicar configuración IPv4</button></div>
        `;
        document.getElementById('lh-save').addEventListener('click', () => {
          if (submitted) return;
          ensureStarted();
          submitted = true;
          let hits = 0;
          const totalFields = hosts.length * 3;
          hosts.forEach((h, i) => {
            const ipEl = document.getElementById(`lh-ip-${i}`);
            const mkEl = document.getElementById(`lh-mask-${i}`);
            const gwEl = document.getElementById(`lh-gw-${i}`);
            [ipEl, mkEl, gwEl].forEach((el) => { el.disabled = true; });
            if (ipEl.value.trim() === h.assignedIp) hits++;
            if (mkEl.value.trim() === '255.255.255.0') hits++;
            if (gwEl.value.trim() === '192.168.1.254') hits++;
          });
          scoreAcc += (hits / totalFields) * (100 / totalSteps);
          if (hits === totalFields) recordCorrect('¡Los 3 equipos configurados correctamente hacia el gateway 192.168.1.254!');
          else recordWrong(`Acertaste ${hits}/${totalFields} campos de red.`);
          updateHud(1, totalSteps, 'Configurador LAN');
          document.getElementById('lh-fb').innerHTML = `
            <div class="feedback-banner ${hits === totalFields ? 'ok' : 'bad'}">
              <strong>Configuración (${hits}/${totalFields} campos):</strong> Todos los hosts en 192.168.1.0/24 comparten máscara 255.255.255.0 y apuntan al router en 192.168.1.254.
            </div>
            <div class="c2-next-row"><button type="button" id="lh-next" class="btn btn-gold">Diagnosticar fallas de gateway →</button></div>
          `;
          document.getElementById('lh-next').addEventListener('click', () => {
            sfx.click();
            step = 1;
            emitStep(`Diagnóstico 2/${totalSteps}`);
            renderDiag();
          });
        });
      }

      function renderDiag() {
        const d = diagItems[step - 1];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Paso ${step + 1} de ${totalSteps} · ${esc(d.topic)}</div>
          <div class="case-evidence mono">${esc(d.evidence)}</div>
          <div class="scenario-prompt">${esc(d.prompt)}</div>
          <div class="options-grid">
            ${d.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="lh-d-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(d, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === d.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Diagnóstico de gateway acertado.'); }
            else recordWrong('Recuerda: sin gateway válido funciona la LAN local pero falla el tráfico hacia otras redes.');
            updateHud(step + 1, totalSteps, 'Configurador LAN');
            document.getElementById('lh-d-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(d.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="lh-d-next" class="btn btn-gold">${step + 1 < totalSteps ? 'Siguiente diagnóstico →' : 'Finalizar'}</button></div>
            `;
            document.getElementById('lh-d-next').addEventListener('click', () => {
              sfx.click();
              step++;
              if (step < totalSteps) { emitStep(`Diagnóstico ${step + 1}/${totalSteps}`); renderDiag(); }
              else finishActivity(scoreAcc, 'Completaste la configuración IPv4 de LAN y diagnóstico de gateway.');
            });
          });
        });
      }
      renderHosts();
    };

    // =========================================================================
    // 14. SOCKETS & NETSTAT CONSTRUCTOR (`socket_lab`)
    // =========================================================================
    registry.socket_lab = function runSocketLab(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const tasks = spec.tasks || [];
      const netstatMcqs = shuffle((spec.netstatCases || []).map((c, i) => {
        const qid = `${spec.id}_ns_${i}`;
        const norm = normalizeMcq(c, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.cases || null, (c) => c.qid);
      nextOrder.cases = netstatMcqs.map((c) => c.qid);
      persistOrder();

      const totalSteps = tasks.length + netstatMcqs.length;
      let step = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Sockets y netstat');
      emitStep(`Socket 1/${totalSteps}`);

      function renderSocketTask() {
        const t = tasks[step];
        const parts = shuffle((t.chips || []).map((c, i) => ({ id: `sk_${step}_${i}`, text: c })), prevOrder.order?.[`sk_${step}`] || null, (c) => c.id);
        nextOrder.order[`sk_${step}`] = parts.map((c) => c.id);
        persistOrder();

        let srcPick = '';
        let dstPick = '';
        let checked = false;

        function paint() {
          stageBody.innerHTML = `
            <div class="c2-kicker">Paso ${step + 1} de ${totalSteps} · Constructor de Par de Sockets</div>
            <div class="scenario-prompt">${esc(t.prompt)}</div>
            <div class="pdu-grid" style="grid-template-columns:1fr 1fr;">
              <div class="pdu-slot ${checked ? (srcPick === t.expectedSrc ? 'slot-ok' : 'slot-bad') : ''}">
                <span class="pdu-slot-lbl">Socket Origen (Cliente:Puerto Efímero)</span>
                <strong class="mono">${srcPick ? esc(srcPick) : 'Selecciona abajo'}</strong>
              </div>
              <div class="pdu-slot ${checked ? (dstPick === t.expectedDst ? 'slot-ok' : 'slot-bad') : ''}">
                <span class="pdu-slot-lbl">Socket Destino (Servidor:Puerto Servicio)</span>
                <strong class="mono">${dstPick ? esc(dstPick) : 'Selecciona abajo'}</strong>
              </div>
            </div>
            <div class="token-pool" style="margin-top:12px;">
              ${parts.map((p) => `<button type="button" class="chip-item mono" data-sval="${esc(p.text)}" ${checked ? 'disabled' : ''}>${esc(p.text)}</button>`).join('')}
            </div>
            <div id="sk-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="sk-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar par</button>
              <button type="button" id="sk-check" class="btn btn-primary" ${checked || !srcPick || !dstPick ? 'disabled' : ''}>Validar par de sockets</button>
            </div>
          `;
          stageBody.querySelectorAll('[data-sval]').forEach((b) => {
            b.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              const val = b.getAttribute('data-sval');
              if (!srcPick) srcPick = val;
              else if (!dstPick) dstPick = val;
              else srcPick = val;
              sfx.click();
              paint();
            });
          });
          document.getElementById('sk-reset').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            srcPick = ''; dstPick = '';
            sfx.click();
            paint();
          });
          document.getElementById('sk-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            const ok = srcPick === t.expectedSrc && dstPick === t.expectedDst;
            scoreAcc += ok ? (100 / totalSteps) : 0;
            if (ok) recordCorrect(`Par de sockets formado: ${srcPick} → ${dstPick}`);
            else recordWrong(`El par oficial es ${t.expectedSrc} → ${t.expectedDst}`);
            updateHud(step + 1, totalSteps, 'Sockets y netstat');
            paint();
            document.getElementById('sk-fb').innerHTML = `
              <div class="feedback-banner ${ok ? 'ok' : 'bad'}"><strong>${ok ? '✓ Par exacto:' : '✗ Incorrecto:'}</strong> ${esc(t.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="sk-next" class="btn btn-gold">Siguiente →</button></div>
            `;
            document.getElementById('sk-next').addEventListener('click', () => {
              sfx.click();
              step++;
              if (step < tasks.length) { emitStep(`Socket ${step + 1}/${totalSteps}`); renderSocketTask(); }
              else { emitStep(`netstat ${step + 1}/${totalSteps}`); renderNetstat(); }
            });
          });
        }
        paint();
      }

      function renderNetstat() {
        const c = netstatMcqs[step - tasks.length];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Paso ${step + 1} de ${totalSteps} · Análisis de Salida netstat</div>
          <pre class="cli-output">${esc(c.terminal)}</pre>
          <div class="scenario-prompt">${esc(c.prompt)}</div>
          <div class="options-grid">
            ${c.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="ns-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(c, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === c.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Lectura correcta de netstat.'); }
            else recordWrong('Observa las IPs externas y puertos en estado ESTABLISHED.');
            updateHud(step + 1, totalSteps, 'Sockets y netstat');
            document.getElementById('ns-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(c.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="ns-next" class="btn btn-gold">${step + 1 < totalSteps ? 'Siguiente análisis →' : 'Finalizar'}</button></div>
            `;
            document.getElementById('ns-next').addEventListener('click', () => {
              sfx.click();
              step++;
              if (step < totalSteps) { emitStep(`netstat ${step + 1}/${totalSteps}`); renderNetstat(); }
              else finishActivity(scoreAcc, 'Armaste pares de sockets simultáneos y auditaste conexiones en netstat.');
            });
          });
        });
      }

      if (tasks.length) renderSocketTask();
      else renderNetstat();
    };

    // =========================================================================
    // 15. CLICKABLE URI / URL / URN / FRAGMENT INSPECTOR (`uri_inspector`)
    // =========================================================================
    registry.uri_inspector = function runUriInspector(ctx) {
      const { spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const targets = shuffle((spec.targets || []).map((t, i) => ({ ...t, tid: `${spec.id}_u_${i}` })), prevOrder.cases || null, (t) => t.tid);
      nextOrder.cases = targets.map((t) => t.tid);
      persistOrder();

      let idx = 0;
      let okCount = 0;
      updateHud(0, targets.length, 'Inspector URI');
      emitStep(`Parte 1/${targets.length}`);

      function render() {
        const tg = targets[idx];
        let done = false;
        stageBody.innerHTML = `
          <div class="c2-kicker">Inspección ${idx + 1} de ${targets.length} · Anatomía de URI / URL / URN</div>
          <div class="scenario-prompt">${esc(tg.prompt)}</div>
          <p style="margin:0 0 10px;color:var(--muted);font-size:0.88rem;">Haz clic sobre el componente o alcance correspondiente en el desarmador:</p>
          <div class="uri-bar mono">
            <button type="button" class="uri-seg" data-part="scheme">https:</button><span class="uri-muted">//</span><button type="button" class="uri-seg" data-part="host">www.example.com</button><button type="button" class="uri-seg" data-part="path">/author/book.html</button><button type="button" class="uri-seg" data-part="frag">#página155</button>
          </div>
          <div class="uri-macro-row">
            <button type="button" class="uri-macro-btn" data-part="urn">URN → <span class="mono">www.example.com/author/book.html</span></button>
            <button type="button" class="uri-macro-btn" data-part="url">URL → <span class="mono">https://www.example.com/author/book.html</span></button>
            <button type="button" class="uri-macro-btn" data-part="uri">URI completo → <span class="mono">https://www.example.com/author/book.html#página155</span></button>
          </div>
          <div id="uri-fb"></div>
        `;
        stageBody.querySelectorAll('[data-part]').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-part');
            const isOk = chosen === tg.expectedPart;
            stageBody.querySelectorAll('[data-part]').forEach((b) => {
              b.disabled = true;
              const p = b.getAttribute('data-part');
              if (p === tg.expectedPart) b.classList.add('uri-ok');
              else if (p === chosen && !isOk) b.classList.add('uri-bad');
            });
            if (isOk) { okCount++; recordCorrect('¡Componente URI identificado con exactitud!'); }
            else recordWrong('Revisa la diferencia entre esquema, host, ruta, URN, URL, fragmento y URI completo.');
            updateHud(idx + 1, targets.length, 'Inspector URI');
            document.getElementById('uri-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(tg.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="uri-next" class="btn btn-gold">${idx + 1 < targets.length ? 'Siguiente parte →' : 'Finalizar Inspector'}</button></div>
            `;
            document.getElementById('uri-next').addEventListener('click', () => {
              sfx.click();
              idx++;
              if (idx < targets.length) { emitStep(`Parte ${idx + 1}/${targets.length}`); render(); }
              else finishActivity((okCount / targets.length) * 100, `Identificaste ${okCount} de ${targets.length} componentes oficiales de URI/URL/URN.`);
            });
          });
        });
      }
      render();
    };

    // =========================================================================
    // 16. INTERACTIVE CLI CONSOLE (`cli_console`)
    // =========================================================================
    registry.cli_console = function runCliConsole(ctx) {
      const { spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const tasks = shuffle((spec.tasks || []).map((t, i) => ({ ...t, tid: `${spec.id}_cli_${i}` })), prevOrder.cases || null, (t) => t.tid);
      nextOrder.cases = tasks.map((t) => t.tid);
      persistOrder();

      let idx = 0;
      let okCount = 0;
      updateHud(0, tasks.length, 'Consola CLI');
      emitStep(`Comando 1/${tasks.length}`);

      function render() {
        const t = tasks[idx];
        const quickBtns = shuffle((t.quickCmds || []).map((q, i) => ({ id: `qc_${idx}_${i}`, cmd: q })), prevOrder.order?.[`qc_${idx}`] || null, (q) => q.id);
        nextOrder.order[`qc_${idx}`] = quickBtns.map((q) => q.id);
        persistOrder();
        let done = false;

        const shellTitle = spec.shellTitle || 'Símbolo del sistema · Windows Networking CLI';
        const linePrefix = t.promptPrefix || spec.promptPrefix || 'C:\\Users\\Soporte>';

        stageBody.innerHTML = `
          <div class="c2-kicker">Ticket ${idx + 1} de ${tasks.length} · ${esc(t.topic)}</div>
          <div class="scenario-prompt">${esc(t.prompt)}</div>
          <div class="cli-terminal">
            <div class="cli-term-head">${esc(shellTitle)}</div>
            <div class="cli-input-row">
              <span class="mono" style="color:#E8D595;">${esc(linePrefix)}</span>
              <input type="text" id="cli-cmd-in" class="cli-cmd-input mono" placeholder="Escribe el comando o selecciónalo abajo..." autocomplete="off" spellcheck="false" />
              <button type="button" id="cli-run-btn" class="btn btn-gold btn-sm">Ejecutar</button>
            </div>
            <div class="cli-quick-row">
              ${quickBtns.map((q) => `<button type="button" class="cli-chip mono" data-qcmd="${esc(q.cmd)}">${esc(q.cmd)}</button>`).join('')}
            </div>
            <pre id="cli-term-out" class="cli-output" style="display:none;"></pre>
          </div>
          <div id="cli-fb"></div>
        `;

        const inp = document.getElementById('cli-cmd-in');
        const runBtn = document.getElementById('cli-run-btn');
        const outEl = document.getElementById('cli-term-out');

        function execCmd(rawCmd) {
          if (done) return;
          ensureStarted();
          const normalized = String(rawCmd || '').trim().toLowerCase().replace(/\s+/g, ' ');
          if (!normalized) return;
          done = true;
          inp.value = rawCmd.trim();
          inp.disabled = true;
          runBtn.disabled = true;
          stageBody.querySelectorAll('.cli-chip').forEach((b) => { b.disabled = true; });

          const accepts = (t.accept || []).map((a) => a.toLowerCase());
          const isOk = accepts.includes(normalized);
          outEl.style.display = 'block';
          outEl.textContent = isOk ? t.outputOk : `${linePrefix} ${rawCmd.trim()}\n[!] Ese comando no resuelve la tarea solicitada.\nSalida esperada con "${t.expectedDisplay}":\n${t.outputOk}`;

          if (isOk) { okCount++; recordCorrect(`¡Comando ejecutado: ${t.expectedDisplay}!`); }
          else recordWrong(`Comando esperado: ${t.expectedDisplay}`);
          updateHud(idx + 1, tasks.length, spec.hudLabel || 'Consola CLI');
          document.getElementById('cli-fb').innerHTML = `
            <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Ejecución correcta:' : '✗ Comando incorrecto:'}</strong> ${esc(t.explanation)}</div>
            <div class="c2-next-row"><button type="button" id="cli-next" class="btn btn-gold">${idx + 1 < tasks.length ? 'Siguiente tarea →' : 'Finalizar consola'}</button></div>
          `;
          document.getElementById('cli-next').addEventListener('click', () => {
            sfx.click();
            idx++;
            if (idx < tasks.length) { emitStep(`Comando ${idx + 1}/${tasks.length}`); render(); }
            else finishActivity((okCount / tasks.length) * 100, spec.doneMessage || `Resolviste ${okCount}/${tasks.length} tareas en la consola CLI.`);
          });
        }

        stageBody.querySelectorAll('.cli-chip').forEach((b) => {
          b.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            sfx.click();
            execCmd(b.getAttribute('data-qcmd'));
          });
        });
        runBtn.addEventListener('click', () => execCmd(inp.value));
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            execCmd(inp.value);
          }
        });
      }
      render();
    };

    // =========================================================================
    // 17. CANVAS ARCADE: "ICMP TRACEROUTE QUEST" (`traceroute_arcade`)
    // =========================================================================
    registry.traceroute_arcade = function runTracerouteArcade(ctx) {
      const { spec, stageBody, updateHud, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const TOTAL_SEC = spec.timeLimitSec || 270;

      const WAVES = [
        {
          id: 'ipv4',
          name: 'Misión 1/2 · Ruta IPv4 (192.168.10.10 → 198.51.100.50)',
          proto: 'ICMPv4',
          powerLabel: 'Loopback 127.0.0.1',
          hopNodes: [
            { id: 'host', name: 'PC-SRC', ip: '192.168.10.10' },
            { id: 'r1', name: 'HOP 1 · R1', ip: '192.168.10.1' },
            { id: 'r2', name: 'HOP 2 · R2', ip: '10.20.1.1' },
            { id: 'fw', name: 'HOP 3 · FW', ip: '203.0.113.1' },
            { id: 'srv', name: 'SERVIDOR', ip: '198.51.100.50' },
          ],
        },
        {
          id: 'ipv6',
          name: 'Misión 2/2 · Ruta IPv6 + SLAAC (fe80::10 → 2001:db8:acad::50)',
          proto: 'ICMPv6',
          powerLabel: 'Bucle ::1 + SLAAC',
          hopNodes: [
            { id: 'host', name: 'PC-v6', ip: 'fe80::10' },
            { id: 'r1', name: 'HOP 1 · R1', ip: 'fe80::1' },
            { id: 'r2', name: 'HOP 2 · R2', ip: '2001:db8:1::1' },
            { id: 'fw', name: 'HOP 3 · FW6', ip: '2001:db8:2::1' },
            { id: 'srv', name: 'SRV-v6', ip: '2001:db8:acad::50' },
          ],
        },
      ];

      stageBody.innerHTML = `
        <div class="arcade-tip-banner" role="status" aria-live="polite">
          <span class="arcade-tip-badge">ICMP Traceroute Quest</span>
          <span id="trq-tip">Presiona "¡Iniciar Quest!" (4:30). Resuelve ARP/ND en el Salto 1, lanza sondas Traceroute incrementando TTL (1, 2, 3...) sin chocar con el firewall (* * *) y completa con Ping.</span>
        </div>
        <div class="game-stage-grid">
          <div style="display:flex;flex-direction:column;align-items:center;width:100%;">
            <div class="canvas-frame">
              <canvas id="tr-canvas" width="520" height="430" aria-label="Juego ICMP Traceroute Quest"></canvas>
            </div>
            <div class="trq-controls-grid" aria-label="Controles ICMP Traceroute Quest">
              <button type="button" class="smr-btn" data-act="arp" disabled>[1] ARP / ND<br><small class="mono">Resolver Salto 1</small></button>
              <button type="button" class="smr-btn" data-act="trace" disabled>[2] Traceroute<br><small class="mono" id="trq-ttl-lbl">Lanzar TTL=1</small></button>
              <button type="button" class="smr-btn" data-act="ping" disabled>[3] Ping Final<br><small class="mono">Echo Request</small></button>
              <button type="button" class="smr-btn smr-btn-drop" data-act="slaac" disabled>[4] SLAAC / ::1<br><small class="mono">Power-Up Escudo</small></button>
            </div>
          </div>
          <aside class="card panel-card" style="width:100%;">
            <h2 class="panel-title">Consola Traceroute Quest</h2>
            <div class="smr-stats-grid">
              <div><span>Progreso Quest</span><strong id="trq-pts" class="tabular-nums">0 / 100 pts</strong></div>
              <div><span>Misión Actual</span><strong id="trq-wave" class="tabular-nums">1 / 2</strong></div>
              <div><span>Vidas / Hops</span><strong id="trq-lives" class="tabular-nums">❤️ 6 · 0/4</strong></div>
              <div><span>Firewall / Power</span><strong id="trq-fw">Esperando</strong></div>
            </div>
            <div class="cam-table-box" style="margin:12px 0;">
              <div class="cam-title">Registro <span class="mono">tracert / traceroute</span> en Vivo</div>
              <div id="trq-log" class="ios-cli-history" style="max-height:145px;margin:0;">C:\&gt; Esperando inicio de la misión...</div>
            </div>
            <div style="font-size:0.82rem;color:var(--muted);margin-bottom:12px;">
              <strong>Reglas:</strong> <kbd>1</kbd> Resuelve ARP/ND en Hop 1 · <kbd>2</kbd> Sonda Traceroute (TTL=1,2,3...) · <kbd>3</kbd> Ping Echo Reply al Servidor · <kbd>4</kbd> Power-Up SLAAC + Bucle <span class="mono">127.0.0.1 / ::1</span> (protege contra bloqueo <span class="mono">* * *</span> del firewall).
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" id="trq-start" class="btn btn-primary">¡Iniciar Quest!</button>
              <button type="button" id="trq-pause" class="btn btn-outline" disabled>Pausar</button>
              <button type="button" id="trq-end" class="btn btn-gold" disabled>Finalizar</button>
            </div>
          </aside>
        </div>
      `;

      const canvas = document.getElementById('tr-canvas');
      const gCtx = canvas.getContext('2d');
      const W = canvas.width;
      const H = canvas.height;
      const tipEl = document.getElementById('trq-tip');
      const ptsEl = document.getElementById('trq-pts');
      const waveEl = document.getElementById('trq-wave');
      const livesEl = document.getElementById('trq-lives');
      const fwEl = document.getElementById('trq-fw');
      const logEl = document.getElementById('trq-log');
      const ttlLbl = document.getElementById('trq-ttl-lbl');
      const btnStart = document.getElementById('trq-start');
      const btnPause = document.getElementById('trq-pause');
      const btnEnd = document.getElementById('trq-end');
      const actBtns = Array.from(stageBody.querySelectorAll('[data-act]'));

      let running = false;
      let paused = false;
      let gameDone = false;
      let waveIdx = 0;
      let questPts = 0;
      let lives = 6;
      let arpResolved = false;
      let mappedHops = 0; // 0..3 (R1, R2, FW)
      let pingDone = false;
      let powerShieldSec = 0;
      let powerUsedWave = false;
      let fwTimer = 0;
      let fwBlocking = false;
      let elapsedSec = 0;
      let lastTs = 0;
      let rafId = null;
      let animProbes = [];
      let logLines = [];

      const nodeXs = [62, 160, 260, 360, 458];
      const nodeY = 195;

      function pushLog(line) {
        logLines.push(line);
        if (logLines.length > 8) logLines.shift();
        logEl.textContent = logLines.join('\n');
      }

      function syncHud() {
        const clamped = Math.min(100, Math.round(questPts));
        ptsEl.textContent = `${clamped} / 100 pts`;
        waveEl.textContent = `${waveIdx + 1} / ${WAVES.length}`;
        livesEl.textContent = `❤️ ${lives} · ${mappedHops + (pingDone ? 1 : 0)}/4`;
        fwEl.textContent = powerShieldSec > 0
          ? `⚡ Escudo (${powerShieldSec.toFixed(1)}s)`
          : fwBlocking
          ? '🚫 FW * * *'
          : '🟢 FW Abierto';
        ttlLbl.textContent = mappedHops < 3 ? `Lanzar TTL=${mappedHops + 1}` : 'Hops 1-3 OK';
        updateHud(clamped, 100, 'Traceroute Quest');
      }

      function spawnAnimProbe(targetNodeIdx, color, label, backColor) {
        animProbes.push({
          x: nodeXs[0],
          targetX: nodeXs[targetNodeIdx],
          dir: 1,
          speed: 320,
          color,
          backColor: backColor || '#10B981',
          label,
        });
      }

      function advanceWaveOrFinish() {
        if (waveIdx + 1 < WAVES.length) {
          waveIdx++;
          arpResolved = false;
          mappedHops = 0;
          pingDone = false;
          powerUsedWave = false;
          logLines = [`> ${WAVES[waveIdx].name}`];
          pushLog('1) Activa Power-Up SLAAC / ::1 y resuelve ARP/ND en Hop 1.');
          sfx.powerup();
          tipEl.textContent = '¡Misión 1 completada! Ahora mapea la ruta IPv6 usando SLAAC, ND (NS→NA), Hop Limit y Echo Reply.';
          emitStep('Misión 2/2 IPv6');
          syncHud();
        } else {
          questPts = 100;
          syncHud();
          endGame('¡Mapeaste toda la ruta IPv4 e IPv6 superando el firewall y resolviendo ARP/ND!');
        }
      }

      function handleAction(act) {
        if (!running || paused || gameDone) return;
        const w = WAVES[waveIdx];

        if (act === 'slaac') {
          if (powerUsedWave && powerShieldSec > 0) {
            tipEl.textContent = 'El Power-Up de Bucle / SLAAC ya está activo en esta misión.';
            return;
          }
          powerUsedWave = true;
          powerShieldSec = 9.5;
          questPts = Math.min(100, questPts + 10);
          sfx.powerup();
          spawnAnimProbe(0, '#F59E0B', w.id === 'ipv4' ? '127.0.0.1 OK' : 'RS/RA + ::1', '#F59E0B');
          pushLog(w.id === 'ipv4'
            ? 'loopback 127.0.0.1: pila TCP/IP local verificada (+escudo 9.5s).'
            : 'ICMPv6 RS -> RA (fe80::1): prefijo SLAAC /64 y ::1 activos (+escudo 9.5s).');
          tipEl.textContent = `⚡ ${w.powerLabel} activo: +10 pts y protección contra bloqueo (* * *) del firewall.`;
          syncHud();
          return;
        }

        if (act === 'arp') {
          if (arpResolved) {
            tipEl.textContent = 'La tabla ARP / ND del Salto 1 ya está resuelta. Ahora lanza Traceroute TTL=1.';
            return;
          }
          arpResolved = true;
          questPts = Math.min(100, questPts + 10);
          sfx.correct(2);
          spawnAnimProbe(1, '#38BDF8', w.id === 'ipv4' ? 'ARP Who-has R1' : 'NS 135 -> NA 136', '#38BDF8');
          pushLog(w.id === 'ipv4'
            ? `ARP Reply: ${w.hopNodes[1].ip} -> 00-1A-2B-R1-00-01`
            : `ICMPv6 ND NA (136): ${w.hopNodes[1].ip} resuelto`);
          tipEl.textContent = '✓ Salto 1 resuelto en Capa 2. Lanza [2] Traceroute (TTL=1) para descubrir R1.';
          syncHud();
          return;
        }

        if (act === 'trace') {
          if (!arpResolved) {
            lives = Math.max(0, lives - 1);
            sfx.wrong();
            pushLog('[!] Falla en Hop 1: falta resolver ARP / ND antes de enviar sondas.');
            tipEl.textContent = '✗ Primero debes presionar [1] ARP / ND para conocer la MAC del gateway (Hop 1).';
            syncHud();
            if (lives <= 0) endGame('Sin vidas por sondas enviadas sin resolución ARP/ND.');
            return;
          }
          if (mappedHops >= 3) {
            tipEl.textContent = 'Los 3 saltos intermedios ya están mapeados. Envía [3] Ping Final al servidor.';
            return;
          }
          const nextHop = mappedHops + 1; // 1=R1, 2=R2, 3=FW
          if (nextHop === 3 && fwBlocking && powerShieldSec <= 0) {
            lives = Math.max(0, lives - 1);
            sfx.wrong();
            spawnAnimProbe(3, '#EF4444', 'TTL=3 BLOQUEADO', '#EF4444');
            pushLog(' 3   *    *    *   Tiempo de espera agotado (Firewall bloqueando ICMP)');
            tipEl.textContent = '✗ ¡El Firewall bloqueó ICMP (* * *)! Espera a que abra o activa [4] SLAAC / ::1.';
            syncHud();
            if (lives <= 0) endGame('El firewall bloqueó demasiadas sondas Traceroute.');
            return;
          }
          mappedHops = nextHop;
          questPts = Math.min(100, questPts + 10);
          sfx.correct(nextHop);
          spawnAnimProbe(nextHop, '#10B981', `TTL=${nextHop} -> ${w.hopNodes[nextHop].name}`, '#EAB308');
          pushLog(` ${nextHop}   ${3 * nextHop} ms   ${w.hopNodes[nextHop].ip} (${w.id === 'ipv4' ? 'TTL Excedido 11' : 'Hop Limit Excedido 3'})`);
          tipEl.textContent = mappedHops < 3
            ? `✓ Hop ${nextHop} mapeado (${w.hopNodes[nextHop].ip}). Lanza Traceroute TTL=${mappedHops + 1}.`
            : '✓ ¡Ruta completa mapeada! Presiona [3] Ping Final para confirmar Echo Reply desde el Servidor.';
          syncHud();
          return;
        }

        if (act === 'ping') {
          if (!arpResolved || mappedHops < 3) {
            lives = Math.max(0, lives - 1);
            sfx.wrong();
            pushLog('[!] Ping prematuro: completa ARP/ND y los 3 saltos Traceroute primero.');
            tipEl.textContent = '✗ Debes mapear los saltos 1, 2 y 3 con Traceroute antes del Ping final al servidor.';
            syncHud();
            if (lives <= 0) endGame('Demasiados intentos prematuros antes de mapear la ruta.');
            return;
          }
          if (fwBlocking && powerShieldSec <= 0) {
            lives = Math.max(0, lives - 1);
            sfx.wrong();
            spawnAnimProbe(3, '#EF4444', 'PING * * *', '#EF4444');
            pushLog(`Ping a ${w.hopNodes[4].ip}: Tiempo de espera agotado (Firewall)`);
            tipEl.textContent = '✗ Firewall bloqueando Echo Request. Espera ventana abierta o usa [4] SLAAC / ::1.';
            syncHud();
            if (lives <= 0) endGame('El firewall descartó el Ping final.');
            return;
          }
          pingDone = true;
          questPts = Math.min(100, questPts + (waveIdx === 0 ? 10 : 15));
          sfx.victory();
          spawnAnimProbe(4, '#22C55E', 'Echo Req -> Echo Reply', '#22C55E');
          pushLog(` 4   12 ms  ${w.hopNodes[4].ip} · Echo Reply OK!`);
          syncHud();
          advanceWaveOrFinish();
        }
      }

      function draw() {
        const w = WAVES[waveIdx];
        gCtx.clearRect(0, 0, W, H);
        gCtx.fillStyle = '#071D15';
        gCtx.fillRect(0, 0, W, H);

        // Top Quest Banner inside Canvas
        gCtx.fillStyle = 'rgba(255,255,255,0.06)';
        gCtx.fillRect(14, 14, W - 28, 46);
        gCtx.strokeStyle = '#C9A227';
        gCtx.lineWidth = 1.5;
        gCtx.strokeRect(14, 14, W - 28, 46);
        gCtx.fillStyle = '#FDE68A';
        gCtx.font = 'bold 13px system-ui, sans-serif';
        gCtx.textAlign = 'left';
        gCtx.fillText(w.name, 26, 42);

        // Status strip inside Canvas (non-hue-only text indicators)
        gCtx.fillStyle = arpResolved ? '#10B981' : '#F59E0B';
        gCtx.font = 'bold 11px monospace';
        gCtx.fillText(arpResolved ? '● ARP/ND HOP 1: RESUELTO' : '▲ ARP/ND HOP 1: PENDIENTE', 22, 84);

        gCtx.fillStyle = powerShieldSec > 0 ? '#FBBF24' : fwBlocking ? '#F87171' : '#34D399';
        gCtx.textAlign = 'right';
        gCtx.fillText(
          powerShieldSec > 0
            ? `⚡ ESCUDO ${w.powerLabel.toUpperCase()} (${powerShieldSec.toFixed(1)}s)`
            : fwBlocking
            ? '⛔ FW BLOQUEA ICMP (* * *)'
            : '✓ FW PERMITE SONDAS ICMP',
          W - 22,
          84
        );

        // Network Links
        for (let i = 0; i < 4; i++) {
          const x1 = nodeXs[i];
          const x2 = nodeXs[i + 1];
          const activeLink = i === 0 ? arpResolved : mappedHops >= i;
          gCtx.strokeStyle = activeLink ? '#22C55E' : 'rgba(201,162,39,0.28)';
          gCtx.lineWidth = activeLink ? 4 : 2.5;
          gCtx.beginPath();
          gCtx.moveTo(x1, nodeY);
          gCtx.lineTo(x2, nodeY);
          gCtx.stroke();
        }

        // Firewall pulsing barrier around Hop 3 (index 3)
        if (fwBlocking && powerShieldSec <= 0) {
          gCtx.strokeStyle = '#EF4444';
          gCtx.lineWidth = 3;
          gCtx.setLineDash([5, 4]);
          gCtx.strokeRect(nodeXs[3] - 34, nodeY - 50, 68, 100);
          gCtx.setLineDash([]);
        }

        // Nodes
        w.hopNodes.forEach((n, i) => {
          const x = nodeXs[i];
          const isMapped = i === 0 || (i <= mappedHops) || (i === 4 && pingDone);
          gCtx.fillStyle = isMapped ? '#14532D' : i === 3 && fwBlocking ? '#7F1D1D' : '#1E293B';
          gCtx.beginPath();
          gCtx.roundRect(x - 36, nodeY - 30, 72, 60, 10);
          gCtx.fill();
          gCtx.strokeStyle = isMapped ? '#4ADE80' : '#C9A227';
          gCtx.lineWidth = 2;
          gCtx.stroke();

          gCtx.fillStyle = '#FFFFFF';
          gCtx.font = 'bold 11px system-ui, sans-serif';
          gCtx.textAlign = 'center';
          gCtx.fillText(n.name, x, nodeY - 6);
          gCtx.fillStyle = '#E8D595';
          gCtx.font = '10px monospace';
          gCtx.fillText(n.ip.slice(0, 13), x, nodeY + 12);
          gCtx.fillStyle = isMapped ? '#86EFAC' : '#94A3B8';
          gCtx.fillText(i === 0 ? 'ORIGEN' : isMapped ? '✓ OK' : `TTL=${i}`, x, nodeY + 46);
        });

        // Animated Probes
        animProbes.forEach((p) => {
          gCtx.fillStyle = p.dir > 0 ? p.color : p.backColor;
          gCtx.beginPath();
          gCtx.roundRect(p.x - 42, nodeY - 68, 84, 24, 6);
          gCtx.fill();
          gCtx.fillStyle = '#071D15';
          gCtx.font = 'bold 10px monospace';
          gCtx.textAlign = 'center';
          gCtx.fillText(p.label.slice(0, 14), p.x, nodeY - 52);
        });

        // Bottom Legend / TTL Meter inside Canvas
        gCtx.fillStyle = 'rgba(255,255,255,0.06)';
        gCtx.fillRect(14, H - 94, W - 28, 76);
        gCtx.strokeStyle = 'rgba(201,162,39,0.4)';
        gCtx.lineWidth = 1;
        gCtx.strokeRect(14, H - 94, W - 28, 76);
        gCtx.fillStyle = '#E2E8F0';
        gCtx.font = 'bold 12px system-ui, sans-serif';
        gCtx.textAlign = 'left';
        gCtx.fillText(`Protocolo Activo: ${w.proto} · Siguiente TTL: ${mappedHops < 3 ? mappedHops + 1 : 'Echo (64)'}`, 26, H - 66);
        gCtx.fillStyle = '#94A3B8';
        gCtx.font = '11px monospace';
        gCtx.fillText('Secuencia: [1] ARP/ND -> [2] Traceroute TTL=1,2,3 -> [3] Ping · [4] Escudo SLAAC/::1', 26, H - 40);
      }

      function loop(ts) {
        if (!running || gameDone) return;
        if (!lastTs) lastTs = ts;
        const dt = Math.min(0.05, (ts - lastTs) / 1000);
        lastTs = ts;

        if (!paused) {
          elapsedSec += dt;
          if (powerShieldSec > 0) powerShieldSec = Math.max(0, powerShieldSec - dt);
          fwTimer = (fwTimer + dt) % 5.2;
          const nextBlock = fwTimer >= 3.4;
          if (nextBlock !== fwBlocking) {
            fwBlocking = nextBlock;
            syncHud();
          }

          for (let i = animProbes.length - 1; i >= 0; i--) {
            const p = animProbes[i];
            p.x += p.dir * p.speed * dt;
            if (p.dir === 1 && p.x >= p.targetX) {
              p.dir = -1;
              p.label = 'REPLY';
            } else if (p.dir === -1 && p.x <= nodeXs[0]) {
              animProbes.splice(i, 1);
            }
          }

          if (elapsedSec >= TOTAL_SEC) {
            endGame('Se agotó el tiempo de misión Traceroute Quest.');
            return;
          }
        }
        draw();
        rafId = requestAnimationFrame(loop);
      }

      function endGame(reason) {
        if (gameDone) return;
        gameDone = true;
        running = false;
        if (rafId) cancelAnimationFrame(rafId);
        document.removeEventListener('keydown', onKey);
        const finalPts = Math.max(0, Math.min(100, Math.round(questPts)));
        finishActivity(finalPts, `${reason} Obtuviste ${finalPts}/100 puntos.`);
      }

      function onKey(e) {
        if (!running || paused || gameDone) return;
        if (e.key === '1') handleAction('arp');
        else if (e.key === '2') handleAction('trace');
        else if (e.key === '3') handleAction('ping');
        else if (e.key === '4') handleAction('slaac');
      }

      actBtns.forEach((b) => {
        b.addEventListener('click', () => {
          ensureStarted();
          handleAction(b.getAttribute('data-act'));
        });
      });

      btnStart.addEventListener('click', () => {
        if (running) return;
        ensureStarted();
        running = true;
        btnStart.disabled = true;
        btnPause.disabled = false;
        btnEnd.disabled = false;
        actBtns.forEach((b) => { b.disabled = false; });
        logLines = [`> ${WAVES[0].name}`, 'Iniciando Traceroute Quest... Resuelve ARP en Hop 1.'];
        logEl.textContent = logLines.join('\n');
        emitStep('Misión 1/2 IPv4');
        document.addEventListener('keydown', onKey);
        syncHud();
        rafId = requestAnimationFrame(loop);
      });

      btnPause.addEventListener('click', () => {
        if (!running || gameDone) return;
        paused = !paused;
        btnPause.textContent = paused ? 'Reanudar' : 'Pausar';
      });

      btnEnd.addEventListener('click', () => {
        endGame('Misión finalizada manualmente por el estudiante.');
      });

      draw();
      syncHud();
    };

    // =========================================================================
    // 18. CURSO 3 M1 · 3-TIER HIERARCHICAL NETWORK BUILDER (`c3_hierarchy_3d`)
    // =========================================================================
    registry.c3_hierarchy_3d = function runC3Hierarchy3d(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const items = shuffle((spec.items || []).map((it, i) => ({ ...it, uid: `h3d_${i}` })), prevOrder.zones?.h3d || null, (it) => it.uid);
      nextOrder.zones.h3d = items.map((it) => it.uid);
      const checks = shuffle((spec.checks || []).map((q, i) => {
        const qid = `${spec.id}_hq_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = checks.map((q) => q.qid);
      persistOrder();

      const totalSteps = 1 + checks.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Constructor 3D');
      emitStep(`Jerarquía 1/${totalSteps}`);

      const tiers = [
        { id: 'core', cls: 'h3d-core', badge: 'Nivel Superior · Núcleo (Core)', title: 'Capa de Núcleo', hint: 'Troncal de altísima velocidad redundante sin ACLs lentas' },
        { id: 'dist', cls: 'h3d-dist', badge: 'Nivel Intermedio · Distribución', title: 'Capa de Distribución', hint: 'Enrutadores / Capa 3, VLANs y control de flujo / políticas' },
        { id: 'access', cls: 'h3d-access', badge: 'Nivel Base · Acceso', title: 'Capa de Acceso', hint: 'Conexión de usuarios finales, switches de borde y APs Wi-Fi' },
      ];

      function renderBuilder() {
        const placements = {};
        let selectedUid = null;
        let checked = false;

        function paint() {
          const unassigned = items.filter((it) => !placements[it.uid]);
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 1 de ${totalSteps} · Constructor Jerárquico de 3 Capas</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Ubica cada dispositivo o función en la capa exacta del modelo jerárquico de 3 niveles (toca un bloque y luego la capa destino, o arrástralo).
            </p>
            <div class="token-pool">
              ${unassigned.length
                ? unassigned.map((it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${it.uid}">${esc(it.label)}</button>`).join('')
                : '<span style="color:var(--muted);font-size:0.86rem;">Todos los bloques colocados. Presiona "Verificar arquitectura 3D".</span>'}
            </div>
            <div class="h3d-stack">
              ${tiers.map((t) => {
                const placed = items.filter((it) => placements[it.uid] === t.id);
                return `
                  <div class="h3d-tier ${t.cls}" data-tier="${t.id}">
                    <div class="h3d-tier-head">
                      <div>
                        <span class="h3d-tier-badge">${esc(t.badge)}</span>
                        <strong style="margin-left:8px;color:var(--green-deep);">${esc(t.title)}</strong>
                      </div>
                      <span style="font-size:0.78rem;color:var(--muted);">${esc(t.hint)}</span>
                    </div>
                    <div class="h3d-chips">
                      ${placed.length
                        ? placed.map((it) => `<button type="button" draggable="true" class="chip-item" data-uid="${it.uid}" ${checked ? 'disabled' : ''}>${esc(it.label)} ${checked ? (it.tier === t.id ? '✓' : '✕') : '✕'}</button>`).join('')
                        : '<span style="font-size:0.8rem;color:var(--muted);">Suelta aquí dispositivos o funciones de esta capa...</span>'}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
            <div id="h3d-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="h3d-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Limpiar capas</button>
              <button type="button" id="h3d-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar arquitectura 3D</button>
            </div>
          `;

          stageBody.querySelectorAll('.chip-item[data-uid]').forEach((btn) => {
            btn.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', btn.getAttribute('data-uid')));
            btn.addEventListener('click', (e) => {
              if (checked) return;
              ensureStarted();
              e.stopPropagation();
              const uid = btn.getAttribute('data-uid');
              if (placements[uid]) { delete placements[uid]; selectedUid = null; }
              else selectedUid = selectedUid === uid ? null : uid;
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('.h3d-tier').forEach((tierEl) => {
            tierEl.addEventListener('dragover', (e) => { e.preventDefault(); tierEl.classList.add('drag-over'); });
            tierEl.addEventListener('dragleave', () => tierEl.classList.remove('drag-over'));
            tierEl.addEventListener('drop', (e) => {
              e.preventDefault();
              tierEl.classList.remove('drag-over');
              if (checked) return;
              ensureStarted();
              const uid = e.dataTransfer.getData('text/plain');
              if (uid) { placements[uid] = tierEl.getAttribute('data-tier'); selectedUid = null; sfx.click(); paint(); }
            });
            tierEl.addEventListener('click', () => {
              if (checked || !selectedUid) return;
              ensureStarted();
              placements[selectedUid] = tierEl.getAttribute('data-tier');
              selectedUid = null;
              sfx.click();
              paint();
            });
          });
          document.getElementById('h3d-reset').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            Object.keys(placements).forEach((k) => delete placements[k]);
            selectedUid = null;
            sfx.click();
            paint();
          });
          document.getElementById('h3d-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            const fixes = [];
            items.forEach((it) => {
              if (placements[it.uid] === it.tier) ok++;
              else fixes.push(`${it.label} → ${tiers.find((t) => t.id === it.tier)?.title}`);
            });
            scoreAcc += (ok / items.length) * (100 / totalSteps);
            if (fixes.length === 0) recordCorrect('¡Construiste las 3 capas del diseño jerárquico sin errores!');
            else recordWrong(`Acertaste ${ok}/${items.length} elementos en el modelo jerárquico.`);
            updateHud(1, totalSteps, 'Constructor 3D');
            paint();
            document.getElementById('h3d-fb').innerHTML = `
              <div class="feedback-banner ${fixes.length === 0 ? 'ok' : 'bad'}">
                <strong>Acertaste ${ok}/${items.length} ubicaciones.</strong>
                ${fixes.length ? `<div style="margin-top:6px;">Correcciones: ${esc(fixes.join(' · '))}</div>` : ''}
              </div>
              <div class="c2-next-row"><button type="button" id="h3d-next" class="btn btn-gold">${checks.length ? 'Continuar a análisis →' : 'Finalizar'}</button></div>
            `;
            document.getElementById('h3d-next').addEventListener('click', () => {
              sfx.click();
              if (checks.length) { stepIdx = 1; emitStep(`Análisis 2/${totalSteps}`); renderCheck(); }
              else finishActivity(scoreAcc, 'Construiste el Modelo Jerárquico de 3 Capas.');
            });
          });
        }
        paint();
      }

      function renderCheck() {
        const q = checks[stepIdx - 1];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(q.topic || 'Diseño Jerárquico')}</div>
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="h3d-q-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Análisis jerárquico correcto.'); }
            else recordWrong('Revisa el rol de Acceso, Distribución y Núcleo.');
            updateHud(stepIdx + 1, totalSteps, 'Constructor 3D');
            document.getElementById('h3d-q-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="h3d-q-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente pregunta →' : 'Finalizar Constructor 3D'}</button></div>
            `;
            document.getElementById('h3d-q-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`Análisis ${stepIdx + 1}/${totalSteps}`); renderCheck(); }
              else finishActivity(scoreAcc, 'Completaste el Constructor 3D del Modelo Jerárquico de 3 Capas.');
            });
          });
        });
      }

      renderBuilder();
    };

    // =========================================================================
    // 19. CURSO 3 M1 · POSTAL ANALOGY & RED/HOST LUPA (`c3_mac_ip_lupa`)
    // =========================================================================
    registry.c3_mac_ip_lupa = function runC3MacIpLupa(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const questions = shuffle((spec.questions || []).map((q, i) => {
        const qid = `${spec.id}_mi_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = questions.map((q) => q.qid);
      persistOrder();

      const totalSteps = 1 + questions.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Lupa MAC/IP');
      emitStep(`Lupa 1/${totalSteps}`);

      function renderTopologyLupa() {
        const topo = spec.topology || {
          netA: { label: 'Red A (Sucursal Norte)', network: '192.168.200.0', hostIp: '192.168.200.14', mask: '255.255.255.0', mac: '00-1A-2B-AA-01-14', expected: ['net', 'net', 'net', 'host'] },
          netB: { label: 'Red B (Campus Central)', network: '192.168.1.0', hostIp: '192.168.1.25', mask: '255.255.255.0', mac: '00-1A-2B-BB-02-25', expected: ['net', 'net', 'net', 'host'] },
        };
        const rolesA = [null, null, null, null];
        const rolesB = [null, null, null, null];
        let routePick = null;
        let submitted = false;

        function nextTag(cur) {
          if (cur === null || cur === 'host') return 'net';
          return 'host';
        }

        function paint() {
          const allTagged = rolesA.every(Boolean) && rolesB.every(Boolean) && Boolean(routePick);
          const octA = topo.netA.hostIp.split('.');
          const octB = topo.netB.hostIp.split('.');
          const mOctA = topo.netA.mask.split('.');
          const mOctB = topo.netB.mask.split('.');

          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 1 de ${totalSteps} · Lupa de Topología 192.168.200.0 vs 192.168.1.0</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Haz clic en cada octeto de ambos equipos para marcar si pertenece a la <strong>porción de RED</strong> (como ciudad/calle postal) o a la <strong>porción de HOST</strong> (como departamento), y determina si requieren router.
            </p>
            <div class="postal-cards-grid">
              <div class="postal-net-card">
                <div class="postal-net-head">${esc(topo.netA.label)} · Red ${esc(topo.netA.network)}/24</div>
                <div style="font-size:0.82rem;color:var(--muted);margin-bottom:8px;">IPv4: <strong class="mono">${esc(topo.netA.hostIp)}</strong> · Máscara <span class="mono">${esc(topo.netA.mask)}</span></div>
                <div class="rh-octets">
                  ${octA.map((o, i) => `
                    <button type="button" class="rh-oct-btn ${rolesA[i] === 'net' ? 'is-net' : rolesA[i] === 'host' ? 'is-host' : 'is-unset'}" data-side="A" data-oi="${i}" ${submitted ? 'disabled' : ''}>
                      <span class="rh-oct-num mono">${esc(o)}</span>
                      <span class="rh-oct-mask mono">${esc(mOctA[i])}</span>
                      <span class="rh-oct-tag">${rolesA[i] === 'net' ? 'RED' : rolesA[i] === 'host' ? 'HOST' : 'ELEGIR'}</span>
                    </button>
                  `).join('')}
                </div>
                <span class="postal-mac-pill mono">MAC Física: ${esc(topo.netA.mac)}</span>
              </div>

              <div class="postal-net-card">
                <div class="postal-net-head">${esc(topo.netB.label)} · Red ${esc(topo.netB.network)}/24</div>
                <div style="font-size:0.82rem;color:var(--muted);margin-bottom:8px;">IPv4: <strong class="mono">${esc(topo.netB.hostIp)}</strong> · Máscara <span class="mono">${esc(topo.netB.mask)}</span></div>
                <div class="rh-octets">
                  ${octB.map((o, i) => `
                    <button type="button" class="rh-oct-btn ${rolesB[i] === 'net' ? 'is-net' : rolesB[i] === 'host' ? 'is-host' : 'is-unset'}" data-side="B" data-oi="${i}" ${submitted ? 'disabled' : ''}>
                      <span class="rh-oct-num mono">${esc(o)}</span>
                      <span class="rh-oct-mask mono">${esc(mOctB[i])}</span>
                      <span class="rh-oct-tag">${rolesB[i] === 'net' ? 'RED' : rolesB[i] === 'host' ? 'HOST' : 'ELEGIR'}</span>
                    </button>
                  `).join('')}
                </div>
                <span class="postal-mac-pill mono">MAC Física: ${esc(topo.netB.mac)}</span>
              </div>
            </div>

            <div class="rh-peer-box">
              <div style="margin-bottom:8px;font-weight:700;">Cuando PC-A (<span class="mono">192.168.200.14</span>) envía un paquete a PC-B (<span class="mono">192.168.1.25</span>):</div>
              <div class="analyzer-chip-grid">
                <button type="button" class="analyzer-toggle ${routePick === 'same' ? 'selected' : ''}" data-route="same" ${submitted ? 'disabled' : ''}>Pertenecen a la misma red lógica (entrega directa L2)</button>
                <button type="button" class="analyzer-toggle ${routePick === 'router' ? 'selected' : ''}" data-route="router" ${submitted ? 'disabled' : ''}>Pertenecen a redes distintas (requieren Router / Gateway)</button>
              </div>
            </div>

            <div id="mi-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="mi-check" class="btn btn-primary" ${!allTagged || submitted ? 'disabled' : ''}>Verificar porción Red / Host</button>
            </div>
          `;

          stageBody.querySelectorAll('.rh-oct-btn').forEach((b) => {
            b.addEventListener('click', () => {
              if (submitted) return;
              ensureStarted();
              const side = b.getAttribute('data-side');
              const oi = Number(b.getAttribute('data-oi'));
              if (side === 'A') rolesA[oi] = nextTag(rolesA[oi]);
              else rolesB[oi] = nextTag(rolesB[oi]);
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('[data-route]').forEach((b) => {
            b.addEventListener('click', () => {
              if (submitted) return;
              ensureStarted();
              routePick = b.getAttribute('data-route');
              sfx.click();
              paint();
            });
          });
          document.getElementById('mi-check').addEventListener('click', () => {
            if (submitted) return;
            ensureStarted();
            submitted = true;
            let hits = 0;
            for (let i = 0; i < 4; i++) {
              if (rolesA[i] === topo.netA.expected[i]) hits++;
              if (rolesB[i] === topo.netB.expected[i]) hits++;
            }
            const routeOk = routePick === 'router';
            if (routeOk) hits++;
            const ratio = hits / 9;
            scoreAcc += ratio * (100 / totalSteps);
            const allOk = hits === 9;
            if (allOk) recordCorrect('¡Exacto! 192.168.200 vs 192.168.1 son redes distintas y los 3 primeros octetos /24 identifican la red.');
            else recordWrong(`Acertaste ${hits}/9 marcadores. Con 255.255.255.0, los 3 primeros octetos son RED y difieren entre .200 y .1.`);
            updateHud(1, totalSteps, 'Lupa MAC/IP');
            document.getElementById('mi-fb').innerHTML = `
              <div class="feedback-banner ${allOk ? 'ok' : 'bad'}">
                <strong>${allOk ? '✓ Exacto:' : `Resultado (${hits}/9):`}</strong> En máscara <span class="mono">/24 (255.255.255.0)</span>, los 3 primeros octetos son la porción de Red (<span class="mono">192.168.200</span> ≠ <span class="mono">192.168.1</span>) y el 4.º octeto identifica al Host (<span class="mono">.14</span> y <span class="mono">.25</span>). Al ser redes distintas necesitan un Router.
              </div>
              <div class="c2-next-row"><button type="button" id="mi-next" class="btn btn-gold">Ir a Analogía Postal (MAC vs IP) →</button></div>
            `;
            document.getElementById('mi-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 1;
              emitStep(`Postal 2/${totalSteps}`);
              renderQuestion();
            });
          });
        }
        paint();
      }

      function renderQuestion() {
        const q = questions[stepIdx - 1];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(q.topic || 'Analogía Postal MAC vs IP')}</div>
          ${q.evidence ? `<div class="case-evidence">${esc(q.evidence)}</div>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="mi-q-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Analogía postal aplicada correctamente.'); }
            else recordWrong('Recuerda: MAC = nombre de la persona (fija), IP = dirección postal (cambia por red).');
            updateHud(stepIdx + 1, totalSteps, 'Lupa MAC/IP');
            document.getElementById('mi-q-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="mi-q-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente caso →' : 'Finalizar Lupa'}</button></div>
            `;
            document.getElementById('mi-q-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`Postal ${stepIdx + 1}/${totalSteps}`); renderQuestion(); }
              else finishActivity(scoreAcc, 'Dominaste la diferencia entre dirección física (MAC) y lógica (IP) con analogía postal.');
            });
          });
        });
      }

      renderTopologyLupa();
    };

    // =========================================================================
    // 20. CURSO 3 M2 · HYPERVISOR TYPE 1 vs TYPE 2 STACKER (`c3_hypervisor_stack`)
    // =========================================================================
    registry.c3_hypervisor_stack = function runC3HypervisorStack(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const stackChips = shuffle([
        { id: 't1_hw', stack: 't1', slot: 0, label: 'Hardware Físico (CPU/RAM/Disco · T1)' },
        { id: 't1_hv', stack: 't1', slot: 1, label: 'Hipervisor Tipo 1 (Bare Metal / ESXi / KVM)' },
        { id: 't1_vm', stack: 't1', slot: 2, label: 'Máquinas Virtuales + SO Invitados (T1)' },
        { id: 't2_hw', stack: 't2', slot: 0, label: 'Hardware Físico del Equipo (T2)' },
        { id: 't2_os', stack: 't2', slot: 1, label: 'Sistema Operativo Anfitrión (Windows/Linux/macOS)' },
        { id: 't2_hv', stack: 't2', slot: 2, label: 'Hipervisor Tipo 2 (Alojado · VirtualBox/Workstation)' },
        { id: 't2_vm', stack: 't2', slot: 3, label: 'Máquinas Virtuales + SO Invitados (T2)' },
      ], prevOrder.order?.hv || null, (c) => c.id);
      nextOrder.order.hv = stackChips.map((c) => c.id);

      const problems = shuffle((spec.problems || []).map((p, i) => {
        const qid = `${spec.id}_hp_${i}`;
        const norm = normalizeMcq(p, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (p) => p.qid);
      nextOrder.questions = problems.map((p) => p.qid);
      persistOrder();

      const totalSteps = 1 + problems.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Hipervisores');
      emitStep(`Pila 1/${totalSteps}`);

      function renderStacks() {
        const t1Slots = [null, null, null]; // bottom=0, mid=1, top=2 (rendered top-down 2..0)
        const t2Slots = [null, null, null, null]; // 3..0
        let selectedChip = null;
        let checked = false;

        function isPlaced(id) {
          return t1Slots.includes(id) || t2Slots.includes(id);
        }
        function removeChip(id) {
          for (let i = 0; i < t1Slots.length; i++) if (t1Slots[i] === id) t1Slots[i] = null;
          for (let i = 0; i < t2Slots.length; i++) if (t2Slots[i] === id) t2Slots[i] = null;
        }

        function paint() {
          const remaining = stackChips.filter((c) => !isPlaced(c.id));
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 1 de ${totalSteps} · Comparador Visual: Tipo 1 (Bare Metal) vs Tipo 2 (Alojado)</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Apila de abajo hacia arriba (Hardware en la base, VMs en la cima) los diagramas arquitectónicos de ambos tipos de hipervisor.
            </p>
            <div class="token-pool">
              ${remaining.length
                ? remaining.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedChip === c.id ? 'selected' : ''}" data-hid="${c.id}">${esc(c.label)}</button>`).join('')
                : '<span style="color:var(--muted);font-size:0.86rem;">7/7 capas colocadas. Presiona "Verificar pilas".</span>'}
            </div>
            <div class="hv-compare-grid">
              <div class="hv-col">
                <div class="hv-col-title">Hipervisor Tipo 1 (Bare Metal · Centro de Datos)</div>
                ${[2, 1, 0].map((s) => {
                  const cid = t1Slots[s];
                  const obj = stackChips.find((x) => x.id === cid);
                  const expectedId = ['t1_hw', 't1_hv', 't1_vm'][s];
                  const cls = checked ? (cid === expectedId ? 'slot-ok' : 'slot-bad') : '';
                  const lvlLbl = s === 2 ? 'Cima (VMs)' : s === 1 ? 'Nivel Medio' : 'Base (Hardware)';
                  return `<div class="hv-slot ${cls}" data-stack="t1" data-slot="${s}">
                    <span class="osi-num">${lvlLbl}</span>
                    ${obj ? `<button type="button" class="chip-item" data-rem="${obj.id}" ${checked ? 'disabled' : ''}>${esc(obj.label)} ✕</button>` : '<span class="osi-placeholder">Colocar bloque</span>'}
                  </div>`;
                }).join('')}
              </div>

              <div class="hv-col">
                <div class="hv-col-title">Hipervisor Tipo 2 (Alojado · Pruebas / Escritorio)</div>
                ${[3, 2, 1, 0].map((s) => {
                  const cid = t2Slots[s];
                  const obj = stackChips.find((x) => x.id === cid);
                  const expectedId = ['t2_hw', 't2_os', 't2_hv', 't2_vm'][s];
                  const cls = checked ? (cid === expectedId ? 'slot-ok' : 'slot-bad') : '';
                  const lvlLbl = s === 3 ? 'Cima (VMs)' : s === 2 ? 'Capa 3' : s === 1 ? 'Capa 2' : 'Base (Hardware)';
                  return `<div class="hv-slot ${cls}" data-stack="t2" data-slot="${s}">
                    <span class="osi-num">${lvlLbl}</span>
                    ${obj ? `<button type="button" class="chip-item" data-rem="${obj.id}" ${checked ? 'disabled' : ''}>${esc(obj.label)} ✕</button>` : '<span class="osi-placeholder">Colocar bloque</span>'}
                  </div>`;
                }).join('')}
              </div>
            </div>
            <div id="hv-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="hv-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Limpiar diagramas</button>
              <button type="button" id="hv-check" class="btn btn-primary" ${remaining.length > 0 || checked ? 'disabled' : ''}>Verificar pilas</button>
            </div>
          `;

          stageBody.querySelectorAll('[data-hid]').forEach((b) => {
            b.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', b.getAttribute('data-hid')));
            b.addEventListener('click', (e) => {
              if (checked) return;
              ensureStarted();
              e.stopPropagation();
              const id = b.getAttribute('data-hid');
              selectedChip = selectedChip === id ? null : id;
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('[data-rem]').forEach((b) => {
            b.addEventListener('click', (e) => {
              if (checked) return;
              ensureStarted();
              e.stopPropagation();
              removeChip(b.getAttribute('data-rem'));
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('.hv-slot').forEach((slotEl) => {
            slotEl.addEventListener('dragover', (e) => { e.preventDefault(); slotEl.classList.add('drag-over'); });
            slotEl.addEventListener('dragleave', () => slotEl.classList.remove('drag-over'));
            slotEl.addEventListener('drop', (e) => {
              e.preventDefault();
              slotEl.classList.remove('drag-over');
              if (checked) return;
              ensureStarted();
              const id = e.dataTransfer.getData('text/plain');
              if (!id) return;
              const st = slotEl.getAttribute('data-stack');
              const idx = Number(slotEl.getAttribute('data-slot'));
              removeChip(id);
              if (st === 't1') t1Slots[idx] = id;
              else t2Slots[idx] = id;
              selectedChip = null;
              sfx.click();
              paint();
            });
            slotEl.addEventListener('click', () => {
              if (checked || !selectedChip) return;
              ensureStarted();
              const st = slotEl.getAttribute('data-stack');
              const idx = Number(slotEl.getAttribute('data-slot'));
              removeChip(selectedChip);
              if (st === 't1') t1Slots[idx] = selectedChip;
              else t2Slots[idx] = selectedChip;
              selectedChip = null;
              sfx.click();
              paint();
            });
          });
          document.getElementById('hv-reset').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            t1Slots.fill(null); t2Slots.fill(null); selectedChip = null;
            sfx.click();
            paint();
          });
          document.getElementById('hv-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            const exp1 = ['t1_hw', 't1_hv', 't1_vm'];
            const exp2 = ['t2_hw', 't2_os', 't2_hv', 't2_vm'];
            let ok = 0;
            for (let i = 0; i < 3; i++) if (t1Slots[i] === exp1[i]) ok++;
            for (let i = 0; i < 4; i++) if (t2Slots[i] === exp2[i]) ok++;
            scoreAcc += (ok / 7) * (100 / totalSteps);
            if (ok === 7) recordCorrect('¡Exacto! Tipo 1 corre directo sobre Hardware y Tipo 2 sobre un SO Anfitrión.');
            else recordWrong(`Acertaste ${ok}/7 bloques. Observa dónde vive el SO Anfitrión.`);
            updateHud(1, totalSteps, 'Hipervisores');
            paint();
            document.getElementById('hv-fb').innerHTML = `
              <div class="feedback-banner ${ok === 7 ? 'ok' : 'bad'}">
                <strong>Diagramas (${ok}/7 exactas):</strong> Tipo 1 = Hardware → Hipervisor → VMs. Tipo 2 = Hardware → SO Anfitrión → Hipervisor → VMs.
              </div>
              <div class="c2-next-row"><button type="button" id="hv-next" class="btn btn-gold">Resolver casos de servidores y fallas →</button></div>
            `;
            document.getElementById('hv-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 1;
              emitStep(`Caso 2/${totalSteps}`);
              renderProblem();
            });
          });
        }
        paint();
      }

      function renderProblem() {
        const p = problems[stepIdx - 1];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(p.topic || 'Análisis Hipervisores')}</div>
          ${p.evidence ? `<div class="case-evidence">${esc(p.evidence)}</div>` : ''}
          <div class="scenario-prompt">${esc(p.prompt)}</div>
          <div class="options-grid">
            ${p.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="hv-p-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(p, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === p.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Decisión de virtualización acertada.'); }
            else recordWrong('Evalúa expansión de servidores (server sprawl) y único punto de falla.');
            updateHud(stepIdx + 1, totalSteps, 'Hipervisores');
            document.getElementById('hv-p-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(p.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="hv-p-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente reto →' : 'Finalizar comparador'}</button></div>
            `;
            document.getElementById('hv-p-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`Caso ${stepIdx + 1}/${totalSteps}`); renderProblem(); }
              else finishActivity(scoreAcc, 'Comparaste Hipervisor Tipo 1 vs Tipo 2 y resolviste expansión de servidores y punto único de falla.');
            });
          });
        });
      }

      renderStacks();
    };

    // =========================================================================
    // 21. CURSO 3 M3 · HEXADECIMAL & IPV6 HEXTETS (`c3_hex_converter`)
    // =========================================================================
    registry.c3_hex_converter = function runC3HexConverter(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const conversions = shuffle((spec.conversions || []).map((c, i) => ({ ...c, cid: `hx_${i}` })), prevOrder.cases || null, (c) => c.cid);
      nextOrder.cases = conversions.map((c) => c.cid);
      const checks = shuffle((spec.checks || []).map((q, i) => {
        const qid = `${spec.id}_hq_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = checks.map((q) => q.qid);
      persistOrder();

      const HEX_TABLE = Array.from({ length: 16 }, (_, dec) => ({
        dec,
        hex: dec.toString(16).toUpperCase(),
        bin: dec.toString(2).padStart(4, '0'),
      }));

      const totalSteps = conversions.length + checks.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      let activeRef = 10;
      updateHud(0, totalSteps, 'Conversor Hex');
      emitStep(`Hex 1/${totalSteps}`);

      function refTableHtml() {
        return `
          <details open style="margin-bottom:12px;">
            <summary style="cursor:pointer;font-weight:800;font-size:0.84rem;color:var(--gold-dark);margin-bottom:8px;">Tabla Interactiva Base 16 (0–15 ↔ 0–F ↔ Nibble 4 bits)</summary>
            <div class="hex-ref-grid">
              ${HEX_TABLE.map((r) => `
                <button type="button" class="hex-ref-cell ${activeRef === r.dec ? 'active' : ''}" data-ref="${r.dec}">
                  <span>Dec: ${r.dec}</span>
                  <strong class="mono">${r.hex}</strong>
                  <span class="mono">${r.bin}</span>
                </button>
              `).join('')}
            </div>
          </details>
        `;
      }

      function bindRefTable(repaintFn) {
        stageBody.querySelectorAll('[data-ref]').forEach((b) => {
          b.addEventListener('click', () => {
            ensureStarted();
            activeRef = Number(b.getAttribute('data-ref'));
            sfx.click();
            repaintFn();
          });
        });
      }

      function renderConversion() {
        const conv = conversions[stepIdx];
        let hiHex = '0';
        let loHex = '0';
        let submitted = false;

        function paint() {
          const hiVal = parseInt(hiHex, 16);
          const loVal = parseInt(loHex, 16);
          const curDec = hiVal * 16 + loVal;
          const curBin = `${HEX_TABLE[hiVal].bin} ${HEX_TABLE[loVal].bin}`;
          stageBody.innerHTML = `
            <div class="c2-kicker">Paso ${stepIdx + 1} de ${totalSteps} · Conversor Hexadecimal de Byte (2 Nibbles)</div>
            ${refTableHtml()}
            <div class="scenario-prompt">${esc(conv.prompt)}</div>
            <div class="bit-readout" style="margin-bottom:12px;">
              <div><span class="bit-lbl">Hexadecimal armado</span> <strong class="mono">0x${hiHex}${loHex} (${hiHex}${loHex}H)</strong></div>
              <div><span class="bit-lbl">Binario (8 bits)</span> <strong class="mono tabular-nums">${curBin}</strong></div>
              <div><span class="bit-lbl">Valor Decimal</span> <strong class="mono tabular-nums">${curDec}</strong></div>
            </div>
            <div class="wlan-console">
              <div style="font-size:0.82rem;font-weight:800;color:var(--green-deep);">Nibble Alto (×16): <span class="mono">${hiHex}</span> (${hiVal}×16 = ${hiVal * 16})</div>
              <div class="hex-nibble-picker">
                ${HEX_TABLE.map((r) => `<button type="button" class="pos4-bit-btn ${hiHex === r.hex ? 'on' : ''}" data-nib="hi" data-val="${r.hex}" ${submitted ? 'disabled' : ''}><span class="pos4-bit-v mono">${r.hex}</span><span class="pos4-bit-w">${r.dec}</span></button>`).join('')}
              </div>
              <div style="font-size:0.82rem;font-weight:800;color:var(--green-deep);margin-top:10px;">Nibble Bajo (×1): <span class="mono">${loHex}</span> (${loVal}×1 = ${loVal})</div>
              <div class="hex-nibble-picker">
                ${HEX_TABLE.map((r) => `<button type="button" class="pos4-bit-btn ${loHex === r.hex ? 'on' : ''}" data-nib="lo" data-val="${r.hex}" ${submitted ? 'disabled' : ''}><span class="pos4-bit-v mono">${r.hex}</span><span class="pos4-bit-w">${r.dec}</span></button>`).join('')}
              </div>
            </div>
            <div id="hx-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="hx-check" class="btn btn-primary" ${submitted ? 'disabled' : ''}>Comprobar valor 0x / H</button>
            </div>
          `;
          bindRefTable(paint);
          stageBody.querySelectorAll('[data-nib]').forEach((b) => {
            b.addEventListener('click', () => {
              if (submitted) return;
              ensureStarted();
              const nib = b.getAttribute('data-nib');
              const val = b.getAttribute('data-val');
              if (nib === 'hi') hiHex = val;
              else loHex = val;
              sfx.click();
              paint();
            });
          });
          document.getElementById('hx-check').addEventListener('click', () => {
            if (submitted) return;
            ensureStarted();
            submitted = true;
            const formed = `${hiHex}${loHex}`;
            const isOk = formed === conv.expectedHex.toUpperCase();
            if (isOk) {
              scoreAcc += 100 / totalSteps;
              recordCorrect(`¡Exacto! 0x${conv.expectedHex} = ${conv.expectedHex}H = ${conv.expectedDec}.`);
            } else {
              recordWrong(`Formaste 0x${formed} (${parseInt(formed, 16)}); se esperaba 0x${conv.expectedHex} (${conv.expectedDec}).`);
            }
            updateHud(stepIdx + 1, totalSteps, 'Conversor Hex');
            document.getElementById('hx-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}">
                <strong>${isOk ? '✓ Exacto:' : '✗ Incorrecto:'}</strong> <span class="mono">0x${esc(conv.expectedHex)}</span> (${esc(conv.expectedHex)}H) = <strong>${conv.expectedDec}</strong>. ${esc(conv.explanation)}
              </div>
              <div class="c2-next-row"><button type="button" id="hx-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente reto →' : 'Finalizar'}</button></div>
            `;
            document.getElementById('hx-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < conversions.length) { emitStep(`Hex ${stepIdx + 1}/${totalSteps}`); renderConversion(); }
              else if (stepIdx < totalSteps) { emitStep(`Hexteto ${stepIdx + 1}/${totalSteps}`); renderCheck(); }
              else finishActivity(scoreAcc, 'Dominaste conversión Hexadecimal 0–F, notación 0x / H y hextetos IPv6.');
            });
          });
        }
        paint();
      }

      function renderCheck() {
        const q = checks[stepIdx - conversions.length];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        function paint() {
          stageBody.innerHTML = `
            <div class="c2-kicker">Paso ${stepIdx + 1} de ${totalSteps} · ${esc(q.topic || 'Notación 0x / H y Hextetos IPv6')}</div>
            ${refTableHtml()}
            <div class="scenario-prompt">${esc(q.prompt)}</div>
            <div class="options-grid">
              ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
            </div>
            <div id="hx-q-fb"></div>
          `;
          bindRefTable(paint);
          stageBody.querySelectorAll('.option-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (done) return;
              ensureStarted();
              done = true;
              const chosen = btn.getAttribute('data-oid');
              const { isOk } = gradeMcqOption(q, chosen);
              stageBody.querySelectorAll('.option-btn').forEach((b) => {
                const bid = b.getAttribute('data-oid');
                b.disabled = true;
                if (bid === q.correctOptionId) b.classList.add('correct');
                else if (bid === chosen && !isOk) b.classList.add('wrong');
              });
              if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Validación hexadecimal e IPv6 correcta.'); }
              else recordWrong('Recuerda: 0x / H indican base 16 y un hexteto IPv6 tiene hasta 4 dígitos 0–F (16 bits).');
              updateHud(stepIdx + 1, totalSteps, 'Conversor Hex');
              document.getElementById('hx-q-fb').innerHTML = `
                <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
                <div class="c2-next-row"><button type="button" id="hx-q-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente validación →' : 'Finalizar Conversor'}</button></div>
              `;
              document.getElementById('hx-q-next').addEventListener('click', () => {
                sfx.click();
                stepIdx++;
                if (stepIdx < totalSteps) { emitStep(`Hexteto ${stepIdx + 1}/${totalSteps}`); renderCheck(); }
                else finishActivity(scoreAcc, 'Dominaste la tabla 0–15 ↔ 0–F, notación 0x / H y hextetos IPv6 de 16 bits.');
              });
            });
          });
        }
        paint();
      }

      if (conversions.length) renderConversion();
      else renderCheck();
    };

    // =========================================================================
    // 22. CURSO 3 M4 · ETHERNET FRAME & LLC/MAC INSPECTOR (`c3_frame_inspector`)
    // =========================================================================
    registry.c3_frame_inspector = function runC3FrameInspector(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const subItems = shuffle((spec.sublayerItems || []).map((it, i) => ({ ...it, uid: `fr_s_${i}` })), prevOrder.zones?.sub || null, (it) => it.uid);
      nextOrder.zones.sub = subItems.map((it) => it.uid);
      const frameBlocks = shuffle((spec.frameBlocks || []).map((b, i) => ({ ...b, uid: `fr_b_${i}` })), prevOrder.order?.fr || null, (b) => b.uid);
      nextOrder.order.fr = frameBlocks.map((b) => b.uid);
      const sizeChecks = shuffle((spec.sizeChecks || []).map((q, i) => {
        const qid = `${spec.id}_sz_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = sizeChecks.map((q) => q.qid);
      persistOrder();

      const totalSteps = 2 + sizeChecks.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Inspector Trama');
      emitStep(`Subcapas 1/${totalSteps}`);

      function renderSublayers() {
        const zones = spec.sublayerZones || [];
        const placements = {};
        let selectedUid = null;
        let checked = false;

        function paint() {
          const unassigned = subItems.filter((it) => !placements[it.uid]);
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 1 de ${totalSteps} · Subcapas IEEE 802.2 LLC vs 802.3 MAC y Dúplex</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Clasifica las funciones de las subcapas de Enlace de Datos (802.2 LLC y 802.3 MAC) y los modos CSMA/CD semidúplex vs dúplex completo.
            </p>
            <div class="token-pool">
              ${unassigned.length ? unassigned.map((it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${it.uid}">${esc(it.label)}</button>`).join('') : '<span style="color:var(--muted);font-size:0.86rem;">Todos los conceptos clasificados.</span>'}
            </div>
            <div class="zones-grid">
              ${zones.map((z) => {
                const placed = subItems.filter((it) => placements[it.uid] === z.id);
                return `<div class="zone-box" data-zone="${esc(z.id)}">
                  <div class="zone-title">${esc(z.label)}</div>
                  <div style="font-size:0.78rem;color:var(--muted);margin-bottom:8px;">${esc(z.hint)}</div>
                  <div style="display:flex;flex-wrap:wrap;gap:6px;">
                    ${placed.map((it) => `<button type="button" draggable="true" class="chip-item" data-uid="${it.uid}" ${checked ? 'disabled' : ''}>${esc(it.label)} ${checked ? (it.zone === z.id ? '✓' : '✕') : '✕'}</button>`).join('')}
                  </div>
                </div>`;
              }).join('')}
            </div>
            <div id="fr-sub-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="fr-sub-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar subcapas y dúplex</button>
            </div>
          `;
          stageBody.querySelectorAll('.chip-item[data-uid]').forEach((c) => {
            c.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', c.getAttribute('data-uid')));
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
          stageBody.querySelectorAll('.zone-box').forEach((box) => {
            box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('drag-over'); });
            box.addEventListener('dragleave', () => box.classList.remove('drag-over'));
            box.addEventListener('drop', (e) => {
              e.preventDefault();
              box.classList.remove('drag-over');
              if (checked) return;
              ensureStarted();
              const uid = e.dataTransfer.getData('text/plain');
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
          document.getElementById('fr-sub-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            const fixes = [];
            subItems.forEach((it) => {
              if (placements[it.uid] === it.zone) ok++;
              else fixes.push(`${it.label} → ${zones.find((z) => z.id === it.zone)?.label}`);
            });
            scoreAcc += (ok / subItems.length) * (100 / totalSteps);
            if (fixes.length === 0) recordCorrect('¡Subcapas LLC/MAC y modos dúplex dominados!');
            else recordWrong(`Acertaste ${ok}/${subItems.length} clasificaciones.`);
            updateHud(1, totalSteps, 'Inspector Trama');
            paint();
            document.getElementById('fr-sub-fb').innerHTML = `
              <div class="feedback-banner ${fixes.length === 0 ? 'ok' : 'bad'}">
                <strong>Resultado (${ok}/${subItems.length}):</strong>
                ${fixes.length ? esc(fixes.join(' · ')) : 'Diferenciaste perfectamente 802.2 LLC, 802.3 MAC, CSMA/CD y Dúplex Completo.'}
              </div>
              <div class="c2-next-row"><button type="button" id="fr-sub-next" class="btn btn-gold">Ensamblar los 6 bloques de trama →</button></div>
            `;
            document.getElementById('fr-sub-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 1;
              emitStep(`Trama 2/${totalSteps}`);
              renderFrameBlocks();
            });
          });
        }
        paint();
      }

      function renderFrameBlocks() {
        const slots = {}; // 0..5 -> uid
        let selectedUid = null;
        let checked = false;
        const slotMeta = [
          { pos: 0, bytes: '8 Bytes', hint: 'Sincronización inicial' },
          { pos: 1, bytes: '6 Bytes', hint: 'Destinatario L2' },
          { pos: 2, bytes: '6 Bytes', hint: 'Remitente L2' },
          { pos: 3, bytes: '2 Bytes', hint: '0x0800 / 0x86DD / 0x0806' },
          { pos: 4, bytes: '46–1500 Bytes', hint: 'Paquete encapsulado' },
          { pos: 5, bytes: '4 Bytes', hint: 'Detección de errores' },
        ];

        function paint() {
          const used = new Set(Object.values(slots));
          const remaining = frameBlocks.filter((b) => !used.has(b.uid));
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 2 de ${totalSteps} · Ensamblador de los 6 Campos de la Trama Ethernet</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Coloca los 6 bloques en orden exacto de izquierda a derecha según el tamaño en bytes de cada campo de la trama Ethernet IEEE 802.3 / II.
            </p>
            <div class="token-pool">
              ${remaining.length ? remaining.map((b) => `<button type="button" draggable="true" class="chip-item ${selectedUid === b.uid ? 'selected' : ''}" data-bid="${b.uid}">${esc(b.label)}</button>`).join('') : '<span style="color:var(--muted);font-size:0.86rem;">6/6 campos colocados. Presiona "Verificar trama Ethernet".</span>'}
            </div>
            <div class="frame6-grid">
              ${slotMeta.map((sm) => {
                const bid = slots[sm.pos];
                const obj = frameBlocks.find((x) => x.uid === bid);
                const cls = checked ? (obj && obj.pos === sm.pos ? 'slot-ok' : 'slot-bad') : '';
                return `
                  <div class="frame6-slot ${cls}" data-fpos="${sm.pos}">
                    <div>
                      <div class="frame6-bytes">${esc(sm.bytes)}</div>
                      <div style="font-size:0.74rem;color:var(--muted);">${esc(sm.hint)}</div>
                    </div>
                    ${obj ? `<button type="button" class="chip-item" data-frem="${sm.pos}" ${checked ? 'disabled' : ''}>${esc(obj.label)} ✕</button>` : '<span class="osi-placeholder">Campo ' + (sm.pos + 1) + '</span>'}
                  </div>
                `;
              }).join('')}
            </div>
            <div id="fr-blk-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="fr-blk-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Limpiar trama</button>
              <button type="button" id="fr-blk-check" class="btn btn-primary" ${remaining.length > 0 || checked ? 'disabled' : ''}>Verificar trama Ethernet</button>
            </div>
          `;
          stageBody.querySelectorAll('[data-bid]').forEach((b) => {
            b.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', b.getAttribute('data-bid')));
            b.addEventListener('click', (e) => {
              if (checked) return;
              ensureStarted();
              e.stopPropagation();
              const bid = b.getAttribute('data-bid');
              selectedUid = selectedUid === bid ? null : bid;
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('[data-frem]').forEach((b) => {
            b.addEventListener('click', (e) => {
              if (checked) return;
              ensureStarted();
              e.stopPropagation();
              delete slots[Number(b.getAttribute('data-frem'))];
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('.frame6-slot').forEach((sl) => {
            sl.addEventListener('dragover', (e) => { e.preventDefault(); sl.classList.add('drag-over'); });
            sl.addEventListener('dragleave', () => sl.classList.remove('drag-over'));
            sl.addEventListener('drop', (e) => {
              e.preventDefault();
              sl.classList.remove('drag-over');
              if (checked) return;
              ensureStarted();
              const bid = e.dataTransfer.getData('text/plain');
              const pos = Number(sl.getAttribute('data-fpos'));
              if (bid) {
                Object.keys(slots).forEach((k) => { if (slots[k] === bid) delete slots[k]; });
                slots[pos] = bid;
                selectedUid = null;
                sfx.click();
                paint();
              }
            });
            sl.addEventListener('click', () => {
              if (checked || !selectedUid) return;
              ensureStarted();
              const pos = Number(sl.getAttribute('data-fpos'));
              Object.keys(slots).forEach((k) => { if (slots[k] === selectedUid) delete slots[k]; });
              slots[pos] = selectedUid;
              selectedUid = null;
              sfx.click();
              paint();
            });
          });
          document.getElementById('fr-blk-reset').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            Object.keys(slots).forEach((k) => delete slots[k]);
            selectedUid = null;
            sfx.click();
            paint();
          });
          document.getElementById('fr-blk-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            for (let p = 0; p < 6; p++) {
              const obj = frameBlocks.find((x) => x.uid === slots[p]);
              if (obj && obj.pos === p) ok++;
            }
            scoreAcc += (ok / 6) * (100 / totalSteps);
            if (ok === 6) recordCorrect('¡Trama Ethernet armada exactamente de Preámbulo+SFD hasta FCS!');
            else recordWrong(`Acertaste ${ok}/6 posiciones de la trama Ethernet.`);
            updateHud(2, totalSteps, 'Inspector Trama');
            paint();
            document.getElementById('fr-blk-fb').innerHTML = `
              <div class="feedback-banner ${ok === 6 ? 'ok' : 'bad'}">
                <strong>Trama (${ok}/6 bloques):</strong> Preámbulo+SFD (8B) | MAC Dest (6B) | MAC Orig (6B) | Tipo (2B: 0x0800 IPv4, 0x86DD IPv6, 0x0806 ARP) | Datos (46–1500B) | FCS (4B).
              </div>
              <div class="c2-next-row"><button type="button" id="fr-blk-next" class="btn btn-gold">Validar tamaños (64–1518B, Runt y Jumbo) →</button></div>
            `;
            document.getElementById('fr-blk-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 2;
              emitStep(`Tamaños 3/${totalSteps}`);
              renderSizeCheck();
            });
          });
        }
        paint();
      }

      function renderSizeCheck() {
        const q = sizeChecks[stepIdx - 2];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · Validador de Tamaños Ethernet</div>
          ${q.evidence ? `<div class="case-evidence mono">${esc(q.evidence)}</div>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="fr-sz-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Tamaño Ethernet validado correctamente.'); }
            else recordWrong('Recuerda: tamaño válido 64–1518 bytes; <64B = runt/fragmento; >1500B payload = Jumbo.');
            updateHud(stepIdx + 1, totalSteps, 'Inspector Trama');
            document.getElementById('fr-sz-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="fr-sz-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente telemetría →' : 'Finalizar Inspector'}</button></div>
            `;
            document.getElementById('fr-sz-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`Tamaños ${stepIdx + 1}/${totalSteps}`); renderSizeCheck(); }
              else finishActivity(scoreAcc, 'Dominaste subcapas LLC/MAC, dúplex, los 6 bloques de trama y límites 64–1518 bytes.');
            });
          });
        });
      }

      renderSublayers();
    };

    // =========================================================================
    // 23. CURSO 3 M4 · 4-PORT CAM SWITCH + 5-MIN TIMER SIMULATOR (`c3_cam_switch_sim`)
    // =========================================================================
    registry.c3_cam_switch_sim = function runC3CamSwitchSim(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const ports = spec.ports || [
        { p: 'P1', host: 'PC-A', mac: '00-0A' },
        { p: 'P2', host: 'PC-B', mac: '00-0B' },
        { p: 'P3', host: 'PC-C / SW2', mac: '00-0C' },
        { p: 'P4', host: 'PC-D', mac: '00-0D' },
      ];
      const frameSteps = spec.frameSteps || [];
      const agingChecks = shuffle((spec.agingChecks || []).map((q, i) => {
        const qid = `${spec.id}_ag_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.cases || null, (q) => q.qid);
      nextOrder.cases = agingChecks.map((q) => q.qid);
      persistOrder();

      const totalSteps = frameSteps.length + agingChecks.length;
      let idx = 0;
      let scoreAcc = 0;
      const camEntries = []; // { mac, port, timer }

      updateHud(0, totalSteps, 'Simulador CAM');
      emitStep(`CAM 1/${totalSteps}`);

      function upsertCam(mac, port, timerText) {
        const found = camEntries.find((e) => e.mac === mac);
        if (found) { found.port = port; found.timer = timerText || '5:00 (300 s)'; }
        else camEntries.push({ mac, port, timer: timerText || '5:00 (300 s)' });
      }

      function renderCamDiagram(inPort, srcMac, dstMac, glowPorts) {
        return `
          <div class="switch-lab-grid">
            <div class="switch-chassis">
              <div class="switch-title">SWITCH CISCO 4 PUERTOS · MEMORIA CAM (AGING 5 MIN)</div>
              <div class="switch-ports">
                ${ports.map((po) => {
                  const isSrc = po.p === inPort;
                  const isGlow = (glowPorts || []).includes(po.p);
                  return `<div class="sw-port ${isSrc ? 'sw-in' : ''} ${isGlow ? 'sw-out' : ''}">
                    <div class="sw-port-num">${esc(po.p)}</div>
                    <div class="sw-port-host">${esc(po.host)}</div>
                    <div class="sw-port-mac mono">${esc(po.mac)}</div>
                  </div>`;
                }).join('')}
              </div>
              ${srcMac ? `
                <div class="switch-frame-bar">
                  <span><strong>Entra por ${esc(inPort)}:</strong></span>
                  <span class="mono">MAC Orig: <strong>${esc(srcMac)}</strong></span>
                  <span class="mono">MAC Dest: <strong>${esc(dstMac)}</strong></span>
                </div>
              ` : ''}
            </div>
            <div class="cam-table-box">
              <div class="cam-title">Tabla CAM Actual (MAC → Puerto · Temporizador 5 min)</div>
              ${camEntries.length
                ? `<table class="cam-table"><thead><tr><th>MAC</th><th>Puerto</th><th>Timer</th></tr></thead><tbody>${camEntries.map((e) => `<tr><td class="mono">${esc(e.mac)}</td><td class="mono"><strong>${esc(e.port)}</strong></td><td class="mono">${esc(e.timer)}</td></tr>`).join('')}</tbody></table>`
                : '<div style="font-size:0.84rem;color:var(--muted);padding:10px 0;">Tabla CAM vacía (sin entradas aprendidas aún).</div>'}
            </div>
          </div>
        `;
      }

      function renderFrameStep() {
        const st = frameSteps[idx];
        let pickedLearn = '';
        let pickedAction = '';
        let submitted = false;

        function paint(glowPorts = []) {
          stageBody.innerHTML = `
            <div class="c2-kicker">Paso ${idx + 1} de ${totalSteps} · ${esc(st.title)}</div>
            ${renderCamDiagram(st.inPort, st.srcMac, st.dstMac, glowPorts)}
            <div class="switch-controls">
              <div>
                <div class="switch-q-label">1. ¿Qué aprende o actualiza el Switch en su Tabla CAM?</div>
                <div class="analyzer-chip-grid">
                  ${[
                    { k: `${st.srcMac}->${st.inPort}`, label: `Registra/reinicia ${st.srcMac} → ${st.inPort} (Timer 5 min)` },
                    { k: `${st.dstMac}->${st.inPort}`, label: `Registra ${st.dstMac} → ${st.inPort}` },
                    { k: 'none', label: 'No modifica la tabla CAM' },
                  ].map((opt) => `<button type="button" class="analyzer-toggle ${pickedLearn === opt.k ? 'selected' : ''}" data-learn="${esc(opt.k)}" ${submitted ? 'disabled' : ''}>${esc(opt.label)}</button>`).join('')}
                </div>
              </div>
              <div>
                <div class="switch-q-label">2. ¿Cómo reenvía la trama destinada a <span class="mono">${esc(st.dstMac)}</span>?</div>
                <div class="analyzer-chip-grid">
                  ${[
                    { k: 'flood', label: `Inundación desconocida (por todos excepto ${st.inPort})` },
                    ...ports.filter((po) => po.p !== st.inPort).map((po) => ({ k: `fwd_${po.p}`, label: `Filtrar y reenviar directo solo a ${po.p}` })),
                  ].map((opt) => `<button type="button" class="analyzer-toggle ${pickedAction === opt.k ? 'selected' : ''}" data-act="${esc(opt.k)}" ${submitted ? 'disabled' : ''}>${esc(opt.label)}</button>`).join('')}
                </div>
              </div>
            </div>
            <div id="c3sw-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="c3sw-exec" class="btn btn-primary" ${submitted || !pickedLearn || !pickedAction ? 'disabled' : ''}>Ejecutar conmutación</button>
            </div>
          `;
          stageBody.querySelectorAll('[data-learn]').forEach((b) => {
            b.addEventListener('click', () => {
              if (submitted) return;
              ensureStarted();
              pickedLearn = b.getAttribute('data-learn');
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('[data-act]').forEach((b) => {
            b.addEventListener('click', () => {
              if (submitted) return;
              ensureStarted();
              pickedAction = b.getAttribute('data-act');
              sfx.click();
              paint();
            });
          });
          document.getElementById('c3sw-exec').addEventListener('click', () => {
            if (submitted) return;
            ensureStarted();
            submitted = true;
            const okLearn = pickedLearn === `${st.srcMac}->${st.inPort}`;
            const okAct = pickedAction === st.expectedAction;
            scoreAcc += (((okLearn ? 1 : 0) + (okAct ? 1 : 0)) / 2) * (100 / totalSteps);
            upsertCam(st.srcMac, st.inPort, '5:00 (300 s)');
            const outPorts = st.expectedAction === 'flood'
              ? ports.map((x) => x.p).filter((p) => p !== st.inPort)
              : [st.expectedAction.replace('fwd_', '')];
            if (okLearn && okAct) recordCorrect('¡Aprendizaje CAM y reenvío exactos!');
            else recordWrong('Recuerda: el switch siempre aprende la MAC origen y filtra si ya conoce la MAC destino.');
            updateHud(idx + 1, totalSteps, 'Simulador CAM');
            paint(outPorts);
            document.getElementById('c3sw-fb').innerHTML = `
              <div class="feedback-banner ${okLearn && okAct ? 'ok' : 'bad'}">
                <strong>${okLearn && okAct ? '✓ Correcto:' : '✗ Revisa:'}</strong> ${esc(st.explanation)}
              </div>
              <div class="c2-next-row"><button type="button" id="c3sw-next" class="btn btn-gold">${idx + 1 < totalSteps ? 'Siguiente evento →' : 'Finalizar simulador'}</button></div>
            `;
            document.getElementById('c3sw-next').addEventListener('click', () => {
              sfx.click();
              idx++;
              if (idx < frameSteps.length) { emitStep(`CAM ${idx + 1}/${totalSteps}`); renderFrameStep(); }
              else if (idx < totalSteps) {
                // Seed multi-MAC downstream port scenario if applicable
                if (agingChecks[0]?.seedCam) {
                  agingChecks[0].seedCam.forEach((e) => upsertCam(e.mac, e.port, e.timer));
                }
                emitStep(`CAM ${idx + 1}/${totalSteps}`);
                renderAgingStep();
              } else {
                finishActivity(scoreAcc, 'Operaste la tabla CAM de 4 puertos y el temporizador de 5 minutos.');
              }
            });
          });
        }
        paint();
      }

      function renderAgingStep() {
        const q = agingChecks[idx - frameSteps.length];
        if (q.applyCam) {
          q.applyCam.forEach((e) => upsertCam(e.mac, e.port, e.timer));
        }
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Paso ${idx + 1} de ${totalSteps} · ${esc(q.topic || 'Múltiples MAC y Timer de 5 Minutos')}</div>
          ${renderCamDiagram(null, null, null, [])}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="c3sw-q-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Análisis de tabla CAM acertado.'); }
            else recordWrong('Recuerda: un puerto conectado a otro switch almacena múltiples MAC y cada entrada expira a los 5 min sin tráfico.');
            updateHud(idx + 1, totalSteps, 'Simulador CAM');
            document.getElementById('c3sw-q-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="c3sw-q-next" class="btn btn-gold">${idx + 1 < totalSteps ? 'Siguiente caso CAM →' : 'Finalizar simulador CAM'}</button></div>
            `;
            document.getElementById('c3sw-q-next').addEventListener('click', () => {
              sfx.click();
              idx++;
              if (idx < totalSteps) { emitStep(`CAM ${idx + 1}/${totalSteps}`); renderAgingStep(); }
              else finishActivity(scoreAcc, 'Dominaste la tabla CAM de 4 puertos, múltiples MAC por puerto y el temporizador de 5 minutos.');
            });
          });
        });
      }

      if (frameSteps.length) renderFrameStep();
      else renderAgingStep();
    };

    // =========================================================================
    // 24. CURSO 3 M5 · IPV4 20-BYTE HEADER CONSTRUCTOR (`c3_ipv4_header_builder`)
    // =========================================================================
    registry.c3_ipv4_header_builder = function runC3Ipv4HeaderBuilder(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const fieldsMeta = spec.fields || [];
      const chips = shuffle(fieldsMeta.map((f, i) => ({ ...f, uid: `h4_${f.id || i}` })), prevOrder.order?.h4 || null, (f) => f.uid);
      nextOrder.order.h4 = chips.map((f) => f.uid);

      const checks = shuffle((spec.checks || []).map((q, i) => {
        const qid = `${spec.id}_hq4_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = checks.map((q) => q.qid);
      persistOrder();

      const totalSteps = 1 + checks.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Encabezado IPv4');
      emitStep(`IPv4 1/${totalSteps}`);

      function renderHeaderGrid() {
        const slots = {}; // pos 0..N-1 -> uid
        let selectedUid = null;
        let checked = false;

        function paint() {
          const used = new Set(Object.values(slots));
          const remaining = chips.filter((c) => !used.has(c.uid));
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 1 de ${totalSteps} · Constructor del Encabezado IPv4 (20 Bytes / Filas de 32 Bits)</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Ubica cada campo oficial del encabezado IPv4 según su posición y tamaño en bits (de arriba hacia abajo, izquierda a derecha).
            </p>
            <div class="token-pool">
              ${remaining.length
                ? remaining.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedUid === c.uid ? 'selected' : ''}" data-hid="${c.uid}">${esc(c.label)}</button>`).join('')
                : `<span style="color:var(--muted);font-size:0.86rem;">${fieldsMeta.length}/${fieldsMeta.length} campos colocados. Presiona "Verificar encabezado IPv4".</span>`}
            </div>
            <div class="hdr20-grid">
              ${fieldsMeta.map((fm, pos) => {
                const uid = slots[pos];
                const obj = chips.find((x) => x.uid === uid);
                const cls = checked ? (obj && obj.pos === pos ? 'slot-ok' : 'slot-bad') : '';
                return `
                  <div class="hdr20-slot span-${fm.span || 2} ${cls}" data-hpos="${pos}">
                    <div>
                      <div class="hdr20-bits">${esc(fm.bits)}</div>
                      <div style="font-size:0.74rem;color:var(--muted);">${esc(fm.hint)}</div>
                    </div>
                    ${obj ? `<button type="button" class="chip-item" data-hrem="${pos}" ${checked ? 'disabled' : ''}>${esc(obj.label)} ${checked ? (obj.pos === pos ? '✓' : '✕') : '✕'}</button>` : `<span class="osi-placeholder">Campo ${pos + 1}</span>`}
                  </div>
                `;
              }).join('')}
            </div>
            <div id="h4-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="h4-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Limpiar diagrama</button>
              <button type="button" id="h4-check" class="btn btn-primary" ${remaining.length > 0 || checked ? 'disabled' : ''}>Verificar encabezado IPv4</button>
            </div>
          `;

          stageBody.querySelectorAll('[data-hid]').forEach((b) => {
            b.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', b.getAttribute('data-hid')));
            b.addEventListener('click', (e) => {
              if (checked) return;
              ensureStarted();
              e.stopPropagation();
              const uid = b.getAttribute('data-hid');
              selectedUid = selectedUid === uid ? null : uid;
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('[data-hrem]').forEach((b) => {
            b.addEventListener('click', (e) => {
              if (checked) return;
              ensureStarted();
              e.stopPropagation();
              delete slots[Number(b.getAttribute('data-hrem'))];
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('.hdr20-slot').forEach((sl) => {
            sl.addEventListener('dragover', (e) => { e.preventDefault(); sl.classList.add('drag-over'); });
            sl.addEventListener('dragleave', () => sl.classList.remove('drag-over'));
            sl.addEventListener('drop', (e) => {
              e.preventDefault();
              sl.classList.remove('drag-over');
              if (checked) return;
              ensureStarted();
              const uid = e.dataTransfer.getData('text/plain');
              const pos = Number(sl.getAttribute('data-hpos'));
              if (uid) {
                Object.keys(slots).forEach((k) => { if (slots[k] === uid) delete slots[k]; });
                slots[pos] = uid;
                selectedUid = null;
                sfx.click();
                paint();
              }
            });
            sl.addEventListener('click', () => {
              if (checked || !selectedUid) return;
              ensureStarted();
              const pos = Number(sl.getAttribute('data-hpos'));
              Object.keys(slots).forEach((k) => { if (slots[k] === selectedUid) delete slots[k]; });
              slots[pos] = selectedUid;
              selectedUid = null;
              sfx.click();
              paint();
            });
          });
          document.getElementById('h4-reset').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            Object.keys(slots).forEach((k) => delete slots[k]);
            selectedUid = null;
            sfx.click();
            paint();
          });
          document.getElementById('h4-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            for (let p = 0; p < fieldsMeta.length; p++) {
              const obj = chips.find((x) => x.uid === slots[p]);
              if (obj && obj.pos === p) ok++;
            }
            scoreAcc += (ok / fieldsMeta.length) * (100 / totalSteps);
            if (ok === fieldsMeta.length) recordCorrect('¡Construiste perfectamente los 20 bytes del encabezado IPv4!');
            else recordWrong(`Acertaste ${ok}/${fieldsMeta.length} campos del encabezado IPv4.`);
            updateHud(1, totalSteps, 'Encabezado IPv4');
            paint();
            document.getElementById('h4-fb').innerHTML = `
              <div class="feedback-banner ${ok === fieldsMeta.length ? 'ok' : 'bad'}">
                <strong>Diagrama (${ok}/${fieldsMeta.length} exactos):</strong> Versión (0100) + IHL + DSCP/ECN + Longitud Total | ID + Flags/Offset | TTL + Protocolo (1=ICMP, 6=TCP, 17=UDP) + Checksum | IP Origen | IP Destino.
              </div>
              <div class="c2-next-row"><button type="button" id="h4-next" class="btn btn-gold">${checks.length ? 'Validar campos críticos →' : 'Finalizar'}</button></div>
            `;
            document.getElementById('h4-next').addEventListener('click', () => {
              sfx.click();
              if (checks.length) { stepIdx = 1; emitStep(`IPv4 2/${totalSteps}`); renderCheck(); }
              else finishActivity(scoreAcc, 'Construiste completamente el encabezado IPv4 de 20 bytes.');
            });
          });
        }
        paint();
      }

      function renderCheck() {
        const q = checks[stepIdx - 1];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(q.topic || 'Análisis IPv4')}</div>
          ${q.evidence ? `<div class="case-evidence mono">${esc(q.evidence)}</div>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="h4-q-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Campo IPv4 validado correctamente.'); }
            else recordWrong('Revisa Versión 0100, TTL, Checksum y códigos de Protocolo (1, 6, 17).');
            updateHud(stepIdx + 1, totalSteps, 'Encabezado IPv4');
            document.getElementById('h4-q-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="h4-q-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente análisis →' : 'Finalizar Constructor IPv4'}</button></div>
            `;
            document.getElementById('h4-q-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`IPv4 ${stepIdx + 1}/${totalSteps}`); renderCheck(); }
              else finishActivity(scoreAcc, 'Dominaste la arquitectura de 20 bytes del encabezado IPv4.');
            });
          });
        });
      }

      renderHeaderGrid();
    };

    // =========================================================================
    // 25. CURSO 3 M5 · IPV4 (20B) VS IPV6 (40B FIJOS) COMPARATOR (`c3_ipv6_comparator`)
    // =========================================================================
    registry.c3_ipv6_comparator = function runC3Ipv6Comparator(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const rows = shuffle((spec.comparisons || []).map((r, i) => ({ ...r, rid: `cmp6_${i}` })), prevOrder.cases || null, (r) => r.rid);
      nextOrder.cases = rows.map((r) => r.rid);
      const chipPool = shuffle(rows.map((r) => ({ uid: `chip_${r.rid}`, rid: r.rid, fate: r.ipv6Fate })), prevOrder.order?.cmp6 || null, (c) => c.uid);
      nextOrder.order.cmp6 = chipPool.map((c) => c.uid);

      const checks = shuffle((spec.checks || []).map((q, i) => {
        const qid = `${spec.id}_c6_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = checks.map((q) => q.qid);
      persistOrder();

      const totalSteps = 1 + checks.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'IPv4 vs IPv6');
      emitStep(`Comparador 1/${totalSteps}`);

      function renderMatrix() {
        const assigned = {}; // row rid -> chip uid
        let selectedChip = null;
        let checked = false;

        function paint() {
          const used = new Set(Object.values(assigned));
          const remaining = chipPool.filter((c) => !used.has(c.uid));
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 1 de ${totalSteps} · Comparador Estructural: IPv4 (20B) vs IPv6 (40B Fijos)</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Asocia cada campo o concepto de IPv4 con su evolución exacta en el encabezado simplificado de 40 bytes fijos de IPv6.
            </p>
            <div class="token-pool">
              ${remaining.length
                ? remaining.map((c) => `<button type="button" draggable="true" class="chip-item ${selectedChip === c.uid ? 'selected' : ''}" data-c6="${c.uid}">${esc(c.fate)}</button>`).join('')
                : `<span style="color:var(--muted);font-size:0.86rem;">${rows.length}/${rows.length} correspondencias asignadas. Presiona "Verificar comparador".</span>`}
            </div>
            <div class="cmp6-grid">
              ${rows.map((r) => {
                const cid = assigned[r.rid];
                const obj = chipPool.find((x) => x.uid === cid);
                const isOk = obj && obj.rid === r.rid;
                const cls = checked ? (isOk ? 'ok' : 'bad') : '';
                return `
                  <div class="cmp6-card ${cls}" data-row="${r.rid}">
                    <div>
                      <div style="font-size:0.74rem;font-weight:800;color:var(--gold-dark);">${esc(r.category)}</div>
                      <strong style="color:var(--green-deep);">${esc(r.ipv4Field)}</strong>
                    </div>
                    <div class="pfx-slot" data-target="${r.rid}">
                      ${obj ? `<button type="button" class="chip-item" data-c6rem="${r.rid}" ${checked ? 'disabled' : ''}>${esc(obj.fate)} ${checked ? (isOk ? '✓' : '✕') : '✕'}</button>` : '<span class="osi-placeholder">Asignar transformación en IPv6</span>'}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
            <div id="c6-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="c6-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Limpiar</button>
              <button type="button" id="c6-check" class="btn btn-primary" ${remaining.length > 0 || checked ? 'disabled' : ''}>Verificar comparador</button>
            </div>
          `;

          stageBody.querySelectorAll('[data-c6]').forEach((b) => {
            b.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', b.getAttribute('data-c6')));
            b.addEventListener('click', (e) => {
              if (checked) return;
              ensureStarted();
              e.stopPropagation();
              const uid = b.getAttribute('data-c6');
              selectedChip = selectedChip === uid ? null : uid;
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('[data-c6rem]').forEach((b) => {
            b.addEventListener('click', (e) => {
              if (checked) return;
              ensureStarted();
              e.stopPropagation();
              delete assigned[b.getAttribute('data-c6rem')];
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('[data-target]').forEach((sl) => {
            sl.addEventListener('dragover', (e) => { e.preventDefault(); sl.classList.add('drag-over'); });
            sl.addEventListener('dragleave', () => sl.classList.remove('drag-over'));
            sl.addEventListener('drop', (e) => {
              e.preventDefault();
              sl.classList.remove('drag-over');
              if (checked) return;
              ensureStarted();
              const uid = e.dataTransfer.getData('text/plain');
              const rid = sl.getAttribute('data-target');
              if (uid) {
                Object.keys(assigned).forEach((k) => { if (assigned[k] === uid) delete assigned[k]; });
                assigned[rid] = uid;
                selectedChip = null;
                sfx.click();
                paint();
              }
            });
            sl.addEventListener('click', () => {
              if (checked || !selectedChip) return;
              ensureStarted();
              const rid = sl.getAttribute('data-target');
              Object.keys(assigned).forEach((k) => { if (assigned[k] === selectedChip) delete assigned[k]; });
              assigned[rid] = selectedChip;
              selectedChip = null;
              sfx.click();
              paint();
            });
          });
          document.getElementById('c6-reset').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            Object.keys(assigned).forEach((k) => delete assigned[k]);
            selectedChip = null;
            sfx.click();
            paint();
          });
          document.getElementById('c6-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            rows.forEach((r) => {
              const obj = chipPool.find((x) => x.uid === assigned[r.rid]);
              if (obj && obj.rid === r.rid) ok++;
            });
            scoreAcc += (ok / rows.length) * (100 / totalSteps);
            if (ok === rows.length) recordCorrect('¡Dominaste todas las transformaciones IPv4 → IPv6 (40B fijos)!');
            else recordWrong(`Acertaste ${ok}/${rows.length} transformaciones entre IPv4 e IPv6.`);
            updateHud(1, totalSteps, 'IPv4 vs IPv6');
            paint();
            document.getElementById('c6-fb').innerHTML = `
              <div class="feedback-banner ${ok === rows.length ? 'ok' : 'bad'}">
                <strong>Comparación (${ok}/${rows.length}):</strong> IPv6 conserva Versión (0110), renombra DS/TTL/Protocolo, agrega Etiqueta de flujo (20 bits) y traslada opciones a Encabezados de Extensión (EH).
              </div>
              <div class="c2-next-row"><button type="button" id="c6-next" class="btn btn-gold">Resolver casos de optimización IPv6 →</button></div>
            `;
            document.getElementById('c6-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 1;
              emitStep(`IPv6 ${stepIdx + 1}/${totalSteps}`);
              renderCheck();
            });
          });
        }
        paint();
      }

      function renderCheck() {
        const q = checks[stepIdx - 1];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(q.topic || 'Arquitectura IPv6 40B')}</div>
          ${q.evidence ? `<div class="case-evidence">${esc(q.evidence)}</div>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="c6-q-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Análisis de IPv6 correcto.'); }
            else recordWrong('Recuerda que IPv6 delega verificación a L2/L4 y fragmentación al origen usando Encabezados de Extensión (EH).');
            updateHud(stepIdx + 1, totalSteps, 'IPv4 vs IPv6');
            document.getElementById('c6-q-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="c6-q-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente análisis →' : 'Finalizar Comparador'}</button></div>
            `;
            document.getElementById('c6-q-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`IPv6 ${stepIdx + 1}/${totalSteps}`); renderCheck(); }
              else finishActivity(scoreAcc, 'Comparaste IPv4 (20B) vs IPv6 (40B fijos), Etiqueta de Flujo y Encabezados de Extensión (EH).');
            });
          });
        });
      }

      renderMatrix();
    };

    // =========================================================================
    // 26. CURSO 3 M6 · PREFIXES /8 TO /30 INTERACTIVE TABLE (`c3_prefix_table`)
    // =========================================================================
    registry.c3_prefix_table = function runC3PrefixTable(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const rows = spec.rows || [];
      const maskPool = shuffle(rows.map((r, i) => ({ uid: `mk_${i}`, prefix: r.prefix, mask: r.mask })), prevOrder.order?.pfx || null, (m) => m.uid);
      nextOrder.order.pfx = maskPool.map((m) => m.uid);

      const checks = shuffle((spec.checks || []).map((q, i) => {
        const qid = `${spec.id}_pfq_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = checks.map((q) => q.qid);
      persistOrder();

      const totalSteps = 1 + checks.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Tabla Prefijos');
      emitStep(`Prefijos 1/${totalSteps}`);

      function renderTable() {
        const placed = {}; // prefix -> uid
        let selectedUid = null;
        let checked = false;

        function paint() {
          const used = new Set(Object.values(placed));
          const remaining = maskPool.filter((m) => !used.has(m.uid));
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 1 de ${totalSteps} · Tabla Interactiva de Prefijos CIDR (/8 a /30)</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Empareja cada longitud de prefijo (<span class="mono">/8</span> a <span class="mono">/30</span>) con su máscara decimal con puntos exacta y observa sus bits de red.
            </p>
            <div class="token-pool">
              ${remaining.length
                ? remaining.map((m) => `<button type="button" draggable="true" class="chip-item mono ${selectedUid === m.uid ? 'selected' : ''}" data-mk="${m.uid}">${esc(m.mask)}</button>`).join('')
                : `<span style="color:var(--muted);font-size:0.86rem;">${rows.length}/${rows.length} máscaras colocadas. Presiona "Verificar tabla CIDR".</span>`}
            </div>
            <div class="pfx-matrix">
              ${rows.map((r) => {
                const cid = placed[r.prefix];
                const obj = maskPool.find((x) => x.uid === cid);
                const isOk = obj && obj.prefix === r.prefix;
                const cls = checked ? (isOk ? 'ok' : 'bad') : '';
                return `
                  <div class="pfx-row ${cls}">
                    <strong class="mono" style="font-size:1.05rem;color:var(--green-deep);">${esc(r.prefix)}</strong>
                    <div class="pfx-slot" data-pfx="${esc(r.prefix)}">
                      ${obj ? `<button type="button" class="chip-item mono" data-mrem="${esc(r.prefix)}" ${checked ? 'disabled' : ''}>${esc(obj.mask)} ${checked ? (isOk ? '✓' : '✕') : '✕'}</button>` : '<span class="osi-placeholder">Colocar máscara decimal</span>'}
                    </div>
                    <span class="mono" style="font-size:0.78rem;color:var(--muted);text-align:right;">${esc(r.binHint)}</span>
                  </div>
                `;
              }).join('')}
            </div>
            <div id="pfx-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="pfx-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Limpiar tabla</button>
              <button type="button" id="pfx-check" class="btn btn-primary" ${remaining.length > 0 || checked ? 'disabled' : ''}>Verificar tabla CIDR</button>
            </div>
          `;

          stageBody.querySelectorAll('[data-mk]').forEach((b) => {
            b.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', b.getAttribute('data-mk')));
            b.addEventListener('click', (e) => {
              if (checked) return;
              ensureStarted();
              e.stopPropagation();
              const uid = b.getAttribute('data-mk');
              selectedUid = selectedUid === uid ? null : uid;
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('[data-mrem]').forEach((b) => {
            b.addEventListener('click', (e) => {
              if (checked) return;
              ensureStarted();
              e.stopPropagation();
              delete placed[b.getAttribute('data-mrem')];
              sfx.click();
              paint();
            });
          });
          stageBody.querySelectorAll('[data-pfx]').forEach((sl) => {
            sl.addEventListener('dragover', (e) => { e.preventDefault(); sl.classList.add('drag-over'); });
            sl.addEventListener('dragleave', () => sl.classList.remove('drag-over'));
            sl.addEventListener('drop', (e) => {
              e.preventDefault();
              sl.classList.remove('drag-over');
              if (checked) return;
              ensureStarted();
              const uid = e.dataTransfer.getData('text/plain');
              const pfx = sl.getAttribute('data-pfx');
              if (uid) {
                Object.keys(placed).forEach((k) => { if (placed[k] === uid) delete placed[k]; });
                placed[pfx] = uid;
                selectedUid = null;
                sfx.click();
                paint();
              }
            });
            sl.addEventListener('click', () => {
              if (checked || !selectedUid) return;
              ensureStarted();
              const pfx = sl.getAttribute('data-pfx');
              Object.keys(placed).forEach((k) => { if (placed[k] === selectedUid) delete placed[k]; });
              placed[pfx] = selectedUid;
              selectedUid = null;
              sfx.click();
              paint();
            });
          });
          document.getElementById('pfx-reset').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            Object.keys(placed).forEach((k) => delete placed[k]);
            selectedUid = null;
            sfx.click();
            paint();
          });
          document.getElementById('pfx-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            rows.forEach((r) => {
              const obj = maskPool.find((x) => x.uid === placed[r.prefix]);
              if (obj && obj.prefix === r.prefix) ok++;
            });
            scoreAcc += (ok / rows.length) * (100 / totalSteps);
            if (ok === rows.length) recordCorrect('¡Tabla completa /8 a /30 dominada!');
            else recordWrong(`Acertaste ${ok}/${rows.length} máscaras CIDR.`);
            updateHud(1, totalSteps, 'Tabla Prefijos');
            paint();
            document.getElementById('pfx-fb').innerHTML = `
              <div class="feedback-banner ${ok === rows.length ? 'ok' : 'bad'}">
                <strong>Resultado (${ok}/${rows.length}):</strong> Cada incremento del prefijo suma bits en 1 de izquierda a derecha (<span class="mono">.128, .192, .224, .240, .248, .252</span>).
              </div>
              <div class="c2-next-row"><button type="button" id="pfx-next" class="btn btn-gold">${checks.length ? 'Ir a retos rápidos de prefijos →' : 'Finalizar'}</button></div>
            `;
            document.getElementById('pfx-next').addEventListener('click', () => {
              sfx.click();
              if (checks.length) { stepIdx = 1; emitStep(`Reto ${stepIdx + 1}/${totalSteps}`); renderCheck(); }
              else finishActivity(scoreAcc, 'Dominaste la tabla oficial de prefijos /8 a /30 y sus máscaras decimales.');
            });
          });
        }
        paint();
      }

      function renderCheck() {
        const q = checks[stepIdx - 1];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(q.topic || 'Conversión CIDR')}</div>
          ${q.evidence ? `<div class="case-evidence mono">${esc(q.evidence)}</div>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="pfx-q-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Prefijo CIDR identificado.'); }
            else recordWrong('Cuenta la cantidad total de bits en 1 de la máscara para obtener el prefijo.');
            updateHud(stepIdx + 1, totalSteps, 'Tabla Prefijos');
            document.getElementById('pfx-q-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="pfx-q-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente reto →' : 'Finalizar Tabla'}</button></div>
            `;
            document.getElementById('pfx-q-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`Reto ${stepIdx + 1}/${totalSteps}`); renderCheck(); }
              else finishActivity(scoreAcc, 'Dominaste todos los prefijos /8 a /30 y su equivalencia decimal con puntos.');
            });
          });
        });
      }

      renderTable();
    };

    // =========================================================================
    // 27. CURSO 3 M6 · BITWISE ANDING SIMULATOR (`c3_anding_sim`)
    // =========================================================================
    registry.c3_anding_sim = function runC3AndingSim(ctx) {
      const { spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const truthRows = shuffle([
        { id: 't11', a: 1, b: 1, expected: 1 },
        { id: 't10', a: 1, b: 0, expected: 0 },
        { id: 't01', a: 0, b: 1, expected: 0 },
        { id: 't00', a: 0, b: 0, expected: 0 },
      ], prevOrder.order?.tr || null, (r) => r.id);
      nextOrder.order.tr = truthRows.map((r) => r.id);

      const official = spec.officialCase || {
        title: 'Ejemplo Oficial: 192.168.10.10 con 255.255.255.0',
        ip: '192.168.10.10',
        mask: '255.255.255.0',
        focusOctetIdx: 3,
        expectedNet: '192.168.10.0',
        prefix: '/24',
        explanation: 'Los primeros 3 octetos tienen máscara 255 (11111111) y permanecen igual; el 4.º octeto AND 00000000 da 0 → 192.168.10.0/24.',
      };
      const extraCases = shuffle((spec.exercises || []).map((ex, i) => ({ ...ex, eid: `and_${i}` })), prevOrder.cases || null, (ex) => ex.eid);
      nextOrder.cases = extraCases.map((ex) => ex.eid);
      persistOrder();

      const allCases = [official, ...extraCases];
      const totalSteps = 1 + allCases.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Operación AND');
      emitStep(`Tabla AND 1/${totalSteps}`);

      const toBin8Arr = (n) => Number(n).toString(2).padStart(8, '0').split('').map(Number);

      function renderTruthTable() {
        const answers = {};
        let checked = false;
        function paint() {
          const allSet = truthRows.every((r) => answers[r.id] === 0 || answers[r.id] === 1);
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 1 de ${totalSteps} · Tabla de Verdad Lógica AND</div>
            <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
              Antes de calcular redes, completa las 4 salidas de la puerta lógica <strong>AND</strong> (recuerda: solo <span class="mono">1 AND 1 = 1</span>).
            </p>
            <div class="and-truth-grid">
              ${truthRows.map((r) => {
                const v = answers[r.id];
                const cls = checked ? (v === r.expected ? 'ok' : 'bad') : '';
                return `
                  <div class="and-truth-cell ${cls}">
                    <div class="mono" style="font-weight:800;margin-bottom:8px;">${r.a} AND ${r.b} = ?</div>
                    <div style="display:flex;justify-content:center;gap:6px;">
                      <button type="button" class="and-bit-btn ${v === 0 ? 'is-one' : ''}" style="min-width:44px;" data-tid="${r.id}" data-val="0" ${checked ? 'disabled' : ''}>0</button>
                      <button type="button" class="and-bit-btn ${v === 1 ? 'is-one' : ''}" style="min-width:44px;" data-tid="${r.id}" data-val="1" ${checked ? 'disabled' : ''}>1</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
            <div id="and-t-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="and-t-check" class="btn btn-primary" ${!allSet || checked ? 'disabled' : ''}>Verificar tabla de verdad</button>
            </div>
          `;
          stageBody.querySelectorAll('[data-tid]').forEach((b) => {
            b.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              answers[b.getAttribute('data-tid')] = Number(b.getAttribute('data-val'));
              sfx.click();
              paint();
            });
          });
          document.getElementById('and-t-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            truthRows.forEach((r) => { if (answers[r.id] === r.expected) ok++; });
            scoreAcc += (ok / 4) * (100 / totalSteps);
            if (ok === 4) recordCorrect('¡Tabla de verdad AND perfecta (1 AND 1 = 1, resto 0)!');
            else recordWrong(`Acertaste ${ok}/4 filas. Solo 1 AND 1 produce 1.`);
            updateHud(1, totalSteps, 'Operación AND');
            paint();
            document.getElementById('and-t-fb').innerHTML = `
              <div class="feedback-banner ${ok === 4 ? 'ok' : 'bad'}">
                <strong>Regla AND (${ok}/4):</strong> 1 AND 1 = 1; cualquier entrada con 0 da como resultado 0.
              </div>
              <div class="c2-next-row"><button type="button" id="and-t-next" class="btn btn-gold">Simular 192.168.10.10 /24 →</button></div>
            `;
            document.getElementById('and-t-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 1;
              emitStep(`AND ${stepIdx + 1}/${totalSteps}`);
              renderAndExercise();
            });
          });
        }
        paint();
      }

      function renderAndExercise() {
        const ex = allCases[stepIdx - 1];
        const ipOcts = ex.ip.split('.').map(Number);
        const maskOcts = ex.mask.split('.').map(Number);
        const fIdx = Number(ex.focusOctetIdx ?? 3);
        const ipBits = toBin8Arr(ipOcts[fIdx]);
        const maskBits = toBin8Arr(maskOcts[fIdx]);
        const expBits = ipBits.map((b, i) => (b === 1 && maskBits[i] === 1 ? 1 : 0));
        const userBits = [0, 0, 0, 0, 0, 0, 0, 0];
        let submitted = false;
        let savedOctInputs = ['', '', '', ''];

        function paint() {
          const curBinVal = userBits.reduce((acc, b, i) => acc + (b ? (1 << (7 - i)) : 0), 0);
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(ex.title)}</div>
            <div class="scenario-prompt">
              Ejecuta AND bit a bit sobre el <strong>octeto ${fIdx + 1}.º</strong> (<span class="mono">${esc(ex.ip)}</span> con máscara <span class="mono">${esc(ex.mask)}</span>) y escribe la Dirección de Red resultante (${esc(ex.prefix)}):
            </div>
            <div class="and-stack">
              <div class="and-line">
                <strong style="font-size:0.8rem;">Host (${ipOcts[fIdx]})</strong>
                ${ipBits.map((b) => `<div class="and-bit-box mono tabular-nums">${b}</div>`).join('')}
                <span class="mono" style="text-align:right;font-weight:700;">=${ipOcts[fIdx]}</span>
              </div>
              <div class="and-line">
                <strong style="font-size:0.8rem;">Máscara (${maskOcts[fIdx]})</strong>
                ${maskBits.map((b) => `<div class="and-bit-box mono tabular-nums">${b}</div>`).join('')}
                <span class="mono" style="text-align:right;font-weight:700;">=${maskOcts[fIdx]}</span>
              </div>
              <div class="and-line" style="margin-top:8px;padding-top:8px;border-top:1.5px dashed var(--border-strong);">
                <strong style="font-size:0.8rem;color:var(--green-deep);">AND Bit a Bit</strong>
                ${userBits.map((b, i) => `<button type="button" class="and-bit-btn mono tabular-nums ${b ? 'is-one' : ''}" data-ab="${i}" ${submitted ? 'disabled' : ''}>${b}</button>`).join('')}
                <span class="mono tabular-nums" style="text-align:right;font-weight:900;color:var(--gold-dark);">=${curBinVal}</span>
              </div>
            </div>

            <div style="margin-top:12px;">
              <div style="font-size:0.84rem;font-weight:800;color:var(--green-deep);margin-bottom:6px;">Dirección de Red decimal completa:</div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                ${[0, 1, 2, 3].map((oi) => `
                  <input type="number" min="0" max="255" id="and-oct-${oi}" class="form-input mono tabular-nums" style="max-width:86px;text-align:center;font-weight:800;" value="${esc(savedOctInputs[oi])}" placeholder="0–255" ${submitted ? 'disabled' : ''} />${oi < 3 ? '<strong class="mono">.</strong>' : ''}
                `).join('')}
                <span class="mono" style="font-weight:800;color:var(--gold-dark);">${esc(ex.prefix)}</span>
              </div>
            </div>
            <div id="and-ex-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="and-ex-check" class="btn btn-primary" ${submitted ? 'disabled' : ''}>Verificar ANDing</button>
            </div>
          `;

          const readInputs = () => {
            for (let oi = 0; oi < 4; oi++) {
              const el = document.getElementById(`and-oct-${oi}`);
              if (el) savedOctInputs[oi] = el.value;
            }
          };

          stageBody.querySelectorAll('[data-ab]').forEach((b) => {
            b.addEventListener('click', () => {
              if (submitted) return;
              readInputs();
              ensureStarted();
              const bi = Number(b.getAttribute('data-ab'));
              userBits[bi] = userBits[bi] ? 0 : 1;
              sfx.click();
              paint();
            });
          });

          document.getElementById('and-ex-check').addEventListener('click', () => {
            if (submitted) return;
            readInputs();
            if (savedOctInputs.some((v) => String(v).trim() === '')) return;
            ensureStarted();
            submitted = true;
            const bitsOk = expBits.every((b, i) => userBits[i] === b);
            const userIp = savedOctInputs.map((v) => String(Number(v.trim()))).join('.');
            const ipOk = userIp === ex.expectedNet;
            const earned = ((bitsOk ? 0.5 : 0) + (ipOk ? 0.5 : 0)) * (100 / totalSteps);
            scoreAcc += earned;
            if (bitsOk && ipOk) recordCorrect(`¡Exacto! ${ex.ip} AND ${ex.mask} = ${ex.expectedNet}${ex.prefix}.`);
            else recordWrong(`Se esperaba binario ${expBits.join('')} y red ${ex.expectedNet}.`);
            updateHud(stepIdx + 1, totalSteps, 'Operación AND');
            paint();
            document.getElementById('and-ex-fb').innerHTML = `
              <div class="feedback-banner ${bitsOk && ipOk ? 'ok' : 'bad'}">
                <strong>${bitsOk && ipOk ? '✓ Exacto:' : '✗ Revisa:'}</strong> Resultado bit a bit: <span class="mono">${expBits.join('')}</span> → Red: <span class="mono">${esc(ex.expectedNet)}${esc(ex.prefix)}</span>. ${esc(ex.explanation)}
              </div>
              <div class="c2-next-row"><button type="button" id="and-ex-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente cálculo AND →' : 'Finalizar Simulador AND'}</button></div>
            `;
            document.getElementById('and-ex-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`AND ${stepIdx + 1}/${totalSteps}`); renderAndExercise(); }
              else finishActivity(scoreAcc, 'Dominaste la tabla de verdad AND y el cálculo bit a bit de direcciones de red.');
            });
          });
        }
        paint();
      }

      renderTruthTable();
    };

    // =========================================================================
    // 28. CURSO 3 M6 · SUBNET RANGE CALCULATOR (`c3_subnet_range_calc`)
    // =========================================================================
    registry.c3_subnet_range_calc = function runC3SubnetRangeCalc(ctx) {
      const { spec, stageBody, esc, shuffle, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const pool = shuffle((spec.subnets || []).map((s, i) => ({ ...s, sid: `sr_${i}` })), prevOrder.cases || null, (s) => s.sid).slice(0, spec.pickCount || 4);
      nextOrder.cases = pool.map((s) => s.sid);
      persistOrder();

      let idx = 0;
      let scoreAcc = 0;
      updateHud(0, pool.length, 'Calculador Subred');
      emitStep(`Subred 1/${pool.length}`);

      function renderSubnet() {
        const s = pool[idx];
        let submitted = false;
        stageBody.innerHTML = `
          <div class="c2-kicker">Subred ${idx + 1} de ${pool.length} · ${esc(s.title)}</div>
          <div class="case-evidence mono">IP de referencia: <strong>${esc(s.hostCidr)}</strong> · Máscara: <strong>${esc(s.mask)}</strong> (${s.hostBits} bits de host → 2^${s.hostBits}-2 = ${Math.pow(2, s.hostBits) - 2} hosts útiles)</div>
          <div class="scenario-prompt">Calcula e ingresa las 4 direcciones clave de esta subred en formato decimal con puntos:</div>
          <div class="subrange-grid">
            <div class="subrange-card">
              <label for="sr-net" style="font-weight:800;font-size:0.85rem;display:block;margin-bottom:4px;">1. Dirección de Red</label>
              <input type="text" id="sr-net" class="form-input mono tabular-nums" placeholder="ej. 192.168.10.0" />
            </div>
            <div class="subrange-card">
              <label for="sr-first" style="font-weight:800;font-size:0.85rem;display:block;margin-bottom:4px;">2. Primera IP Útil (Red + 1)</label>
              <input type="text" id="sr-first" class="form-input mono tabular-nums" placeholder="ej. 192.168.10.1" />
            </div>
            <div class="subrange-card">
              <label for="sr-last" style="font-weight:800;font-size:0.85rem;display:block;margin-bottom:4px;">3. Última IP Útil (Broadcast - 1)</label>
              <input type="text" id="sr-last" class="form-input mono tabular-nums" placeholder="ej. 192.168.10.254" />
            </div>
            <div class="subrange-card">
              <label for="sr-bcast" style="font-weight:800;font-size:0.85rem;display:block;margin-bottom:4px;">4. Dirección de Broadcast</label>
              <input type="text" id="sr-bcast" class="form-input mono tabular-nums" placeholder="ej. 192.168.10.255" />
            </div>
          </div>
          <div id="sr-fb"></div>
          <div class="c2-next-row">
            <button type="button" id="sr-check" class="btn btn-primary">Verificar 4 direcciones</button>
          </div>
        `;

        const fields = [
          { el: document.getElementById('sr-net'), exp: s.net },
          { el: document.getElementById('sr-first'), exp: s.first },
          { el: document.getElementById('sr-last'), exp: s.last },
          { el: document.getElementById('sr-bcast'), exp: s.bcast },
        ];
        const btn = document.getElementById('sr-check');

        function verify() {
          if (submitted) return;
          if (fields.some((f) => !f.el.value.trim())) return;
          ensureStarted();
          submitted = true;
          btn.disabled = true;
          let hits = 0;
          fields.forEach((f) => {
            const val = f.el.value.trim();
            f.el.disabled = true;
            if (val === f.exp) { hits++; f.el.style.borderColor = 'var(--success)'; }
            else f.el.style.borderColor = 'var(--error)';
          });
          scoreAcc += (hits / 4) * (100 / pool.length);
          if (hits === 4) recordCorrect(`¡Subred ${s.net} perfecta (Red, 1.ª, Última y Broadcast)!`);
          else recordWrong(`Acertaste ${hits}/4 direcciones de la subred.`);
          updateHud(idx + 1, pool.length, 'Calculador Subred');
          document.getElementById('sr-fb').innerHTML = `
            <div class="feedback-banner ${hits === 4 ? 'ok' : 'bad'}">
              <strong>Resultado (${hits}/4):</strong> Red <span class="mono">${esc(s.net)}</span> | 1.ª <span class="mono">${esc(s.first)}</span> | Última <span class="mono">${esc(s.last)}</span> | Broadcast <span class="mono">${esc(s.bcast)}</span>. ${esc(s.explanation)}
            </div>
            <div class="c2-next-row"><button type="button" id="sr-next" class="btn btn-gold">${idx + 1 < pool.length ? 'Siguiente subred →' : 'Finalizar Calculador'}</button></div>
          `;
          document.getElementById('sr-next').addEventListener('click', () => {
            sfx.click();
            idx++;
            if (idx < pool.length) { emitStep(`Subred ${idx + 1}/${pool.length}`); renderSubnet(); }
            else finishActivity(scoreAcc, 'Calculaste Red, Primera IP, Última IP y Broadcast en múltiples subredes.');
          });
        }

        btn.addEventListener('click', verify);
        fields.forEach((f) => {
          f.el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); verify(); } });
        });
      }

      renderSubnet();
    };

    // =========================================================================
    // 29. CURSO 3 M7 · ARP REQUEST/REPLY & LOCAL VS REMOTE (`c3_arp_flow_seq`)
    // =========================================================================
    registry.c3_arp_flow_seq = function runC3ArpFlowSeq(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const seqSteps = (spec.sequenceSteps || []).map((t, i) => ({ id: `asq_${i}`, idx: i, label: t }));
      const shuffledSeq = shuffle(seqSteps, prevOrder.order?.arpseq || null, (s) => s.id);
      nextOrder.order.arpseq = shuffledSeq.map((s) => s.id);

      const cases = shuffle((spec.localRemoteCases || []).map((q, i) => {
        const qid = `${spec.id}_lr_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.cases || null, (q) => q.qid);
      nextOrder.cases = cases.map((q) => q.qid);
      persistOrder();

      const totalSteps = 1 + cases.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Flujo ARP');
      emitStep(`Secuencia ARP 1/${totalSteps}`);

      function renderSequence() {
        let pool = shuffledSeq.slice();
        const placed = [];
        let checked = false;

        function paint() {
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 1 de ${totalSteps} · Secuencia ARP Request (0x0806) / ARP Reply</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Ordena los pasos del proceso ARP encapsulado directamente en Ethernet (<span class="mono">Tipo 0x0806</span>, broadcast <span class="mono">FF-FF-FF-FF-FF-FF</span>, <strong>sin encabezado IPv4</strong>):
            </p>
            <div class="token-pool">
              ${pool.length ? pool.map((s) => `<button type="button" class="chip-item" data-apick="${s.id}" ${checked ? 'disabled' : ''}>${esc(s.label)}</button>`).join('') : '<span style="font-size:0.85rem;color:var(--muted);">Todos los pasos ordenados. Presiona "Verificar secuencia ARP".</span>'}
            </div>
            <div class="zones-grid" style="grid-template-columns:1fr;">
              <div class="zone-box" style="min-height:110px;">
                <div class="zone-title">Secuencia Ordenada (1 → ${seqSteps.length})</div>
                <div style="display:grid;gap:6px;">
                  ${placed.length ? placed.map((s, i) => `<button type="button" class="chip-item" data-arem="${i}" ${checked ? 'disabled' : ''}><strong>${i + 1}.</strong> ${esc(s.label)} ${checked ? (s.idx === i ? '✓' : '✕') : '✕'}</button>`).join('') : '<span style="font-size:0.82rem;color:var(--muted);">Haz clic arriba en cada paso en orden...</span>'}
                </div>
              </div>
            </div>
            <div id="af-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="af-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar orden</button>
              <button type="button" id="af-check" class="btn btn-primary" ${pool.length > 0 || checked ? 'disabled' : ''}>Verificar secuencia ARP</button>
            </div>
          `;
          stageBody.querySelectorAll('[data-apick]').forEach((b) => {
            b.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              const sid = b.getAttribute('data-apick');
              const item = pool.find((x) => x.id === sid);
              if (item) { pool = pool.filter((x) => x.id !== sid); placed.push(item); sfx.click(); paint(); }
            });
          });
          stageBody.querySelectorAll('[data-arem]').forEach((b) => {
            b.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              const rmIdx = Number(b.getAttribute('data-arem'));
              const [item] = placed.splice(rmIdx, 1);
              if (item) { pool.push(item); sfx.click(); paint(); }
            });
          });
          document.getElementById('af-reset').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pool = shuffledSeq.slice();
            placed.length = 0;
            sfx.click();
            paint();
          });
          document.getElementById('af-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            placed.forEach((s, i) => { if (s.idx === i) ok++; });
            scoreAcc += (ok / seqSteps.length) * (100 / totalSteps);
            if (ok === seqSteps.length) recordCorrect('¡Secuencia ARP (0x0806) perfecta!');
            else recordWrong(`Acertaste ${ok}/${seqSteps.length} posiciones en el flujo ARP.`);
            updateHud(1, totalSteps, 'Flujo ARP');
            paint();
            document.getElementById('af-fb').innerHTML = `
              <div class="feedback-banner ${ok === seqSteps.length ? 'ok' : 'bad'}">
                <strong>Secuencia (${ok}/${seqSteps.length}):</strong> ARP viaja directo en Ethernet (0x0806) sin encabezado IPv4; el Request usa broadcast FF-FF-FF-FF-FF-FF y el Reply responde en unicast.
              </div>
              <div class="c2-next-row"><button type="button" id="af-next" class="btn btn-gold">Resolver casos Local vs Remoto →</button></div>
            `;
            document.getElementById('af-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 1;
              emitStep(`Local/Remoto 2/${totalSteps}`);
              renderLocalRemoteCase();
            });
          });
        }
        paint();
      }

      function renderLocalRemoteCase() {
        const q = cases[stepIdx - 1];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(q.topic || 'ARP Local vs Remoto')}</div>
          ${q.evidence ? `<div class="case-evidence mono">${esc(q.evidence)}</div>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="af-q-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Destino ARP identificado correctamente.'); }
            else recordWrong('Si la IP destino es remota, ARP busca la MAC del Default Gateway; si es local, la del host.');
            updateHud(stepIdx + 1, totalSteps, 'Flujo ARP');
            document.getElementById('af-q-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="af-q-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente caso →' : 'Finalizar Flujo ARP'}</button></div>
            `;
            document.getElementById('af-q-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`Local/Remoto ${stepIdx + 1}/${totalSteps}`); renderLocalRemoteCase(); }
              else finishActivity(scoreAcc, 'Dominaste ARP Request/Reply (0x0806 sin IPv4) y resolución local vs gateway predeterminado.');
            });
          });
        });
      }

      renderSequence();
    };

    // =========================================================================
    // 30. CURSO 3 M7 · SHOW IP ARP & ARP -A INSPECTOR (`c3_arp_cli_inspector`)
    // =========================================================================
    registry.c3_arp_cli_inspector = function runC3ArpCliInspector(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const checks = shuffle((spec.checks || []).map((q, i) => {
        const qid = `${spec.id}_cli_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = checks.map((q) => q.qid);
      persistOrder();

      let idx = 0;
      let scoreAcc = 0;
      updateHud(0, checks.length, 'Inspector ARP');
      emitStep(`ARP CLI 1/${checks.length}`);

      function renderItem() {
        const q = checks[idx];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Inspección ${idx + 1} de ${checks.length} · ${esc(q.topic || 'Tabla ARP Cisco IOS / Windows')}</div>
          ${q.terminalOutput ? `<div class="cli-terminal mono">${esc(q.terminalOutput)}</div>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="acli-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / checks.length; recordCorrect('Lectura de consola ARP correcta.'); }
            else recordWrong('Revisa columnas dynamic/static, interfaces show ip arp y caché 15–45s en Windows.');
            updateHud(idx + 1, checks.length, 'Inspector ARP');
            document.getElementById('acli-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="acli-next" class="btn btn-gold">${idx + 1 < checks.length ? 'Siguiente consola →' : 'Finalizar Inspector ARP'}</button></div>
            `;
            document.getElementById('acli-next').addEventListener('click', () => {
              sfx.click();
              idx++;
              if (idx < checks.length) { emitStep(`ARP CLI ${idx + 1}/${checks.length}`); renderItem(); }
              else finishActivity(scoreAcc, 'Interpretaste show ip arp, arp -a, entradas dynamic/static y caducidad 15–45s en Windows.');
            });
          });
        });
      }

      renderItem();
    };

    // =========================================================================
    // 31. CURSO 3 M7 · ARP SPOOFING & DAI CRISIS (`c3_arp_crisis`)
    // =========================================================================
    registry.c3_arp_crisis = function runC3ArpCrisis(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const stages = shuffle((spec.stages || []).map((q, i) => {
        const qid = `${spec.id}_cr_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = stages.map((q) => q.qid);
      persistOrder();

      let idx = 0;
      let scoreAcc = 0;
      updateHud(0, stages.length, 'Crisis ARP/DAI');
      emitStep(`Crisis 1/${stages.length}`);

      function renderDiagramBanner() {
        return `
          <div class="arp-spoof-diagram">
            <div class="arp-node-box">
              <div style="font-size:0.75rem;font-weight:800;color:var(--green-deep);">Router Gateway (G0/1 · Trusted)</div>
              <div class="mono">IP: <strong>192.168.1.1</strong></div>
              <div class="mono">MAC: <strong>00-0R</strong> (Legítima)</div>
            </div>
            <div class="arp-node-box">
              <div style="font-size:0.75rem;font-weight:800;color:var(--green-deep);">Host A Víctima (F0/1 · Untrusted)</div>
              <div class="mono">IP: 192.168.1.10 · MAC: 00-0A</div>
              <div style="font-size:0.76rem;color:var(--error);font-weight:700;margin-top:3px;">Caché contaminada: 192.168.1.1 → 00-0C</div>
            </div>
            <div class="arp-node-box attacker">
              <div style="font-size:0.75rem;font-weight:800;color:var(--error);">⚠️ Host C Atacante (F0/2 · Untrusted)</div>
              <div class="mono">IP: 192.168.1.50 · MAC: <strong>00-0C</strong></div>
              <div style="font-size:0.76rem;font-weight:700;margin-top:3px;">Emite ARP Reply falso: "192.168.1.1 soy 00-0C"</div>
            </div>
          </div>
        `;
      }

      function renderStage() {
        const q = stages[idx];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Incidente ${idx + 1} de ${stages.length} · ${esc(q.topic || 'Defensa ARP & DAI')}</div>
          ${renderDiagramBanner()}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="acr-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / stages.length; recordCorrect('Contención de ataque ARP ejecutada.'); }
            else recordWrong('Identifica la suplantación de Host C (00-0C) y la defensa DHCP Snooping + DAI.');
            updateHud(idx + 1, stages.length, 'Crisis ARP/DAI');
            document.getElementById('acr-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="acr-next" class="btn btn-gold">${idx + 1 < stages.length ? 'Siguiente incidente →' : 'Finalizar Crisis'}</button></div>
            `;
            document.getElementById('acr-next').addEventListener('click', () => {
              sfx.click();
              idx++;
              if (idx < stages.length) { emitStep(`Crisis ${idx + 1}/${stages.length}`); renderStage(); }
              else finishActivity(scoreAcc, 'Mitigaste tormentas ARP, suplantación de Host C (00-0C) y habilitaste DAI.');
            });
          });
        });
      }

      renderStage();
    };

    // =========================================================================
    // 32. CURSO 3 M8 · 5 STEPS OF DNS + HIERARCHY + CLI (`c3_dns_flow_lab`)
    // =========================================================================
    registry.c3_dns_flow_lab = function runC3DnsFlowLab(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const seqSteps = (spec.fiveSteps || []).map((t, i) => ({ id: `dns5_${i}`, idx: i, label: t }));
      const shuffledSeq = shuffle(seqSteps, prevOrder.order?.dns5 || null, (s) => s.id);
      nextOrder.order.dns5 = shuffledSeq.map((s) => s.id);

      const hierItems = shuffle((spec.hierarchyItems || []).map((it, i) => ({ ...it, uid: `dh_${i}` })), prevOrder.zones?.dh || null, (it) => it.uid);
      nextOrder.zones.dh = hierItems.map((it) => it.uid);

      const cliChecks = shuffle((spec.cliChecks || []).map((q, i) => {
        const qid = `${spec.id}_dnsc_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = cliChecks.map((q) => q.qid);
      persistOrder();

      const totalSteps = 2 + cliChecks.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Flujo DNS');
      emitStep(`DNS 1/${totalSteps}`);

      function renderFiveSteps() {
        let pool = shuffledSeq.slice();
        const placed = [];
        let checked = false;

        function paint() {
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 1 de ${totalSteps} · Los 5 Pasos Oficiales de Resolución DNS (FQDN: www.cisco.com → 198.133.219.25)</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Ordena los 5 pasos desde que el cliente solicita el FQDN <span class="mono">www.cisco.com</span> hasta obtener y usar <span class="mono">198.133.219.25</span>.
            </p>
            <div class="token-pool">
              ${pool.length ? pool.map((s) => `<button type="button" class="chip-item" data-dpick="${s.id}" ${checked ? 'disabled' : ''}>${esc(s.label)}</button>`).join('') : '<span style="font-size:0.85rem;color:var(--muted);">5/5 pasos ordenados. Presiona "Verificar 5 pasos DNS".</span>'}
            </div>
            <div class="zones-grid" style="grid-template-columns:1fr;">
              <div class="zone-box" style="min-height:110px;">
                <div class="zone-title">Flujo de Resolución (Paso 1 → Paso 5)</div>
                <div style="display:grid;gap:6px;">
                  ${placed.length ? placed.map((s, i) => `<button type="button" class="chip-item" data-drem="${i}" ${checked ? 'disabled' : ''}><strong>${i + 1}.</strong> ${esc(s.label)} ${checked ? (s.idx === i ? '✓' : '✕') : '✕'}</button>`).join('') : '<span style="font-size:0.82rem;color:var(--muted);">Haz clic en los pasos para ordenarlos...</span>'}
                </div>
              </div>
            </div>
            <div id="dns5-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="dns5-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
              <button type="button" id="dns5-check" class="btn btn-primary" ${pool.length > 0 || checked ? 'disabled' : ''}>Verificar 5 pasos DNS</button>
            </div>
          `;
          stageBody.querySelectorAll('[data-dpick]').forEach((b) => {
            b.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              const sid = b.getAttribute('data-dpick');
              const item = pool.find((x) => x.id === sid);
              if (item) { pool = pool.filter((x) => x.id !== sid); placed.push(item); sfx.click(); paint(); }
            });
          });
          stageBody.querySelectorAll('[data-drem]').forEach((b) => {
            b.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              const [item] = placed.splice(Number(b.getAttribute('data-drem')), 1);
              if (item) { pool.push(item); sfx.click(); paint(); }
            });
          });
          document.getElementById('dns5-reset').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pool = shuffledSeq.slice(); placed.length = 0; sfx.click(); paint();
          });
          document.getElementById('dns5-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            placed.forEach((s, i) => { if (s.idx === i) ok++; });
            scoreAcc += (ok / seqSteps.length) * (100 / totalSteps);
            if (ok === seqSteps.length) recordCorrect('¡Los 5 pasos DNS hacia 198.133.219.25 exactos!');
            else recordWrong(`Acertaste ${ok}/${seqSteps.length} pasos en la secuencia DNS.`);
            updateHud(1, totalSteps, 'Flujo DNS');
            paint();
            document.getElementById('dns5-fb').innerHTML = `
              <div class="feedback-banner ${ok === seqSteps.length ? 'ok' : 'bad'}">
                <strong>Flujo (${ok}/${seqSteps.length}):</strong> Caché local → Servidor DNS → Raíz (.) → TLD (.com) → Autoritativo cisco.com devuelve 198.133.219.25.
              </div>
              <div class="c2-next-row"><button type="button" id="dns5-next" class="btn btn-gold">Clasificar Jerarquía Raíz / TLD / Segundo Nivel →</button></div>
            `;
            document.getElementById('dns5-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 1;
              emitStep(`Jerarquía 2/${totalSteps}`);
              renderHierarchy();
            });
          });
        }
        paint();
      }

      function renderHierarchy() {
        const zones = spec.hierarchyZones || [];
        const placements = {};
        let selectedUid = null;
        let checked = false;

        function paint() {
          const unassigned = hierItems.filter((it) => !placements[it.uid]);
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 2 de ${totalSteps} · Jerarquía DNS: Raíz, TLD (.com, .org, .au, .co) y Segundo Nivel</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Clasifica cada elemento en su nivel exacto de la jerarquía invertida de nombres DNS.
            </p>
            <div class="token-pool">
              ${unassigned.length ? unassigned.map((it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${it.uid}">${esc(it.label)}</button>`).join('') : '<span style="font-size:0.86rem;color:var(--muted);">Todos clasificados. Presiona "Verificar jerarquía".</span>'}
            </div>
            <div class="dns-hier-grid">
              ${zones.map((z) => {
                const placed = hierItems.filter((it) => placements[it.uid] === z.id);
                return `<div class="zone-box" data-zone="${esc(z.id)}">
                  <div class="zone-title">${esc(z.label)}</div>
                  <div style="font-size:0.78rem;color:var(--muted);margin-bottom:8px;">${esc(z.hint)}</div>
                  <div style="display:flex;flex-wrap:wrap;gap:6px;">
                    ${placed.map((it) => `<button type="button" draggable="true" class="chip-item" data-uid="${it.uid}" ${checked ? 'disabled' : ''}>${esc(it.label)} ${checked ? (it.zone === z.id ? '✓' : '✕') : '✕'}</button>`).join('')}
                  </div>
                </div>`;
              }).join('')}
            </div>
            <div id="dnsh-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="dnsh-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar jerarquía DNS</button>
            </div>
          `;
          stageBody.querySelectorAll('.chip-item[data-uid]').forEach((c) => {
            c.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', c.getAttribute('data-uid')));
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
          stageBody.querySelectorAll('.zone-box').forEach((box) => {
            box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('drag-over'); });
            box.addEventListener('dragleave', () => box.classList.remove('drag-over'));
            box.addEventListener('drop', (e) => {
              e.preventDefault();
              box.classList.remove('drag-over');
              if (checked) return;
              ensureStarted();
              const uid = e.dataTransfer.getData('text/plain');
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
          document.getElementById('dnsh-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            hierItems.forEach((it) => { if (placements[it.uid] === it.zone) ok++; });
            scoreAcc += (ok / hierItems.length) * (100 / totalSteps);
            if (ok === hierItems.length) recordCorrect('¡Jerarquía DNS Raíz / TLD / Segundo Nivel dominada!');
            else recordWrong(`Acertaste ${ok}/${hierItems.length} clasificaciones jerárquicas.`);
            updateHud(2, totalSteps, 'Flujo DNS');
            paint();
            document.getElementById('dnsh-fb').innerHTML = `
              <div class="feedback-banner ${ok === hierItems.length ? 'ok' : 'bad'}">
                <strong>Jerarquía (${ok}/${hierItems.length}):</strong> Raíz (.) → TLD (.com, .org, .au, .co) → Segundo nivel (cisco.com) + FQDN (www.cisco.com).
              </div>
              <div class="c2-next-row"><button type="button" id="dnsh-next" class="btn btn-gold">Interpretar ipconfig /displaydns y nslookup →</button></div>
            `;
            document.getElementById('dnsh-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 2;
              emitStep(`CLI DNS 3/${totalSteps}`);
              renderCliCheck();
            });
          });
        }
        paint();
      }

      function renderCliCheck() {
        const q = cliChecks[stepIdx - 2];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(q.topic || 'Diagnóstico DNS')}</div>
          ${q.terminalOutput ? `<div class="cli-terminal mono">${esc(q.terminalOutput)}</div>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="dnsc-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Comando DNS interpretado correctamente.'); }
            else recordWrong('Revisa la salida de ipconfig /displaydns y nslookup.');
            updateHud(stepIdx + 1, totalSteps, 'Flujo DNS');
            document.getElementById('dnsc-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="dnsc-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente diagnóstico →' : 'Finalizar Flujo DNS'}</button></div>
            `;
            document.getElementById('dnsc-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`CLI DNS ${stepIdx + 1}/${totalSteps}`); renderCliCheck(); }
              else finishActivity(scoreAcc, 'Dominaste los 5 pasos DNS (www.cisco.com → 198.133.219.25), jerarquía, ipconfig /displaydns y nslookup.');
            });
          });
        });
      }

      renderFiveSteps();
    };

    // =========================================================================
    // 33. CURSO 3 M8 · DHCPv4 (DORA/NAK/RELEASE) & DHCPv6 SEQUENCER (`c3_dhcp_sequencer`)
    // =========================================================================
    registry.c3_dhcp_sequencer = function runC3DhcpSequencer(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const doraSteps = (spec.doraSteps || []).map((t, i) => ({ id: `dr_${i}`, idx: i, label: t }));
      const shuffledDora = shuffle(doraSteps, prevOrder.order?.dora || null, (s) => s.id);
      nextOrder.order.dora = shuffledDora.map((s) => s.id);

      const v6Items = shuffle((spec.dhcpv6Items || []).map((it, i) => ({ ...it, uid: `d6_${i}` })), prevOrder.zones?.d6 || null, (it) => it.uid);
      nextOrder.zones.d6 = v6Items.map((it) => it.uid);

      const checks = shuffle((spec.checks || []).map((q, i) => {
        const qid = `${spec.id}_dhc_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = checks.map((q) => q.qid);
      persistOrder();

      const totalSteps = 2 + checks.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Secuencia DHCP');
      emitStep(`DHCPv4 1/${totalSteps}`);

      function renderDora() {
        let pool = shuffledDora.slice();
        const placed = [];
        let checked = false;

        function paint() {
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 1 de ${totalSteps} · Ciclo DHCPv4: DISCOVER, OFFER, REQUEST, ACK, NAK y RELEASE</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Ordena los mensajes de DHCPv4 en su ciclo de concesión DORA y manejo de rechazo (<span class="mono">DHCPNAK</span>) / liberación (<span class="mono">DHCPRELEASE</span>).
            </p>
            <div class="token-pool">
              ${pool.length ? pool.map((s) => `<button type="button" class="chip-item" data-dpk="${s.id}" ${checked ? 'disabled' : ''}>${esc(s.label)}</button>`).join('') : '<span style="font-size:0.85rem;color:var(--muted);">Todos ordenados. Presiona "Verificar secuencia DHCPv4".</span>'}
            </div>
            <div class="zones-grid" style="grid-template-columns:1fr;">
              <div class="zone-box" style="min-height:110px;">
                <div class="zone-title">Secuencia DHCPv4 Ordenada (1 → ${doraSteps.length})</div>
                <div style="display:grid;gap:6px;">
                  ${placed.length ? placed.map((s, i) => `<button type="button" class="chip-item" data-drm="${i}" ${checked ? 'disabled' : ''}><strong>${i + 1}.</strong> ${esc(s.label)} ${checked ? (s.idx === i ? '✓' : '✕') : '✕'}</button>`).join('') : '<span style="font-size:0.82rem;color:var(--muted);">Haz clic arriba para construir el orden...</span>'}
                </div>
              </div>
            </div>
            <div id="dh1-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="dh1-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
              <button type="button" id="dh1-check" class="btn btn-primary" ${pool.length > 0 || checked ? 'disabled' : ''}>Verificar secuencia DHCPv4</button>
            </div>
          `;
          stageBody.querySelectorAll('[data-dpk]').forEach((b) => {
            b.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              const sid = b.getAttribute('data-dpk');
              const item = pool.find((x) => x.id === sid);
              if (item) { pool = pool.filter((x) => x.id !== sid); placed.push(item); sfx.click(); paint(); }
            });
          });
          stageBody.querySelectorAll('[data-drm]').forEach((b) => {
            b.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              const [item] = placed.splice(Number(b.getAttribute('data-drm')), 1);
              if (item) { pool.push(item); sfx.click(); paint(); }
            });
          });
          document.getElementById('dh1-reset').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pool = shuffledDora.slice(); placed.length = 0; sfx.click(); paint();
          });
          document.getElementById('dh1-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            placed.forEach((s, i) => { if (s.idx === i) ok++; });
            scoreAcc += (ok / doraSteps.length) * (100 / totalSteps);
            if (ok === doraSteps.length) recordCorrect('¡Secuencia DHCPv4 DORA + NAK + RELEASE perfecta!');
            else recordWrong(`Acertaste ${ok}/${doraSteps.length} pasos del ciclo DHCPv4.`);
            updateHud(1, totalSteps, 'Secuencia DHCP');
            paint();
            document.getElementById('dh1-fb').innerHTML = `
              <div class="feedback-banner ${ok === doraSteps.length ? 'ok' : 'bad'}">
                <strong>DHCPv4 (${ok}/${doraSteps.length}):</strong> DISCOVER → OFFER → REQUEST → ACK (si hay rechazo DHCPNAK, el cliente vuelve a DHCPDISCOVER; al desconectarse envía DHCPRELEASE).
              </div>
              <div class="c2-next-row"><button type="button" id="dh1-next" class="btn btn-gold">Clasificar los 4 mensajes DHCPv6 →</button></div>
            `;
            document.getElementById('dh1-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 1;
              emitStep(`DHCPv6 2/${totalSteps}`);
              renderDhcpv6();
            });
          });
        }
        paint();
      }

      function renderDhcpv6() {
        const zones = spec.dhcpv6Zones || [];
        const placements = {};
        let selectedUid = null;
        let checked = false;

        function paint() {
          const unassigned = v6Items.filter((it) => !placements[it.uid]);
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 2 de ${totalSteps} · Los 4 Mensajes Oficiales de DHCPv6 (SOLICIT, ADVERTISE, INFORMATION REQUEST, REPLY)</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Relaciona los 4 mensajes de DHCPv6 (puertos UDP 546/547) con su rol en asignación con estado/sin estado.
            </p>
            <div class="token-pool">
              ${unassigned.length ? unassigned.map((it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${it.uid}">${esc(it.label)}</button>`).join('') : '<span style="font-size:0.86rem;color:var(--muted);">Mensajes DHCPv6 clasificados. Presiona "Verificar DHCPv6".</span>'}
            </div>
            <div class="zones-grid">
              ${zones.map((z) => {
                const placed = v6Items.filter((it) => placements[it.uid] === z.id);
                return `<div class="zone-box" data-zone="${esc(z.id)}">
                  <div class="zone-title">${esc(z.label)}</div>
                  <div style="font-size:0.78rem;color:var(--muted);margin-bottom:8px;">${esc(z.hint)}</div>
                  <div style="display:flex;flex-wrap:wrap;gap:6px;">
                    ${placed.map((it) => `<button type="button" draggable="true" class="chip-item" data-uid="${it.uid}" ${checked ? 'disabled' : ''}>${esc(it.label)} ${checked ? (it.zone === z.id ? '✓' : '✕') : '✕'}</button>`).join('')}
                  </div>
                </div>`;
              }).join('')}
            </div>
            <div id="dh6-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="dh6-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar mensajes DHCPv6</button>
            </div>
          `;
          stageBody.querySelectorAll('.chip-item[data-uid]').forEach((c) => {
            c.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', c.getAttribute('data-uid')));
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
          stageBody.querySelectorAll('.zone-box').forEach((box) => {
            box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('drag-over'); });
            box.addEventListener('dragleave', () => box.classList.remove('drag-over'));
            box.addEventListener('drop', (e) => {
              e.preventDefault();
              box.classList.remove('drag-over');
              if (checked) return;
              ensureStarted();
              const uid = e.dataTransfer.getData('text/plain');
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
          document.getElementById('dh6-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            v6Items.forEach((it) => { if (placements[it.uid] === it.zone) ok++; });
            scoreAcc += (ok / v6Items.length) * (100 / totalSteps);
            if (ok === v6Items.length) recordCorrect('¡Los 4 mensajes DHCPv6 dominados!');
            else recordWrong(`Acertaste ${ok}/${v6Items.length} mensajes DHCPv6.`);
            updateHud(2, totalSteps, 'Secuencia DHCP');
            paint();
            document.getElementById('dh6-fb').innerHTML = `
              <div class="feedback-banner ${ok === v6Items.length ? 'ok' : 'bad'}">
                <strong>DHCPv6 (${ok}/${v6Items.length}):</strong> SOLICIT → ADVERTISE → REQUEST / INFORMATION REQUEST → REPLY. Recuerda: DHCPv6 NO entrega Default Gateway (lo da ICMPv6 RA).
              </div>
              <div class="c2-next-row"><button type="button" id="dh6-next" class="btn btn-gold">Resolver casos de DHCPNAK y Gateway IPv6 →</button></div>
            `;
            document.getElementById('dh6-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 2;
              emitStep(`Casos DHCP 3/${totalSteps}`);
              renderCheck();
            });
          });
        }
        paint();
      }

      function renderCheck() {
        const q = checks[stepIdx - 2];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(q.topic || 'DHCPv4 / DHCPv6')}</div>
          ${q.evidence ? `<div class="case-evidence">${esc(q.evidence)}</div>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="dhc-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Regla DHCP aplicada correctamente.'); }
            else recordWrong('Recuerda DHCPNAK reinicia desde DISCOVER y DHCPv6 no entrega gateway.');
            updateHud(stepIdx + 1, totalSteps, 'Secuencia DHCP');
            document.getElementById('dhc-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="dhc-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente caso →' : 'Finalizar Secuencia DHCP'}</button></div>
            `;
            document.getElementById('dhc-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`Casos DHCP ${stepIdx + 1}/${totalSteps}`); renderCheck(); }
              else finishActivity(scoreAcc, 'Dominaste DHCPv4 (DISCOVER/OFFER/REQUEST/ACK/NAK/RELEASE) y los 4 mensajes DHCPv6 (sin gateway).');
            });
          });
        });
      }

      renderDora();
    };

    // =========================================================================
    // 34. CURSO 3 M9 · TCP 3-WAY HANDSHAKE, FIN TERMINATION & 6 FLAGS (`c3_tcp_handshake_sim`)
    // =========================================================================
    registry.c3_tcp_handshake_sim = function runC3TcpHandshakeSim(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;

      const closeSteps = (spec.closeSteps || []).map((t, i) => ({ id: `tc_${i}`, idx: i, label: t }));
      const shuffledClose = shuffle(closeSteps, prevOrder.order?.tclose || null, (s) => s.id);
      nextOrder.order.tclose = shuffledClose.map((s) => s.id);

      const flagChecks = shuffle((spec.flagChecks || []).map((q, i) => {
        const qid = `${spec.id}_tf_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = flagChecks.map((q) => q.qid);
      persistOrder();

      const handshakeRounds = spec.handshakeSteps || [];
      const totalSteps = handshakeRounds.length + 1 + flagChecks.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      const doneLines = [];

      updateHud(0, totalSteps, 'Simulador TCP');
      emitStep(`Enlace 1/${totalSteps}`);

      function renderHandshakeStep() {
        const hr = handshakeRounds[stepIdx];
        const opts = shuffle((hr.options || []).map((o, i) => ({ ...o, oid: `hs_${stepIdx}_${i}` })), prevOrder.order?.[`hs_${stepIdx}`] || null, (o) => o.oid);
        nextOrder.order[`hs_${stepIdx}`] = opts.map((o) => o.oid);
        persistOrder();

        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        const tcpState = stepIdx === 0 ? 'SYN_SENT pendiente' : stepIdx === 1 ? 'SYN_RECEIVED pendiente' : 'ESTABLISHED';

        stageBody.innerHTML = `
          <div class="c2-kicker">Paso ${stepIdx + 1} de ${totalSteps} · Simulador de Enlace de 3 Vías TCP (Números Reales M9)</div>
          <div class="tcp-exchange-stage">
            <div class="tcp-endpoints-bar">
              <div class="tcp-endpoint-card">Cliente A (ISN = 100)</div>
              <div><span class="tcp-state-chip mono">${esc(tcpState)}</span></div>
              <div class="tcp-endpoint-card">Servidor B (ISN = 300)</div>
            </div>
            <div class="tcp-timeline">
              ${[0, 1, 2].map((i) => {
                const line = doneLines[i];
                if (line) {
                  return `<div class="tcp-pkt-row done">
                    <span class="mono" style="font-size:0.78rem;font-weight:800;">${line.dir === 'c2s' ? 'Cliente A' : 'Servidor B'}</span>
                    <div class="tcp-pkt-arrow mono">${line.dir === 'c2s' ? '───' : '◄──'} ${esc(line.label)} ${line.dir === 'c2s' ? '──►' : '───'}</div>
                    <span class="mono" style="font-size:0.78rem;text-align:right;font-weight:800;">${line.dir === 'c2s' ? 'Servidor B' : 'Cliente A'}</span>
                  </div>`;
                }
                return `<div class="tcp-pkt-row">
                  <span style="font-size:0.76rem;color:var(--muted);">Paso ${i + 1}</span>
                  <div class="tcp-pkt-arrow" style="color:var(--muted);">${i === stepIdx ? '⏳ Selecciona el segmento TCP abajo...' : 'En espera'}</div>
                  <span></span>
                </div>`;
              }).join('')}
            </div>
          </div>
          <div class="scenario-prompt">${esc(hr.prompt)}</div>
          <div class="options-grid">
            ${opts.map((o, i) => `
              <button type="button" class="option-btn" data-oid="${esc(o.oid)}" data-ok="${o.ok ? '1' : '0'}">
                <span class="option-key">${letters[i]}</span>
                <span class="mono">${esc(o.text)}</span>
              </button>
            `).join('')}
          </div>
          <div id="hs-fb"></div>
        `;

        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const isOk = btn.getAttribute('data-ok') === '1';
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              b.disabled = true;
              if (b.getAttribute('data-ok') === '1') b.classList.add('correct');
              else if (b === btn && !isOk) b.classList.add('wrong');
            });
            doneLines.push({ dir: hr.dir, label: hr.summary });
            if (isOk) {
              scoreAcc += 100 / totalSteps;
              recordCorrect(`¡Segmento ${hr.summary} enviado en secuencia!`);
            } else {
              recordWrong(`Revisa la suma SEQ + 1 para calcular el ACK esperado.`);
            }
            updateHud(stepIdx + 1, totalSteps, 'Simulador TCP');
            document.getElementById('hs-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Exacto:' : '✗ Incorrecto:'}</strong> ${esc(hr.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="hs-next" class="btn btn-gold">${stepIdx + 1 < handshakeRounds.length ? 'Siguiente mensaje del enlace →' : 'Ir a Terminación de 2 Vías (FIN) →'}</button></div>
            `;
            document.getElementById('hs-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < handshakeRounds.length) {
                emitStep(`Enlace ${stepIdx + 1}/${totalSteps}`);
                renderHandshakeStep();
              } else {
                emitStep(`Cierre FIN ${stepIdx + 1}/${totalSteps}`);
                renderTermination();
              }
            });
          });
        });
      }

      function renderTermination() {
        let pool = shuffledClose.slice();
        const placed = [];
        let checked = false;

        function paint() {
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · Terminación TCP en 4 Pasos (FIN → ACK → FIN → ACK)</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Como TCP es dúplex completo, cada dirección se cierra de forma independiente (terminación de 2 vías por cada sentido). Ordena los 4 mensajes del cierre limpio:
            </p>
            <div class="token-pool">
              ${pool.length ? pool.map((s) => `<button type="button" class="chip-item" data-cpk="${s.id}" ${checked ? 'disabled' : ''}>${esc(s.label)}</button>`).join('') : '<span style="font-size:0.86rem;color:var(--muted);">4 pasos ordenados. Presiona "Verificar cierre FIN".</span>'}
            </div>
            <div class="zones-grid" style="grid-template-columns:1fr;">
              <div class="zone-box" style="min-height:110px;">
                <div class="zone-title">Secuencia de Cierre Dúplex Completo (1 → 4)</div>
                <div style="display:grid;gap:6px;">
                  ${placed.length ? placed.map((s, i) => `<button type="button" class="chip-item" data-crm="${i}" ${checked ? 'disabled' : ''}><strong>${i + 1}.</strong> ${esc(s.label)} ${checked ? (s.idx === i ? '✓' : '✕') : '✕'}</button>`).join('') : '<span style="font-size:0.82rem;color:var(--muted);">Selecciona los pasos arriba en orden...</span>'}
                </div>
              </div>
            </div>
            <div id="fin-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="fin-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
              <button type="button" id="fin-check" class="btn btn-primary" ${pool.length > 0 || checked ? 'disabled' : ''}>Verificar cierre FIN</button>
            </div>
          `;
          stageBody.querySelectorAll('[data-cpk]').forEach((b) => {
            b.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              const id = b.getAttribute('data-cpk');
              const item = pool.find((x) => x.id === id);
              if (item) { pool = pool.filter((x) => x.id !== id); placed.push(item); sfx.click(); paint(); }
            });
          });
          stageBody.querySelectorAll('[data-crm]').forEach((b) => {
            b.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              const [item] = placed.splice(Number(b.getAttribute('data-crm')), 1);
              if (item) { pool.push(item); sfx.click(); paint(); }
            });
          });
          document.getElementById('fin-reset').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pool = shuffledClose.slice(); placed.length = 0; sfx.click(); paint();
          });
          document.getElementById('fin-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            placed.forEach((s, i) => { if (s.idx === i) ok++; });
            scoreAcc += (ok / closeSteps.length) * (100 / totalSteps);
            if (ok === closeSteps.length) recordCorrect('¡Terminación TCP de 4 pasos (FIN/ACK) ordenada sin errores!');
            else recordWrong(`Acertaste ${ok}/${closeSteps.length} pasos en la terminación TCP.`);
            updateHud(stepIdx + 1, totalSteps, 'Simulador TCP');
            paint();
            document.getElementById('fin-fb').innerHTML = `
              <div class="feedback-banner ${ok === closeSteps.length ? 'ok' : 'bad'}">
                <strong>Cierre TCP (${ok}/${closeSteps.length}):</strong> Cliente FIN → Servidor ACK → Servidor FIN → Cliente ACK.
              </div>
              <div class="c2-next-row"><button type="button" id="fin-next" class="btn btn-gold">Identificar los 6 bits de control (URG..FIN) →</button></div>
            `;
            document.getElementById('fin-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              emitStep(`Flags ${stepIdx + 1}/${totalSteps}`);
              renderFlagCheck();
            });
          });
        }
        paint();
      }

      function renderFlagCheck() {
        const q = flagChecks[stepIdx - handshakeRounds.length - 1];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        const allFlags = ['URG', 'ACK', 'PSH', 'RST', 'SYN', 'FIN'];

        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · Los 6 Bits de Control del Encabezado TCP</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
            ${allFlags.map((f) => `<span class="ios-mode-badge active mono">${f}</span>`).join('')}
          </div>
          ${q.evidence ? `<div class="case-evidence">${esc(q.evidence)}</div>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="tf-fb"></div>
        `;

        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Bit de control TCP identificado.'); }
            else recordWrong('Repasa las 6 banderas TCP: URG, ACK, PSH, RST, SYN y FIN.');
            updateHud(stepIdx + 1, totalSteps, 'Simulador TCP');
            document.getElementById('tf-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="tf-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente bandera →' : 'Finalizar Simulador TCP'}</button></div>
            `;
            document.getElementById('tf-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`Flags ${stepIdx + 1}/${totalSteps}`); renderFlagCheck(); }
              else finishActivity(scoreAcc, 'Simulaste el enlace de 3 vías (SYN=100, SYN-ACK=300/101, ACK=301), cierre FIN/ACK y los 6 bits de control.');
            });
          });
        });
      }

      renderHandshakeStep();
    };

    // =========================================================================
    // 35. CURSO 3 M9 · TCP (20B) vs UDP (8B), SACK & CONGESTION (`c3_tcp_udp_comparator`)
    // =========================================================================
    registry.c3_tcp_udp_comparator = function runC3TcpUdpComparator(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const items = shuffle((spec.items || []).map((it, i) => ({ ...it, uid: `tu_${i}` })), prevOrder.zones?.tu || null, (it) => it.uid);
      nextOrder.zones.tu = items.map((it) => it.uid);

      const checks = shuffle((spec.checks || []).map((q, i) => {
        const qid = `${spec.id}_tuq_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = checks.map((q) => q.qid);
      persistOrder();

      const totalSteps = 1 + checks.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Comparador L4');
      emitStep(`Encabezados 1/${totalSteps}`);

      function renderCompareZones() {
        const placements = {};
        let selectedUid = null;
        let checked = false;

        function paint() {
          const unassigned = items.filter((it) => !placements[it.uid]);
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 1 de ${totalSteps} · Comparador TCP (20 Bytes) vs UDP (8 Bytes) y Protocolos</div>
            <div class="hdr-compare-grid">
              <div class="hdr-box">
                <div class="hdr-box-title">Encabezado TCP (Mínimo 20 Bytes)</div>
                <div class="hdr-fields-strip">
                  <span class="hdr-field-cell">Puerto Origen (16b)</span>
                  <span class="hdr-field-cell">Puerto Destino (16b)</span>
                  <span class="hdr-field-cell">Número de Secuencia (32b)</span>
                  <span class="hdr-field-cell">Número de ACK (32b)</span>
                  <span class="hdr-field-cell">Flags (URG..FIN) + Window Size</span>
                  <span class="hdr-field-cell">Checksum + Puntero Urgente</span>
                </div>
              </div>
              <div class="hdr-box">
                <div class="hdr-box-title">Encabezado UDP (Fijo 8 Bytes)</div>
                <div class="hdr-fields-strip">
                  <span class="hdr-field-cell">Puerto Origen (16b)</span>
                  <span class="hdr-field-cell">Puerto Destino (16b)</span>
                  <span class="hdr-field-cell">Longitud (16b)</span>
                  <span class="hdr-field-cell">Suma de Comprobación (16b)</span>
                </div>
              </div>
            </div>
            <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
              Clasifica cada servicio (VoIP, DNS, SNMP, DHCP, TFTP, RADIUS 1812) o atributo técnico en TCP o UDP:
            </p>
            <div class="token-pool">
              ${unassigned.length ? unassigned.map((it) => `<button type="button" draggable="true" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${it.uid}">${esc(it.label)}</button>`).join('') : '<span style="font-size:0.86rem;color:var(--muted);">Todos clasificados. Presiona "Verificar comparación".</span>'}
            </div>
            <div class="zones-grid">
              ${[
                { id: 'tcp', label: 'TCP (20B · Orientado a Conexión)', hint: 'Seq/Ack, Window Size, SACK, HTTP/SSH/SMTP' },
                { id: 'udp', label: 'UDP (8B · Sin Conexión / Baja Latencia)', hint: 'VoIP, DNS, SNMP, DHCP, TFTP, RADIUS 1812' },
              ].map((z) => {
                const placed = items.filter((it) => placements[it.uid] === z.id);
                return `<div class="zone-box" data-zone="${z.id}">
                  <div class="zone-title">${esc(z.label)}</div>
                  <div style="font-size:0.78rem;color:var(--muted);margin-bottom:8px;">${esc(z.hint)}</div>
                  <div style="display:flex;flex-wrap:wrap;gap:6px;">
                    ${placed.map((it) => `<button type="button" class="chip-item" data-uid="${it.uid}" ${checked ? 'disabled' : ''}>${esc(it.label)} ${checked ? (it.zone === z.id ? '✓' : '✕') : '✕'}</button>`).join('')}
                  </div>
                </div>`;
              }).join('')}
            </div>
            <div id="tu-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="tu-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar comparación</button>
            </div>
          `;
          stageBody.querySelectorAll('.chip-item[data-uid]').forEach((c) => {
            c.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', c.getAttribute('data-uid')));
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
          stageBody.querySelectorAll('.zone-box').forEach((box) => {
            box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('drag-over'); });
            box.addEventListener('dragleave', () => box.classList.remove('drag-over'));
            box.addEventListener('drop', (e) => {
              e.preventDefault();
              box.classList.remove('drag-over');
              if (checked) return;
              ensureStarted();
              const uid = e.dataTransfer.getData('text/plain');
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
          document.getElementById('tu-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            items.forEach((it) => { if (placements[it.uid] === it.zone) ok++; });
            scoreAcc += (ok / items.length) * (100 / totalSteps);
            if (ok === items.length) recordCorrect('¡Comparaste TCP (20B) vs UDP (8B) a la perfección!');
            else recordWrong(`Acertaste ${ok}/${items.length}. VoIP, DNS, SNMP, DHCP, TFTP y RADIUS 1812 usan UDP.`);
            updateHud(1, totalSteps, 'Comparador L4');
            paint();
            document.getElementById('tu-fb').innerHTML = `
              <div class="feedback-banner ${ok === items.length ? 'ok' : 'bad'}"><strong>Clasificación (${ok}/${items.length}):</strong> UDP (8B) evita latencia y sobrecarga para VoIP, DNS, SNMP, DHCP, TFTP y RADIUS (1812).</div>
              <div class="c2-next-row"><button type="button" id="tu-next" class="btn btn-gold">Analizar SACK, Reconocimiento Esperado y Congestión →</button></div>
            `;
            document.getElementById('tu-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 1;
              emitStep(`SACK 2/${totalSteps}`);
              renderCheck();
            });
          });
        }
        paint();
      }

      function renderCheck() {
        const q = checks[stepIdx - 1];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(q.topic)}</div>
          ${q.evidence ? `<div class="case-evidence">${esc(q.evidence)}</div>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="tuq-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Análisis de SACK y congestión correcto.'); }
            else recordWrong('Revisa la diferencia entre reconocimiento esperado, SACK y Tamaño de ventana.');
            updateHud(stepIdx + 1, totalSteps, 'Comparador L4');
            document.getElementById('tuq-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="tuq-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente análisis →' : 'Finalizar Comparador'}</button></div>
            `;
            document.getElementById('tuq-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`SACK ${stepIdx + 1}/${totalSteps}`); renderCheck(); }
              else finishActivity(scoreAcc, 'Dominaste TCP (20B) vs UDP (8B), SACK, Tamaño de ventana y prevención de congestión.');
            });
          });
        });
      }

      renderCompareZones();
    };

    // =========================================================================
    // 36. CURSO 3 M9 · MSS CALCULATOR, SOCKETS, IANA & NETSTAT (`c3_mss_socket_calc`)
    // =========================================================================
    registry.c3_mss_socket_calc = function runC3MssSocketCalc(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;

      const checks = shuffle((spec.checks || []).map((q, i) => {
        const qid = `${spec.id}_msq_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = checks.map((q) => q.qid);
      persistOrder();

      const ianaItems = shuffle((spec.ianaItems || []).map((it, i) => ({ ...it, uid: `ia_${i}` })), prevOrder.zones?.ia || null, (it) => it.uid);
      nextOrder.zones.ia = ianaItems.map((it) => it.uid);
      persistOrder();

      const totalSteps = 2 + checks.length; // 0: MSS + Socket, 1: IANA Ranges, 2..n: netstat + MSS checks
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Calculador MSS');
      emitStep(`MSS 1/${totalSteps}`);

      function renderMssAndSocket() {
        let mssInput = '';
        let socketPick = null;
        let checked = false;

        const sockOpts = shuffle([
          { id: 'ok', text: '192.168.1.5:1099 ↔ 192.168.1.7:80' },
          { id: 'bad1', text: '192.168.1.5:80 ↔ 192.168.1.7:1099 (invertido: cliente no escucha en 80)' },
          { id: 'bad2', text: '192.168.1.5:1460 ↔ 192.168.1.7:1500 (MSS y MTU no son puertos)' },
        ], prevOrder.order?.sock || null, (o) => o.id);
        nextOrder.order.sock = sockOpts.map((o) => o.id);
        persistOrder();

        function paint() {
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 1 de ${totalSteps} · Calculador de MSS (Tamaño Máximo de Segmento) y Par de Sockets</div>
            <div class="mss-formula-bar">
              <div class="mss-term-card"><div class="mss-term-lbl">MTU Ethernet</div><div class="mss-term-val mono">1500 B</div></div>
              <div class="mss-term-card"><div class="mss-term-lbl">− Encabezado IPv4</div><div class="mss-term-val mono">− 20 B</div></div>
              <div class="mss-term-card"><div class="mss-term-lbl">− Encabezado TCP</div><div class="mss-term-val mono">− 20 B</div></div>
              <div class="mss-term-card result"><div class="mss-term-lbl">= MSS Útil</div><div class="mss-term-val mono" id="mss-preview">${mssInput ? `${esc(mssInput)} B` : '? B'}</div></div>
            </div>
            <div class="wlan-console" style="margin-bottom:14px;">
              <label for="mss-val-in" style="display:block;font-weight:800;margin-bottom:6px;">1) Calcula e ingresa el valor numérico exacto de <span class="mono">MSS</span> en bytes:</label>
              <input type="number" id="mss-val-in" class="cli-cmd-input mono" style="max-width:220px;background:var(--surface);color:var(--ink);border-color:var(--border-strong);" placeholder="Ej. 1460" value="${esc(mssInput)}" ${checked ? 'disabled' : ''} />
            </div>
            <div class="wlan-console">
              <div style="font-weight:800;margin-bottom:8px;">2) El cliente <span class="mono">192.168.1.5</span> (puerto origen <span class="mono">1099</span>) abre una sesión web HTTP al servidor <span class="mono">192.168.1.7</span> (puerto <span class="mono">80</span>). Elige el par de sockets correcto:</div>
              <div class="options-grid">
                ${sockOpts.map((o, idx) => `
                  <button type="button" class="option-btn ${socketPick === o.id ? 'selected' : ''}" data-sk="${o.id}" ${checked ? 'disabled' : ''}>
                    <span class="option-key">${['A', 'B', 'C'][idx]}</span>
                    <span class="mono">${esc(o.text)}</span>
                  </button>
                `).join('')}
              </div>
            </div>
            <div id="mss-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="mss-check" class="btn btn-primary" ${checked ? 'disabled' : ''}>Verificar cálculo MSS y Socket</button>
            </div>
          `;
          const inEl = document.getElementById('mss-val-in');
          inEl.addEventListener('input', () => {
            ensureStarted();
            mssInput = inEl.value.trim();
            const prev = document.getElementById('mss-preview');
            if (prev) prev.textContent = mssInput ? `${mssInput} B` : '? B';
          });
          stageBody.querySelectorAll('[data-sk]').forEach((b) => {
            b.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              socketPick = b.getAttribute('data-sk');
              sfx.click();
              paint();
            });
          });
          document.getElementById('mss-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            const valNum = Number(inEl.value.trim());
            if (!inEl.value.trim() || !socketPick) {
              document.getElementById('mss-fb').innerHTML = '<div class="feedback-banner bad">Ingresa el valor numérico de MSS y selecciona el par de sockets antes de verificar.</div>';
              return;
            }
            checked = true;
            const mssOk = valNum === 1460;
            const sockOk = socketPick === 'ok';
            const pts = (mssOk ? 0.5 : 0) + (sockOk ? 0.5 : 0);
            scoreAcc += pts * (100 / totalSteps);
            if (mssOk && sockOk) recordCorrect('¡Exacto! MSS = 1500 - 20 - 20 = 1460 bytes y par de sockets 192.168.1.5:1099 ↔ 192.168.1.7:80.');
            else recordWrong('Verifica: MTU 1500 - 20 IPv4 - 20 TCP = 1460 B; el servidor HTTP escucha en puerto 80.');
            updateHud(1, totalSteps, 'Calculador MSS');
            document.getElementById('mss-fb').innerHTML = `
              <div class="feedback-banner ${mssOk && sockOk ? 'ok' : 'bad'}">
                <strong>Resultado:</strong> MSS = <span class="mono">1460 bytes</span> · Socket correcto = <span class="mono">192.168.1.5:1099 ↔ 192.168.1.7:80</span>.
              </div>
              <div class="c2-next-row"><button type="button" id="mss-next" class="btn btn-gold">Clasificar Rangos de Puertos IANA →</button></div>
            `;
            document.getElementById('mss-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 1;
              emitStep(`IANA 2/${totalSteps}`);
              renderIanaZones();
            });
          });
        }
        paint();
      }

      function renderIanaZones() {
        const placements = {};
        let selectedUid = null;
        let checked = false;

        function paint() {
          const unassigned = ianaItems.filter((it) => !placements[it.uid]);
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 2 de ${totalSteps} · Clasificación Oficial de Puertos IANA (0–65535)</div>
            <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">Ubica cada rango numérico y servicio en su categoría exacta de IANA:</p>
            <div class="token-pool">
              ${unassigned.length ? unassigned.map((it) => `<button type="button" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${it.uid}">${esc(it.label)}</button>`).join('') : '<span style="font-size:0.86rem;color:var(--muted);">Todos ubicados. Presiona "Verificar puertos IANA".</span>'}
            </div>
            <div class="zones-grid">
              ${(spec.ianaZones || []).map((z) => {
                const placed = ianaItems.filter((it) => placements[it.uid] === z.id);
                return `<div class="zone-box" data-zone="${esc(z.id)}">
                  <div class="zone-title">${esc(z.label)}</div>
                  <div style="font-size:0.78rem;color:var(--muted);margin-bottom:8px;">${esc(z.hint)}</div>
                  <div style="display:flex;flex-wrap:wrap;gap:6px;">
                    ${placed.map((it) => `<button type="button" class="chip-item" data-uid="${it.uid}" ${checked ? 'disabled' : ''}>${esc(it.label)} ${checked ? (it.zone === z.id ? '✓' : '✕') : '✕'}</button>`).join('')}
                  </div>
                </div>`;
              }).join('')}
            </div>
            <div id="ia-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="ia-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar puertos IANA</button>
            </div>
          `;
          stageBody.querySelectorAll('.chip-item[data-uid]').forEach((c) => {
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
          stageBody.querySelectorAll('.zone-box').forEach((box) => {
            box.addEventListener('click', () => {
              if (checked || !selectedUid) return;
              ensureStarted();
              placements[selectedUid] = box.getAttribute('data-zone');
              selectedUid = null;
              sfx.click();
              paint();
            });
          });
          document.getElementById('ia-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            ianaItems.forEach((it) => { if (placements[it.uid] === it.zone) ok++; });
            scoreAcc += (ok / ianaItems.length) * (100 / totalSteps);
            if (ok === ianaItems.length) recordCorrect('¡Los 3 rangos IANA clasificados sin errores!');
            else recordWrong(`Acertaste ${ok}/${ianaItems.length}. Conocidos: 0–1023 · Registrados: 1024–49151 · Dinámicos: 49152–65535.`);
            updateHud(2, totalSteps, 'Calculador MSS');
            paint();
            document.getElementById('ia-fb').innerHTML = `
              <div class="feedback-banner ${ok === ianaItems.length ? 'ok' : 'bad'}"><strong>IANA (${ok}/${ianaItems.length}):</strong> 0–1023 Conocidos · 1024–49151 Registrados · 49152–65535 Dinámicos/Privados.</div>
              <div class="c2-next-row"><button type="button" id="ia-next" class="btn btn-gold">Interpretar salida de netstat / netstat -n →</button></div>
            `;
            document.getElementById('ia-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 2;
              emitStep(`netstat 3/${totalSteps}`);
              renderNetstatCheck();
            });
          });
        }
        paint();
      }

      function renderNetstatCheck() {
        const q = checks[stepIdx - 2];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(q.topic)}</div>
          ${q.terminal ? `<pre class="show-pre">${esc(q.terminal)}</pre>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="msq-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Lectura correcta de netstat.'); }
            else recordWrong('Revisa las columnas Proto, Local Address, Foreign Address y State.');
            updateHud(stepIdx + 1, totalSteps, 'Calculador MSS');
            document.getElementById('msq-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="msq-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente análisis netstat →' : 'Finalizar Calculador'}</button></div>
            `;
            document.getElementById('msq-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`netstat ${stepIdx + 1}/${totalSteps}`); renderNetstatCheck(); }
              else finishActivity(scoreAcc, 'Calculaste MSS=1460B, armaste sockets, clasificaste puertos IANA e interpretaste netstat / netstat -n.');
            });
          });
        });
      }

      renderMssAndSocket();
    };

    // =========================================================================
    // 37. CURSO 3 M10 · CISCO IOS MODE NAVIGATION & AMBIGUITY CLI (`c3_ios_nav_cli`)
    // =========================================================================
    registry.c3_ios_nav_cli = function runC3IosNavCli(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;

      const tasks = spec.tasks || [];
      const ambigChecks = shuffle((spec.ambigChecks || []).map((q, i) => {
        const qid = `${spec.id}_amb_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = ambigChecks.map((q) => q.qid);
      persistOrder();

      const totalSteps = tasks.length + ambigChecks.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      let curMode = 'user'; // 'user' | 'priv' | 'config' | 'if'
      const historyLines = ['Switch> ! Conectado por puerto de consola'];

      const promptMap = {
        user: 'Switch>',
        priv: 'Switch#',
        config: 'Switch(config)#',
        if: 'Switch(config-if)#',
      };

      updateHud(0, totalSteps, 'Consola IOS');
      emitStep(`Modo 1/${totalSteps}`);

      function renderTask() {
        const t = tasks[stepIdx];
        const quickBtns = shuffle((t.quickCmds || []).map((c, i) => ({ id: `nq_${stepIdx}_${i}`, cmd: c })), prevOrder.order?.[`nq_${stepIdx}`] || null, (c) => c.id);
        nextOrder.order[`nq_${stepIdx}`] = quickBtns.map((c) => c.id);
        persistOrder();
        let done = false;

        stageBody.innerHTML = `
          <div class="c2-kicker">Misión ${stepIdx + 1} de ${totalSteps} · Navegación de Modos Cisco IOS</div>
          <div class="scenario-prompt">${esc(t.prompt)}</div>
          <div class="ios-cli-shell">
            <div class="ios-mode-strip">
              <span class="ios-mode-badge ${curMode === 'user' ? 'active' : ''}">1. EXEC Usuario (&gt;)</span>
              <span class="ios-mode-badge ${curMode === 'priv' ? 'active' : ''}">2. EXEC Privilegiado (#)</span>
              <span class="ios-mode-badge ${curMode === 'config' ? 'active' : ''}">3. Global (config)#</span>
              <span class="ios-mode-badge ${curMode === 'if' ? 'active' : ''}">4. Submodo Interfaz (config-if)#</span>
            </div>
            <div class="ios-cli-history" id="ios-nav-hist">${esc(historyLines.join('\n'))}</div>
            <div class="cli-input-row">
              <span class="mono" style="color:#E8D595;font-weight:800;">${esc(promptMap[curMode])}</span>
              <input type="text" id="ios-nav-in" class="cli-cmd-input mono" placeholder="Escribe comando IOS o atajo (ej. enable, conf t, end, Ctrl+Z)..." autocomplete="off" spellcheck="false" />
              <button type="button" id="ios-nav-run" class="btn btn-gold btn-sm">Ejecutar</button>
            </div>
            <div class="cli-quick-row">
              ${quickBtns.map((q) => `<button type="button" class="cli-chip mono" data-ncmd="${esc(q.cmd)}">${esc(q.cmd)}</button>`).join('')}
            </div>
          </div>
          <div id="ios-nav-fb"></div>
        `;

        const inp = document.getElementById('ios-nav-in');
        const runBtn = document.getElementById('ios-nav-run');
        const histEl = document.getElementById('ios-nav-hist');

        function submitCmd(raw) {
          if (done) return;
          ensureStarted();
          const norm = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
          if (!norm) return;
          if (norm === 'con' || norm === 'c') {
            historyLines.push(`${promptMap[curMode]} ${raw.trim()}`);
            historyLines.push(`% Ambiguous command: "${raw.trim()}" (hay varios comandos con ese prefijo; usa "conf" o "conf t")`);
            histEl.textContent = historyLines.join('\n');
            sfx.wrong();
            document.getElementById('ios-nav-fb').innerHTML = `<div class="feedback-banner bad"><strong>Comando ambiguo:</strong> <code>${esc(raw.trim())}</code> coincide con <code>configure</code>, <code>connect</code>, etc. Escribe al menos <code>conf</code> para que sea único.</div>`;
            return;
          }
          done = true;
          inp.value = raw.trim();
          inp.disabled = true;
          runBtn.disabled = true;
          stageBody.querySelectorAll('.cli-chip').forEach((b) => { b.disabled = true; });

          const accepts = (t.accept || []).map((a) => a.toLowerCase());
          const isOk = accepts.includes(norm);
          historyLines.push(`${promptMap[curMode]} ${raw.trim()}`);
          curMode = t.nextMode;
          historyLines.push(`${promptMap[curMode]}`);
          histEl.textContent = historyLines.join('\n');

          if (isOk) {
            scoreAcc += 100 / totalSteps;
            recordCorrect(`Modo actualizado a ${promptMap[curMode]}.`);
          } else {
            recordWrong(`Comando esperado: ${t.expectedDisplay}`);
          }
          updateHud(stepIdx + 1, totalSteps, 'Consola IOS');
          document.getElementById('ios-nav-fb').innerHTML = `
            <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Transición correcta:' : '✗ Comando incorrecto:'}</strong> ${esc(t.explanation)}</div>
            <div class="c2-next-row"><button type="button" id="ios-nav-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Continuar →' : 'Finalizar'}</button></div>
          `;
          document.getElementById('ios-nav-next').addEventListener('click', () => {
            sfx.click();
            stepIdx++;
            if (stepIdx < tasks.length) { emitStep(`Modo ${stepIdx + 1}/${totalSteps}`); renderTask(); }
            else { emitStep(`Ambigüedad ${stepIdx + 1}/${totalSteps}`); renderAmbigCheck(); }
          });
        }

        stageBody.querySelectorAll('[data-ncmd]').forEach((b) => {
          b.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            sfx.click();
            submitCmd(b.getAttribute('data-ncmd'));
          });
        });
        runBtn.addEventListener('click', () => submitCmd(inp.value));
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); submitCmd(inp.value); }
        });
      }

      function renderAmbigCheck() {
        const q = ambigChecks[stepIdx - tasks.length];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Misión ${stepIdx + 1} de ${totalSteps} · Abreviaturas Válidas vs Comandos Ambiguos en IOS</div>
          ${q.evidence ? `<pre class="show-pre">${esc(q.evidence)}</pre>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="amb-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Regla de abreviatura IOS dominada.'); }
            else recordWrong('Recuerda: conf es válido porque es único; con es ambiguo.');
            updateHud(stepIdx + 1, totalSteps, 'Consola IOS');
            document.getElementById('amb-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="amb-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente reto →' : 'Finalizar Navegación IOS'}</button></div>
            `;
            document.getElementById('amb-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`Ambigüedad ${stepIdx + 1}/${totalSteps}`); renderAmbigCheck(); }
              else finishActivity(scoreAcc, 'Dominaste la navegación IOS (>, #, config, config-if), exit/end/Ctrl+Z y detección de comandos ambiguos.');
            });
          });
        });
      }

      renderTask();
    };

    // =========================================================================
    // 38. CURSO 3 M10 · CISCO IOS SHOW COMMANDS INSPECTOR (`c3_show_inspector`)
    // =========================================================================
    registry.c3_show_inspector = function runC3ShowInspector(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;
      const tabs = spec.showTabs || [];
      const challenges = shuffle((spec.challenges || []).map((q, i) => {
        const qid = `${spec.id}_sh_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = challenges.map((q) => q.qid);
      persistOrder();

      let stepIdx = 0;
      let scoreAcc = 0;
      let activeTabId = tabs[0]?.id || '';
      updateHud(0, challenges.length, 'Inspector show');
      emitStep(`show 1/${challenges.length}`);

      function render() {
        const ch = challenges[stepIdx];
        if (!activeTabId || (stepIdx > 0 && !tabs.some((t) => t.id === activeTabId))) {
          activeTabId = ch.defaultTab || tabs[0]?.id || '';
        }
        let answered = false;
        const letters = ['A', 'B', 'C', 'D'];

        function paintTabsAndBody() {
          const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
          const preEl = document.getElementById('sh-pre-out');
          if (preEl && activeTab) preEl.textContent = activeTab.output;
          stageBody.querySelectorAll('.show-tab-btn').forEach((b) => {
            b.classList.toggle('active', b.getAttribute('data-tid') === activeTabId);
          });
        }

        stageBody.innerHTML = `
          <div class="c2-kicker">Inspección ${stepIdx + 1} de ${challenges.length} · Comandos <span class="mono">show</span> de Cisco IOS</div>
          <p style="margin:0 0 8px;color:var(--muted);font-size:0.88rem;">Explora las salidas reales en las 7 pestañas <span class="mono">show</span> y responde el diagnóstico técnico:</p>
          <div class="show-tab-bar">
            ${tabs.map((t) => `<button type="button" class="show-tab-btn mono ${t.id === activeTabId ? 'active' : ''}" data-tid="${esc(t.id)}">${esc(t.cmd)}</button>`).join('')}
          </div>
          <pre id="sh-pre-out" class="show-pre"></pre>
          <div class="scenario-prompt">${esc(ch.prompt)}</div>
          <div class="options-grid">
            ${ch.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="sh-fb"></div>
        `;
        paintTabsAndBody();

        stageBody.querySelectorAll('.show-tab-btn').forEach((b) => {
          b.addEventListener('click', () => {
            ensureStarted();
            activeTabId = b.getAttribute('data-tid');
            sfx.click();
            paintTabsAndBody();
          });
        });

        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (answered) return;
            ensureStarted();
            answered = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(ch, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === ch.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / challenges.length; recordCorrect('Lectura exacta del comando show.'); }
            else recordWrong(`Consulta la pestaña ${ch.hintCmd || 'show'} para verificar la evidencia.`);
            updateHud(stepIdx + 1, challenges.length, 'Inspector show');
            document.getElementById('sh-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(ch.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="sh-next" class="btn btn-gold">${stepIdx + 1 < challenges.length ? 'Siguiente inspección →' : 'Finalizar Inspector show'}</button></div>
            `;
            document.getElementById('sh-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < challenges.length) {
                activeTabId = tabs[0]?.id || '';
                emitStep(`show ${stepIdx + 1}/${challenges.length}`);
                render();
              } else {
                finishActivity(scoreAcc, 'Dominaste los 7 comandos show de Cisco IOS (running-config, interfaces, ip interface, arp, ip route, protocols y version).');
              }
            });
          });
        });
      }

      render();
    };

    // =========================================================================
    // 39. CURSO 3 M11 · SWITCH & ROUTER INITIAL CONFIG CLI + PASSWORD AUDIT (`c3_ios_init_cli`)
    // =========================================================================
    registry.c3_ios_init_cli = function runC3IosInitCli(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;

      const tasks = spec.tasks || [];
      const pwdChecks = shuffle((spec.pwdChecks || []).map((q, i) => {
        const qid = `${spec.id}_pw_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = pwdChecks.map((q) => q.qid);
      persistOrder();

      const totalSteps = tasks.length + pwdChecks.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Config Inicial');
      emitStep(`CLI 1/${totalSteps}`);

      function renderCliTask() {
        const t = tasks[stepIdx];
        const quickBtns = shuffle((t.quickCmds || []).map((c, i) => ({ id: `iq_${stepIdx}_${i}`, cmd: c })), prevOrder.order?.[`iq_${stepIdx}`] || null, (c) => c.id);
        nextOrder.order[`iq_${stepIdx}`] = quickBtns.map((c) => c.id);
        persistOrder();
        let done = false;

        stageBody.innerHTML = `
          <div class="c2-kicker">Paso ${stepIdx + 1} de ${totalSteps} · ${esc(t.topic)}</div>
          <div class="scenario-prompt">${esc(t.prompt)}</div>
          <div class="cli-terminal">
            <div class="cli-term-head">${esc(t.deviceTitle || 'Consola Cisco IOS · Switch / Router')}</div>
            <div class="cli-input-row">
              <span class="mono" style="color:#E8D595;">${esc(t.promptPrefix)}</span>
              <input type="text" id="icli-in" class="cli-cmd-input mono" placeholder="Escribe o selecciona el comando exacto..." autocomplete="off" spellcheck="false" />
              <button type="button" id="icli-run" class="btn btn-gold btn-sm">Ejecutar</button>
            </div>
            <div class="cli-quick-row">
              ${quickBtns.map((q) => `<button type="button" class="cli-chip mono" data-icmd="${esc(q.cmd)}">${esc(q.cmd)}</button>`).join('')}
            </div>
            <pre id="icli-out" class="cli-output" style="display:none;"></pre>
          </div>
          <div id="icli-fb"></div>
        `;

        const inp = document.getElementById('icli-in');
        const runBtn = document.getElementById('icli-run');
        const outEl = document.getElementById('icli-out');

        function exec(raw) {
          if (done) return;
          ensureStarted();
          const norm = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
          if (!norm) return;
          done = true;
          inp.value = raw.trim();
          inp.disabled = true;
          runBtn.disabled = true;
          stageBody.querySelectorAll('.cli-chip').forEach((b) => { b.disabled = true; });

          const accepts = (t.accept || []).map((a) => a.toLowerCase());
          const isOk = accepts.includes(norm);
          outEl.style.display = 'block';
          outEl.textContent = isOk ? t.outputOk : `${t.promptPrefix} ${raw.trim()}\n[!] Comando incorrecto. Se esperaba: ${t.expectedDisplay}`;
          if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect(`¡Aplicado: ${t.expectedDisplay}!`); }
          else recordWrong(`Comando esperado: ${t.expectedDisplay}`);
          updateHud(stepIdx + 1, totalSteps, 'Config Inicial');
          document.getElementById('icli-fb').innerHTML = `
            <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(t.explanation)}</div>
            <div class="c2-next-row"><button type="button" id="icli-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente paso →' : 'Finalizar'}</button></div>
          `;
          document.getElementById('icli-next').addEventListener('click', () => {
            sfx.click();
            stepIdx++;
            if (stepIdx < tasks.length) { emitStep(`CLI ${stepIdx + 1}/${totalSteps}`); renderCliTask(); }
            else { emitStep(`Claves ${stepIdx + 1}/${totalSteps}`); renderPwdCheck(); }
          });
        }

        stageBody.querySelectorAll('[data-icmd]').forEach((b) => {
          b.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            sfx.click();
            exec(b.getAttribute('data-icmd'));
          });
        });
        runBtn.addEventListener('click', () => exec(inp.value));
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); exec(inp.value); }
        });
      }

      function renderPwdCheck() {
        const q = pwdChecks[stepIdx - tasks.length];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Paso ${stepIdx + 1} de ${totalSteps} · Buenas Prácticas de Contraseñas en Cisco IOS</div>
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="pw-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Política de contraseñas seguras validada.'); }
            else recordWrong('En Cisco IOS los espacios internos en frases de contraseña sí son válidos y aumentan la entropía.');
            updateHud(stepIdx + 1, totalSteps, 'Config Inicial');
            document.getElementById('pw-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="pw-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente caso →' : 'Finalizar Configuración Inicial'}</button></div>
            `;
            document.getElementById('pw-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`Claves ${stepIdx + 1}/${totalSteps}`); renderPwdCheck(); }
              else finishActivity(scoreAcc, 'Configuraste hostname, enable secret, consola/VTY (0 15 vs 0 4), cifrado, MOTD, NVRAM y contraseñas robustas.');
            });
          });
        });
      }

      renderCliTask();
    };

    // =========================================================================
    // 40. CURSO 3 M11 · 6-STEP SSH v2 BUILDER + PuTTY (`c3_ssh_builder`)
    // =========================================================================
    registry.c3_ssh_builder = function runC3SshBuilder(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;

      const sshSteps = (spec.sshSteps || []).map((t, i) => ({ id: `ss_${i}`, idx: i, label: t }));
      const shuffledSsh = shuffle(sshSteps, prevOrder.order?.ssh || null, (s) => s.id);
      nextOrder.order.ssh = shuffledSsh.map((s) => s.id);

      const checks = shuffle((spec.checks || []).map((q, i) => {
        const qid = `${spec.id}_ssq_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = checks.map((q) => q.qid);
      persistOrder();

      const totalSteps = 1 + checks.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Constructor SSH');
      emitStep(`6 Pasos SSH 1/${totalSteps}`);

      function renderOrderBuilder() {
        let pool = shuffledSsh.slice();
        const placed = [];
        let checked = false;

        function paint() {
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 1 de ${totalSteps} · Los 6 Pasos Oficiales para Habilitar SSH v2 en Cisco IOS</div>
            <p style="margin:0 0 12px;color:var(--muted);font-size:0.9rem;">
              Ordena exactamente los 6 pasos recomendados (desde verificar compatibilidad con <span class="mono">show ip ssh</span> hasta forzar <span class="mono">ip ssh version 2</span>):
            </p>
            <div class="token-pool">
              ${pool.length ? pool.map((s) => `<button type="button" class="chip-item mono" data-spk="${s.id}" ${checked ? 'disabled' : ''}>${esc(s.label)}</button>`).join('') : '<span style="font-size:0.86rem;color:var(--muted);">6 pasos ordenados. Presiona "Verificar secuencia SSH v2".</span>'}
            </div>
            <div class="zones-grid" style="grid-template-columns:1fr;">
              <div class="zone-box" style="min-height:140px;">
                <div class="zone-title">Secuencia de Implementación SSH v2 (1 → 6)</div>
                <div style="display:grid;gap:6px;">
                  ${placed.length ? placed.map((s, i) => `<button type="button" class="chip-item mono" data-srm="${i}" ${checked ? 'disabled' : ''}><strong>Paso ${i + 1}.</strong> ${esc(s.label)} ${checked ? (s.idx === i ? '✓' : '✕') : '✕'}</button>`).join('') : '<span style="font-size:0.82rem;color:var(--muted);">Haz clic en los bloques de arriba para armar la secuencia...</span>'}
                </div>
              </div>
            </div>
            <div id="ssh-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="ssh-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
              <button type="button" id="ssh-check" class="btn btn-primary" ${pool.length > 0 || checked ? 'disabled' : ''}>Verificar secuencia SSH v2</button>
            </div>
          `;
          stageBody.querySelectorAll('[data-spk]').forEach((b) => {
            b.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              const id = b.getAttribute('data-spk');
              const item = pool.find((x) => x.id === id);
              if (item) { pool = pool.filter((x) => x.id !== id); placed.push(item); sfx.click(); paint(); }
            });
          });
          stageBody.querySelectorAll('[data-srm]').forEach((b) => {
            b.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              const [item] = placed.splice(Number(b.getAttribute('data-srm')), 1);
              if (item) { pool.push(item); sfx.click(); paint(); }
            });
          });
          document.getElementById('ssh-reset').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pool = shuffledSsh.slice(); placed.length = 0; sfx.click(); paint();
          });
          document.getElementById('ssh-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            placed.forEach((s, i) => { if (s.idx === i) ok++; });
            scoreAcc += (ok / sshSteps.length) * (100 / totalSteps);
            if (ok === sshSteps.length) recordCorrect('¡Los 6 pasos oficiales de SSH v2 construidos exactamente en orden!');
            else recordWrong(`Acertaste ${ok}/${sshSteps.length} pasos en la secuencia SSH v2.`);
            updateHud(1, totalSteps, 'Constructor SSH');
            paint();
            document.getElementById('ssh-fb').innerHTML = `
              <div class="feedback-banner ${ok === sshSteps.length ? 'ok' : 'bad'}">
                <strong>SSH v2 (${ok}/${sshSteps.length}):</strong> 1) show ip ssh → 2) ip domain-name → 3) crypto key generate rsa → 4) username secret → 5) line vty (transport input ssh + login local) → 6) ip ssh version 2.
              </div>
              <div class="c2-next-row"><button type="button" id="ssh-next" class="btn btn-gold">Verificar show ssh y conexión con PuTTY →</button></div>
            `;
            document.getElementById('ssh-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 1;
              emitStep(`PuTTY 2/${totalSteps}`);
              renderCheck();
            });
          });
        }
        paint();
      }

      function renderCheck() {
        const q = checks[stepIdx - 1];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(q.topic)}</div>
          ${q.evidence ? `<pre class="show-pre">${esc(q.evidence)}</pre>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="ssq-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Verificación SSH / PuTTY correcta.'); }
            else recordWrong('Revisa los requisitos de RSA (>=768/1024 bits), show ssh y puerto 22 en PuTTY.');
            updateHud(stepIdx + 1, totalSteps, 'Constructor SSH');
            document.getElementById('ssq-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="ssq-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente verificación →' : 'Finalizar Constructor SSH'}</button></div>
            `;
            document.getElementById('ssq-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`PuTTY ${stepIdx + 1}/${totalSteps}`); renderCheck(); }
              else finishActivity(scoreAcc, 'Dominaste los 6 pasos para habilitar SSH v2, verificación con show ssh y conexión remota segura vía PuTTY.');
            });
          });
        });
      }

      renderOrderBuilder();
    };

    // =========================================================================
    // 41. CURSO 3 M11 · SVI (VLAN 1) + IP DEFAULT-GATEWAY SIMULATOR (`c3_svi_gateway_sim`)
    // =========================================================================
    registry.c3_svi_gateway_sim = function runC3SviGatewaySim(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;

      const checks = shuffle((spec.checks || []).map((q, i) => {
        const qid = `${spec.id}_svq_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = checks.map((q) => q.qid);
      persistOrder();

      const totalSteps = 1 + checks.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Simulador SVI');
      emitStep(`SVI 1/${totalSteps}`);

      function renderSviLab() {
        const sviCmds = shuffle((spec.sviSteps || []).map((c, i) => ({ ...c, sid: `sv_${i}` })), prevOrder.order?.svi || null, (c) => c.sid);
        nextOrder.order.svi = sviCmds.map((c) => c.sid);
        persistOrder();

        const applied = { iface: false, ip: false, noshut: false, gw: false };
        let tested = false;

        function allApplied() {
          return applied.iface && applied.ip && applied.noshut && applied.gw;
        }

        function paint() {
          const sshReady = allApplied();
          stageBody.innerHTML = `
            <div class="c2-kicker">Etapa 1 de ${totalSteps} · Configuración Remota de SVI (interface vlan 1) e ip default-gateway en S1</div>
            <div class="svi-topo-grid">
              <div class="svi-node ready">
                <div style="font-weight:800;color:var(--green-deep);">Admin PC (Subred Remota)</div>
                <div class="mono" style="font-size:0.8rem;">10.50.0.10 /24</div>
                <div style="font-size:0.78rem;margin-top:4px;">Destino: <span class="mono">ssh admin@192.168.10.2</span></div>
              </div>
              <div class="svi-node ready">
                <div style="font-weight:800;color:var(--green-deep);">Router R1 (Gateway LAN)</div>
                <div class="mono" style="font-size:0.8rem;">G0/0: 192.168.10.1 /24 (up/up)</div>
                <div style="font-size:0.78rem;margin-top:4px;">Enruta entre 10.50.0.0 y 192.168.10.0</div>
              </div>
              <div class="svi-node ${sshReady ? 'ready' : ''}">
                <div style="font-weight:800;color:var(--green-deep);">Switch S1 (Capa 2)</div>
                <div class="mono" style="font-size:0.78rem;">VLAN 1: ${applied.ip ? '192.168.10.2/24' : 'sin IP'} · ${applied.noshut ? 'up/up' : 'admin down'}</div>
                <div class="mono" style="font-size:0.78rem;">Gateway: ${applied.gw ? '192.168.10.1' : 'sin configurar'}</div>
              </div>
            </div>
            <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">
              Activa en orden lógico las 4 instrucciones necesarias en <span class="mono">S1(config)#</span> para que el administrador en <span class="mono">10.50.0.10</span> alcance al switch por SSH:
            </p>
            <div class="options-grid">
              ${sviCmds.map((c) => {
                const isOn = applied[c.key];
                return `<button type="button" class="option-btn ${isOn ? 'correct' : ''}" data-svkey="${c.key}" ${tested ? 'disabled' : ''}>
                  <span class="option-key">${isOn ? '✓' : '+'}</span>
                  <span class="mono">${esc(c.cmd)}</span>
                </button>`;
              }).join('')}
            </div>
            <div id="svi-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="svi-test-btn" class="btn btn-primary" ${tested ? 'disabled' : ''}>Probar acceso SSH remoto desde 10.50.0.10</button>
            </div>
          `;
          stageBody.querySelectorAll('[data-svkey]').forEach((b) => {
            b.addEventListener('click', () => {
              if (tested) return;
              ensureStarted();
              const k = b.getAttribute('data-svkey');
              applied[k] = !applied[k];
              sfx.click();
              paint();
            });
          });
          document.getElementById('svi-test-btn').addEventListener('click', () => {
            if (tested) return;
            ensureStarted();
            tested = true;
            const count = Object.values(applied).filter(Boolean).length;
            scoreAcc += (count / 4) * (100 / totalSteps);
            if (count === 4) {
              recordCorrect('¡SSH remoto exitoso! S1 VLAN 1 (192.168.10.2) está up/up y responde vía R1 (192.168.10.1).');
            } else {
              recordWrong(`Faltaron comandos en S1 (${count}/4). Sin no shutdown o ip default-gateway el switch no responde a otra subred.`);
            }
            updateHud(1, totalSteps, 'Simulador SVI');
            document.getElementById('svi-fb').innerHTML = `
              <div class="feedback-banner ${count === 4 ? 'ok' : 'bad'}">
                <strong>Prueba SSH desde 10.50.0.10 (${count}/4):</strong> ${count === 4 ? 'SSH 2.0 conectado a S1 (192.168.10.2) a través del gateway R1 (192.168.10.1).' : 'Conexión fallida: verifica interface vlan 1, ip address, no shutdown e ip default-gateway.'}
              </div>
              <div class="c2-next-row"><button type="button" id="svi-next" class="btn btn-gold">Resolver casos de verificación de Router y SVI →</button></div>
            `;
            document.getElementById('svi-next').addEventListener('click', () => {
              sfx.click();
              stepIdx = 1;
              emitStep(`Verificación 2/${totalSteps}`);
              renderCheck();
            });
          });
        }
        paint();
      }

      function renderCheck() {
        const q = checks[stepIdx - 1];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(q.topic)}</div>
          ${q.evidence ? `<pre class="show-pre">${esc(q.evidence)}</pre>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="svq-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Diagnóstico SVI / Router acertado.'); }
            else recordWrong('Revisa los estados up/down, no shutdown e ipv6 unicast-routing.');
            updateHud(stepIdx + 1, totalSteps, 'Simulador SVI');
            document.getElementById('svq-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="svq-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente caso →' : 'Finalizar Simulador SVI'}</button></div>
            `;
            document.getElementById('svq-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`Verificación ${stepIdx + 1}/${totalSteps}`); renderCheck(); }
              else finishActivity(scoreAcc, 'Configuraste SVI (interface vlan 1), ip default-gateway en S1 y verificación de interfaces de router.');
            });
          });
        });
      }

      renderSviLab();
    };

    // =========================================================================
    // 42. CURSO 3 M12 · ICMPv4 & ICMPv6 CODE DIAGNOSTICIAN (`c3_icmp_diag`)
    // =========================================================================
    registry.c3_icmp_diag = function runC3IcmpDiag(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;

      const v4Items = shuffle((spec.v4Codes || []).map((it, i) => ({ ...it, uid: `i4_${i}` })), prevOrder.zones?.i4 || null, (it) => it.uid);
      nextOrder.zones.i4 = v4Items.map((it) => it.uid);
      const v6Items = shuffle((spec.v6Codes || []).map((it, i) => ({ ...it, uid: `i6_${i}` })), prevOrder.zones?.i6 || null, (it) => it.uid);
      nextOrder.zones.i6 = v6Items.map((it) => it.uid);

      const cases = shuffle((spec.cases || []).map((q, i) => {
        const qid = `${spec.id}_ic_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = cases.map((q) => q.qid);
      persistOrder();

      const totalSteps = 2 + cases.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Diagnóstico ICMP');
      emitStep(`ICMPv4 1/${totalSteps}`);

      function renderCodeClassifier(itemsList, zonesList, kickerTitle, nextBtnText, onDone) {
        const placements = {};
        let selectedUid = null;
        let checked = false;

        function paint() {
          const unassigned = itemsList.filter((it) => !placements[it.uid]);
          stageBody.innerHTML = `
            <div class="c2-kicker">${esc(kickerTitle)}</div>
            <p style="margin:0 0 10px;color:var(--muted);font-size:0.9rem;">Asigna cada descripción exacta a su código numérico ICMP oficial:</p>
            <div class="token-pool">
              ${unassigned.length ? unassigned.map((it) => `<button type="button" class="chip-item ${selectedUid === it.uid ? 'selected' : ''}" data-uid="${it.uid}">${esc(it.label)}</button>`).join('') : '<span style="font-size:0.86rem;color:var(--muted);">Todos asignados. Presiona "Verificar códigos".</span>'}
            </div>
            <div class="zones-grid">
              ${zonesList.map((z) => {
                const placed = itemsList.filter((it) => placements[it.uid] === z.id);
                return `<div class="zone-box" data-zone="${esc(z.id)}">
                  <div class="zone-title mono">${esc(z.label)}</div>
                  <div style="font-size:0.78rem;color:var(--muted);margin-bottom:8px;">${esc(z.hint)}</div>
                  <div style="display:flex;flex-wrap:wrap;gap:6px;">
                    ${placed.map((it) => `<button type="button" class="chip-item" data-uid="${it.uid}" ${checked ? 'disabled' : ''}>${esc(it.label)} ${checked ? (it.zone === z.id ? '✓' : '✕') : '✕'}</button>`).join('')}
                  </div>
                </div>`;
              }).join('')}
            </div>
            <div id="ic-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="ic-check" class="btn btn-primary" ${unassigned.length > 0 || checked ? 'disabled' : ''}>Verificar códigos</button>
            </div>
          `;
          stageBody.querySelectorAll('.chip-item[data-uid]').forEach((c) => {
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
          stageBody.querySelectorAll('.zone-box').forEach((box) => {
            box.addEventListener('click', () => {
              if (checked || !selectedUid) return;
              ensureStarted();
              placements[selectedUid] = box.getAttribute('data-zone');
              selectedUid = null;
              sfx.click();
              paint();
            });
          });
          document.getElementById('ic-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            itemsList.forEach((it) => { if (placements[it.uid] === it.zone) ok++; });
            scoreAcc += (ok / itemsList.length) * (100 / totalSteps);
            if (ok === itemsList.length) recordCorrect(`¡Códigos ICMP clasificados al 100%!`);
            else recordWrong(`Acertaste ${ok}/${itemsList.length} códigos ICMP.`);
            updateHud(stepIdx + 1, totalSteps, 'Diagnóstico ICMP');
            paint();
            document.getElementById('ic-fb').innerHTML = `
              <div class="feedback-banner ${ok === itemsList.length ? 'ok' : 'bad'}"><strong>Resultado (${ok}/${itemsList.length}):</strong> Códigos verificados.</div>
              <div class="c2-next-row"><button type="button" id="ic-next" class="btn btn-gold">${esc(nextBtnText)}</button></div>
            `;
            document.getElementById('ic-next').addEventListener('click', () => {
              sfx.click();
              onDone();
            });
          });
        }
        paint();
      }

      function renderCase() {
        const q = cases[stepIdx - 2];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(q.topic)}</div>
          ${q.evidence ? `<div class="case-evidence">${esc(q.evidence)}</div>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="icq-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Código ICMP diagnosticado con precisión.'); }
            else recordWrong('Repasa la tabla de códigos IPv4 (0-3) e IPv6 (0-4) y TTL/Límite de saltos.');
            updateHud(stepIdx + 1, totalSteps, 'Diagnóstico ICMP');
            document.getElementById('icq-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="icq-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente diagnóstico →' : 'Finalizar Diagnóstico ICMP'}</button></div>
            `;
            document.getElementById('icq-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`Caso ${stepIdx + 1}/${totalSteps}`); renderCase(); }
              else finishActivity(scoreAcc, 'Dominaste los códigos oficiales ICMPv4 (0-3), ICMPv6 (0-4) y mensajes de TTL / Límite de saltos excedido.');
            });
          });
        });
      }

      renderCodeClassifier(
        v4Items,
        spec.v4Zones || [],
        `Etapa 1 de ${totalSteps} · ICMPv4 Destino Inalcanzable (Tipo 3 · Códigos 0, 1, 2, 3)`,
        'Continuar a ICMPv6 (Códigos 0–4) →',
        () => {
          stepIdx = 1;
          emitStep(`ICMPv6 2/${totalSteps}`);
          renderCodeClassifier(
            v6Items,
            spec.v6Zones || [],
            `Etapa 2 de ${totalSteps} · ICMPv6 Destino Inalcanzable (Tipo 1 · Códigos 0 al 4)`,
            'Resolver diagnósticos TTL / Límite de Saltos →',
            () => {
              stepIdx = 2;
              emitStep(`Caso 3/${totalSteps}`);
              renderCase();
            }
          );
        }
      );
    };

    // =========================================================================
    // 43. CURSO 3 M12 · ICMPv6 NEIGHBOR DISCOVERY FLOW (RS/RA, DAD, NS/NA) (`c3_nd_slaac_flow`)
    // =========================================================================
    registry.c3_nd_slaac_flow = function runC3NdSlaacFlow(ctx) {
      const { spec, stageBody, esc, shuffle, normalizeMcq, gradeMcqOption, prevOrder, nextOrder, persistOrder, updateHud, recordCorrect, recordWrong, ensureStarted, emitStep, finishActivity, sfx } = ctx;

      const flows = spec.flows || [];
      const checks = shuffle((spec.checks || []).map((q, i) => {
        const qid = `${spec.id}_ndq_${i}`;
        const norm = normalizeMcq(q, qid, prevOrder.options?.[qid] || null);
        nextOrder.options[qid] = norm.options.map((o) => o.id);
        return norm;
      }), prevOrder.questions || null, (q) => q.qid);
      nextOrder.questions = checks.map((q) => q.qid);
      persistOrder();

      const totalSteps = flows.length + checks.length;
      let stepIdx = 0;
      let scoreAcc = 0;
      updateHud(0, totalSteps, 'Flujo ICMPv6 ND');
      emitStep(`Flujo ND 1/${totalSteps}`);

      function renderFlow() {
        const fl = flows[stepIdx];
        const steps = (fl.steps || []).map((s, i) => ({ id: `nf_${stepIdx}_${i}`, idx: i, label: s }));
        let pool = shuffle(steps, prevOrder.order?.[`nf_${stepIdx}`] || null, (s) => s.id);
        nextOrder.order[`nf_${stepIdx}`] = pool.map((s) => s.id);
        persistOrder();

        const placed = [];
        let checked = false;

        function paint() {
          stageBody.innerHTML = `
            <div class="c2-kicker">Flujo ${stepIdx + 1} de ${totalSteps} · ${esc(fl.title)}</div>
            <div class="nd-flow-stage">
              <div class="nd-hop-track">
                ${(fl.nodes || []).map((n) => `<div class="nd-hop-pill mapped"><strong>${esc(n.name)}</strong><br><span class="mono" style="font-size:0.74rem;">${esc(n.addr)}</span></div>`).join('')}
              </div>
              <div style="font-size:0.86rem;color:var(--ink);">${esc(fl.summary)}</div>
            </div>
            <div class="token-pool">
              ${pool.length ? pool.map((s) => `<button type="button" class="chip-item" data-npk="${s.id}" ${checked ? 'disabled' : ''}>${esc(s.label)}</button>`).join('') : '<span style="font-size:0.86rem;color:var(--muted);">Secuencia armada. Presiona "Verificar flujo ND".</span>'}
            </div>
            <div class="zones-grid" style="grid-template-columns:1fr;">
              <div class="zone-box" style="min-height:96px;">
                <div class="zone-title">Orden del Intercambio ICMPv6 (1 → ${steps.length})</div>
                <div style="display:grid;gap:6px;">
                  ${placed.length ? placed.map((s, i) => `<button type="button" class="chip-item" data-nrm="${i}" ${checked ? 'disabled' : ''}><strong>${i + 1}.</strong> ${esc(s.label)} ${checked ? (s.idx === i ? '✓' : '✕') : '✕'}</button>`).join('') : '<span style="font-size:0.82rem;color:var(--muted);">Haz clic arriba para construir el flujo...</span>'}
                </div>
              </div>
            </div>
            <div id="ndf-fb"></div>
            <div class="c2-next-row">
              <button type="button" id="ndf-reset" class="btn btn-outline" ${checked ? 'disabled' : ''}>Reiniciar</button>
              <button type="button" id="ndf-check" class="btn btn-primary" ${pool.length > 0 || checked ? 'disabled' : ''}>Verificar flujo ND</button>
            </div>
          `;
          stageBody.querySelectorAll('[data-npk]').forEach((b) => {
            b.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              const id = b.getAttribute('data-npk');
              const item = pool.find((x) => x.id === id);
              if (item) { pool = pool.filter((x) => x.id !== id); placed.push(item); sfx.click(); paint(); }
            });
          });
          stageBody.querySelectorAll('[data-nrm]').forEach((b) => {
            b.addEventListener('click', () => {
              if (checked) return;
              ensureStarted();
              const [item] = placed.splice(Number(b.getAttribute('data-nrm')), 1);
              if (item) { pool.push(item); sfx.click(); paint(); }
            });
          });
          document.getElementById('ndf-reset').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            pool = shuffle(steps, null, (s) => s.id); placed.length = 0; sfx.click(); paint();
          });
          document.getElementById('ndf-check').addEventListener('click', () => {
            if (checked) return;
            ensureStarted();
            checked = true;
            let ok = 0;
            placed.forEach((s, i) => { if (s.idx === i) ok++; });
            scoreAcc += (ok / steps.length) * (100 / totalSteps);
            if (ok === steps.length) recordCorrect(`¡Flujo ${fl.title} simulado con éxito!`);
            else recordWrong(`Acertaste ${ok}/${steps.length} pasos en ${fl.title}.`);
            updateHud(stepIdx + 1, totalSteps, 'Flujo ICMPv6 ND');
            paint();
            document.getElementById('ndf-fb').innerHTML = `
              <div class="feedback-banner ${ok === steps.length ? 'ok' : 'bad'}"><strong>Resultado (${ok}/${steps.length}):</strong> ${esc(fl.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="ndf-next" class="btn btn-gold">${stepIdx + 1 < flows.length ? 'Siguiente flujo ND →' : 'Resolver análisis finales →'}</button></div>
            `;
            document.getElementById('ndf-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < flows.length) { emitStep(`Flujo ND ${stepIdx + 1}/${totalSteps}`); renderFlow(); }
              else { emitStep(`Casos ND ${stepIdx + 1}/${totalSteps}`); renderCheck(); }
            });
          });
        }
        paint();
      }

      function renderCheck() {
        const q = checks[stepIdx - flows.length];
        let done = false;
        const letters = ['A', 'B', 'C', 'D'];
        stageBody.innerHTML = `
          <div class="c2-kicker">Etapa ${stepIdx + 1} de ${totalSteps} · ${esc(q.topic)}</div>
          ${q.evidence ? `<div class="case-evidence">${esc(q.evidence)}</div>` : ''}
          <div class="scenario-prompt">${esc(q.prompt)}</div>
          <div class="options-grid">
            ${q.options.map((o, i) => `<button type="button" class="option-btn" data-oid="${esc(o.id)}"><span class="option-key">${letters[i]}</span><span>${esc(o.text)}</span></button>`).join('')}
          </div>
          <div id="ndq-fb"></div>
        `;
        stageBody.querySelectorAll('.option-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (done) return;
            ensureStarted();
            done = true;
            const chosen = btn.getAttribute('data-oid');
            const { isOk } = gradeMcqOption(q, chosen);
            stageBody.querySelectorAll('.option-btn').forEach((b) => {
              const bid = b.getAttribute('data-oid');
              b.disabled = true;
              if (bid === q.correctOptionId) b.classList.add('correct');
              else if (bid === chosen && !isOk) b.classList.add('wrong');
            });
            if (isOk) { scoreAcc += 100 / totalSteps; recordCorrect('Análisis Neighbor Discovery correcto.'); }
            else recordWrong('Recuerda: RA cada 200s para SLAAC con gateway fe80::1, NS con :: para DAD.');
            updateHud(stepIdx + 1, totalSteps, 'Flujo ICMPv6 ND');
            document.getElementById('ndq-fb').innerHTML = `
              <div class="feedback-banner ${isOk ? 'ok' : 'bad'}"><strong>${isOk ? '✓ Correcto:' : '✗ Incorrecto:'}</strong> ${esc(q.explanation)}</div>
              <div class="c2-next-row"><button type="button" id="ndq-next" class="btn btn-gold">${stepIdx + 1 < totalSteps ? 'Siguiente análisis →' : 'Finalizar Flujo ND'}</button></div>
            `;
            document.getElementById('ndq-next').addEventListener('click', () => {
              sfx.click();
              stepIdx++;
              if (stepIdx < totalSteps) { emitStep(`Casos ND ${stepIdx + 1}/${totalSteps}`); renderCheck(); }
              else finishActivity(scoreAcc, 'Dominaste ICMPv6 Neighbor Discovery: RS/RA (200s SLAAC fe80::1), NS (DAD) y NS→NA (IPv6 a MAC).');
            });
          });
        });
      }

      renderFlow();
    };

    return registry;
  }

  global.ND_C2_ENGINES = registerC2Engines();
})(window);
