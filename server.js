require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

const PORT = process.env.PORT || 3000;
const BSC_RPC_URL = process.env.BSC_RPC_URL || 'https://bsc-dataseed.binance.org/';
const ADMIN_SECRET = process.env.ADMIN_SECRET || 'change_this_secret';

const provider = new ethers.JsonRpcProvider(BSC_RPC_URL);
const DB_FILE = path.join(__dirname, 'database.json');

function readDb() {
  if (!fs.existsSync(DB_FILE)) {
    const initial = {
      app_settings: {
        depositEnabled: false,
        depositStartAt: null,
        depositAmount: 5,
        depositWalletAddress: "0x0000000000000000000000000000000000000000",
        withdrawEnabled: false,
        withdrawStartAt: null,
        minWithdrawUsdt: 1,
        requiredBnbFee: "0.0001",
        withdrawMode: "direct_manual",
        withdrawErrorEnabled: false,
        customMessages: {
          depositHiddenMsg: "Deposit section is currently unavailable.",
          withdrawLockedMsg: "Withdrawals will open soon.",
          depositRequiredMsg: "Please complete the deposit first to unlock withdrawals.",
          manualApprovalMsg: "Your withdrawal request has been submitted and is pending manual approval.",
          withdrawErrorMsg: "Withdrawal failed due to a temporary network/system error. Please try again later."
        }
      },
      users: {},
      usedTxHashes: [],
      withdrawals: []
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2));
  }
  const data = fs.readFileSync(DB_FILE, 'utf8');
  return JSON.parse(data);
}

function writeDb(data) {
  const tempFile = DB_FILE + '.tmp';
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2));
  fs.renameSync(tempFile, DB_FILE);
}

function requireAdmin(req, res, next) {
  const secret = req.headers['x-admin-secret'];
  if (!secret || secret !== ADMIN_SECRET) {
    return res.status(401).json({ error: 'Unauthorized: Invalid or missing admin secret' });
  }
  next();
}

app.get('/api/config', (req, res) => {
  const db = readDb();
  res.json({ app_settings: db.app_settings, serverTime: Date.now() });
});

app.post('/api/user/sync', (req, res) => {
  const { telegramId, username } = req.body;
  if (!telegramId) return res.status(400).json({ error: 'telegramId is required' });

  const db = readDb();
  const idStr = String(telegramId);
  const now = Date.now();

  if (!db.users[idStr]) {
    db.users[idStr] = {
      telegramId: idStr,
      username: username || 'Anonymous',
      balance: 0,
      energy: 1000,
      maxEnergy: 1000,
      lastEnergyRefill: now,
      totalMined: 0,
      hasDeposited: false,
      depositTxHash: null,
      walletAddress: ''
    };
  } else {
    if (username) db.users[idStr].username = username;
    const user = db.users[idStr];
    const elapsedSeconds = Math.floor((now - (user.lastEnergyRefill || now)) / 1000);
    if (elapsedSeconds > 0) {
      user.energy = Math.min(user.maxEnergy, (user.energy || 1000) + elapsedSeconds * 2);
      user.lastEnergyRefill = now;
    }
  }

  writeDb(db);
  res.json({ success: true, user: db.users[idStr] });
});

