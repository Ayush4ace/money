'use strict';

/* =====================================================================
   ENTRY PAGE — FII Trap → IV Skew → Skew+FII Matrix → Range≥300 → VIX
   Depends on: config.js (CONFIG, Store, UI)
   Exposes globally: EntryPage
   ===================================================================== */

const EntryPage = (() => {

  let preopenTypeManuallySet = false;

  /* ---------- trade leg factories ---------- */
  function callLegEx(entry, sl, lot, reason) {
    return { entry, sl, target: entry + CONFIG.TARGET_DISTANCE, lot, reason };
  }
  function putLegEx(entry, sl, lot, reason) {
    return { entry, sl, target: entry - CONFIG.TARGET_DISTANCE, lot, reason };
  }
  function near(v, level, tol) { return v >= level - tol && v <= level + tol; }

  /* ============================================================
   IV SKEW OVERRIDE — STRONG ONLY (|skew| ≥ 4)
   PUT−CALL ≥ +4  → STRONG BEARISH (Very Strong Resistance)
   PUT−CALL ≤ −4  → STRONG BULLISH (Very Strong Support)
   ============================================================ */
  function buildIvSkewSetup(ctx) {
  const { resistance: R, support: S, todayOpen: open, ivSkew, ivSkewStrength, preopenType } = ctx;

  if (ivSkew === null || ivSkew === undefined || !isFinite(ivSkew)) return null;
  if (Math.abs(ivSkew) < 4) return null;   // STRONG skew only (>= 4 or <= -4)

  const strong = ivSkewStrength === 'STRONG';
  const tag = strong ? 'STRONG ' : '';
  const nearR = n => open >= R - n && open <= R + n;
  const nearS = n => open >= S - n && open <= S + n;

  /* ---------- PUT − CALL ≥ +4 : STRONG BEARISH / VERY STRONG RESISTANCE ---------- */
  if (ivSkew >= 4) {
    /* Pre-open NEAR RESISTANCE (±50) */
    if (nearR(50)) {
      return mk(
        `IV SKEW · ${tag}PUT−CALL ≥ +4 — STRONG BEARISH · VERY STRONG RESISTANCE (R ±50)`,
        callLegEx(R + 20, R + 20 - CONFIG.SL_DISTANCE, 'normal', 'IV skew — Resistance breakout'),
        putLegEx (R - 20, R - 20 + CONFIG.SL_DISTANCE, 'normal', 'IV skew — Strong resistance rejection')
      );
    }
    /* Pre-open NEAR SUPPORT (±50) */
    if (nearS(50)) {
      return mk(
        `IV SKEW · ${tag}PUT−CALL ≥ +4 — STRONG BEARISH · VERY STRONG RESISTANCE · AT SUPPORT (S ±50)`,
        callLegEx(S + 20, S + 20 - CONFIG.SL_DISTANCE, 'normal', 'IV skew — Profit booking bounce'),
        putLegEx (S - 20, S - 20 + CONFIG.SL_DISTANCE, 'normal', 'IV skew — Breakdown')
      );
    }
  }

  /* ---------- CALL − PUT ≥ 4 (PUT−CALL ≤ −4) : STRONG BULLISH / VERY STRONG SUPPORT ---------- */
  if (ivSkew <= -4) {
    /* Pre-open NEAR SUPPORT (±50) */
    if (nearS(50)) {
      return mk(
        `IV SKEW · ${tag}CALL−PUT ≥ 4 — STRONG BULLISH · VERY STRONG SUPPORT (S ±50)`,
        callLegEx(S + 20, S + 20 - CONFIG.SL_DISTANCE, 'normal', 'IV skew — very strong support bounce'),
        putLegEx (S - 20, S - 20 + CONFIG.SL_DISTANCE, 'normal', 'IV skew — breakdown')
      );
    }
    /* Pre-open NEAR RESISTANCE (±50) */
    if (nearR(50)) {
      return mk(
        `IV SKEW · ${tag}CALL−PUT ≥ 4 — STRONG BULLISH · VERY STRONG SUPPORT · AT RESISTANCE (R ±50)`,
        callLegEx(R + 20, R + 20 - CONFIG.SL_DISTANCE, 'normal', 'IV skew — breakout'),
        putLegEx (R - 20, R - 20 + CONFIG.SL_DISTANCE, 'normal', 'IV skew — profit booking possible')
      );
    }
  }

  return null;
}

  function labelBehaviour(v) {
    if (v === 'breakdown') return 'Breakdown';
    if (v === 'breakout')  return 'Breakout';
    return 'Range Zone';
  }
  function labelPreopenType(v) {
    if (v === 'gapup')   return 'Gap Up';
    if (v === 'gapdown') return 'Gap Down';
    return 'Sideways';
  }

  function readLiveFii() {
    const raw = document.getElementById('fii') ? document.getElementById('fii').value : '';
    if (raw === '') return null;
    const n = parseFloat(raw);
    return isNaN(n) ? null : n;
  }
  function readLiveVix() {
    return Store.getNum(CONFIG.LS.VIX, null);
  }

  /* ✅ Auto-fill banner — Pre-Open info included */
  function syncAutoFill() {
    const fii = readLiveFii();
    const vix = readLiveVix();
    const preOpenRaw = document.getElementById('preOpen') ? document.getElementById('preOpen').value : '';
    const preOpen = preOpenRaw === '' ? null : parseFloat(preOpenRaw);

    const fiiEl = document.getElementById('fiiAuto');
    const vixEl = document.getElementById('vixAuto');
    if (fiiEl) fiiEl.value = (fii === null ? '' : fii);
    if (vixEl) vixEl.value = (vix === null || !isFinite(vix) ? '' : vix.toFixed(1));

    const banner = document.getElementById('autofillBanner');
    if (!banner) return;

    const fiiOk = fii !== null;
    const vixOk = vix !== null && isFinite(vix);
    const preOpenOk = preOpen !== null && isFinite(preOpen);
    const parts = [];

    if (fiiOk) parts.push(`<b>FII = ${UI.fmt(fii)}</b>`);
    if (vixOk) parts.push(`<b>VIX = ${Number(vix).toFixed(1)}</b>`);
    if (preOpenOk) parts.push(`<b>Pre-Open = ${UI.fmt(preOpen)}</b>`);

    if (fiiOk && vixOk) {
      banner.className = 'autofill-banner loaded';
      banner.innerHTML = `✓ Auto-filled: ${parts.join(' &nbsp;·&nbsp; ')}`;
    } else if (fiiOk || vixOk) {
      banner.className = 'autofill-banner warn';
      const missing = [];
      if (!fiiOk) missing.push('FII (run FII/DII page)');
      if (!vixOk) missing.push('VIX (set header VIX)');
      banner.innerHTML = `⚠️ Partially auto-filled: ${parts.join(' &nbsp;·&nbsp; ')} — missing ${missing.join(', ')}`;
    } else {
      banner.className = 'autofill-banner';
      banner.innerHTML = `⏳ Waiting for FII (FII/DII page) and VIX (header control)…`;
    }
  }

  function updateRangeDisplay() {
    const r = Number(document.getElementById('resEntry').value);
    const s = Number(document.getElementById('supEntry').value);
    const badge = document.getElementById('entryRangeBadge');
    const input = document.getElementById('entryRangeValue');
    if (!isFinite(r) || !isFinite(s) || document.getElementById('resEntry').value === '' || document.getElementById('supEntry').value === '') {
      input.value = ''; badge.textContent = 'auto'; badge.style.background = '#e0e7ff'; badge.style.color = '#3730a3'; return;
    }
    const diff = Math.round(r - s);
    input.value = diff;
    const matched = CONFIG.SUPPORTED_RANGES.includes(diff);
    if (matched || diff > 200) {
      badge.textContent = matched ? 'matched' : '200+';
      badge.style.background = '#dcfce7'; badge.style.color = '#166534';
    } else {
      badge.textContent = 'custom';
      badge.style.background = '#fef3c7'; badge.style.color = '#92400e';
    }
  }

  function detectPreopenType() {
    const r = Number(document.getElementById('resEntry').value);
    const s = Number(document.getElementById('supEntry').value);
    const openVal = document.getElementById('todayOpen').value;
    const badge = document.getElementById('preopenTypeBadge');
    const hint = document.getElementById('preopenTypeHint');
    if (openVal === '' || !isFinite(r) || !isFinite(s)) {
      badge.textContent = 'auto'; badge.style.background = '#e0e7ff'; badge.style.color = '#3730a3';
      hint.textContent = 'Auto-detected from Today Open vs Resistance / Support.'; return;
    }
    const open = Number(openVal);
    if (!isFinite(open)) {
      badge.textContent = 'auto'; badge.style.background = '#e0e7ff'; badge.style.color = '#3730a3'; return;
    }
    let type = 'sideways';
    if (open > r + 5) type = 'gapup';
    else if (open < s - 5) type = 'gapdown';
    if (!preopenTypeManuallySet) document.getElementById('preopenType').value = type;
    badge.textContent = preopenTypeManuallySet ? 'manual' : 'auto';
    badge.style.background = preopenTypeManuallySet ? '#fef3c7' : '#dcfce7';
    badge.style.color = preopenTypeManuallySet ? '#92400e' : '#166534';
    hint.textContent = 'Detected: ' + labelPreopenType(type).toUpperCase() + ' (Open ' + UI.fmt(open) + ' / R ' + UI.fmt(r) + ' / S ' + UI.fmt(s) + ')';
    const sel = document.getElementById('preopenType');
    sel.classList.remove('preopen-gapup', 'preopen-gapdown', 'preopen-sideways');
    sel.classList.add('preopen-' + sel.value);
  }

  function save() {
    const data = {
      resEntry: document.getElementById('resEntry').value,
      supEntry: document.getElementById('supEntry').value,
      lastBehaviour: document.getElementById('lastBehaviour').value,
      lastClose: document.getElementById('lastClose').value,
      todayOpen: document.getElementById('todayOpen').value,
      trend: document.getElementById('trend').value,
      preopenType: document.getElementById('preopenType').value,
      preopenTypeManual: preopenTypeManuallySet,
      putIvGtCall: document.getElementById('putIvGtCall').checked
    };
    localStorage.setItem(CONFIG.ENTRY_STORAGE_KEY, JSON.stringify(data));
  }

  function load() {
    const saved = localStorage.getItem(CONFIG.ENTRY_STORAGE_KEY);
    if (saved) {
      try {
        const d = JSON.parse(saved);
        ['resEntry', 'supEntry', 'lastBehaviour', 'lastClose', 'todayOpen', 'trend', 'preopenType'].forEach(k => {
          if (d[k] !== undefined) document.getElementById(k).value = d[k];
        });
        preopenTypeManuallySet = !!d.preopenTypeManual;
        if (d.putIvGtCall !== undefined) document.getElementById('putIvGtCall').checked = !!d.putIvGtCall;
      } catch (e) { console.warn(e); }
    }
    updateRangeDisplay();
    detectPreopenType();
    const sel = document.getElementById('preopenType');
    sel.classList.remove('preopen-gapup', 'preopen-gapdown', 'preopen-sideways');
    sel.classList.add('preopen-' + sel.value);
  }

  function syncResistanceSupport() {
    const res = Store.get(CONFIG.LS.RESISTANCE);
    const sup = Store.get(CONFIG.LS.SUPPORT);
    const resEntry = document.getElementById('resEntry');
    const supEntry = document.getElementById('supEntry');
    if (res && document.activeElement !== resEntry) resEntry.value = res;
    if (sup && document.activeElement !== supEntry) supEntry.value = sup;
    updateRangeDisplay();
  }

  function loadAutoInfo() {
    const res = Store.get(CONFIG.LS.RESISTANCE);
    const sup = Store.get(CONFIG.LS.SUPPORT);
    const el = document.getElementById('autoInfoEntry');
    if (res && sup) {
      el.innerHTML = '✓ Resistance &amp; Support auto‑loaded from Option Analysis';
      el.className = 'auto-info loaded';
    } else {
      el.innerHTML = '⚠️ Option Analysis levels not found — enter manually';
      el.className = 'auto-info';
    }
    updateRangeDisplay();
  }

  function mk(condition, call, put) { return { condition, call, put, focus: null }; }

  /* ============================================================
     PRIORITY 1: FII TRAP
     ============================================================ */
  function buildFiiTrapSetup(ctx) {
    const { support: S, resistance: R, preopenType, fii } = ctx;

    if (fii !== null && isFinite(fii)) {
      if (fii > 500 && preopenType === 'gapdown') {
        return mk(
          "FII > +500 + GAP DOWN — FII TRAP RALLY / SUPPORT TEST (CALL S−80 / PUT S−120)",
          callLegEx(S - 80,  S - 80  - CONFIG.SL_DISTANCE, 'normal', 'FII trap rally — support test'),
          putLegEx (S - 120, S - 120 + CONFIG.SL_DISTANCE, 'normal', 'FII unwind — long position exit')
        );
      }
      if (fii < -3500 && preopenType === 'gapup') {
        return mk(
          "FII < −3500 + GAP UP — FII SHORT TRAP RALLY / RESISTANCE TEST (CALL R+120 / PUT R+80)",
          callLegEx(R + 120, R + 120 - CONFIG.SL_DISTANCE, 'normal', 'FII short trap rally — Short position exit'),
          putLegEx (R + 80,  R + 80  + CONFIG.SL_DISTANCE, 'normal', 'FII short unwind — resistance test')
        );
      }
    }
    return null;
  }

  /* ============================================================
     PRIORITY 3: SKEW + FII/DII MATRIX
     ✅ DII branches PEHLE (stronger signal)
     ✅ FII branches BAAD MEIN
     ============================================================ */
  function buildSkewFiiMatrixSetup(ctx) {
    const { ivSkew, fii, dii, preopenType, resistance: R, support: S } = ctx;

    if (ivSkew === null || !isFinite(ivSkew) || Math.abs(ivSkew) < 4) return null;

    const isCallSkew = ivSkew <= -4;
    const isPutSkew  = ivSkew >=  4;

    /* ============================================
       ✅ DII branches — STRONGER, isliye pehle
       ============================================ */

    /* ---------- CALL SKEW + DII > 5000 ---------- */
    if (isCallSkew && dii !== null && dii > 5000) {
      if (preopenType === 'gapup') {
        return mk(
          `CALL SKEW + DII(${UI.fmt(dii)}) > 5000 + GAP UP — BREAKOUT`,
          callLegEx(R + 20, R + 20 - CONFIG.SL_DISTANCE, 'normal', 'DII buying — breakout'),
          null
        );
      }
      if (preopenType === 'sideways') {
        return mk(
          `CALL SKEW + DII(${UI.fmt(dii)}) > 5000 + RANGE ZONE — VOLATILITY (BOTH SIDE BIG MOVE)`,
          callLegEx(R + 20, R + 20 - CONFIG.SL_DISTANCE, 'normal', 'Big move up'),
          putLegEx (S - 20, S - 20 + CONFIG.SL_DISTANCE, 'normal', 'Big move down')
        );
      }
      if (preopenType === 'gapdown') {
        return mk(
          `CALL SKEW + DII(${UI.fmt(dii)}) > 5000 + GAP DOWN — SUPPORT ACTIVE / BREAKDOWN`,
          callLegEx(S + 20, S + 20 - CONFIG.SL_DISTANCE, 'normal', 'Support active'),
          putLegEx (S - 20, S - 20 + CONFIG.SL_DISTANCE, 'normal', 'Support breakdown')
        );
      }
    }

    /* ---------- PUT SKEW + DII > 5000 ---------- */
    if (isPutSkew && dii !== null && dii > 5000) {
      if (preopenType === 'gapup') {
        return mk(
          `PUT SKEW + DII(${UI.fmt(dii)}) > 5000 + GAP UP — SELL AT RESISTANCE / BREAKOUT`,
          callLegEx(R + 20, R + 20 - CONFIG.SL_DISTANCE, 'normal', 'Breakout above R'),
          putLegEx (R - 20, R - 20 + CONFIG.SL_DISTANCE, 'normal', 'Sell at resistance')
        );
      }
      if (preopenType === 'sideways') {
        return mk(
          `PUT SKEW + DII(${UI.fmt(dii)}) > 5000 + RANGE ZONE — VOLATILITY (BOTH SIDE BIG MOVE)`,
          callLegEx(R + 20, R + 20 - CONFIG.SL_DISTANCE, 'normal', 'Big move up'),
          putLegEx (S - 20, S - 20 + CONFIG.SL_DISTANCE, 'normal', 'Big move down')
        );
      }
      if (preopenType === 'gapdown') {
        return mk(
          `PUT SKEW + DII(${UI.fmt(dii)}) > 5000 + GAP DOWN — BREAKDOWN`,
          null,
          putLegEx(S - 20, S - 20 + CONFIG.SL_DISTANCE, 'normal', 'Breakdown continuation')
        );
      }
    }

    /* ============================================
       ✅ FII branches — BAAD MEIN
       ============================================ */

    /* ---------- CALL SKEW + FII < -3500 ---------- */
    if (isCallSkew && fii !== null && fii < -3500) {
      if (preopenType === 'gapup') {
        return mk(
          `CALL SKEW + FII(${UI.fmt(fii)}) < −3500 + GAP UP — SELL ON RISE + BREAKOUT`,
          callLegEx(R + 20, R + 20 - CONFIG.SL_DISTANCE, 'normal', 'Breakout continuation'),
          putLegEx (R - 20, R - 20 + CONFIG.SL_DISTANCE, 'normal', 'Sell on rise — resistance rejection')
        );
      }
      if (preopenType === 'sideways') {
        return mk(
          `CALL SKEW + FII(${UI.fmt(fii)}) < −3500 + RANGE ZONE — RESISTANCE ACTIVE → EXTENSION`,
          callLegEx(R + 20, R + 20 - CONFIG.SL_DISTANCE, 'normal', 'Extension breakout'),
          putLegEx (R - 20, R + 20, 'normal', 'Extension rejection')
        );
      }
      if (preopenType === 'gapdown') return null;
    }

    /* ---------- PUT SKEW + FII > 0 ---------- */
    if (isPutSkew && fii !== null && fii > 0) {
      if (preopenType === 'gapdown') {
        return mk(
          `PUT SKEW + FII(${UI.fmt(fii)}) > 0 + GAP DOWN — CONTROL DIP BUY + BREAKDOWN`,
          callLegEx(S + 20, S + 20 - CONFIG.SL_DISTANCE, 'normal', 'Control dip buy — support active'),
          putLegEx (S - 20, S - 20 + CONFIG.SL_DISTANCE, 'normal', 'Breakdown continuation')
        );
      }
      if (preopenType === 'sideways') {
        return mk(
          `PUT SKEW + FII(${UI.fmt(fii)}) > 0 + RANGE ZONE — RESISTANCE ACTIVE (SELL AT R / BREAKOUT R)`,
          callLegEx(R + 20, R + 20 - CONFIG.SL_DISTANCE, 'normal', 'Breakout above R'),
          putLegEx (R - 20, R - 20 + CONFIG.SL_DISTANCE, 'normal', 'Sell at resistance')
        );
      }
      if (preopenType === 'gapup') return null;
    }

    /* ---------- PUT SKEW + FII < -3500 ---------- */
    if (isPutSkew && fii !== null && fii < -3500 && fii <= 0) {
      if (preopenType === 'gapdown') {
        return mk(
          `PUT SKEW + FII(${UI.fmt(fii)}) < −3500 + GAP DOWN — BREAKDOWN`,
          null,
          putLegEx(S - 20, S - 20 + CONFIG.SL_DISTANCE, 'normal', 'Breakdown continuation')
        );
      }
      if (preopenType === 'sideways') {
        return mk(
          `PUT SKEW + FII(${UI.fmt(fii)}) < −3500 + RANGE ZONE — RESISTANCE ACTIVE (SELL AT R / BREAKOUT R)`,
          callLegEx(R + 20, R + 20 - CONFIG.SL_DISTANCE, 'normal', 'Breakout above R'),
          putLegEx (R - 20, R - 20 + CONFIG.SL_DISTANCE, 'normal', 'Sell at resistance')
        );
      }
      if (preopenType === 'gapup') return null;
    }

    return null;
  }

  /* ============================================================
     RANGE ≥ 300+ — extreme range trend plays
     ============================================================ */
  function buildExtremeRangeSetup(ctx) {
    const { range, resistance: R, support: S, trend } = ctx;
    if (range < 300) return null;

    if (trend === 'bullish') {
      return mk(
        `RANGE ≥ 300 · BULLISH — CALL S+120 (SL S) / PUT R−50 (SL R)`,
        callLegEx(S + 120, S, 'normal', 'Extreme range bullish — support play'),
        putLegEx (R - 50,  R, 'normal', 'Extreme range bullish — resistance rejection')
      );
    } else {
      return mk(
        `RANGE ≥ 300 · BEARISH — PUT R−120 (SL R) / CALL S+50 (SL S)`,
        callLegEx(S + 50,  S, 'normal', 'Extreme range bearish — support active'),
        putLegEx (R - 120, R, 'normal', 'Extreme range bearish — resistance breakdown')
      );
    }
  }

  /* ============================================================
     FII < -3500 without a skew setup — SELL ON RISE
     (gap up is already handled by the FII Trap rule)
     ============================================================ */
  function buildFiiSellOnRiseSetup(ctx) {
    const { fii, resistance: R } = ctx;
    if (fii === null || !isFinite(fii) || fii >= -3500) return null;
    return mk(
      `FII(${UI.fmt(fii)}) < −3500 + ${labelPreopenType(ctx.preopenType).toUpperCase()} — SELL ON RISE (PUT R−20 / BREAKOUT R+20)`,
      callLegEx(R + 20, R + 20 - CONFIG.SL_DISTANCE, 'normal', 'Resistance breakout'),
      putLegEx (R - 20, R - 20 + CONFIG.SL_DISTANCE, 'normal', 'Sell on rise — resistance rejection')
    );
  }

  /* ============================================================
     MAIN buildSetup() — FINAL PRIORITY ORDER
     0. Strong Skew + FII < -3500 (combined)
     1. FII Trap
     2. IV Skew (zone)
     3. Skew + FII/DII Matrix
     4. Range ≥ 300
     5. FII < -3500 — sell on rise
     6. VIX Regime
     ============================================================ */
  function buildSetup(ctx) {
    const { vixRegime } = ctx;
    let setup;

    /* ---- PRIORITY 0: STRONG SKEW + FII < -3500 ----
       Combined rule is more specific than FII Trap / IV Skew alone, so it
       must run first — otherwise those return early and it never fires. */
    if (ctx.ivSkew !== null && Math.abs(ctx.ivSkew) >= 4 && ctx.fii !== null && ctx.fii < -3500) {
      const skewFiiSell = buildSkewFiiMatrixSetup(ctx);
      if (skewFiiSell) {
        applyTrendFocus(skewFiiSell, ctx);
        return skewFiiSell;
      }
    }

    /* ---- PRIORITY 1: FII TRAP ---- */
    const fiiTrap = buildFiiTrapSetup(ctx);
    if (fiiTrap) {
      applyTrendFocus(fiiTrap, ctx);
      return fiiTrap;
    }

    /* ---- PRIORITY 2: IV SKEW (zone-based) ---- */
    const skewSetup = buildIvSkewSetup(ctx);
    if (skewSetup) {
      if (ctx.lastBehaviour === 'breakout') {
        skewSetup.focus = skewSetup.call ? 'call' : null;
        if (skewSetup.put) { skewSetup.put.lot = 'minimum'; skewSetup.put.reason = 'Against trend after breakout — minimum lot'; }
      } else if (ctx.lastBehaviour === 'breakdown') {
        skewSetup.focus = skewSetup.put ? 'put' : null;
        if (skewSetup.call) { skewSetup.call.lot = 'minimum'; skewSetup.call.reason = 'Against trend after breakdown — minimum lot'; }
      }
      return skewSetup;
    }

    /* ---- PRIORITY 3: SKEW + FII/DII MATRIX ---- */
    const skewFiiSetup = buildSkewFiiMatrixSetup(ctx);
    if (skewFiiSetup) {
      applyTrendFocus(skewFiiSetup, ctx);
      return skewFiiSetup;
    }

    /* ---- PRIORITY 4: RANGE ≥ 300 EXTREME ---- */
    const extreme = buildExtremeRangeSetup(ctx);
    if (extreme) {
      applyTrendFocus(extreme, ctx);
      return extreme;
    }

    /* ---- PRIORITY 5: FII < -3500 (80% confidence) beats VIX (60%) ---- */
    const fiiSell = buildFiiSellOnRiseSetup(ctx);
    if (fiiSell) {
      applyTrendFocus(fiiSell, ctx);
      return fiiSell;
    }

    /* ---- PRIORITY 6: VIX REGIME ---- */
    if (vixRegime === 'high')      setup = buildSetupHighVix(ctx);
    else if (vixRegime === 'mid')  setup = buildSetupMidVix(ctx);
    else                           setup = buildSetupLowVix(ctx);

    if (setup && ctx.putIvGtCall && ctx.preopenType === 'gapup') {
      setup.condition += '  ⚡ PUT IV>CALL IV + GAP UP → SHORT COVERING RALLY BREAKOUT';
    }

    if (setup) applyTrendFocus(setup, ctx);
    return setup;
  }

  function applyTrendFocus(setup, ctx) {
    if (ctx.lastBehaviour === 'breakout') {
      setup.focus = setup.call ? 'call' : null;
      if (setup.put) { setup.put.lot = 'minimum'; setup.put.reason = 'Against trend after breakout — minimum lot'; }
    } else if (ctx.lastBehaviour === 'breakdown') {
      setup.focus = setup.put ? 'put' : null;
      if (setup.call) { setup.call.lot = 'minimum'; setup.call.reason = 'Against trend after breakdown — minimum lot'; }
    } else {
      setup.focus = null;
    }
  }

  /* ============================================================
     LOW VIX  (< 11)
     ============================================================ */
  function buildSetupLowVix(ctx) {
    const { range, resistance: R, support: S, todayOpen: open, trend } = ctx;

    if (range === 0) {
      if (open > R + 100) {
        return mk("VIX<11 · RANGE 0 — GAP UP ABOVE R (>100) — PUT ONLY",
          null,
          putLegEx(R + 100 - 20, R + 100 + 20, 'normal', 'Extention — profit booking possible'));
      }
      if (open > R && (open - R) >= 50 && (open - R) <= 100) {
        return mk("VIX<11 · RANGE 0 — GAP UP ABOVE R (50–100) — PUT ONLY",
          null,
          { entry: R + 100 - 30, sl: R + 100, target: R + 100 - 30 - CONFIG.TARGET_DISTANCE, lot: 'normal', reason: 'Extention rejection' });
      }
      if (near(open, S, 30)) {
        return mk("VIX<11 · RANGE 0 — AT SUPPORT (±30) — BREAKOUT / BREAKDOWN",
          callLegEx(S + 30, S + 30 - CONFIG.SL_DISTANCE, 'normal', 'Breakout'),
          putLegEx (S - 30, S - 30 + CONFIG.SL_DISTANCE, 'normal', 'Breakdown'));
      }
      if (open < S && (S - open) >= 50 && (S - open) <= 100) {
        return mk("VIX<11 · RANGE 0 — GAP DOWN BELOW S (50–100) — CALL ONLY",
          { entry: S - 100 + 30, sl: S - 100 + 30 - CONFIG.SL_DISTANCE, target: S - 100 + 30 + CONFIG.TARGET_DISTANCE, lot: 'normal', reason: 'Extention support active' },
          null);
      }
      if (open < S && (S - open) > 100) {
        return mk("VIX<11 · RANGE 0 — GAP DOWN BELOW S (>100) — CALL ONLY",
          { entry: S - 100 + 20, sl: S - 100 - 20, target: S - 100 + 20 + CONFIG.TARGET_DISTANCE, lot: 'normal', reason: 'Above extention support' },
          null);
      }
      return null;
    }

    if (range === 200) {
      if (open > R + 100) {
        return trend === 'bullish'
          ? mk("VIX<11 · RANGE 200 — GAP UP ABOVE R (>100) — BULLISH",
              callLegEx(R + 100 + 20, R + 100 - 20, 'minimum', 'Overbought — bullish trend'), null)
          : mk("VIX<11 · RANGE 200 — GAP UP ABOVE R (>100) — BEARISH",
              null, putLegEx(R + 100 - 20, R + 100 + 20, 'minimum', 'Overbought — blow extention'));
      }
      if (open > R && (open - R) >= 50 && (open - R) <= 100) {
        return mk("VIX<11 · RANGE 200 — GAP UP ABOVE R (50–100) — PUT ONLY",
          null,
          putLegEx(R + 100 - 20, R + 100 + 20, 'normal', 'Extention rejection'));
      }
      if (near(open, R, 50)) {
        return mk("VIX<11 · RANGE 200 — AT RESISTANCE (±50)",
          callLegEx(R,      R      - CONFIG.SL_DISTANCE, 'normal', 'Range breakout'),
          putLegEx (R - 50, R,                           'normal', 'Resistance rejection'));
      }
      if (open > S && open < R && !near(open, R, 50) && !near(open, S, 50)) {
        return mk("VIX<11 · RANGE 200 — BETWEEN RANGE",
          { entry: S + 50, sl: S, target: S + 50 + CONFIG.TARGET_DISTANCE, lot: 'normal', reason: 'Range support' },
          { entry: R - 50, sl: R, target: R - 50 - CONFIG.TARGET_DISTANCE, lot: 'normal', reason: 'Range resistance' });
      }
      if (near(open, S, 50)) {
        return mk("VIX<11 · RANGE 200 — AT SUPPORT (±50)",
          callLegEx(S + 50, S, 'normal', 'Support active'),
          putLegEx (S,      S + CONFIG.SL_DISTANCE, 'normal', 'Range breakdown'));
      }
      if (open < S && (S - open) >= 50 && (S - open) <= 100) {
        return mk("VIX<11 · RANGE 200 — GAP DOWN BELOW S (50–100) — CALL ONLY",
          { entry: S - 100 + 20, sl: S - 100 - 20, target: S - 100 + 20 + CONFIG.TARGET_DISTANCE, lot: 'normal', reason: 'Above extention support' },
          null);
      }
      if (open < S && (S - open) > 100) {
        return trend === 'bullish'
          ? mk("VIX<11 · RANGE 200 — GAP DOWN BELOW S (>100) — BULLISH",
              callLegEx(S - 100 + 20, S - 100 - 20, 'minimum', 'Oversold — above extention support'), null)
          : mk("VIX<11 · RANGE 200 — GAP DOWN BELOW S (>100) — BEARISH",
              null, putLegEx(S - 100 - 20, S - 100 + 20, 'minimum', 'Oversold — bearish trend'));
      }
      return null;
    }

    if (open > R + 100) {
      return trend === 'bullish'
        ? mk(`VIX<11 · RANGE ${range} — GAP UP ABOVE R (>100) — BULLISH`,
            callLegEx(R + 100 + 20, R + 100 - 20, 'minimum', 'Overbought — bullish trend'), null)
        : mk(`VIX<11 · RANGE ${range} — GAP UP ABOVE R (>100) — BEARISH`,
            null, putLegEx(R + 100 - 20, R + 100 + 20, 'minimum', 'Overbought — profit booking'));
    }
    if (open > R && (open - R) >= 50 && (open - R) <= 100) {
      return mk(`VIX<11 · RANGE ${range} — GAP UP ABOVE R (50–100) — EXTENSION R+100`,
        callLegEx(R + 100 + 20, R + 100 - 20, 'normal', 'Extention breakout'),
        putLegEx (R + 100 - 20, R + 100 + 20, 'normal', 'Extention rejection'));
    }
    if (near(open, R, 50)) {
      return mk(`VIX<11 · RANGE ${range} — AT RESISTANCE (±50)`,
        callLegEx(R + 20, R + 20 - CONFIG.SL_DISTANCE, 'normal', 'Breakout'),
        putLegEx (R - 20, R - 20 + CONFIG.SL_DISTANCE, 'normal', 'Rejection'));
    }
    if (open > S && open < R && !near(open, R, 50) && !near(open, S, 50)) {
      return mk(`VIX<11 · RANGE ${range} — BETWEEN RANGE`,
        callLegEx(S + 20, S + 20 - CONFIG.SL_DISTANCE, 'normal', 'Support active'),
        putLegEx (R - 20, R - 20 + CONFIG.SL_DISTANCE, 'normal', 'Resistance active'));
    }
    if (near(open, S, 50)) {
      return mk(`VIX<11 · RANGE ${range} — AT SUPPORT (±50)`,
        callLegEx(S + 20, S + 20 - CONFIG.SL_DISTANCE, 'normal', 'Support active'),
        putLegEx (S - 20, S - 20 + CONFIG.SL_DISTANCE, 'normal', 'Support breakdown'));
    }
    if (open < S && (S - open) >= 50 && (S - open) <= 100) {
      return mk(`VIX<11 · RANGE ${range} — GAP DOWN BELOW S (50–100) — EXTENSION S−100`,
        callLegEx(S - 100 + 20, S - 100 - 20, 'normal', 'Above extention support'),
        putLegEx (S - 100 - 20, S - 100 + 20, 'normal', 'Extention breakdown'));
    }
    if (open < S && (S - open) > 100) {
      return trend === 'bullish'
        ? mk(`VIX<11 · RANGE ${range} — GAP DOWN BELOW S (>100) — BULLISH`,
            callLegEx(S - 100 + 20, S - 100 - 20, 'minimum', 'Oversold — profit booking'), null)
        : mk(`VIX<11 · RANGE ${range} — GAP DOWN BELOW S (>100) — BEARISH`,
            null, putLegEx(S - 100 - 20, S - 100 + 20, 'minimum', 'Oversold — bearish trend'));
    }
    return null;
  }

  /* ============================================================
     MID VIX  (11 – 14)
     ============================================================ */
  function buildSetupMidVix(ctx) {
    const { range, resistance: R, support: S, todayOpen: open, trend } = ctx;

    if (range === 0) {
      if (open > R + 100) {
        return mk("VIX 11–14 · RANGE 0 — GAP UP ABOVE R (>100)",
          callLegEx(R + 100 + 20, R + 100 - 20, 'normal', 'Extention breakout'),
          putLegEx (R + 100 - 20, R + 100 + 20, 'normal', 'Extention rejection'));
      }
      if (open > R && (open - R) >= 50 && (open - R) <= 100) {
        return mk("VIX 11–14 · RANGE 0 — GAP UP ABOVE R (50–100) — PUT ONLY",
          null,
          { entry: R + 100 - 30, sl: R + 100, target: R + 100 - 30 - CONFIG.TARGET_DISTANCE, lot: 'normal', reason: 'Extention rejection' });
      }
      if (near(open, S, 50)) {
        return mk("VIX 11–14 · RANGE 0 — AT SUPPORT (±50)",
          callLegEx(S + 30, S + 30 - CONFIG.SL_DISTANCE, 'normal', 'Breakout'),
          putLegEx (S - 30, S - 30 + CONFIG.SL_DISTANCE, 'normal', 'Breakdown'));
      }
      if (open < S && (S - open) >= 50 && (S - open) <= 100) {
        return mk("VIX 11–14 · RANGE 0 — GAP DOWN BELOW S (50–100) — CALL ONLY",
          { entry: S - 100 + 30, sl: S - 100 + 30 - CONFIG.SL_DISTANCE, target: S - 100 + 30 + CONFIG.TARGET_DISTANCE, lot: 'normal', reason: 'Extention support active' },
          null);
      }
      if (open < S && (S - open) > 100) {
        return mk("VIX 11–14 · RANGE 0 — GAP DOWN BELOW S (>100)",
          { entry: S - 100 + 20, sl: S - 100 - 20, target: S - 100 + 20 + CONFIG.TARGET_DISTANCE, lot: 'normal', reason: 'Extention support active' },
          { entry: S - 100 - 20, sl: S - 100 + 20, target: S - 100 - 20 - CONFIG.TARGET_DISTANCE, lot: 'normal', reason: 'Extention breakdown' });
      }
      return null;
    }

    if (range === 200) {
      if (open > R + 100) {
        return mk("VIX 11–14 · RANGE 200 — GAP UP ABOVE R (>100) — CALL ONLY",
          callLegEx(R + 100 + 20, R + 100 - 20, 'normal', 'Extention breakout'),
          null);
      }
      if (open > R && (open - R) >= 50 && (open - R) <= 100) {
        return mk("VIX 11–14 · RANGE 200 — GAP UP ABOVE R (50–100)",
          callLegEx(R + 100 + 20, R + 100 - 20, 'normal', 'Extention breakout'),
          putLegEx (R + 100 - 20, R + 100 + 20, 'normal', 'Extention rejection'));
      }
      if (near(open, R, 50)) {
        return mk("VIX 11–14 · RANGE 200 — AT RESISTANCE (±50)",
          callLegEx(R,      R      - CONFIG.SL_DISTANCE, 'normal', 'Range breakout'),
          putLegEx (R - 50, R,                           'normal', 'Resistance active'));
      }
      if (open > S && open < R && !near(open, R, 50) && !near(open, S, 50)) {
        return mk("VIX 11–14 · RANGE 200 — BETWEEN RANGE",
          { entry: S + 50, sl: S, target: S + 50 + CONFIG.TARGET_DISTANCE, lot: 'normal', reason: 'Support active' },
          { entry: R - 50, sl: R, target: R - 50 - CONFIG.TARGET_DISTANCE, lot: 'normal', reason: 'Resistance active' });
      }
      if (near(open, S, 50)) {
        return mk("VIX 11–14 · RANGE 200 — AT SUPPORT (±50)",
          callLegEx(S + 50, S, 'normal', 'Support active'),
          putLegEx (S,      S + CONFIG.SL_DISTANCE, 'normal', 'Range breakdown'));
      }
      if (open < S && (S - open) >= 50 && (S - open) <= 100) {
        return mk("VIX 11–14 · RANGE 200 — GAP DOWN BELOW S (50–100)",
          callLegEx(S - 100 + 20, S - 100 - 20, 'normal', 'Extention support active'),
          putLegEx (S - 100 - 20, S - 100 + 20, 'normal', 'Extention breakdown'));
      }
      if (open < S && (S - open) > 100) {
        return mk("VIX 11–14 · RANGE 200 — GAP DOWN BELOW S (>100) — PUT ONLY",
          null,
          putLegEx(S + 100 - 20, S + 100 + 20, 'normal', 'Extention breakdown'));
      }
      return null;
    }

    if (open > R + 100) {
      return trend === 'bullish'
        ? mk(`VIX 11–14 · RANGE ${range} — GAP UP ABOVE R (>100) — BULLISH`,
            callLegEx(R + 100 + 20, R + 100 - 20, 'minimum', 'Overbought — bullish trend'), null)
        : mk(`VIX 11–14 · RANGE ${range} — GAP UP ABOVE R (>100) — BEARISH`,
            null, putLegEx(R + 100 - 20, R + 100 + 20, 'minimum', 'Overbought — profit booking'));
    }
    if (open > R && (open - R) >= 50 && (open - R) <= 100) {
      return mk(`VIX 11–14 · RANGE ${range} — GAP UP ABOVE R (50–100)`,
        callLegEx(R + 100 + 20, R + 100 - 20, 'normal', 'Extention breakout'),
        putLegEx (R + 100 - 20, R + 100 + 20, 'normal', 'Overbought — profit booking'));
    }
    if (near(open, R, 50)) {
      return mk(`VIX 11–14 · RANGE ${range} — AT RESISTANCE (±50)`,
        callLegEx(R + 20, R + 20 - CONFIG.SL_DISTANCE, 'normal', 'Breakout'),
        putLegEx (R - 20, R - 20 + CONFIG.SL_DISTANCE, 'normal', 'Rejection'));
    }
    if (open > S && open < R && !near(open, R, 50) && !near(open, S, 50)) {
      return mk(`VIX 11–14 · RANGE ${range} — BETWEEN RANGE`,
        callLegEx(S + 20, S + 20 - CONFIG.SL_DISTANCE, 'normal', 'Support active — CALL S+20'),
        putLegEx (R - 20, R - 20 + CONFIG.SL_DISTANCE, 'normal', 'Resistance active — PUT R−20'));
    }
    if (near(open, S, 50)) {
      return mk(`VIX 11–14 · RANGE ${range} — AT SUPPORT (±50)`,
        callLegEx(S + 20, S + 20 - CONFIG.SL_DISTANCE, 'normal', 'Support active — CALL S+20'),
        putLegEx (S - 20, S - 20 + CONFIG.SL_DISTANCE, 'normal', 'Support breakdown — PUT S−20'));
    }
    if (open < S && (S - open) >= 50 && (S - open) <= 100) {
      return mk(`VIX 11–14 · RANGE ${range} — GAP DOWN BELOW S (50–100)`,
        callLegEx(S - 100 + 20, S - 100 - 20, 'normal', 'Extention support active'),
        putLegEx (S - 100 - 20, S - 100 + 20, 'normal', 'Extention breakdown'));
    }
    if (open < S && (S - open) > 100) {
      return trend === 'bullish'
        ? mk(`VIX 11–14 · RANGE ${range} — GAP DOWN BELOW S (>100) — BULLISH`,
            callLegEx(S - 100 + 20, S - 100 - 20, 'minimum', 'Extention support active'), null)
        : mk(`VIX 11–14 · RANGE ${range} — GAP DOWN BELOW S (>100) — BEARISH`,
            null, putLegEx(S - 100 - 20, S - 100 + 20, 'minimum', 'Oversold — bearish trend'));
    }
    return null;
  }

  /* ============================================================
     HIGH VIX  (>= 14)
     ============================================================ */
  function buildSetupHighVix(ctx) {
    const { resistance: R, support: S, todayOpen: open } = ctx;
    const gapUpAboveR   = open > R;
    const gapDownBelowS = open < S;
    const inRange       = open >= S && open <= R;
    const gapUpDist     = gapUpAboveR   ? (open - R) : 0;
    const gapDownDist   = gapDownBelowS ? (S - open) : 0;

    if (gapUpAboveR && gapUpDist > 100) {
      return mk("VIX ≥14 — GAP UP ABOVE R (>100) — CALL R+120",
        callLegEx(R + 120, R + 120 - CONFIG.SL_DISTANCE, 'minimum', 'VIX high — breakout probe only'),
        null);
    }
    if (gapUpAboveR && gapUpDist >= 50 && gapUpDist <= 100) {
      return mk("VIX ≥14 — GAP UP ABOVE R (50–100) — CALL R+120 / PUT R+80",
        callLegEx(R + 120, R + 120 - CONFIG.SL_DISTANCE, 'normal', 'VIX high — extention breakout'),
        putLegEx (R + 80,  R + 80 + CONFIG.SL_DISTANCE,  'normal', 'VIX high — extention rejection'));
    }
    if (gapUpAboveR && gapUpDist >= 0 && gapUpDist <= 50) {
      return mk("VIX ≥14 — AT RESISTANCE (+50) — CALL R+20",
        callLegEx(R + 20, R + 20 - CONFIG.SL_DISTANCE, 'normal', 'VIX high — breakout'),
        null);
    }
    if (inRange) {
      return mk("VIX ≥14 — RANGE ZONE OPEN (R..S) — CALL R+20 / PUT S−20",
        callLegEx(R + 20, R + 20 - CONFIG.SL_DISTANCE, 'normal', 'VIX high — breakout / resistance active'),
        putLegEx (S - 20, S - 20 + CONFIG.SL_DISTANCE, 'normal', 'VIX high — breakdown / support active'));
    }
    if (gapDownBelowS && gapDownDist >= 0 && gapDownDist <= 50) {
      return mk("VIX ≥14 — AT SUPPORT (−50) — PUT S−20",
        null,
        putLegEx (S - 20, S - 20 + CONFIG.SL_DISTANCE, 'normal', 'VIX high — breakdown'));
    }
    if (gapDownBelowS && gapDownDist >= 50 && gapDownDist <= 100) {
      return mk("VIX ≥14 — GAP DOWN BELOW S (50–100) — CALL S−80 / PUT S−120",
        callLegEx(S - 80,  S - 80 - CONFIG.SL_DISTANCE,  'normal', 'VIX high — extention support rejection'),
        putLegEx (S - 120, S - 120 + CONFIG.SL_DISTANCE, 'normal', 'VIX high — extention breakdown'));
    }
    if (gapDownBelowS && gapDownDist > 100) {
      return mk("VIX ≥14 — GAP DOWN BELOW S (>100) — PUT S−120 ONLY",
        null,
        putLegEx(S - 120, S - 120 + CONFIG.SL_DISTANCE, 'minimum', 'VIX high — breakdown probe only'));
    }
    return null;
  }

  function lotBanner(leg) {
    const isMin = leg.lot === 'minimum';
    const cls = isMin ? 'lot-minimum' : 'lot-normal';
    const tag = isMin ? 'MIN LOT' : 'NORMAL LOT';
    return `<div class="lot-reason ${cls}"><span class="lot-tag">${tag}</span>${leg.reason || 'Standard lot size'}</div>`;
  }

  function vixChipClass(regime) {
    if (regime === 'low')  return 'vix-low';
    if (regime === 'mid')  return 'vix-mid';
    if (regime === 'high') return 'vix-high';
    return '';
  }

  /* ============================================================
     RENDER
     ============================================================ */
  function render(setup, ctx) {
    const { range, resistance, support, todayOpen, lastClose, trend, preopenType, lastBehaviour, vix, vixRegime, fii, putIvGtCall } = ctx;

    const diiText = (ctx.dii !== null && ctx.dii !== undefined && isFinite(ctx.dii))
      ? `DII ${UI.fmt(ctx.dii)}` : null;

    const result = document.getElementById('entryResult');

    const focusLabel = lastBehaviour === 'breakout' ? 'FOCUS: CALL'
                     : lastBehaviour === 'breakdown' ? 'FOCUS: PUT' : 'NORMAL';
    const vixText = (vix === null || !isFinite(vix)) ? 'VIX ?'
                  : `VIX ${Number(vix).toFixed(1)} (${(vixRegime || 'unknown').toUpperCase()})`;
    const fiiText = (fii !== null && isFinite(fii)) ? `FII ${UI.fmt(fii)}` : null;

    const chips = `
      <div class="entry-chips">
        <span class="entry-chip ${preopenType}">${labelPreopenType(preopenType)}</span>
        <span class="entry-chip ${trend}">${trend.toUpperCase()}</span>
        <span class="entry-chip ${lastBehaviour}">Last: ${labelBehaviour(lastBehaviour)}</span>
        <span class="entry-chip focus">${focusLabel}</span>
        <span class="entry-chip ${vixChipClass(vixRegime)}">${vixText}</span>
        ${fiiText ? `<span class="entry-chip fii">${fiiText}</span>` : ''}
        ${diiText ? `<span class="entry-chip dii">${diiText}</span>` : ''}
        ${putIvGtCall ? `<span class="entry-chip iv">PUT IV &gt; CALL IV</span>` : ''}
        ${ctx.ivSkew !== null && Math.abs(ctx.ivSkew) >= 4
          ? `<span class="entry-chip iv">${ctx.ivSkew > 0 ? 'PUT' : 'CALL'} IV SKEW ${ctx.ivSkew > 0 ? '+' : ''}${ctx.ivSkew.toFixed(2)} (${ctx.ivSkewStrength})</span>`
          : ''}
        <span class="entry-chip">SL ${CONFIG.SL_DISTANCE} / TGT ${CONFIG.TARGET_DISTANCE}</span>
      </div>`;

    const simpleMsg = `
      <div style="margin:12px 0; padding:12px; border-radius:6px; font-size:0.85rem; font-weight:900; text-align:center; border:1.5px solid #dc2626; background:#fee2e2; color:#991b1b;">
        NEGATIVE VIX — BREAKOUT / BREAKDOWN- FAIL-  PREMIUM DECAY.(FIRST HALF)
      </div>
    `;

    if (!setup) {
      result.innerHTML = `
        <div class="result-box" style="border-left-color:#94a3b8; text-align:center; font-weight:700;">
          ⚪ NO CLEAR TRADE SETUP — OPENING TYPE THEORY<br>
          <span style="font-weight:500; font-size:0.8rem;">Today Open does not match Range ${range} rules (VIX regime: ${(vixRegime || 'unknown').toUpperCase()}).</span>
        </div>${chips}${simpleMsg}`;
      return;
    }

    const lastCloseHtml = lastClose === null ? '—' : UI.fmt(lastClose);
    let html = `
      <div class="result-box" style="border-left-color:${trend === 'bullish' ? '#22c55e' : '#ef4444'}; background:#0f172a; color:#f8fafc; font-weight:700; text-align:center;">${setup.condition}</div>
      <div style="margin-top:10px; padding:10px 12px; background:#f8fafc; border-radius:10px; font-size:0.78rem; text-align:center;">
        <b>Trend:</b> ${trend.toUpperCase()} | <b>Range:</b> ${range} | <b>R:</b> ${UI.fmt(resistance)} | <b>S:</b> ${UI.fmt(support)}<br>
        <b>Last Close:</b> ${lastCloseHtml} | <b>Today Open:</b> ${UI.fmt(todayOpen)} | <b>VIX:</b> ${vix === null || !isFinite(vix) ? '—' : Number(vix).toFixed(1)}
      </div>${chips}

      ${simpleMsg}

      <div class="trade-grid">`;

    if (setup.call) {
      const fc = setup.focus === 'call' ? ' focus-card' : '';
      html += `<div class="trade-card call-card${fc}">${lotBanner(setup.call)}
        <div class="trade-title">🟢 CALL BUY${setup.focus === 'call' ? ' ⭐' : ''}</div>
        <div class="trade-row"><span>Entry</span><span class="value">${UI.fmt(setup.call.entry)}</span></div>
        <div class="trade-row"><span>Stop Loss</span><span class="value">${UI.fmt(setup.call.sl)}</span></div>
        <div class="trade-row"><span>Target</span><span class="value">${UI.fmt(setup.call.target)}</span></div>
      </div>`;
    } else {
      html += `<div class="trade-card no-trade-card"><div class="trade-title">⚪ NO CALL ENTRY</div></div>`;
    }

    if (setup.put) {
      const fc = setup.focus === 'put' ? ' focus-card' : '';
      html += `<div class="trade-card put-card${fc}">${lotBanner(setup.put)}
        <div class="trade-title">🔴 PUT BUY${setup.focus === 'put' ? ' ⭐' : ''}</div>
        <div class="trade-row"><span>Entry</span><span class="value">${UI.fmt(setup.put.entry)}</span></div>
        <div class="trade-row"><span>Stop Loss</span><span class="value">${UI.fmt(setup.put.sl)}</span></div>
        <div class="trade-row"><span>Target</span><span class="value">${UI.fmt(setup.put.target)}</span></div>
      </div>`;
    } else {
      html += `<div class="trade-card no-trade-card"><div class="trade-title">⚪ NO PUT ENTRY</div></div>`;
    }

    html += `</div>`;
    result.innerHTML = html;
  }

  /* ============================================================
     RUN ENTRY — DII read + ctx.dii included
     ============================================================ */
  function runEntry(e) {
    const btn = UI.getPrimaryBtn(e, '#page-entry');
    UI.setLoading(btn, true);

    setTimeout(() => {
      const resVal  = Number(document.getElementById('resEntry').value);
      const supVal  = Number(document.getElementById('supEntry').value);
      const openVal = Number(document.getElementById('todayOpen').value);

      if (!isFinite(resVal) || !isFinite(supVal) || document.getElementById('todayOpen').value === '') {
        UI.showInlineError('entryResult', 'Please fill Resistance, Support and Today Open.');
        UI.setLoading(btn, false); return;
      }

      const rangeVal = Math.round(resVal - supVal);
      if (rangeVal < 0) {
        UI.showInlineError('entryResult', 'Support must be lower than Resistance.');
        UI.setLoading(btn, false); return;
      }

      const vix = readLiveVix();
      const fii = readLiveFii();

      /* ✅ DII read */
      const diiRaw = document.getElementById('dii') ? document.getElementById('dii').value : '';
      const dii = (diiRaw === '' || isNaN(parseFloat(diiRaw))) ? null : parseFloat(diiRaw);

      const ivSkewGapRaw = Store.get(CONFIG.LS.IV_SKEW_GAP);
      const ivSkew = ivSkewGapRaw === null ? null : parseFloat(ivSkewGapRaw);
      const ivSkewStrength = Store.get('ivStrength', null);

      const lastCloseRaw = document.getElementById('lastClose').value;
      const lastClose = lastCloseRaw === '' ? null : Number(lastCloseRaw);

      const ctx = {
        range: rangeVal,
        resistance: resVal,
        support: supVal,
        todayOpen: openVal,
        lastClose,
        trend: document.getElementById('trend').value,
        preopenType: document.getElementById('preopenType').value,
        lastBehaviour: document.getElementById('lastBehaviour').value,
        vix,
        vixRegime: (vix === null || !isFinite(vix)) ? 'unknown' : (vix < 11 ? 'low' : vix <= 14 ? 'mid' : 'high'),
        fii,
        dii,                                     // ✅ DII added
        putIvGtCall: document.getElementById('putIvGtCall').checked,
        ivSkew: (ivSkew === null || isNaN(ivSkew)) ? null : ivSkew,
        ivSkewStrength
      };

      const setup = buildSetup(ctx);
      render(setup, ctx);
      save();
      UI.setLoading(btn, false);
    }, 250);
  }

  function bindEvents() {
    const resEntry = document.getElementById('resEntry');
    const supEntry = document.getElementById('supEntry');
    const todayOpen = document.getElementById('todayOpen');
    const preopenSel = document.getElementById('preopenType');

    if (resEntry)  resEntry.addEventListener('input', () => { updateRangeDisplay(); detectPreopenType(); });
    if (supEntry)  supEntry.addEventListener('input', () => { updateRangeDisplay(); detectPreopenType(); });
    if (todayOpen) todayOpen.addEventListener('input', () => { detectPreopenType(); });

    if (preopenSel) {
      preopenSel.addEventListener('change', () => {
        preopenTypeManuallySet = true;
        const sel = document.getElementById('preopenType');
        sel.classList.remove('preopen-gapup', 'preopen-gapdown', 'preopen-sideways');
        sel.classList.add('preopen-' + sel.value);
        detectPreopenType();
      });
    }

    ['lastBehaviour', 'lastClose', 'trend'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', save);
    });
    const putIvCb = document.getElementById('putIvGtCall');
    if (putIvCb) putIvCb.addEventListener('change', save);
  }

  return {
    save,
    detectPreopenType,
    syncAutoFill,
    syncResistanceSupport,
    loadAutoInfo,
    load,
    bindEvents,
    buildSetup,
    render,
    runEntry,
    labelBehaviour,
    labelPreopenType
  };
})();