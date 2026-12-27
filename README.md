# Telegram Mini App (Tap-to-Mine) with Node.js + Express & Dynamic Admin Panel

A complete Telegram Mini App featuring a tap-to-mine web3 game, BSC on-chain deposit & fee verification, and a comprehensive dynamic Admin Panel with manual withdrawal approvals (NO auto-pay / NO hot wallet private key needed).

## Project Structure
```text
/backend
  ├── server.js          # Express app, APIs, and ethers.js BSC verification
  ├── package.json       # Node dependencies
  ├── .env.example       # Environment variables template
  └── database.json      # Persistent JSON store for settings, users, and withdrawals
/frontend
  ├── index.html         # Mini App UI (Mine, Deposit, Withdraw tabs)
  ├── app.js             # Telegram WebApp SDK integration & game logic
  ├── styles.css         # Mobile-first dark Web3 theme
  └── admin.html         # Protected Admin Panel & withdrawal queue
```

## Quick Start Guide

### 1. Backend Setup
1. Navigate to `/backend`:
   ```bash
   cd backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create `.env` from `.env.example`:
   ```env
   PORT=3000
   BSC_RPC_URL=https://bsc-dataseed.binance.org/
   ADMIN_TELEGRAM_IDS=123456789
   ADMIN_SECRET=change_this_secret
   ```
4. Start the server:
   ```bash
   npm start

## Deploying on Vercel (Free HTTPS URL)
1. Install Vercel CLI (or connect GitHub repository to Vercel):
   ```bash
   npm i -g vercel
   ```
2. Run `vercel` in the project root folder:
   ```bash
   vercel
   ```
3. Set Environment Variables in Vercel Dashboard (Project Settings -> Environment Variables):
   - `BSC_RPC_URL` = `https://bsc-dataseed.binance.org/`
   - `ADMIN_SECRET` = `your_secure_secret`
   - `PORT` = `3000` (optional)

   ```

### 2. Accessing the Apps
- **Mini App (User Interface)**: Open `http://localhost:3000` in your browser or Telegram WebApp container.
- **Admin Panel**: Open `http://localhost:3000/admin.html` and log in with your `ADMIN_SECRET` (`change_this_secret`).

## Features
- **Tap-to-Mine Game**: Real-time energy recovery, balance tracking, and rewards.
- **BSC RPC Verification**: Verifies user deposit and fee transaction hashes on the Binance Smart Chain (`ethers.js`).
- **Dynamic Admin Panel**: Toggle features live, configure deposit amounts, minimum withdrawals, required BNB fees, custom messages, and manage the manual withdrawal approval queue (approve with notes or reject with automatic user balance refund).
