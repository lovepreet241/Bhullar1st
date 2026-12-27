document.addEventListener('DOMContentLoaded', () => {
  const telegramId = '999999999';
  const username = 'TestMiner';

  async function initApp() {
    try {
      const configRes = await fetch('/api/config');
      const configData = await configRes.json();
      applySettings(configData.app_settings, configData.serverTime || Date.now());

      await fetch('/api/user/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ telegramId, username })
      });
    } catch (err) { console.error('Init error:', err); }
  }

  function applySettings(settings, now) {
    const isDepOpen = settings.depositEnabled || (settings.depositStartAt && now >= new Date(settings.depositStartAt).getTime());
    if (!isDepOpen) {
      document.getElementById('nav-deposit-btn').style.display = 'none';
      document.getElementById('deposit-hidden-msg').style.display = 'block';
      document.getElementById('deposit-hidden-msg').textContent = settings.customMessages.depositHiddenMsg;
      document.getElementById('deposit-active-content').style.display = 'none';
    } else {
      document.getElementById('nav-deposit-btn').style.display = 'flex';
      document.getElementById('deposit-hidden-msg').style.display = 'none';
      document.getElementById('deposit-active-content').style.display = 'flex';
      document.getElementById('deposit-amount-val').textContent = settings.depositAmount;
      document.getElementById('deposit-wallet-input').value = settings.depositWalletAddress;
    }

    const isWdOpen = settings.withdrawEnabled || (settings.withdrawStartAt && now >= new Date(settings.withdrawStartAt).getTime());
    if (!isWdOpen) {
      document.getElementById('withdraw-locked-msg').style.display = 'block';
      document.getElementById('withdraw-locked-msg').textContent = settings.customMessages.withdrawLockedMsg;
    } else {
      document.getElementById('withdraw-locked-msg').style.display = 'none';
    }

    document.getElementById('min-withdraw-hint').textContent = `Minimum: ${settings.minWithdrawUsdt} USDT`;
    if (parseFloat(settings.requiredBnbFee || '0') > 0) {
      document.getElementById('fee-section').style.display = 'flex';
      document.getElementById('required-fee-val').textContent = settings.requiredBnbFee;
    } else {
      document.getElementById('fee-section').style.display = 'none';
    }
  }

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-section').forEach(s => s.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.getAttribute('data-tab')}`).classList.add('active');
    });
  });

  let balance = 0, energy = 1000, totalMined = 0;
  function updateUI() {
    document.getElementById('balance').textContent = balance.toFixed(4);
    document.getElementById('total-mined').textContent = totalMined.toFixed(4) + ' USDT';
    document.getElementById('energy-text').textContent = `${Math.floor(energy)} / 1000`;
    document.getElementById('energy-bar').style.width = `${Math.max(0, Math.min(100, (energy / 1000) * 100))}%`;
  }

  document.getElementById('tap-btn').addEventListener('click', async () => {
    if (energy < 1) return;
    energy -= 1; balance += 0.1; totalMined += 0.1;
    updateUI();
    try {
      const res = await fetch('/api/mine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ telegramId, taps: 1 })
      });
      const data = await res.json();
      if (data.success) { balance = data.balance; energy = data.energy; totalMined = data.totalMined; updateUI(); }
    } catch (e) {}
  });

  document.getElementById('copy-wallet-btn').addEventListener('click', () => {
    navigator.clipboard.writeText(document.getElementById('deposit-wallet-input').value);
    alert('Wallet copied!');
  });

  document.getElementById('confirm-deposit-btn').addEventListener('click', async () => {
    const txHash = document.getElementById('deposit-tx-input').value.trim();
    const msg = document.getElementById('deposit-status-msg');
    if (!txHash) { msg.textContent = 'Enter txHash'; msg.className = 'status-msg error'; return; }
    const res = await fetch('/api/deposit/confirm', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ telegramId, txHash })
    });
    const d = await res.json();
    msg.textContent = d.success ? d.message : d.error;
    msg.className = d.success ? 'status-msg success' : 'status-msg error';
  });

  document.getElementById('request-withdraw-btn').addEventListener('click', async () => {
    const walletAddress = document.getElementById('withdraw-wallet-input').value.trim();
    const amount = parseFloat(document.getElementById('withdraw-amount-input').value);
    const txHash = document.getElementById('fee-tx-input').value.trim();
    const msg = document.getElementById('withdraw-status-msg');
    if (!walletAddress || isNaN(amount)) { msg.textContent = 'Invalid input'; msg.className = 'status-msg error'; return; }
    const res = await fetch('/api/withdraw/request', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ telegramId, walletAddress, amount, txHash })
    });
    const d = await res.json();
    if (d.success) { balance = d.newBalance; updateUI(); }
    msg.textContent = d.success ? d.message : d.error;
    msg.className = d.success ? 'status-msg success' : 'status-msg error';
  });

  initApp();
});
