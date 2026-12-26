'use strict';

/* =====================================================================
   CONFIG + STORAGE + UI HELPERS
   ===================================================================== */

const CONFIG = Object.freeze({
  WEIGHTS: { option: 0.30, fii: 0.50, money: 0.20 },
  SCORE_THRESHOLD: 0.20,
  VIX: { MIN: 7, MAX: 22, SIDEWAY_MAX: 11, RANGE_MAX: 14, DEFAULT: 15.2 },
  SL_DISTANCE: 40,
  TARGET_DISTANCE: 70,
  SUPPORTED_RANGES: [0, 100, 150, 200],
  TOL_30: 30,
  ZOOM_LEVELS: [100, 110, 120, 130, 140, 150],
  ENTRY_STORAGE_KEY: 'niftyEntrySetupV8',
  DISCLAIMER_KEY: 'tradingRiskAgreed',
  PRE_SESSION_KEY: 'preSessionDone',
  LS: {
    VIX: 'vixValue',
    RESISTANCE: 'resistance',
    SUPPORT: 'support',
    RANGE: 'rangeVal',
    OPT_BIAS: 'optionBias',
    OPT_SCORE: 'optionScore',
    FII_BIAS: 'marketBias',
    FII_SCORE: 'fiiScore',
    MONEY_BIAS: 'Mbias',
    MONEY_SCORE: 'moneyScore',
    ZOOM: 'zoomLevel',
    IV_SKEW: 'ivSkewFlag',
    IV_SKEW_GAP: 'ivSkewGap',
    CALL_IV: 'callIVStored',
    PUT_IV: 'putIVStored',
    OPTION_INPUTS: 'optionInputsV1',   // NEW
    FII_INPUTS:    'fiiInputsV1',      // NEW
    MONEY_INPUTS:  'moneyInputsV1'     // NEW
  }
});

const Store = {
  get(key, fallback = null) {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v;
  },
  getNum(key, fallback = 0) {
    const v = parseFloat(localStorage.getItem(key));
    return isNaN(v) ? fallback : v;
  },
  getBool(key, fallback = false) {
    const v = localStorage.getItem(key);
    if (v === null) return fallback;
    return v === 'true' || v === '1';
  },
  set(key, value) { localStorage.setItem(key, String(value)); },
  remove(key) { localStorage.removeItem(key); }
};

const UI = {
  fmt(v) {
    if (v === null || v === undefined || v === '') return '—';
    if (typeof v === 'string') return v;
    if (typeof v === 'number' && !isFinite(v)) return '—';
    return Number(v).toLocaleString('en-IN');
  },
  setLoading(btn, loading) {
    if (!btn) return;
    btn.classList.toggle('loading', loading);
    btn.disabled = loading;
  },
  getPrimaryBtn(e, pageSel) {
    if (e && e.target && e.target.closest) {
      const b = e.target.closest('.btn-primary');
      if (b) return b;
    }
    return document.querySelector(pageSel + ' .btn-primary');
  },
  scoreClass(score, threshold = 0) {
    if (score > threshold) return 'pos';
    if (score < -threshold) return 'neg';
    return 'zero';
  },
  showInlineError(containerId, message) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = `<div class="result-box inline-error">⚠️ ${message}</div>`;
  }
};