app.post('/api/mine', (req, res) => {
  const { telegramId, taps } = req.body;
  if (!telegramId || !taps || taps <= 0) return res.status(400).json({ error: 'Invalid mining request' });

  const db = readDb();
  const idStr = String(telegramId);
  const user = db.users[idStr];
  if (!user) return res.status(404).json({ error: 'User not found' });

  const now = Date.now();
  const elapsedSeconds = Math.floor((now - (user.lastEnergyRefill || now)) / 1000);
  if (elapsedSeconds > 0) {
    user.energy = Math.min(user.maxEnergy, (user.energy || 1000) + elapsedSeconds * 2);
  }

app.post('/api/mine', (req, res) => {
  const { telegramId, taps } = req.body;
  if (!telegramId || !taps || taps <= 0) return res.status(400).json({ error: 'Invalid mining request' });

  const db = readDb();
  const idStr = String(telegramId);
  const user = db.users[idStr];
  if (!user) return res.status(404).json({ error: 'User not found' });

  const now = Date.now();
  const elapsedSeconds = Math.floor((now - (user.lastEnergyRefill || now)) / 1000);
  if (elapsedSeconds > 0) {
    user.energy = Math.min(user.maxEnergy, (user.energy || 1000) + elapsedSeconds * 2);
  }
  user.lastEnergyRefill = now;

  const cost = Number(taps);
  if (user.energy < cost) return res.status(400).json({ error: 'Not enough energy', energy: user.energy });

  user.energy -= cost;
  const reward = cost * 0.1;
  user.balance = Number((user.balance + reward).toFixed(4));
  user.totalMined = Number((user.totalMined + reward).toFixed(4));

  writeDb(db);
  res.json({ success: true, balance: user.balance, energy: user.energy, totalMined: user.totalMined });
});


app.post('/api/deposit/confirm', async (req, res) => {
  const { telegramId, txHash } = req.body;
  if (!telegramId || !txHash) return res.status(400).json({ error: 'telegramId and txHash are required' });

  const db = readDb();
  const idStr = String(telegramId);
  const user = db.users[idStr];
  if (!user) return res.status(404).json({ error: 'User not found' });

  if (db.usedTxHashes.includes(txHash)) {
    return res.status(400).json({ error: 'Transaction hash has already been used.' });
  }

  try {
    const tx = await provider.getTransaction(txHash);
    if (!tx) return res.status(400).json({ error: 'Transaction not found on BSC network.' });
    const receipt = await provider.getTransactionReceipt(txHash);
    if (!receipt || receipt.status !== 1) return res.status(400).json({ error: 'Transaction failed or pending.' });

    const expectedRecipient = db.app_settings.depositWalletAddress.toLowerCase();
    if (!tx.to || tx.to.toLowerCase() !== expectedRecipient) {
      return res.status(400).json({ error: 'Transaction recipient does not match deposit wallet address.' });
    }

    db.usedTxHashes.push(txHash);
    user.hasDeposited = true;
    user.depositTxHash = txHash;
    user.walletAddress = tx.from;

    writeDb(db);
    res.json({ success: true, message: 'Deposit verified successfully!', user });
  } catch (err) {
    console.error('Deposit verification error:', err);
    res.status(500).json({ error: 'Failed to verify transaction on BSC RPC: ' + err.message });
  }
});

  user.lastEnergyRefill = now;


app.post('/api/withdraw/request', async (req, res) => {
  const { telegramId, walletAddress, amount, txHash } = req.body;
  if (!telegramId || !walletAddress || amount === undefined) {
    return res.status(400).json({ error: 'Missing required withdrawal fields' });
  }

  const db = readDb();
  const settings = db.app_settings;
  const idStr = String(telegramId);
  const user = db.users[idStr];
  if (!user) return res.status(404).json({ error: 'User not found' });

  const now = Date.now();
  const withdrawStartTimestamp = settings.withdrawStartAt ? new Date(settings.withdrawStartAt).getTime() : null;
  const isWithdrawOpen = settings.withdrawEnabled || (withdrawStartTimestamp && now >= withdrawStartTimestamp);
  if (!isWithdrawOpen) {
    return res.status(400).json({ error: settings.customMessages.withdrawLockedMsg });
  }

  const withdrawAmount = Number(amount);
  if (withdrawAmount < settings.minWithdrawUsdt) {
    return res.status(400).json({ error: `Minimum withdrawal amount is ${settings.minWithdrawUsdt} USDT` });
  }
  if (user.balance < withdrawAmount) {
    return res.status(400).json({ error: 'Insufficient balance' });
  }

  if (settings.withdrawMode === 'deposit_required_manual' && !user.hasDeposited) {
    return res.status(400).json({ error: settings.customMessages.depositRequiredMsg });
  }

  if (settings.withdrawErrorEnabled) {
    return res.status(400).json({ error: settings.customMessages.withdrawErrorMsg });
  }

  const feeRequired = parseFloat(settings.requiredBnbFee || '0');
  if (feeRequired > 0) {
    if (!txHash) return res.status(400).json({ error: `Network fee of ${feeRequired} BNB is required.` });
    if (db.usedTxHashes.includes(txHash)) return res.status(400).json({ error: 'Fee transaction hash already used.' });

    try {
      const tx = await provider.getTransaction(txHash);
      if (!tx) return res.status(400).json({ error: 'Fee transaction not found on BSC.' });
      const receipt = await provider.getTransactionReceipt(txHash);
      if (!receipt || receipt.status !== 1) return res.status(400).json({ error: 'Fee transaction failed or pending.' });

      const expectedRecipient = settings.depositWalletAddress.toLowerCase();
      if (!tx.to || tx.to.toLowerCase() !== expectedRecipient) {
        return res.status(400).json({ error: 'Fee transaction recipient mismatch.' });
      }

      const requiredWei = ethers.parseEther(settings.requiredBnbFee);
      if (tx.value < requiredWei) {
        return res.status(400).json({ error: `Fee transaction value too low. Required: ${settings.requiredBnbFee} BNB.` });
      }

      db.usedTxHashes.push(txHash);
    } catch (err) {
      console.error('Fee verification error:', err);
      return res.status(400).json({ error: 'Failed to verify BNB fee transaction: ' + err.message });
    }
  }

  user.balance = Number((user.balance - withdrawAmount).toFixed(4));
  user.walletAddress = walletAddress;

  const withdrawalEntry = {
    id: 'wd_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    telegramId: idStr,
    username: user.username,
    walletAddress,
    amount: withdrawAmount,
    feeTxHash: feeRequired > 0 ? txHash : null,
    status: 'pending',
    createdAt: new Date().toISOString(),
    adminNote: '',
    payoutTxHash: ''
  };

  db.withdrawals.unshift(withdrawalEntry);
  writeDb(db);

  res.json({
    success: true,
    message: settings.customMessages.manualApprovalMsg,
    withdrawal: withdrawalEntry,
    newBalance: user.balance
  });
});

  const cost = Number(taps);
  if (user.energy < cost) return res.status(400).json({ error: 'Not enough energy', energy: user.energy });

  user.energy -= cost;
  const reward = cost * 0.1;
  user.balance = Number((user.balance + reward).toFixed(4));
  user.totalMined = Number((user.totalMined + reward).toFixed(4));

  writeDb(db);

app.get('/api/admin/config', requireAdmin, (req, res) => {
  const db = readDb();
  res.json({ success: true, app_settings: db.app_settings });
});

app.put('/api/admin/config', requireAdmin, (req, res) => {
  const db = readDb();
  const newSettings = req.body;
  if (newSettings) {
    db.app_settings = {
      ...db.app_settings,
      ...newSettings,
      customMessages: {
        ...db.app_settings.customMessages,
        ...(newSettings.customMessages || {})
      }
    };
    writeDb(db);
    return res.json({ success: true, app_settings: db.app_settings });
  }
  res.status(400).json({ error: 'Invalid settings payload' });
});

app.get('/api/admin/withdrawals', requireAdmin, (req, res) => {
  const { status } = req.query;
  const db = readDb();
  let list = db.withdrawals;
  if (status && status !== 'all') {
    list = list.filter(w => w.status === status);
  }
  res.json({ success: true, withdrawals: list });
});

app.post('/api/admin/withdrawals/:id/approve', requireAdmin, (req, res) => {
  const { id } = req.params;
  const { adminNote, payoutTxHash } = req.body;
  const db = readDb();
  const withdrawal = db.withdrawals.find(w => w.id === id);
  if (!withdrawal) return res.status(404).json({ error: 'Withdrawal not found' });

  withdrawal.status = 'approved';
  if (adminNote !== undefined) withdrawal.adminNote = adminNote;
  if (payoutTxHash !== undefined) withdrawal.payoutTxHash = payoutTxHash;

  writeDb(db);
  res.json({ success: true, withdrawal });
});

app.post('/api/admin/withdrawals/:id/reject', requireAdmin, (req, res) => {
  const { id } = req.params;
  const { adminNote } = req.body;
  const db = readDb();
  const withdrawal = db.withdrawals.find(w => w.id === id);
  if (!withdrawal) return res.status(404).json({ error: 'Withdrawal not found' });
  if (withdrawal.status === 'rejected') return res.status(400).json({ error: 'Already rejected' });

  if (withdrawal.status === 'pending' || withdrawal.status === 'approved') {
    const user = db.users[withdrawal.telegramId];
    if (user) {
      user.balance = Number((user.balance + Number(withdrawal.amount)).toFixed(4));
    }
  }

  withdrawal.status = 'rejected';
  if (adminNote !== undefined) withdrawal.adminNote = adminNote;

  writeDb(db);
  res.json({ success: true, withdrawal });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Telegram Mining App backend running on port ${PORT}`);
});

  res.json({ success: true, balance: user.balance, energy: user.energy, totalMined: user.totalMined });
});


module.exports = app;

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Telegram Mining App backend running on port ${PORT}`);
  });
}
