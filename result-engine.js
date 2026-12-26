'use strict';

/* =====================================================================
   WEIGHTED RESULT ENGINE
   ===================================================================== */

const ResultEngine = {
  compute() {
    const optScore = Store.getNum(CONFIG.LS.OPT_SCORE, 0);
    const fiiScore = Store.getNum(CONFIG.LS.FII_SCORE, 0);
    const moneyScore = Store.getNum(CONFIG.LS.MONEY_SCORE, 0);
    const w = CONFIG.WEIGHTS;
    const weighted = optScore * w.option + fiiScore * w.fii + moneyScore * w.money;
    const rangeVal = Store.get(CONFIG.LS.RANGE, '—');
    const resistance = Store.get(CONFIG.LS.RESISTANCE, '—');
    const support = Store.get(CONFIG.LS.SUPPORT, '—');
    const vix = Store.getNum(CONFIG.LS.VIX, CONFIG.VIX.DEFAULT);
    const band = App.vixBand(vix);
    return { optScore, fiiScore, moneyScore, weighted, rangeVal, resistance, support, vix, band };
  },

  verdict(weighted) {
    const t = CONFIG.SCORE_THRESHOLD;
    if (weighted >= 0.6) return { label: 'STRONG BULLISH', cls: 'pos', trade: '✅ STRONG BULLISH TRADE (BUY CALL)', color: '#16a34a' };
    if (weighted >= t) return { label: 'BULLISH', cls: 'pos', trade: '✅ BULLISH TRADE (BUY CALL)', color: '#16a34a' };
    if (weighted <= -0.6) return { label: 'STRONG BEARISH', cls: 'neg', trade: '🔻 STRONG BEARISH TRADE (BUY PUT)', color: '#dc2626' };
    if (weighted <= -t) return { label: 'BEARISH', cls: 'neg', trade: '🔻 BEARISH TRADE (BUY PUT)', color: '#dc2626' };
    return { label: 'SIDEWAYS / NO TRADE', cls: 'zero', trade: '⚠️ SIDEWAYS — NO TRADE (Mixed signals)', color: '#94a3b8' };
  },

  applyOverlays(verdict, ctx) {
    const r = parseFloat(ctx.rangeVal);
    const isHighVix = ctx.vix >= CONFIG.VIX.SIDEWAY_MAX;
    const isExtremeRange = !isNaN(r) && r >= 200;
    let trade = verdict.trade;
    let color = verdict.color;
    if (isExtremeRange) {
      trade = '📈📉 HIGH VOLATILITY (Range ≥ 200) — BUY CALL AT SUPPORT / BUY PUT AT RESISTANCE';
      color = '#ea580c';
    } else if (isHighVix && (verdict.cls === 'pos' || verdict.cls === 'neg')) {
      trade = verdict.cls === 'pos'
        ? '✅ BULLISH but HIGH VIX — India vix positive- (Call/Put)iv whichever Greatre market direction will be that'
        : '🔻 BEARISH but HIGH VIX — India vix positive- (Call/Put)iv whichever Greatre market direction will be that';
      color = '#ea580c';
    }
    return { ...verdict, trade, color };
  }
};