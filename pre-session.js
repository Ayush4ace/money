'use strict';

/* =====================================================================
   PRE-SESSION QUESTION FLOW — app start पर सिर्फ एक बार
   Page 1: कल का दिन → guidance + emotion
   Page 2: capital → 7% maximum daily loss
   Page 3: मानसिक स्थिति → guidance
   Confirm → dashboard unlock
   ===================================================================== */

(function () {
  const popup = document.getElementById('preSessionPopup');
  const appEl = document.getElementById('app');
  if (!popup || !appEl) return;

    /* ---------- हर app start / refresh पर खुले ---------- */
  // sessionStorage/localStorage का gate हटा दिया — हर load पर flow दिखेगा
  appEl.classList.add('app-locked');
  popup.classList.remove('hidden');
  /* ---------- page switching ---------- */
  const pages = ['ps-page-1', 'ps-page-2', 'ps-page-3', 'ps-page-confirm'];
  function showPage(id) {
    pages.forEach(p => {
      const el = document.getElementById(p);
      if (el) el.classList.toggle('active', p === id);
    });
  }

  /* ---------- PAGE 1: कल का दिन ---------- */
  const lastDayGuidance = {
    profit: {
      text: 'ज़्यादा खुश नहीं होना है, rule को follow करना है। Lot size नहीं बढ़ाना है।',
      emotion: 'Emotion: Over-confidence को control करो — profit के बाद भी वही discipline।'
    },
    loss: {
      text: 'Revenge trading नहीं करनी है। Confirmation trade ही करना है। Lot size नहीं बढ़ाना है।',
      emotion: 'Emotion: Loss का दर्द है — बदला लेने की जगह setup का इंतज़ार करो।'
    },
    btst: {
      text: 'Profit हो तो enjoy करो। Loss हो तो उस दिन trade नहीं करना है।',
      emotion: 'Emotion: BTST position का pressure — आज नया risk मत लो।'
    },
    'no trade': {
      text: 'Trade according to your setup.',
      emotion: 'Emotion: ताज़ा दिमाग — सिर्फ A+ setup पर ही entry।'
    }
  };

  let selectedLastDay = null;
  const lastDayOptions = document.querySelectorAll('#ps-lastDayOptions .ps-option');
  const lastDayGuidanceEl = document.getElementById('ps-lastDayGuidance');
  const next1 = document.getElementById('ps-next-1');

  lastDayOptions.forEach(btn => {
    btn.addEventListener('click', () => {
      lastDayOptions.forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      selectedLastDay = btn.dataset.value;
      const g = lastDayGuidance[selectedLastDay];
      lastDayGuidanceEl.innerHTML = `<div class="ps-guide-text">${g.text}</div>
        <div class="ps-emotion">${g.emotion}</div>`;
      lastDayGuidanceEl.classList.add('visible');
      next1.disabled = false;
    });
  });

  next1.addEventListener('click', () => {
    if (!selectedLastDay) return;
    showPage('ps-page-2');
  });

  /* ---------- PAGE 2: Capital ---------- */
  const capitalInput = document.getElementById('ps-capitalInput');
  const capitalGuidanceEl = document.getElementById('ps-capitalGuidance');
  const next2 = document.getElementById('ps-next-2');

  capitalInput.addEventListener('input', () => {
    const cap = parseFloat(capitalInput.value);
    if (!isFinite(cap) || cap <= 0) {
      capitalGuidanceEl.classList.remove('visible');
      next2.disabled = true;
      return;
    }
    const maxLoss = Math.round(cap * 0.15);
    capitalGuidanceEl.innerHTML = `
      <div class="ps-guide-text">Maximum loss of the day: <b>₹${maxLoss.toLocaleString('en-IN')}</b> (15%)</div>
      <div class="ps-emotion">Capital रहेगी तभी तो आप कल trade कर सकेंगे। 🛡️</div>`;
    capitalGuidanceEl.classList.add('visible');
    next2.disabled = false;
  });

  next2.addEventListener('click', () => {
    if (next2.disabled) return;
    showPage('ps-page-3');
  });

  /* ---------- PAGE 3: मानसिक स्थिति ---------- */
  const mentalGuidance = {
    calm: {
      text: 'Setup को follow करो।',
      emotion: 'Emotion: शांत दिमाग — plan पर टिके रहो।'
    },
    fear: {
      text: 'Lot size नहीं बढ़ाना है। Small loss panic हो सकता है।',
      emotion: 'Emotion: डर को accept करो — छोटी SL normal है।'
    },
    greed: {
      text: 'Trade लेने में जल्दबाज़ी नहीं करनी है। Wait for setup।',
      emotion: 'Emotion: लालच — सिर्फ confirmation पर entry, कोई chasing नहीं।'
    },
    revenge: {
      text: 'Loss recovering धीरे-धीरे हो, जल्दबाज़ी नहीं करनी।',
      emotion: 'Emotion: Revenge — आज capital बचाना ही जीत है।'
    },
    stress: {
      text: 'हो सके तो आज trade नहीं करना है।',
      emotion: 'Emotion: तनाव — no-trade day भी एक valid decision है।'
    }
  };

  let selectedMental = null;
  const mentalOptions = document.querySelectorAll('#ps-mentalOptions .ps-option');
  const mentalGuidanceEl = document.getElementById('ps-mentalGuidance');
  const next3 = document.getElementById('ps-next-3');

  mentalOptions.forEach(btn => {
    btn.addEventListener('click', () => {
      mentalOptions.forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      selectedMental = btn.dataset.value;
      const g = mentalGuidance[selectedMental];
      mentalGuidanceEl.innerHTML = `<div class="ps-guide-text">${g.text}</div>
        <div class="ps-emotion">${g.emotion}</div>`;
      mentalGuidanceEl.classList.add('visible');
      next3.disabled = false;
    });
  });

  next3.addEventListener('click', () => {
    if (!selectedMental) return;
    showPage('ps-page-confirm');
  });

    document.getElementById('ps-confirmBtn').addEventListener('click', () => {
    popup.classList.add('hidden');
    appEl.classList.remove('app-locked');
  });
})();