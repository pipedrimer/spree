import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { Pool, PoolClient } from 'pg';

export interface SpreeDbTx {
  readonly dialect: 'postgres' | 'sqlite';
  get<T>(sql: string, params?: unknown[]): Promise<T | undefined>;
  all<T>(sql: string, params?: unknown[]): Promise<T[]>;
  run(sql: string, params?: unknown[]): Promise<void>;
}

export interface SpreeDb extends SpreeDbTx {
  transaction<T>(fn: (tx: SpreeDbTx) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

function toPgSql(sql: string): string {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

function createSqliteTx(db: DatabaseSync): SpreeDbTx {
  return {
    dialect: 'sqlite',
    async get<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      return db.prepare(sql).get(...(params as SQLInputValue[])) as unknown as T | undefined;
    },
    async all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      return db.prepare(sql).all(...(params as SQLInputValue[])) as unknown as T[];
    },
    async run(sql: string, params: unknown[] = []): Promise<void> {
      db.prepare(sql).run(...(params as SQLInputValue[]));
    },
  };
}

function createPgTx(client: Pool | PoolClient): SpreeDbTx {
  return {
    dialect: 'postgres',
    async get<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      const res = await client.query(toPgSql(sql), params);
      return (res.rows[0] as T | undefined) ?? undefined;
    },
    async all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      const res = await client.query(toPgSql(sql), params);
      return res.rows as T[];
    },
    async run(sql: string, params: unknown[] = []): Promise<void> {
      await client.query(toPgSql(sql), params);
    },
  };
}

