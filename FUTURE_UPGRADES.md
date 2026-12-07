# Spree — Scheduled Future Upgrades

This roadmap tracks high-leverage architectural upgrades deferred until after initial IRL testing & hackathon submission.

---

## 1. True Permanent Recovery — HD Master BIP39 Seed Phrase Derivation & Managed Postgres *(Priority Next)*

### Problem Solved
Right now, each user's Solana deposit wallet is a random `Keypair.generate()` encrypted with AES-256-GCM (`WALLET_ENCRYPTION_SECRET`) and stored in local SQLite (`apps/api/data/spree.db`). If both the SQLite file and `.env` encryption key were lost while funds sat unswept in a deposit address, those funds could not be recovered.

### Target Architecture
1. **Single Master BIP39 12/24-Word Seed Phrase (`SPREE_MASTER_MNEMONIC`):**
   - Install `bip39` + `ed25519-hd-key` in `apps/api`.
   - Assign every user an auto-incrementing integer `wallet_derivation_index` (`0, 1, 2, ...`).
   - Derive each user's unique Solana deposit keypair deterministically at path:
     `m/44'/501'/${wallet_derivation_index}'/0'`
   - Store **only** `wallet_derivation_index` and `deposit_wallet_address` in the database (zero per-user private keys stored in DB!).
   - Back up the **one** 12/24-word master mnemonic offline (or in AWS KMS / Turnkey). Even if the entire server and database are destroyed, that single seed phrase deterministically recovers 100% of every user deposit wallet ever generated.
   - Maintain backward compatibility for existing legacy users by checking `deposit_secret_encrypted !== null` first before falling back to HD derivation.
2. **Migrate Local SQLite → Managed PostgreSQL (Supabase / Neon):**
   - Port `apps/api/src/db.ts` and `ledger.ts` to Postgres (`pg` / Drizzle) with point-in-time automated backups and `SELECT ... FOR UPDATE` row-level locking for multi-instance horizontal scaling.

---

## 2. Deposit *Any* Liquid Solana Token (Jupiter Auto-Swap → USDC on Sweep)
- When a user deposits **SOL, USDT, BONK, JUP**, or any liquid SPL token (vetted by CoinGecko `/onchain/networks/solana/tokens/{addr}/pools` liquidity checks), `watcher.ts` automatically executes a **Jupiter Swap** into **Mainnet USDC** before depositing into Spree's hot wallet — so PAJ Cash always has USDC liquidity regardless of which token the user deposited.

---

## 3. Sub-Second Push Updates (Helius Webhooks + SSE + Chrome Desktop Notifications)
- Replace 12-second RPC polling in `watcher.ts` with **Helius Enhanced Transaction Webhooks** pointing at `POST /api/webhooks/helius`.
- Stream live deposit and PAJ settlement events to the Chrome extension via Server-Sent Events (SSE) and show native Chrome toast notifications (*"+₦68,000 received"* / *"₦48,500 delivered to Kanso Lagos"*).

---

## 4. Authenticated User Sessions (Magic-Link Email OTP / JWT)
- Issue signed JWTs upon email OTP confirmation during signup so production API endpoints enforce `Authorization: Bearer <token>` on every user request.
