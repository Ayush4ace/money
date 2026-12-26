'use strict';

/* =====================================================================
   MAIN APP — Option, FII/DII, Money Flow, Result Page, Zoom, Init
   Depends on (loaded before this file):
     config.js       → CONFIG, Store, UI
     scoring.js      → Scoring
     result-engine.js→ ResultEngine
     entry-page.js   → global EntryPage (runEntry, syncAutoFill, …)
   ===================================================================== */

const App = (() => {

  /* ---------- VIX helpers ---------- */
  function vixBand(v) {
    if (v >= CONFIG.VIX.MIN && v < CONFIG.VIX.SIDEWAY_MAX) return { cls: 'sideway', label: '🟢 Sideway' };
    if (v >= CONFIG.VIX.SIDEWAY_MAX && v < CONFIG.VIX.RANGE_MAX) return { cls: 'range-vol', label: '⚖️ Range Volatility' };
    return { cls: 'high-vol', label: '🔴 High Volatility' };
  }

  function entryVixRegime(v) {
    if (v === null || v === undefined || !isFinite(Number(v))) return 'unknown';
    const x = Number(v);
    if (x < 11) return 'low';
    if (x <= 14) return 'mid';
    return 'high';
  }

  let currentVix = Store.getNum(CONFIG.LS.VIX, CONFIG.VIX.DEFAULT);
  currentVix = Math.max(CONFIG.VIX.MIN, Math.min(CONFIG.VIX.MAX, currentVix));

  function updateVixDisplay() {
    const v = Math.round(currentVix * 10) / 10;
    currentVix = v;
    const displayEl = document.getElementById('vixDisplay');
    displayEl.textContent = v.toFixed(1);
    const band = vixBand(v);
    displayEl.className = 'vix-value-display ' + band.cls;
    const statusEl = document.getElementById('vixStatus');
    statusEl.textContent = band.label;
    statusEl.className = 'vix-status ' + band.cls;
    Store.set(CONFIG.LS.VIX, v);
    EntryPage.syncAutoFill();
    ResultPage.refresh();
  }

  function bindVix() {
    document.getElementById('vixPlusBtn').addEventListener('click', () => {
      if (currentVix < CONFIG.VIX.MAX) {
        currentVix = Math.min(CONFIG.VIX.MAX, currentVix + 0.1);
        updateVixDisplay();
        if (navigator.vibrate) navigator.vibrate(10);
      }
    });
    document.getElementById('vixMinusBtn').addEventListener('click', () => {
      if (currentVix > CONFIG.VIX.MIN) {
        currentVix = Math.max(CONFIG.VIX.MIN, currentVix - 0.1);
        updateVixDisplay();
        if (navigator.vibrate) navigator.vibrate(10);
      }
    });
  }

  /* ===================== OPTION ===================== */
  function runOption(e) {
    const btn = UI.getPrimaryBtn(e, '#page-option');
    UI.setLoading(btn, true);

    setTimeout(() => {
      const callOI  = +document.getElementById('l1').value || 0;
      const callCOI = +document.getElementById('l2').value || 0;
      const callVOL = +document.getElementById('l3').value || 0;
      const callIV  = +document.getElementById('calliv').value || 0;
      const putOI   = +document.getElementById('r1').value || 0;
      const putCOI  = +document.getElementById('r2').value || 0;
      const putVOL  = +document.getElementById('r3').value || 0;
      const putIV   = +document.getElementById('putiv').value || 0;

      let bias = 'SIDEWAYS';

      const L = [callOI, callCOI, callVOL];
      const lMax = Math.max(...L), lMin = Math.min(...L);
      const lDiff = lMax - lMin;
      document.getElementById('lout').innerHTML =
        `LEFT DIFF : ${lDiff}<br>${lDiff > 100 ? 'WEAK RESISTANCE' : 'STRONG RESISTANCE'}`;
      document.getElementById('lout').dataset.diff = lDiff;   // ✅ NEW — for confidence engine

      const R = [putOI, putCOI, putVOL];
      const rMax = Math.max(...R), rMin = Math.min(...R);
      const rDiff = rMax - rMin;
      document.getElementById('rout').innerHTML =
        `RIGHT DIFF : ${rDiff}<br>${rDiff > 100 ? 'WEAK SUPPORT' : 'STRONG SUPPORT'}`;
      document.getElementById('rout').dataset.diff = rDiff;   // ✅ NEW — for confidence engine

      // Cross-common value
      const leftVals  = [callOI, callCOI, callVOL];
      const rightVals = [putOI,  putCOI,  putVOL];
      let crossCommon = null;
      for (const lv of leftVals) {
        for (const rv of rightVals) {
          if (lv === rv && lv !== 0) { crossCommon = lv; break; }
        }
        if (crossCommon !== null) break;
      }
      const hasCrossMatch = crossCommon !== null;
      const rangeVal = hasCrossMatch ? 0 : (lMin - rMax);

      if (lDiff > rDiff) bias = 'BULLISH';
      else if (rDiff > lDiff) bias = 'BEARISH';
      else bias = 'SIDEWAYS';

      /* ---- IV skew ---- */
      const ivSkew = putIV - callIV;
      let ivCompare = 'NEUTRAL';
      let ivSignal  = 'WAIT';
      let ivStrength = 'BALANCED';

      if (ivSkew >= 4)       { ivCompare = 'STRONG PUT IV SKEW';  ivSignal = 'PUT BIAS';  ivStrength = 'STRONG'; }
      else if (ivSkew >= 1)  { ivCompare = 'PUT IV SKEW';         ivSignal = 'PUT BIAS';  ivStrength = 'MODERATE'; }
      else if (ivSkew <= -4) { ivCompare = 'STRONG CALL IV SKEW'; ivSignal = 'CALL BIAS'; ivStrength = 'STRONG'; }
      else if (ivSkew <= -1) { ivCompare = 'CALL IV SKEW';        ivSignal = 'CALL BIAS'; ivStrength = 'MODERATE'; }

      const ivSkewGap  = Math.abs(ivSkew);
      const ivSkewFlag = ivSkew >= 1;

      /* ---- Resistance / Support ---- */
      let resistance, support;
      if (lDiff === 0)      resistance = lMin;
      else if (lDiff <= 200) resistance = lMin + 100;
      else                   resistance = lMin;

      if (rDiff === 0)      support = rMax;
      else if (rDiff <= 200) support = rMax - 100;
      else                   support = rMax;

      if (bias === 'BULLISH' && lDiff > 100) resistance = lMin;
      if (bias === 'BEARISH' && rDiff > 100) support = rMax;

      if (hasCrossMatch) {
        resistance = crossCommon;
        support = crossCommon;
      } else if (rangeVal >= 200) {
        resistance = lMin;
        support = rMax;
      }

      const finalRange = Math.abs(resistance - support);

      Store.set(CONFIG.LS.RANGE,       finalRange);
      Store.set(CONFIG.LS.OPT_BIAS,    bias);
      Store.set(CONFIG.LS.OPT_SCORE,   Scoring.option(bias, finalRange));
      Store.set(CONFIG.LS.RESISTANCE,  resistance);
      Store.set(CONFIG.LS.SUPPORT,     support);
      Store.set(CONFIG.LS.IV_SKEW,     ivSkewFlag);
      Store.set(CONFIG.LS.IV_SKEW_GAP, ivSkew.toFixed(2));   // signed: -6.00 ya +6.00
      Store.set('ivSignal',   ivSignal);
      Store.set('ivStrength', ivStrength);
      Store.set(CONFIG.LS.CALL_IV, callIV);
      Store.set(CONFIG.LS.PUT_IV,  putIV);
      Store.set('leftDiff',  lDiff);      // ✅ NEW — persistent for confidence engine
      Store.set('rightDiff', rDiff);      // ✅ NEW

      EntryPage.syncResistanceSupport();
      EntryPage.loadAutoInfo();
      EntryPage.syncAutoFill();
      MoneyPage.syncAutoFill();

      const color = bias === 'BULLISH' ? '#22c55e' : bias === 'BEARISH' ? '#ef4444' : '#3b82f6';
      const bg    = bias === 'BULLISH' ? '#f0fdf4' : bias === 'BEARISH' ? '#fef2f2' : '#eff6ff';
      const score = Scoring.option(bias, finalRange);

      const ivSkewMsg = `
        <div class="skew-warning">
          <span class="skew-title">IV SKEW: ${ivSkew > 0 ? '+' : ''}${ivSkew.toFixed(2)}</span>
          <span class="skew-sub">
            ${ivCompare}<br>
            SIGNAL: <b>${ivSignal}</b><br>
            STRENGTH: <b>${ivStrength}</b>
          </span>
        </div>`;

      document.getElementById('optionResult').innerHTML = `
        <div class="result-box" style="border-left-color:${color}; background:${bg}">
          SETUP RANGE : ${finalRange}${hasCrossMatch ? ' <span style="color:#dc2626;font-weight:700;">(R = S)</span>' : ''}<br><br>
          OPTION CHAIN BIAS : ${bias}<br><br>
          RESISTANCE LEVEL : ${resistance}<br><br>
          SUPPORT LEVEL : ${support}<br><br>
          IV STRUCTURE : ${ivCompare}<br>
          CALL IV : ${callIV} | PUT IV : ${putIV}
          ${ivSkewMsg}
          <div style="margin-top:8px; font-size:0.75rem; color:#64748b;">
            Weighted Score (30%): ${score >= 0 ? '+' : ''}${(score * 100).toFixed(1)} pts
          </div>
        </div>`;

      ResultPage.refresh();
      UI.setLoading(btn, false);
    }, 300);
  }

  /* ===================== FII / DII ===================== */
  function runFiiDii(e) {
    const btn = UI.getPrimaryBtn(e, '#page-fiidii');
    UI.setLoading(btn, true);

    setTimeout(() => {
      const fii        = parseFloat(document.getElementById('fii').value);
      const dii        = parseFloat(document.getElementById('dii').value);
      const closePrice = parseFloat(document.getElementById('closePrice').value);
      const preOpen    = parseFloat(document.getElementById('preOpen').value);

      if ([fii, dii, closePrice, preOpen].some(isNaN)) {
        UI.showInlineError('fiiOutput', 'Please enter all four values (FII, DII, Prev Close, Pre-Open).');
        UI.setLoading(btn, false); return;
      }
      if (closePrice <= 0) {
        UI.showInlineError('fiiOutput', 'Prev Close must be greater than 0.');
        UI.setLoading(btn, false); return;
      }

      const gapPoints  = preOpen - closePrice;
      const gapPercent = ((gapPoints / closePrice) * 100).toFixed(2);

      let bias = '', trade = '', entry = '', strike = '', sl = '', target = '', cls = '';
      let gapType = '', gapView = '', openingPlan = '';

      if (gapPoints >= 80) {
        gapType = '📈 GAP UP OPEN BLOW RESISTANCE';
        if (fii < -2000) { gapView = '⚠️ Strong Bearish Institutional Data + Gap Up'; openingPlan = 'Possible Profit booking at resistance level.'; }
        else if (fii > 0) { gapView = 'Bullish continuation possible'; openingPlan = 'Buy dip strategy possible.'; }
        else               { gapView = 'Gap-up trap possible';         openingPlan = 'Watch for reversal confirmation.'; }
      } else if (gapPoints <= -80) {
        gapType = '📉 GAP DOWN OPEN';
        if (fii < -1000) { gapView = 'Bearish continuation possible.'; openingPlan = 'Sell on rise setup possible.'; }
        else             { gapView = 'Gap-down recovery possible';    openingPlan = 'Watch for reversal buying.'; }
      } else {
        gapType = '➡️ FLAT OPEN';
        gapView = 'Range / sideways -- GO WITH TREND';
        openingPlan = 'Wait for opening range breakout / breakdown.';
      }

      if (fii < -3000) {
        bias = 'STRONG BEARISH';
        if (gapPoints > 80) {
          trade = 'WAIT FOR SHORT COVERING FINISH';
          entry = 'Avoid immediate PE buying. Wait for opening high rejection.';
          strike = 'Watch ATM PE after reversal';
          sl = 'Opening High';
          target = 'Intraday Breakdown';
          cls = 'bear';
        } else {
          trade = 'BUY PUT (PE)';
          entry = 'Bounce → Breakdown';
          strike = Math.round(preOpen / 50) * 50;
          sl = 'Premium -30%';
          target = 'Premium +60%';
          cls = 'bear';
        }
      } else if (fii > 500) {
        bias = 'STRONG BULLISH';
        trade = 'BUY CALL (CE)';
        entry = 'Dip → Reversal';
        strike = Math.round(preOpen / 50) * 50;
        sl = 'Premium -30%';
        target = 'Premium +60%';
        cls = 'bull';
      } else if (fii < 0 && fii > -1500 && Math.abs(fii) < dii) {
        bias = 'BULLISH TREND';
        trade = 'Bullish at support level -- After breakdown bearish';
        entry = 'Buy at support level.';
        strike = '-';
        sl = 'Last support of day';
        target = '-';
        cls = 'info';
      } else if (fii < -1500 && fii >= -3000 && dii > Math.abs(fii)) {
        bias = 'WEAK BULLISH TREND';
        trade = 'SHARP BEARISH MOVE ON TOP';
        entry = 'Price Action Needed';
        strike = '-';
        sl = '-';
        target = '-';
        cls = 'side';
      } else {
        bias = 'WEAK BULLISH TREND';
        trade = 'WAIT CONFIRMATION';
        entry = 'Price Action Needed';
        strike = '-';
        sl = '-';
        target = '-';
        cls = 'side';
      }

      let special = '';
      if (fii > 3000 && dii > 0)              special += '⚡ Possible SHORT COVERING RALLY<br>';
      if (fii < -4000 && gapPoints < 0)       special += '🔥 Panic selling probability high<br>';
      if (fii < -4000 && dii > 5000)          special += '🔥 Volatility Market. Both side big move<br>';
      if (fii > 1000 && gapPoints > 0)        special += '🚀 Strong institutional bullish momentum<br>';
      if (Math.abs(gapPoints) > 150)          special += '⚠️ High volatility expected after opening<br>';
      if (fii < -3000 && gapPoints > 80)      special += '🧠 Bearish data + Gap Up above resistance = Short covering or trap rally possible<br>';
      if (fii > 3000 && gapPoints < -80)      special += '🧠 Bullish data but Gap Down = Dip buying probability high<br>';

      Store.set(CONFIG.LS.FII_BIAS,  bias);
      Store.set(CONFIG.LS.FII_SCORE, Scoring.fii(bias));

      EntryPage.syncAutoFill();
      // ✅ FII/DII values save + cross-sync
      saveFiiInputs();
      syncLinkedFieldsFromSource('preOpen');
      syncLinkedFieldsFromSource('closePrice');

      const color = cls === 'bull' ? '#22c55e' : cls === 'bear' ? '#ef4444' : '#f59e0b';
      const bg    = cls === 'bull' ? '#f0fdf4' : cls === 'bear' ? '#fef2f2' : '#fffbeb';
      const score = Scoring.fii(bias);

      document.getElementById('fiiOutput').innerHTML = `
        <div class="result-box" style="border-left-color:${color}; background:${bg}">
          <div style="font-weight:700; font-size:1rem;">📊 Market Bias: ${bias}</div>
          <div style="margin-top:6px;">
            <b>📈 Opening Scenario</b><br>
            Prev Close: ${closePrice} | Pre-Open: ${preOpen} | Gap: ${gapPoints} (${gapPercent}%)<br>
            <span style="font-weight:700;">${gapType}</span><br>${gapView}<br>
            <b>Opening Plan:</b> ${openingPlan}
          </div>
          <div style="margin-top:6px; border-top:1px solid #e9edf4; padding-top:6px;">
            <b>🎯 Trade Setup</b><br>
            Trade: ${trade}<br>Entry: ${entry}<br>Strike: ${strike}<br>
            <b>⚡ Special:</b> ${special || 'No special signals'}
          </div>
          <div style="margin-top:6px; font-size:0.75rem; color:#64748b;">
            Weighted Score (50%): ${score >= 0 ? '+' : ''}${(score * 100).toFixed(1)} pts
          </div>
        </div>`;

      ResultPage.refresh();
      UI.setLoading(btn, false);
    }, 300);
  }

  /* ===================== MONEY ===================== */
  const MoneyPage = (() => {
    function syncAutoFill() {
      const resLS = Store.get(CONFIG.LS.RESISTANCE);
      const supLS = Store.get(CONFIG.LS.SUPPORT);
      const resEl = document.getElementById('resistance');
      const supEl = document.getElementById('support');
      const banner = document.getElementById('moneyAutofillBanner');
      if (!resEl || !supEl) return;

      const resOk = resLS !== null && resLS !== '' && !isNaN(parseFloat(resLS));
      const supOk = supLS !== null && supLS !== '' && !isNaN(parseFloat(supLS));

      if (resOk && document.activeElement !== resEl) resEl.value = resLS;
      if (supOk && document.activeElement !== supEl) supEl.value = supLS;

      if (!banner) return;
      const parts = [];
      if (resOk) parts.push(`<b>R = ${UI.fmt(parseFloat(resLS))}</b>`);
      if (supOk) parts.push(`<b>S = ${UI.fmt(parseFloat(supLS))}</b>`);

      if (resOk && supOk) {
        banner.className = 'autofill-banner loaded';
        banner.innerHTML = `✓ Auto-filled from Option Analysis: ${parts.join(' &nbsp;·&nbsp; ')} <span class="src-tag">Option</span>`;
      } else if (resOk || supOk) {
        banner.className = 'autofill-banner warn';
        const missing = [];
        if (!resOk) missing.push('Resistance');
        if (!supOk) missing.push('Support');
        banner.innerHTML = `⚠️ Partially auto-filled: ${parts.join(' &nbsp;·&nbsp; ')} — run Option Analysis to fill ${missing.join(' & ')}`;
      } else {
        banner.className = 'autofill-banner';
        banner.innerHTML = `⏳ Waiting for Option Analysis to provide Resistance &amp; Support…`;
      }
    }
    return { syncAutoFill };
  })();

  function runMoneyFlow(e) {
    const btn = UI.getPrimaryBtn(e, '#page-money');
    UI.setLoading(btn, true);
    MoneyPage.syncAutoFill();

    setTimeout(() => {
      const support    = +document.getElementById('support').value;
      const resistance = +document.getElementById('resistance').value;
      const spot       = +document.getElementById('spot').value;

      if ([support, resistance, spot].some(isNaN)) {
        UI.showInlineError('moneyFlowResult', 'Please enter all three values (Resistance, Support, Spot).');
        UI.setLoading(btn, false); return;
      }

      let structure = 'RANGE MARKET';
      const distSupport    = spot - support;
      const distResistance = resistance - spot;

      if (spot > resistance)      structure = 'BREAKOUT BUYING';
      else if (spot < support)    structure = 'BREAKDOWN SELLING';

      let bias;
      if (distSupport < distResistance)      bias = 'BULLISH SIDE';
      else if (distResistance < distSupport) bias = 'BEARISH SIDE';
      else                                    bias = 'NEUTRAL';

      let suggestion = '';
      if (structure === 'RANGE MARKET')         suggestion = 'Avoid breakout trades';
      else if (structure === 'BREAKOUT BUYING') suggestion = 'CALL BUY BIAS';
      else                                       suggestion = 'PUT BUY BIAS';

      const score = Scoring.money(bias, structure);

      Store.set(CONFIG.LS.MONEY_BIAS,  bias);
      Store.set(CONFIG.LS.MONEY_SCORE, score);

      // ✅ Money inputs save
      saveMoneyInputs();

      const color   = bias === 'BULLISH SIDE' ? '#22c55e' : bias === 'BEARISH SIDE' ? '#ef4444' : '#facc15';
      const biasCls = bias === 'BULLISH SIDE' ? 'green'  : bias === 'BEARISH SIDE' ? 'red'     : 'yellow';

      document.getElementById('moneyFlowResult').innerHTML = `
        <div class="result-box" style="border-left-color:${color}">
          MONEY FLOW BIAS : <span class="${biasCls} highlight">${bias}</span><br><br>
          RESISTANCE : ${resistance}<br>SUPPORT : ${support}<br>SPOT : ${spot}<br><br>
          STRUCTURE : ${structure}<br>SUGGESTION : ${suggestion}<br><br>
          DIST SUPPORT : ${distSupport} | DIST RESISTANCE : ${distResistance}<br>
          DIFFERENCE : ${distResistance - distSupport}
          <span style="font-weight:400;color:#64748b;">(if &lt; 50 → SIDEWAY)</span>
          <div style="margin-top:8px; font-size:0.75rem; color:#64748b;">
            Weighted Score (20%): ${score >= 0 ? '+' : ''}${(score * 100).toFixed(1)} pts
          </div>
        </div>`;

      ResultPage.refresh();
      UI.setLoading(btn, false);
    }, 300);
  }

  /* ===================== RESULT PAGE ===================== */
  const ResultPage = (() => {
    function refresh() {
      const r = ResultEngine.compute();
      const w = CONFIG.WEIGHTS;

      const optBiasTxt   = Store.get(CONFIG.LS.OPT_BIAS,   '—') || '—';
      const fiiBiasTxt   = Store.get(CONFIG.LS.FII_BIAS,   '—') || '—';
      const moneyBiasTxt = Store.get(CONFIG.LS.MONEY_BIAS, '—') || '—';

      const optScorePct   = (r.optScore   * w.option * 100);
      const fiiScorePct   = (r.fiiScore   * w.fii    * 100);
      const moneyScorePct = (r.moneyScore * w.money  * 100);

      const setScore = (id, val) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.textContent = (val >= 0 ? '+' : '') + val.toFixed(1);
        el.className = 'w-score ' + UI.scoreClass(val, 0);
      };
      setScore('wOptScore',   optScorePct);
      setScore('wFiiScore',   fiiScorePct);
      setScore('wMoneyScore', moneyScorePct);

      const setBias = (id, txt) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.textContent = txt;
      };
      setBias('wOptBias',   optBiasTxt);
      setBias('wFiiBias',   fiiBiasTxt);
      setBias('wMoneyBias', moneyBiasTxt);

      const wTotalEl = document.getElementById('wTotal');
      if (wTotalEl) {
        wTotalEl.textContent = (r.weighted >= 0 ? '+' : '') + r.weighted.toFixed(2);
        wTotalEl.className = 'total-score ' + UI.scoreClass(r.weighted, 0);
      }

      document.getElementById('rRange').textContent     = UI.fmt(r.rangeVal);
      document.getElementById('rRes').textContent       = UI.fmt(r.resistance);
      document.getElementById('rSup').textContent       = UI.fmt(r.support);
      document.getElementById('rVixStatus').textContent = r.band.label;

      const v = ResultEngine.verdict(r.weighted);
      const overlay = ResultEngine.applyOverlays(v, r);

      const badge = document.getElementById('finalVerdictBadge');
      badge.textContent = overlay.label;
      badge.style.background = overlay.cls === 'pos' ? '#dcfce7'
                             : overlay.cls === 'neg' ? '#fee2e2' : '#f1f5f9';
      badge.style.color      = overlay.cls === 'pos' ? '#166534'
                             : overlay.cls === 'neg' ? '#991b1b' : '#64748b';

      const tradeText = document.getElementById('finalTradeText');
      tradeText.textContent = overlay.trade;
      tradeText.style.color = overlay.color;
      const tradeBox = document.getElementById('finalTradeBox');
      if (tradeBox) tradeBox.style.borderLeftColor = overlay.color;

      const focusBox = document.getElementById('intradayFocusItems');
      if (focusBox) {
        const ivSkew = parseFloat(Store.get(CONFIG.LS.IV_SKEW_GAP, '0')) || 0;
        const ivStrength = Store.get('ivStrength', '');
        let html = '';

        if (Math.abs(ivSkew) >= 1) {
          const skewCls = ivSkew > 0 ? 'warn' : 'bull';
          const skewTag = ivSkew > 0 ? 'PUT > CALL' : 'CALL > PUT';
          html += `<div class="focus-item ${skewCls}">
            <span class="focus-icon">📐</span>
            <span class="focus-text">
              <span class="focus-tag iv-skew">IV SKEW ${skewTag} (${ivSkew.toFixed(2)}${ivStrength ? ' · ' + ivStrength : ''})</span>
              ${ivSkew > 0 ? 'Put premium richer — downside fear / short-covering likely on gap-up.' : 'Call premium richer — upside greed / breakout-chase likely.'}
            </span></div>`;
        } else {
          html += `<div class="focus-item neutral">
            <span class="focus-icon">⚖️</span>
            <span class="focus-text"><span class="focus-tag iv-ok">IV BALANCED</span> No strong option-side skew. Trade with range / regime rules.</span>
          </div>`;
        }

        const vixVal = r.vix;
        if (vixVal >= CONFIG.VIX.RANGE_MAX) {
          html += `<div class="focus-item warn">
            <span class="focus-icon">🔥</span>
            <span class="focus-text"><span class="focus-tag vix-pos">VIX HIGH ${vixVal.toFixed(1)}</span> Only breakout / breakdown. Avoid mean-reversion scalps.</span>
          </div>`;
        } else if (vixVal < CONFIG.VIX.SIDEWAY_MAX) {
          html += `<div class="focus-item bull">
            <span class="focus-icon">🌿</span>
            <span class="focus-text"><span class="focus-tag vix-neg">VIX LOW ${vixVal.toFixed(1)}</span> Range-bound — fade extremes at S / R.</span>
          </div>`;
        } else {
          html += `<div class="focus-item neutral">
            <span class="focus-icon">📊</span>
            <span class="focus-text">VIX mid-range ${vixVal.toFixed(1)} — use extension S/R with caution.</span>
          </div>`;
        }

        const lb = document.getElementById('lastBehaviour');
        if (lb) {
          const lbv = lb.value;
          if (lbv === 'breakout')  html += `<div class="focus-item bull"><span class="focus-icon">🚀</span><span class="focus-text">Last session was a <b>breakout</b> — favour CALL focus.</span></div>`;
          if (lbv === 'breakdown') html += `<div class="focus-item bear"><span class="focus-icon">🩸</span><span class="focus-text">Last session was a <b>breakdown</b> — favour PUT focus.</span></div>`;
        }

        focusBox.innerHTML = html;
      }

      /* ✅ NEW — Confidence block */
      renderConfidence(r);

      const dateEl = document.getElementById('todayDate');
      if (dateEl) {
        dateEl.textContent = new Date().toLocaleDateString('en-IN', {
          weekday: 'short', day: '2-digit', month: 'short', year: 'numeric'
        });
      }
    }

    /* ===================== ✅ CONFIDENCE ENGINE (NEW) ===================== */
    function renderConfidence(r) {
      const box = document.getElementById('confidenceItems');
      const scoreEl = document.getElementById('confidenceScore');
      if (!box) return;

      const ivSkew = parseFloat(Store.get(CONFIG.LS.IV_SKEW_GAP, '0')) || 0;
      const fiiRaw = document.getElementById('fii') ? document.getElementById('fii').value : '';
      const fii    = fiiRaw === '' ? NaN : parseFloat(fiiRaw);
      const openRaw = document.getElementById('todayOpen') ? document.getElementById('todayOpen').value : '';
      const open    = openRaw === '' ? NaN : parseFloat(openRaw);

      const R = parseFloat(r.resistance);
      const S = parseFloat(r.support);

      const leftDiffRaw  = document.getElementById('lout') ? document.getElementById('lout').dataset.diff : null;
      const rightDiffRaw = document.getElementById('rout') ? document.getElementById('rout').dataset.diff : null;
      const leftDiff  = leftDiffRaw  !== null && leftDiffRaw  !== undefined ? parseInt(leftDiffRaw, 10)  : parseInt(Store.get('leftDiff', '-1'), 10);
      const rightDiff = rightDiffRaw !== null && rightDiffRaw !== undefined ? parseInt(rightDiffRaw, 10) : parseInt(Store.get('rightDiff', '-1'), 10);

      const vix = r.vix;

      const items = [];
      let hits = 0, total = 0;

      /* ---- Rule 1: STRONG CALL SKEW + open near support (±60) → 80% ---- */
      if (ivSkew <= -4 && isFinite(open) && isFinite(S) && Math.abs(open - S) <= 60) {
        items.push({ icon: '🟢', text: `<b>STRONG CALL SKEW</b> + Open near Support (±60) → Support bounce / breakdown`, pct: 80, cls: 'hit' });
        hits += 80; total += 100;
      }

      /* ---- Rule 2: STRONG PUT SKEW + open near resistance (±60) → 80% ---- */
      if (ivSkew >= 4 && isFinite(open) && isFinite(R) && Math.abs(open - R) <= 60) {
        items.push({ icon: '🔴', text: `<b>STRONG PUT SKEW</b> + Open near Resistance (±60) → Breakout / resistance rejection`, pct: 80, cls: 'hit' });
        hits += 80; total += 100;
      }

      /* ---- Rule 3a: STRONG RESISTANCE (LEFT DIFF = 0) + STRONG PUT IV → 80% ---- */
      if (leftDiff === 0 && ivSkew >= 4) {
        items.push({ icon: '🧱', text: `<b>STRONG RESISTANCE</b> (Left Diff = 0) + Strong PUT IV → Breakout / resistance rejection`, pct: 80, cls: 'hit' });
        hits += 80; total += 100;
      }

      /* ---- Rule 3b: STRONG SUPPORT (RIGHT DIFF = 0) + STRONG PUT IV → 80% ---- */
      if (rightDiff === 0 && ivSkew >= 4) {
        items.push({ icon: '🛡️', text: `<b>STRONG SUPPORT</b> (Right Diff = 0) + Strong PUT IV → Support bounce / breakdown`, pct: 80, cls: 'hit' });
        hits += 80; total += 100;
      }

      /* ---- Rule 4: FII > 0 → Support rejection / breakdown / extension breakdown → 80% ---- */
      if (isFinite(fii) && fii > 0) {
        items.push({ icon: '🏛️', text: `<b>FII &gt; 0</b> → Support rejection / Support breakout / Extension support breakdown`, pct: 80, cls: 'hit' });
        hits += 80; total += 100;
      }

      /* ---- Rule 5: FII < -3500 → Resistance bounce / breakdown / extension breakout → 80% ---- */
      if (isFinite(fii) && fii < -3500) {
        items.push({ icon: '🏛️', text: `<b>FII &lt; −3500</b> → Resistance bounce / Resistance breakdown / Extension resistance breakout`, pct: 80, cls: 'hit' });
        hits += 80; total += 100;
      }

      /* ---- Rule 6: VIX logic → 60% ---- */
      if (isFinite(vix)) {
        let vixMsg = '';
        if (vix >= CONFIG.VIX.RANGE_MAX)      vixMsg = `VIX High (${vix.toFixed(1)}) — only breakout / breakdown setups`;
        else if (vix < CONFIG.VIX.SIDEWAY_MAX) vixMsg = `VIX Low (${vix.toFixed(1)}) — range-bound, fade extremes`;
        else                                   vixMsg = `VIX Mid (${vix.toFixed(1)}) — use extension S/R with caution`;
        items.push({ icon: '📊', text: `<b>VIX Logic</b> → ${vixMsg}`, pct: 60, cls: 'warn' });
        hits += 60; total += 100;
      }

      /* ---- Render ---- */
      if (items.length === 0) {
        box.innerHTML = `<div class="conf-item neutral">
          <span class="conf-icon">⚪</span>
          <span class="conf-text">No confidence rule triggered yet. Run Option Analysis + FII/DII analysis and set Today Open.</span>
        </div>`;
        if (scoreEl) {
          scoreEl.textContent = '—';
          scoreEl.className = 'conf-summary-value';
        }
        return;
      }

      box.innerHTML = items.map(it => `
        <div class="conf-item ${it.cls}">
          <span class="conf-icon">${it.icon}</span>
          <span class="conf-text">${it.text}</span>
          <span class="conf-pct">${it.pct}%</span>
        </div>
      `).join('');

      const avg = total > 0 ? Math.round(hits / total * 100) : 0;
      if (scoreEl) {
        scoreEl.textContent = avg + '%  (' + items.length + ' rule' + (items.length > 1 ? 's' : '') + ')';
        scoreEl.className = 'conf-summary-value ' +
          (avg >= 80 ? 'high' : avg >= 60 ? 'medium' : 'low');
      }
    }

    return { refresh };
  })();

  /* ===================== UTILITIES ===================== */
  function exportData() {
    try {
      const dump = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        dump[k] = localStorage.getItem(k);
      }
      const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'trading-dashboard-' + Date.now() + '.json';
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (err) { console.warn(err); }
  }

  function resetAll() {
    if (!confirm('Reset all saved data (VIX, R/S, bias scores, entry form)?')) return;
    const keep = ['tradingRiskAgreed'];
    Object.values(CONFIG.LS).forEach(k => { if (!keep.includes(k)) Store.remove(k); });
    Object.values(CONFIG.LS).forEach(k => Store.remove(k));
    localStorage.removeItem(CONFIG.ENTRY_STORAGE_KEY);
    localStorage.removeItem('ivSignal');
    localStorage.removeItem('ivStrength');
    localStorage.removeItem(CONFIG.LS.OPTION_INPUTS);
    localStorage.removeItem(CONFIG.LS.FII_INPUTS);
    localStorage.removeItem(CONFIG.LS.MONEY_INPUTS);
    location.reload();
  }

  /* ===================== ZOOM ===================== */
  let zoomIndex = 0;
  try {
    const savedZoom = parseInt(Store.get(CONFIG.LS.ZOOM, '100'), 10);
    const idx = CONFIG.ZOOM_LEVELS.indexOf(savedZoom);
    if (idx >= 0) zoomIndex = idx;
  } catch (_) {}

  function applyZoom() {
    const level = CONFIG.ZOOM_LEVELS[zoomIndex];
    document.body.style.zoom = (level / 100).toString();
    if (typeof fixAppHeight === 'function') fixAppHeight();
    const el = document.getElementById('zoomLevelDisplay');
    if (el) el.textContent = level + '%';
    Store.set(CONFIG.LS.ZOOM, level);
  }
  function zoomIn()  { zoomIndex = Math.min(CONFIG.ZOOM_LEVELS.length - 1, zoomIndex + 1); applyZoom(); }
  function zoomOut() { zoomIndex = Math.max(0, zoomIndex - 1); applyZoom(); }
  function resetZoom() { zoomIndex = 0; applyZoom(); }

  /* ===================== INPUT PERSISTENCE (ALL PAGES) ===================== */

  /* ---- Option Chain ---- */
  const OPTION_FIELDS = ['l1','l2','l3','calliv','r1','r2','r3','putiv'];

  function saveOptionInputs() {
    const data = {};
    OPTION_FIELDS.forEach(id => {
      const el = document.getElementById(id);
      if (el) data[id] = el.value;
    });
    localStorage.setItem(CONFIG.LS.OPTION_INPUTS, JSON.stringify(data));
  }

  function restoreOptionInputs() {
    const raw = localStorage.getItem(CONFIG.LS.OPTION_INPUTS);
    if (!raw) return;
    try {
      const d = JSON.parse(raw);
      OPTION_FIELDS.forEach(id => {
        const el = document.getElementById(id);
        if (el && d[id] !== undefined && d[id] !== '') el.value = d[id];
      });
    } catch (e) { console.warn('restoreOptionInputs', e); }
  }

  function bindOptionAutoSave() {
    OPTION_FIELDS.forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input',  saveOptionInputs);
      el.addEventListener('change', saveOptionInputs);
    });
  }

  /* ---- FII / DII ---- */
  const FII_FIELDS = ['fii','dii','closePrice','preOpen'];

  function saveFiiInputs() {
    const data = {};
    FII_FIELDS.forEach(id => {
      const el = document.getElementById(id);
      if (el) data[id] = el.value;
    });
    localStorage.setItem(CONFIG.LS.FII_INPUTS, JSON.stringify(data));
  }

  function restoreFiiInputs() {
    const raw = localStorage.getItem(CONFIG.LS.FII_INPUTS);
    if (!raw) return;
    try {
      const d = JSON.parse(raw);
      FII_FIELDS.forEach(id => {
        const el = document.getElementById(id);
        if (el && d[id] !== undefined && d[id] !== '') el.value = d[id];
      });
    } catch (e) { console.warn('restoreFiiInputs', e); }
  }

  function bindFiiAutoSave() {
    FII_FIELDS.forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input',  saveFiiInputs);
      el.addEventListener('change', saveFiiInputs);
    });
  }

  /* ---- Mobile / Android standalone scroll fix ---- */
  function fixAppHeight() {
    const app = document.getElementById('app');
    if (!app) return;
    const vh = (window.visualViewport ? window.visualViewport.height : window.innerHeight);
    const zoom = parseFloat(document.body.style.zoom) || 1;
    app.style.setProperty('--app-h', (vh / zoom) + 'px');
  }

  function refreshMainScroll() {
    const mc = document.getElementById('main-content');
    if (!mc) return;
    const top = mc.scrollTop;
    mc.style.overflowY = 'hidden';
    void mc.offsetHeight;
    mc.style.overflowY = '';
    mc.scrollTop = top;
  }

  function setupMobileScrollFix() {
    const resetDoc = () => {
      if (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop) {
        window.scrollTo(0, 0);
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
      }
    };
    const onViewportChange = () => { fixAppHeight(); resetDoc(); refreshMainScroll(); };

    fixAppHeight();
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', () => setTimeout(onViewportChange, 300));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', resetDoc, { passive: true });
    document.addEventListener('focusout', () => setTimeout(onViewportChange, 100));

    document.addEventListener('click', e => {
      const btn = e.target.closest && e.target.closest('.btn-primary');
      if (btn && document.activeElement && document.activeElement !== document.body) {
        document.activeElement.blur();
      }
    }, true);

    const mc = document.getElementById('main-content');
    if (mc && window.MutationObserver) {
      let t = null;
      new MutationObserver(() => {
        clearTimeout(t);
        t = setTimeout(() => { resetDoc(); refreshMainScroll(); }, 60);
      }).observe(mc, { childList: true, subtree: true, characterData: true });
    }
  }

  /* ============================================================
     CROSS-TAB LINKED FIELDS (two-way sync)
       preOpen (FII)    <-> todayOpen (Entry)
       closePrice (FII) <-> lastClose (Entry) <-> spot (Money Flow)
     ============================================================ */
  const LINKED_FIELD_GROUPS = [
    ['preOpen', 'todayOpen'],
    ['closePrice', 'lastClose', 'spot']
  ];

  function syncLinkedFieldsFromSource(sourceId) {
    const group = LINKED_FIELD_GROUPS.find(g => g.includes(sourceId));
    if (!group) return;
    const src = document.getElementById(sourceId);
    if (!src || src.value === '') return;
    group.forEach(id => {
      if (id === sourceId) return;
      const dst = document.getElementById(id);
      if (dst && dst.value !== src.value) dst.value = src.value;
    });
  }

  function afterLinkedChange() {
    saveFiiInputs();
    saveMoneyInputs();
    EntryPage.detectPreopenType();
  }

  function bindFiiEntrySync() {
    LINKED_FIELD_GROUPS.forEach(ids => {
      const els = ids.map(id => document.getElementById(id)).filter(Boolean);
      if (els.length < 2) return;

      const propagate = src => () => {
        const val = src.value;
        let changed = false;
        els.forEach(dst => {
          if (dst !== src && dst.value !== val) {
            dst.value = val;
            changed = true;
          }
        });
        if (changed) afterLinkedChange();
      };

      els.forEach(el => {
        ['input', 'change'].forEach(evt => el.addEventListener(evt, propagate(el)));
      });

      const fiiEl = els[0];
      if (fiiEl && fiiEl.value !== '') {
        els.forEach(el => { if (el !== fiiEl) el.value = fiiEl.value; });
      } else {
        const firstNonEmpty = els.find(el => el.value !== '');
        if (firstNonEmpty) {
          els.forEach(el => { if (el.value === '') el.value = firstNonEmpty.value; });
        }
      }
    });
    afterLinkedChange();
  }

  /* ---- Money Flow ---- */
  const MONEY_FIELDS = ['resistance','support','spot'];

  function saveMoneyInputs() {
    const data = {};
    MONEY_FIELDS.forEach(id => {
      const el = document.getElementById(id);
      if (el) data[id] = el.value;
    });
    localStorage.setItem(CONFIG.LS.MONEY_INPUTS, JSON.stringify(data));
  }

  function restoreMoneyInputs() {
    const raw = localStorage.getItem(CONFIG.LS.MONEY_INPUTS);
    if (!raw) return;
    try {
      const d = JSON.parse(raw);
      MONEY_FIELDS.forEach(id => {
        const el = document.getElementById(id);
        if (el && d[id] !== undefined && d[id] !== '') el.value = d[id];
      });
    } catch (e) { console.warn('restoreMoneyInputs', e); }
  }

  function bindMoneyAutoSave() {
    MONEY_FIELDS.forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input',  saveMoneyInputs);
      el.addEventListener('change', saveMoneyInputs);
    });
  }

  /* ===================== RUN ALL (one button) =====================
     UI only: calls the existing analysis functions in order.
     No calculation lives here.
     ================================================================ */
  const field = id => document.getElementById(id).value.trim();
  const wait  = ms => new Promise(done => setTimeout(done, ms));

  let hasRun = false;     // analysed since the page opened
  let inputsDirty = false; // something edited after the last run
  let skipped = [];

  function missingLabels(map) {
    return Object.keys(map).filter(id => field(id) === '').map(id => map[id]);
  }

  function skipSection(name, outputId, missing) {
    skipped.push(`<b>${name}</b> — missing ${missing.join(', ')}`);
    UI.showInlineError(outputId, `Not run. Missing: ${missing.join(', ')}.`);
  }

  async function runAll() {
    const btn = document.getElementById('runAllBtn');
    if (btn.disabled) return;

    const optMissing = missingLabels({
      l1: 'CALL OI', l2: 'CALL COI', l3: 'CALL VOL', r1: 'PUT OI', r2: 'PUT COI', r3: 'PUT VOL'
    });
    const fiiMissing = missingLabels({ fii: 'FII', dii: 'DII', preOpen: 'Pre-Open', closePrice: 'Prev Close' });
    const ovRes = field('ovRes'), ovSup = field('ovSup');

    const msg = document.getElementById('inputMessage');
    if (optMissing.length === 6 && fiiMissing.length === 4) {
      UI.showInlineError('inputMessage', 'Fill in the Option Chain and FII / DII values first.');
      return;
    }
    msg.innerHTML = '';
    skipped = [];
    UI.setLoading(btn, true);

    try {
      /* Each function works inside its own 250–300 ms timer. A timer started
         right after it with the same delay always fires after it. */
      if (optMissing.length) skipSection('Option Chain', 'optionResult', optMissing);
      else { runOption(); await wait(300); }

      if (fiiMissing.length) skipSection('FII / DII', 'fiiOutput', fiiMissing);
      else { runFiiDii(); await wait(300); }

      EntryPage.syncResistanceSupport();
      const res = Store.get(CONFIG.LS.RESISTANCE), sup = Store.get(CONFIG.LS.SUPPORT);
      const levelsMissing = [];
      if (!res && ovRes === '') levelsMissing.push('Resistance (fill the Option Chain)');
      if (!sup && ovSup === '') levelsMissing.push('Support (fill the Option Chain)');

      /* Money Flow always uses the Option levels; manual ones only if there are none */
      if (!res) document.getElementById('resistance').value = ovRes;
      if (!sup) document.getElementById('support').value = ovSup;
      const moneyMissing = levelsMissing.concat(missingLabels({ closePrice: 'Prev Close' }));
      if (moneyMissing.length) skipSection('Money Flow', 'moneyFlowResult', moneyMissing);
      else { runMoneyFlow(); await wait(300); }

      if (ovRes !== '') document.getElementById('resEntry').value = ovRes;
      if (ovSup !== '') document.getElementById('supEntry').value = ovSup;
      const entryMissing = levelsMissing.concat(missingLabels({ preOpen: 'Pre-Open' }));
      if (entryMissing.length) skipSection('Entry Setup', 'entryResult', entryMissing);
      else {
        EntryPage.detectPreopenType();   // levels may have just changed
        EntryPage.runEntry(); await wait(250);
      }

      hasRun = true;
      inputsDirty = false;
      renderValuesUsed();
      ResultPage.refresh();
    } finally {
      UI.setLoading(btn, false);
    }
    document.querySelector('.nav-btn[data-page="page-result"]').click();
  }

  function renderNotice() {
    const el = document.getElementById('resultNotice');
    let html = '';
    if (!hasRun || inputsDirty) {
      html += `<div class="autofill-banner warn notice-row">
        <span>${hasRun ? '⚠️ Inputs changed after the last run — results below are old.' : '⚠️ Not analysed since the app was opened. Scores below are from the last saved run.'}</span>
        <button class="action-btn" onclick="App.runAll()">Run now</button></div>`;
    }
    if (hasRun && skipped.length) {
      html += `<div class="autofill-banner warn">⚠️ Not run:<br>${skipped.join('<br>')}<br>The final score still uses the last saved value for these.</div>`;
    }
    el.innerHTML = html;
  }

  function renderValuesUsed() {
    const v = id => { const x = field(id); return x === '' ? '—' : UI.fmt(Number(x)); };
    const pick = id => { const s = document.getElementById(id); return s.options[s.selectedIndex] ? s.options[s.selectedIndex].text : '—'; };
    const row = (k, val) => `<div class="row-space"><span>${k}</span><b>${val}</b></div>`;
    const pair = (k, c, p) => `<tr><th scope="row">${k}</th><td>${v(c)}</td><td>${v(p)}</td></tr>`;
    const gap = field('preOpen') !== '' && field('closePrice') !== ''
      ? UI.fmt(+(Number(field('preOpen')) - Number(field('closePrice'))).toFixed(2)) : '—';

    document.getElementById('valuesUsed').innerHTML = `
      <table class="values-table">
        <thead><tr><th></th><th scope="col">CALL</th><th scope="col">PUT</th></tr></thead>
        <tbody>${pair('OI', 'l1', 'r1')}${pair('COI', 'l2', 'r2')}${pair('VOL', 'l3', 'r3')}${pair('ATM IV', 'calliv', 'putiv')}</tbody>
      </table>
      ${row('FII (Cr)', v('fii'))}
      ${row('DII (Cr)', v('dii'))}
      ${row('Pre-Open / Today Open', v('preOpen'))}
      ${row('Prev Close', v('closePrice'))}
      ${row('Gap (points)', gap)}
      ${row('India VIX', currentVix.toFixed(1))}
      ${row('Last Day Behaviour', pick('lastBehaviour'))}
      ${row('Trend', pick('trend'))}
      ${row('Opening Type', pick('preopenType'))}
      ${row('PUT IV &gt; CALL IV ticked', document.getElementById('putIvGtCall').checked ? 'Yes' : 'No')}
      ${field('ovRes') !== '' ? row('Manual Resistance (entry)', v('ovRes')) : ''}
      ${field('ovSup') !== '' ? row('Manual Support (entry)', v('ovSup')) : ''}`;
  }

  function bindRunState() {
    const page = document.getElementById('page-input');
    const markDirty = () => { inputsDirty = true; };
    page.addEventListener('input', markDirty);
    page.addEventListener('change', markDirty);
    page.addEventListener('click', e => { if (e.target.closest('.vix-btn')) markDirty(); });
    renderValuesUsed();
  }

  /* ===================== NAV / TIME ===================== */
  function bindNav() {
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-page');
        document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        document.querySelectorAll('.page-card').forEach(p => p.classList.remove('active'));
        const el = document.getElementById(target);
        if (el) el.classList.add('active');
        if (target === 'page-result') {
          if (!hasRun) renderValuesUsed();
          renderNotice();
          ResultPage.refresh();
        }
        document.getElementById('main-content').scrollTop = 0;
      });
    });
  }

  function startClock() {
    const el = document.getElementById('timeDisplay');
    if (!el) return;
    const tick = () => {
      const d = new Date();
      el.textContent =
        String(d.getHours()).padStart(2, '0') + ':' +
        String(d.getMinutes()).padStart(2, '0');
    };
    tick();
    setInterval(tick, 30 * 1000);
  }

  /* ===================== INIT ===================== */
  function init() {
    bindVix();
    setupMobileScrollFix();
    bindNav();
    startClock();
    applyZoom();

    restoreOptionInputs();
    restoreFiiInputs();
    restoreMoneyInputs();

    EntryPage.load();
    bindFiiEntrySync();

    bindOptionAutoSave();
    bindFiiAutoSave();
    bindMoneyAutoSave();
    EntryPage.bindEvents();

    updateVixDisplay();
    EntryPage.syncResistanceSupport();
    EntryPage.loadAutoInfo();
    EntryPage.syncAutoFill();
    MoneyPage.syncAutoFill();

    EntryPage.detectPreopenType();

    ResultPage.refresh();
    bindRunState();
  }

  /* ===================== PUBLIC API ===================== */
  return {
    vixBand,
    entryVixRegime,
    runAll,
    runOption,
    runFiiDii,
    runMoneyFlow,
    runEntry: (e) => EntryPage.runEntry(e),
    zoomIn, zoomOut, resetZoom,
    exportData, resetAll,
    init
  };
})();

document.addEventListener('DOMContentLoaded', () => { App.init(); });