async function initPostgresSchema(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      deposit_wallet_address TEXT NOT NULL UNIQUE,
      deposit_secret_encrypted TEXT NOT NULL,
      available_balance_usd NUMERIC(14, 2) NOT NULL DEFAULT 0,
      reserved_balance_usd NUMERIC(14, 2) NOT NULL DEFAULT 0,
      total_funded_usd NUMERIC(14, 2) NOT NULL DEFAULT 0,
      total_fees_paid_usd NUMERIC(14, 2) NOT NULL DEFAULT 0,
      auth_user_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_user_id TEXT;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_auth_user_id
      ON users (auth_user_id)
      WHERE auth_user_id IS NOT NULL;

    CREATE TABLE IF NOT EXISTS funding_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      deposit_wallet_address TEXT NOT NULL,
      asset TEXT NOT NULL,
      crypto_amount NUMERIC(18, 8) NOT NULL,
      net_funding_usd NUMERIC(14, 2) NOT NULL,
      platform_fee_usd NUMERIC(14, 2) NOT NULL,
      total_usd NUMERIC(14, 2) NOT NULL,
      asset_price_usd NUMERIC(18, 6) NOT NULL,
      deposit_signature TEXT NOT NULL UNIQUE,
      explorer_url TEXT NOT NULL,
      funding_vault_address TEXT NOT NULL,
      treasury_wallet_address TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS bank_transfers (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      merchant_name TEXT NOT NULL,
      merchant_url TEXT NOT NULL,
      channel TEXT NOT NULL,
      bank_code TEXT NOT NULL,
      bank_name TEXT NOT NULL,
      account_number TEXT NOT NULL,
      account_name TEXT NOT NULL,
      ngn_amount NUMERIC(14, 2) NOT NULL,
      usd_amount NUMERIC(14, 2) NOT NULL,
      ngn_per_usd_rate NUMERIC(14, 4) NOT NULL,
      sol_price_at_checkout NUMERIC(18, 6) NOT NULL,
      sol_equivalent_at_checkout NUMERIC(18, 8) NOT NULL,
      status TEXT NOT NULL,
      nomba_tx_ref TEXT NOT NULL UNIQUE,
      nomba_order_id TEXT,
      nomba_provider TEXT NOT NULL,
      sender_name TEXT NOT NULL,
      narration TEXT NOT NULL,
      failure_reason TEXT,
      idempotency_key TEXT UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS ledger_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      entry_type TEXT NOT NULL,
      amount_usd NUMERIC(14, 2) NOT NULL,
      balance_bucket TEXT NOT NULL,
      ref_id TEXT NOT NULL,
      note TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS paj_operator_sessions (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      env TEXT NOT NULL,
      session_token TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_funding_user_created
      ON funding_transactions (user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_transfers_user_created
      ON bank_transfers (user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_transfers_pending_order
      ON bank_transfers (status, created_at DESC)
      WHERE status = 'TRANSFER_PENDING';
    CREATE INDEX IF NOT EXISTS idx_transfers_nomba_order_id
      ON bank_transfers (nomba_order_id);
    CREATE INDEX IF NOT EXISTS idx_ledger_user_created
      ON ledger_entries (user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_paj_sessions_env_active
      ON paj_operator_sessions (env, is_active, created_at DESC);
  `);
}

function initSqliteSchema(db: DatabaseSync): void {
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
      auth_user_id TEXT,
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
}

/**
 * One-time safe migration: if connecting to a fresh Postgres database while a local
 * SQLite database already exists (containing live Mainnet users + verified PAJ session),
 * copy all existing rows idempotently (`ON CONFLICT DO NOTHING`) so zero data is lost.
 */
async function migrateSqliteToPostgresIfNeeded(pool: Pool, sqlitePath: string): Promise<void> {
  if (!sqlitePath || sqlitePath === ':memory:' || !fs.existsSync(sqlitePath)) return;

  const [uCount, pCount] = await Promise.all([
    pool.query<{ c: string }>('SELECT COUNT(*)::text AS c FROM users'),
    pool.query<{ c: string }>('SELECT COUNT(*)::text AS c FROM paj_operator_sessions'),
  ]);
  if (Number(uCount.rows[0]?.c ?? 0) > 0 && Number(pCount.rows[0]?.c ?? 0) > 0) return;

  const sqlite = new DatabaseSync(sqlitePath);
  try {
    const users = sqlite.prepare('SELECT * FROM users').all() as Array<Record<string, unknown>>;
    for (const u of users) {
      await pool.query(
        `INSERT INTO users (
          id, full_name, email, deposit_wallet_address, deposit_secret_encrypted,
          available_balance_usd, reserved_balance_usd, total_funded_usd, total_fees_paid_usd, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (id) DO NOTHING`,
        [
          u.id,
          u.full_name,
          u.email,
          u.deposit_wallet_address,
          u.deposit_secret_encrypted,
          u.available_balance_usd,
          u.reserved_balance_usd,
          u.total_funded_usd,
          u.total_fees_paid_usd,
          u.created_at,
        ]
      );
    }

    const fundings = sqlite.prepare('SELECT * FROM funding_transactions').all() as Array<Record<string, unknown>>;
    for (const f of fundings) {
      await pool.query(
        `INSERT INTO funding_transactions (
          id, user_id, deposit_wallet_address, asset, crypto_amount, net_funding_usd,
          platform_fee_usd, total_usd, asset_price_usd, deposit_signature, explorer_url,
          funding_vault_address, treasury_wallet_address, status, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) ON CONFLICT (id) DO NOTHING`,
        [
          f.id,
          f.user_id,
          f.deposit_wallet_address,
          f.asset,
          f.crypto_amount,
          f.net_funding_usd,
          f.platform_fee_usd,
          f.total_usd,
          f.asset_price_usd,
          f.deposit_signature,
          f.explorer_url,
          f.funding_vault_address,
          f.treasury_wallet_address,
          f.status,
          f.created_at,
        ]
      );
    }

    const transfers = sqlite.prepare('SELECT * FROM bank_transfers').all() as Array<Record<string, unknown>>;
    for (const t of transfers) {
      await pool.query(
        `INSERT INTO bank_transfers (
          id, user_id, merchant_name, merchant_url, channel, bank_code, bank_name,
          account_number, account_name, ngn_amount, usd_amount, ngn_per_usd_rate,
          sol_price_at_checkout, sol_equivalent_at_checkout, status, nomba_tx_ref,
          nomba_order_id, nomba_provider, sender_name, narration, failure_reason,
          idempotency_key, created_at, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
        ON CONFLICT (id) DO NOTHING`,
        [
          t.id,
          t.user_id,
          t.merchant_name,
          t.merchant_url,
          t.channel,
          t.bank_code,
          t.bank_name,
          t.account_number,
          t.account_name,
          t.ngn_amount,
          t.usd_amount,
          t.ngn_per_usd_rate,
          t.sol_price_at_checkout,
          t.sol_equivalent_at_checkout,
          t.status,
          t.nomba_tx_ref,
          t.nomba_order_id,
          t.nomba_provider,
          t.sender_name,
          t.narration,
          t.failure_reason,
          t.idempotency_key,
          t.created_at,
          t.updated_at,
        ]
      );
    }

    const entries = sqlite.prepare('SELECT * FROM ledger_entries').all() as Array<Record<string, unknown>>;
    for (const l of entries) {
      await pool.query(
        `INSERT INTO ledger_entries (
          id, user_id, entry_type, amount_usd, balance_bucket, ref_id, note, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING`,
        [l.id, l.user_id, l.entry_type, l.amount_usd, l.balance_bucket, l.ref_id, l.note, l.created_at]
      );
    }

    const sessions = sqlite.prepare('SELECT * FROM paj_operator_sessions').all() as Array<Record<string, unknown>>;
    for (const s of sessions) {
      await pool.query(
        `INSERT INTO paj_operator_sessions (
          id, email, env, session_token, expires_at, is_active, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
        [s.id, s.email, s.env, s.session_token, s.expires_at, Boolean(s.is_active), s.created_at]
      );
    }

    if (users.length > 0 || sessions.length > 0) {
      console.log(
        `[spree-db] migrated local SQLite data to Neon Postgres (${users.length} users, ${sessions.length} PAJ sessions, ${fundings.length} deposits, ${transfers.length} transfers)`
      );
    }
  } finally {
    sqlite.close();
  }
}

export async function openDatabase(options: {
  databaseUrl?: string;
  sqlitePath: string;
}): Promise<SpreeDb> {
  const databaseUrl = options.databaseUrl?.trim() ?? '';

  if (databaseUrl) {
    const needsSsl =
      /sslmode=(?:require|verify-ca|verify-full)/i.test(databaseUrl) ||
      /neon\.tech/i.test(databaseUrl);
    const pool = new Pool({
      connectionString: databaseUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    });

    await initPostgresSchema(pool);
    await migrateSqliteToPostgresIfNeeded(pool, options.sqlitePath);

    const baseTx = createPgTx(pool);
    return {
      ...baseTx,
      async transaction<T>(fn: (tx: SpreeDbTx) => Promise<T>): Promise<T> {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const result = await fn(createPgTx(client));
          await client.query('COMMIT');
          return result;
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
      },
      async close(): Promise<void> {
        await pool.end();
      },
    };
  }

  if (options.sqlitePath !== ':memory:') {
    fs.mkdirSync(path.dirname(options.sqlitePath), { recursive: true });
  }
  const sqlite = new DatabaseSync(options.sqlitePath);
  initSqliteSchema(sqlite);
  const baseTx = createSqliteTx(sqlite);
  // Async callbacks inside SQLite transactions yield between awaits; serialize BEGIN IMMEDIATE.
  let txLock: Promise<void> = Promise.resolve();

  return {
    ...baseTx,
    async transaction<T>(fn: (tx: SpreeDbTx) => Promise<T>): Promise<T> {
      const prev = txLock;
      let release!: () => void;
      txLock = new Promise<void>((resolve) => {
        release = resolve;
      });
      await prev;
      try {
        sqlite.exec('BEGIN IMMEDIATE');
        try {
          const result = await fn(baseTx);
          sqlite.exec('COMMIT');
          return result;
        } catch (err) {
          sqlite.exec('ROLLBACK');
          throw err;
        }
      } finally {
        release();
      }
    },
    async close(): Promise<void> {
      sqlite.close();
    },
  };
}
