'use strict';

/* =====================================================================
   SCORING ENGINE
   ===================================================================== */

const Scoring = {
  option(bias, range) {
    let base = 0;
    const b = (bias || '').toUpperCase();
    if (b.includes('BULL')) base = 0.8;
    else if (b.includes('BEAR')) base = -0.8;
    else base = 0;
    const r = Number(range) || 0;
    let mod = 0;
    if (r >= 200) mod = 0.05;
    else if (r >= 50 && r <= 150) mod = 0.10;
    else if (r === 0) mod = 0;
    const adjusted = base > 0 ? base - mod : base < 0 ? base + mod : 0;
    return Math.max(-1, Math.min(1, adjusted));
  },

  fii(bias) {
    const b = (bias || '').toUpperCase();
    if (b.includes('STRONG BULL')) return 1.0;
    if (b.includes('STRONG BEAR')) return -1.0;
    if (b.includes('WEAK BEAR')) return -0.3;
    if (b.includes('WEAK BULL')) return 0.3;
    if (b.includes('BULL')) return 0.7;
    if (b.includes('BEAR')) return -0.7;
    return 0;
  },

  money(bias, structure) {
    const b = (bias || '').toUpperCase();
    let base = 0;
    if (b.includes('BULL')) base = 1.0;
    else if (b.includes('BEAR')) base = -1.0;
    const s = (structure || '').toUpperCase();
    if (s.includes('BREAKOUT')) base += 0.15;
    else if (s.includes('BREAKDOWN')) base -= 0.15;
    return Math.max(-1, Math.min(1, base));
  }
};