'use strict';

/* =====================================================================
   RISK DISCLAIMER POPUP
   - Shows on every fresh app launch
   - Locks the dashboard until user clicks I AGREE
   - 5-second countdown before the agree button becomes clickable
   ===================================================================== */

(function () {
  const popup      = document.getElementById('riskPopup');
  const appEl      = document.getElementById('app');
  const agreeBtn   = document.getElementById('agreeBtn');
  const disagreeBtn= document.getElementById('disagreeBtn');
  const countdownEl= document.getElementById('agreeCountdown');

  if (!popup || !appEl || !agreeBtn) return;

  let countdown = 5;
  let timerId = null;

  function lockApp() {
    appEl.classList.add('app-locked');
    popup.classList.remove('hidden');
  }

  function unlockApp() {
    appEl.classList.remove('app-locked');
    popup.classList.add('hidden');
    // Remember only for this session, not persisted
    sessionStorage.setItem(CONFIG.DISCLAIMER_KEY, 'true');
  }

  function startCountdown() {
    agreeBtn.disabled = true;
    countdown = 5;
    countdownEl.textContent = '(' + countdown + ')';
    timerId = setInterval(() => {
      countdown--;
      if (countdown <= 0) {
        clearInterval(timerId);
        countdownEl.textContent = '';
        agreeBtn.disabled = false;
      } else {
        countdownEl.textContent = '(' + countdown + ')';
      }
    }, 1000);
  }

  agreeBtn.addEventListener('click', () => {
    if (agreeBtn.disabled) return;
    unlockApp();
  });

  disagreeBtn.addEventListener('click', () => {
    // Redirect away or show a final message
    alert('You must agree to the risk disclaimer to use this app.');
    // Optionally: window.location.href = 'about:blank';
  });

  // Always show popup on page load (fresh launch)
  // sessionStorage check is intentionally omitted so it shows every launch.
  // If you want it to show only once per browser tab, uncomment the block below:
  // if (sessionStorage.getItem(CONFIG.DISCLAIMER_KEY) === 'true') {
  //   popup.classList.add('hidden');
  //   appEl.classList.remove('app-locked');
  // } else {
  //   lockApp();
  //   startCountdown();
  // }
  lockApp();
  startCountdown();
})();