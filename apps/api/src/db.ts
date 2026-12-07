import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openDatabase(sqlitePath: string): DatabaseSync {
  if (sqlitePath !== ':memory:') {
    fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });
  }
  const db = new DatabaseSync(sqlitePath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      deposit_wallet_address TEXT NOT NULL UNIQUE,
      deposit_secret_encrypted TEXT NOT NULL,
      available_balance_usd REAL NOT NULL DEFAULT 0,
      reserved_balance_usd REAL NOT NULL DEFAULT 0,
      total_funded_usd REAL NOT NULL DEFAULT 0,
      total_fees_paid_usd REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS funding_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      deposit_wallet_address TEXT NOT NULL,
      asset TEXT NOT NULL,
      crypto_amount REAL NOT NULL,
      net_funding_usd REAL NOT NULL,
      platform_fee_usd REAL NOT NULL,
      total_usd REAL NOT NULL,
      asset_price_usd REAL NOT NULL,
      deposit_signature TEXT NOT NULL UNIQUE,
      explorer_url TEXT NOT NULL,
      funding_vault_address TEXT NOT NULL,
      treasury_wallet_address TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS bank_transfers (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      merchant_name TEXT NOT NULL,
      merchant_url TEXT NOT NULL,
      channel TEXT NOT NULL,
      bank_code TEXT NOT NULL,
      bank_name TEXT NOT NULL,
      account_number TEXT NOT NULL,
      account_name TEXT NOT NULL,
      ngn_amount REAL NOT NULL,
      usd_amount REAL NOT NULL,
      ngn_per_usd_rate REAL NOT NULL,
      sol_price_at_checkout REAL NOT NULL,
      sol_equivalent_at_checkout REAL NOT NULL,
      status TEXT NOT NULL,
      nomba_tx_ref TEXT NOT NULL UNIQUE,
      nomba_order_id TEXT,
      nomba_provider TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      narration TEXT NOT NULL,
      failure_reason TEXT,
      idempotency_key TEXT UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS ledger_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      entry_type TEXT NOT NULL,
      amount_usd REAL NOT NULL,
      balance_bucket TEXT NOT NULL,
      ref_id TEXT NOT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS paj_operator_sessions (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      env TEXT NOT NULL,
      session_token TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
  `);

  return db;
}
