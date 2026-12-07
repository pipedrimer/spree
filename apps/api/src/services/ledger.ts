import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  BankTransferRecord,
  calculateFundingFee,
  FundingRecord,
  FundingStatus,
  MIN_TRANSFER_NGN,
  PaymentChannel,
  PayoutProviderName,
  roundCrypto,
  roundUsd,
  SupportedAsset,
  TransferStatus,
  UserAccountSummary,
} from '@spree/shared';
import { AppConfig } from '../config.js';
import { NombaTransferAdapter } from './nomba.js';
import { generateUserSolanaDepositWallet } from './solana.js';

interface UserRow {
  id: string;
  full_name: string;
  email: string;
  deposit_wallet_address: string;
  deposit_secret_encrypted: string;
  available_balance_usd: number;
  reserved_balance_usd: number;
  total_funded_usd: number;
  total_fees_paid_usd: number;
  created_at: string;
}

interface FundingRow {
  id: string;
  user_id: string;
  deposit_wallet_address: string;
  asset: SupportedAsset;
  crypto_amount: number;
  net_funding_usd: number;
  platform_fee_usd: number;
  total_usd: number;
  asset_price_usd: number;
  deposit_signature: string;
  explorer_url: string;
  funding_vault_address: string;
  treasury_wallet_address: string;
  status: FundingStatus;
  created_at: string;
}

interface TransferRow {
  id: string;
  user_id: string;
  merchant_name: string;
  merchant_url: string;
  channel: PaymentChannel;
  bank_code: string;
  bank_name: string;
  account_number: string;
  account_name: string;
  ngn_amount: number;
  usd_amount: number;
  ngn_per_usd_rate: number;
  sol_price_at_checkout: number;
  sol_equivalent_at_checkout: number;
  status: TransferStatus;
  nomba_tx_ref: string;
  nomba_order_id: string | null;
  nomba_provider: PayoutProviderName;
  sender_name: string;
  narration: string;
  failure_reason: string | null;
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
}

export interface LedgerEntryRecord {
  id: string;
  userId: string;
  entryType: string;
  amountUsd: number;
  balanceBucket: string;
  refId: string;
  note: string;
  createdAt: string;
}

export class LedgerService {
  constructor(
    private readonly db: DatabaseSync,
    private readonly config: AppConfig,
    private readonly nomba: NombaTransferAdapter
  ) {}

  private runInTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  private addLedgerEntry(params: {
    userId: string;
    entryType: string;
    amountUsd: number;
    balanceBucket: 'AVAILABLE' | 'RESERVED' | 'PLATFORM_TREASURY' | 'NOMBA_SETTLEMENT';
    refId: string;
    note: string;
  }): void {
    this.db
      .prepare(
        `INSERT INTO ledger_entries (id, user_id, entry_type, amount_usd, balance_bucket, ref_id, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        `le_${crypto.randomBytes(6).toString('hex')}`,
        params.userId,
        params.entryType,
        roundUsd(params.amountUsd),
        params.balanceBucket,
        params.refId,
        params.note,
        new Date().toISOString()
      );
  }

  /**
   * Frictionless Signup: Full Name + Email ONLY (no heavy KYC, no Phantom wallet connect).
   * Automatically generates a dedicated Solana deposit wallet for the user.
   */
  signupOrGetUser(input: { fullName: string; email: string }): {
    account: UserAccountSummary;
    isNewUser: boolean;
  } {
    const normalizedEmail = input.email.trim().toLowerCase();
    const cleanName = input.fullName.trim();

    const existing = this.db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(normalizedEmail) as unknown as UserRow | undefined;

    if (existing) {
      if (cleanName && cleanName !== existing.full_name) {
        this.db
          .prepare('UPDATE users SET full_name = ? WHERE id = ?')
          .run(cleanName, existing.id);
      }
      return {
        account: this.getAccountSummary(existing.id)!,
        isNewUser: false,
      };
    }

    const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;
    const generatedWallet = generateUserSolanaDepositWallet(this.config.walletEncryptionSecret);
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO users (
          id, full_name, email, deposit_wallet_address, deposit_secret_encrypted, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        userId,
        cleanName,
        normalizedEmail,
        generatedWallet.publicKey,
        generatedWallet.encryptedSecretKey,
        now
      );

    return {
      account: this.getAccountSummary(userId)!,
      isNewUser: true,
    };
  }

  getUserRow(userId: string): UserRow | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(userId) as unknown as UserRow | undefined;
    return row ?? null;
  }

  listAllUserRows(): UserRow[] {
    return this.db
      .prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 200')
      .all() as unknown as UserRow[];
  }

  listPendingTransfers(): BankTransferRecord[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM bank_transfers
         WHERE status = 'TRANSFER_PENDING' AND nomba_order_id IS NOT NULL
         ORDER BY created_at DESC LIMIT 50`
      )
      .all() as unknown as TransferRow[];
    return rows.map((r) => this.mapTransferRow(r));
  }

  getAccountSummary(userId: string): UserAccountSummary | null {
    const row = this.getUserRow(userId);
    if (!row) return null;

    return {
      userId: row.id,
      fullName: row.full_name,
      email: row.email,
      depositWalletAddress: row.deposit_wallet_address,
      solanaNetwork: this.config.solanaNetwork,
      availableBalanceUsd: roundUsd(row.available_balance_usd),
      reservedBalanceUsd: roundUsd(row.reserved_balance_usd),
      totalFundedUsd: roundUsd(row.total_funded_usd),
      totalPlatformFeesPaidUsd: roundUsd(row.total_fees_paid_usd),
      nombaProvider: this.nomba.providerName,
      createdAt: row.created_at,
    };
  }

  /**
   * Credits a user's spending balance when crypto arrives in their generated Solana wallet.
   * Splits netFundingUsd -> user spending balance and platformFeeUsd -> Spree treasury wallet.
   * Idempotent on depositSignature.
   */
  recordConfirmedDeposit(input: {
    userId: string;
    asset: SupportedAsset;
    netFundingUsd: number;
    assetPriceUsd: number;
    depositSignature: string;
    explorerUrl: string;
  }): { funding: FundingRecord; account: UserAccountSummary; duplicate: boolean } {
    const user = this.getUserRow(input.userId);
    if (!user) throw new Error('User account not found. Sign up with your name and email first.');

    const existing = this.db
      .prepare('SELECT * FROM funding_transactions WHERE deposit_signature = ?')
      .get(input.depositSignature) as unknown as FundingRow | undefined;

    if (existing) {
      return {
        funding: this.mapFundingRow(existing),
        account: this.getAccountSummary(input.userId)!,
        duplicate: true,
      };
    }

    const fees = calculateFundingFee(
      input.netFundingUsd,
      this.config.platformFeeBps,
      this.config.platformMinFeeUsd
    );
    const cryptoAmount = roundCrypto(fees.totalChargeUsd / input.assetPriceUsd, 6);
    const id = `fund_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();

    this.runInTransaction(() => {
      this.db
        .prepare(
          `INSERT INTO funding_transactions (
            id, user_id, deposit_wallet_address, asset, crypto_amount, net_funding_usd,
            platform_fee_usd, total_usd, asset_price_usd, deposit_signature, explorer_url,
            funding_vault_address, treasury_wallet_address, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'FUNDED', ?)`
        )
        .run(
          id,
          user.id,
          user.deposit_wallet_address,
          input.asset,
          cryptoAmount,
          fees.netFundingUsd,
          fees.platformFeeUsd,
          fees.totalChargeUsd,
          input.assetPriceUsd,
          input.depositSignature,
          input.explorerUrl,
          this.config.fundingVaultAddress,
          this.config.treasuryWalletAddress,
          now
        );

      this.db
        .prepare(
          `UPDATE users
           SET available_balance_usd = ROUND(available_balance_usd + ?, 2),
               total_funded_usd = ROUND(total_funded_usd + ?, 2),
               total_fees_paid_usd = ROUND(total_fees_paid_usd + ?, 2)
           WHERE id = ?`
        )
        .run(fees.netFundingUsd, fees.netFundingUsd, fees.platformFeeUsd, user.id);

      this.addLedgerEntry({
        userId: user.id,
        entryType: 'CRYPTO_DEPOSIT_CREDITED',
        amountUsd: fees.netFundingUsd,
        balanceBucket: 'AVAILABLE',
        refId: id,
        note: `Credited $${fees.netFundingUsd.toFixed(2)} from ${cryptoAmount} ${input.asset} sent to generated Solana wallet`,
      });

      this.addLedgerEntry({
        userId: user.id,
        entryType: 'PLATFORM_FEE_REVENUE',
        amountUsd: fees.platformFeeUsd,
        balanceBucket: 'PLATFORM_TREASURY',
        refId: id,
        note: `Platform funding fee (${(fees.feeBps / 100).toFixed(2)}%) routed to Spree treasury wallet`,
      });
    });

    const row = this.db
      .prepare('SELECT * FROM funding_transactions WHERE id = ?')
      .get(id) as unknown as FundingRow;

    return {
      funding: this.mapFundingRow(row),
      account: this.getAccountSummary(user.id)!,
      duplicate: false,
    };
  }

  /**
   * Pays ANY Nigerian shop, restaurant, supermarket, Paystack, Flutterwave, Korapay,
   * or Monnify bank account via Nomba NIP Bank Transfer.
   */
  async executeBankTransfer(input: {
    userId: string;
    merchantName: string;
    merchantUrl: string;
    channel: PaymentChannel;
    bankNameOrCode: string;
    accountNumber: string;
    ngnAmount: number;
    usdAmount: number;
    ngnPerUsdRate: number;
    solPriceAtCheckout: number;
    narration?: string;
    idempotencyKey?: string;
    simulatePending?: boolean;
  }): Promise<{ transfer: BankTransferRecord; account: UserAccountSummary; message: string }> {
    if (input.idempotencyKey) {
      const existing = this.db
        .prepare('SELECT * FROM bank_transfers WHERE idempotency_key = ?')
        .get(input.idempotencyKey) as unknown as TransferRow | undefined;
      if (existing) {
        return {
          transfer: this.mapTransferRow(existing),
          account: this.getAccountSummary(existing.user_id)!,
          message: 'Idempotent transfer returned.',
        };
      }
    }

    const account = this.getAccountSummary(input.userId);
    if (!account) {
      throw new Error('User account not found. Sign up with your name and email first.');
    }

    const cleanUsd = roundUsd(input.usdAmount);
    const cleanNgn = roundUsd(input.ngnAmount);
    if (cleanNgn < MIN_TRANSFER_NGN) {
      throw new Error(`Minimum transaction amount is ₦${MIN_TRANSFER_NGN.toLocaleString()}.`);
    }
    if (cleanUsd <= 0) {
      throw new Error('Transfer amount must be greater than zero.');
    }
    if (account.availableBalanceUsd < cleanUsd) {
      const availableNgn = Math.floor(account.availableBalanceUsd * input.ngnPerUsdRate);
      throw new Error(
        `Amount exceeds your Spree balance (₦${availableNgn.toLocaleString()} available, ₦${cleanNgn.toLocaleString()} requested).`
      );
    }

    // Step 1: Verify Nigerian NUBAN account name via Nomba BEFORE debiting/reserving
    const lookup = await this.nomba.lookupBankAccount({
      accountNumber: input.accountNumber,
      bankCode: input.bankNameOrCode,
      merchantHint: input.merchantName,
    });

    const id = `txf_${crypto.randomBytes(6).toString('hex')}`;
    const nombaTxRef = `SPREE_${Date.now()}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const now = new Date().toISOString();
    const solEquivalent = roundCrypto(cleanUsd / input.solPriceAtCheckout, 6);
    const narration =
      input.narration?.trim() || `Spree payment to ${input.merchantName}`;

    // Step 2: Atomic USD balance reservation
    this.runInTransaction(() => {
      const fresh = this.db
        .prepare('SELECT available_balance_usd FROM users WHERE id = ?')
        .get(account.userId) as unknown as { available_balance_usd: number };
      if (fresh.available_balance_usd < cleanUsd) {
        throw new Error('Insufficient available balance during reservation.');
      }

      this.db
        .prepare(
          `UPDATE users
           SET available_balance_usd = ROUND(available_balance_usd - ?, 2),
               reserved_balance_usd = ROUND(reserved_balance_usd + ?, 2)
           WHERE id = ?`
        )
        .run(cleanUsd, cleanUsd, account.userId);

      this.db
        .prepare(
          `INSERT INTO bank_transfers (
            id, user_id, merchant_name, merchant_url, channel,
            bank_code, bank_name, account_number, account_name,
            ngn_amount, usd_amount, ngn_per_usd_rate,
            sol_price_at_checkout, sol_equivalent_at_checkout,
            status, nomba_tx_ref, nomba_order_id, nomba_provider,
            sender_name, narration, failure_reason, idempotency_key,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACCOUNT_VERIFIED', ?, NULL, ?, ?, ?, NULL, ?, ?, ?)`
        )
        .run(
          id,
          account.userId,
          input.merchantName,
          input.merchantUrl,
          input.channel,
          lookup.bankCode,
          lookup.bankName,
          lookup.accountNumber,
          lookup.accountName,
          cleanNgn,
          cleanUsd,
          input.ngnPerUsdRate,
          input.solPriceAtCheckout,
          solEquivalent,
          nombaTxRef,
          this.nomba.providerName,
          account.fullName,
          narration,
          input.idempotencyKey ?? null,
          now,
          now
        );

      this.addLedgerEntry({
        userId: account.userId,
        entryType: 'TRANSFER_RESERVE',
        amountUsd: -cleanUsd,
        balanceBucket: 'AVAILABLE',
        refId: id,
        note: `Reserved $${cleanUsd.toFixed(2)} for ₦${cleanNgn.toLocaleString()} transfer to ${lookup.accountName}`,
      });
    });

    // Step 3: Dispatch exact NGN transfer via Nomba API
    const payout = await this.nomba.sendBankTransfer({
      amountNgn: cleanNgn,
      accountNumber: lookup.accountNumber,
      accountName: lookup.accountName,
      bankCode: lookup.bankCode,
      merchantTxRef: nombaTxRef,
      senderName: account.fullName,
      narration,
      simulatePending: input.simulatePending,
    });

    const settledAt = new Date().toISOString();

    if (payout.status === 'TRANSFER_SUCCESS') {
      this.runInTransaction(() => {
        this.db
          .prepare(
            `UPDATE users
             SET reserved_balance_usd = ROUND(MAX(0, reserved_balance_usd - ?), 2)
             WHERE id = ?`
          )
          .run(cleanUsd, account.userId);

        this.db
          .prepare(
            `UPDATE bank_transfers
             SET status = 'TRANSFER_SUCCESS', nomba_order_id = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(payout.nombaOrderId, settledAt, id);

        this.addLedgerEntry({
          userId: account.userId,
          entryType: 'NOMBA_NIP_SETTLED',
          amountUsd: -cleanUsd,
          balanceBucket: 'RESERVED',
          refId: id,
          note: `Settled ₦${cleanNgn.toLocaleString()} to ${lookup.bankName} ${lookup.accountNumber} (${nombaTxRef})`,
        });
      });
    } else if (payout.status === 'TRANSFER_PENDING') {
      this.db
        .prepare(
          `UPDATE bank_transfers
           SET status = 'TRANSFER_PENDING', nomba_order_id = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(payout.nombaOrderId, settledAt, id);
    } else {
      // Failed or refunded immediately -> restore 100% of reserved USD balance
      this.runInTransaction(() => {
        this.db
          .prepare(
            `UPDATE users
             SET reserved_balance_usd = ROUND(MAX(0, reserved_balance_usd - ?), 2),
                 available_balance_usd = ROUND(available_balance_usd + ?, 2)
             WHERE id = ?`
          )
          .run(cleanUsd, cleanUsd, account.userId);

        this.db
          .prepare(
            `UPDATE bank_transfers
             SET status = 'FUNDS_RELEASED', nomba_order_id = ?, failure_reason = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(payout.nombaOrderId, payout.message, settledAt, id);

        this.addLedgerEntry({
          userId: account.userId,
          entryType: 'NOMBA_FAILED_FUNDS_RELEASED',
          amountUsd: cleanUsd,
          balanceBucket: 'AVAILABLE',
          refId: id,
          note: `Auto-restored $${cleanUsd.toFixed(2)} after Nomba transfer failure/refund`,
        });
      });
    }

    const updated = this.db
      .prepare('SELECT * FROM bank_transfers WHERE id = ?')
      .get(id) as unknown as TransferRow;

    return {
      transfer: this.mapTransferRow(updated),
      account: this.getAccountSummary(account.userId)!,
      message: payout.message,
    };
  }

  /**
   * Reconciles asynchronous Nomba payout webhooks (`payout_success`, `payout_failed`, `payout_refund`).
   */
  reconcileNombaWebhook(input: {
    nombaTxRef: string;
    eventType: 'payout_success' | 'payout_failed' | 'payout_refund';
    reason?: string;
  }): { transfer: BankTransferRecord; account: UserAccountSummary; alreadyFinalized: boolean } {
    const row = this.db
      .prepare('SELECT * FROM bank_transfers WHERE nomba_tx_ref = ? OR nomba_order_id = ?')
      .get(input.nombaTxRef, input.nombaTxRef) as unknown as TransferRow | undefined;

    if (!row) {
      throw new Error(`No Spree transfer found for payout reference ${input.nombaTxRef}.`);
    }

    if (row.status === 'TRANSFER_SUCCESS' && input.eventType === 'payout_success') {
      return {
        transfer: this.mapTransferRow(row),
        account: this.getAccountSummary(row.user_id)!,
        alreadyFinalized: true,
      };
    }
    if (row.status === 'FUNDS_RELEASED' || row.status === 'TRANSFER_REFUNDED') {
      return {
        transfer: this.mapTransferRow(row),
        account: this.getAccountSummary(row.user_id)!,
        alreadyFinalized: true,
      };
    }

    const now = new Date().toISOString();

    if (input.eventType === 'payout_success') {
      this.runInTransaction(() => {
        this.db
          .prepare(
            `UPDATE users
             SET reserved_balance_usd = ROUND(MAX(0, reserved_balance_usd - ?), 2)
             WHERE id = ?`
          )
          .run(row.usd_amount, row.user_id);

        this.db
          .prepare(
            `UPDATE bank_transfers
             SET status = 'TRANSFER_SUCCESS', updated_at = ?
             WHERE id = ?`
          )
          .run(now, row.id);

        this.addLedgerEntry({
          userId: row.user_id,
          entryType: 'NOMBA_WEBHOOK_PAYOUT_SUCCESS',
          amountUsd: -row.usd_amount,
          balanceBucket: 'RESERVED',
          refId: row.id,
          note: `Nomba webhook confirmed ₦${row.ngn_amount.toLocaleString()} settled to ${row.account_name}`,
        });
      });
    } else {
      const reason =
        input.reason ||
        (input.eventType === 'payout_refund'
          ? 'Transfer could not complete — balance restored automatically'
          : 'Transfer failed — reserved balance restored automatically');

      const wasReserved = row.status === 'TRANSFER_PENDING' || row.status === 'ACCOUNT_VERIFIED';

      this.runInTransaction(() => {
        if (wasReserved) {
          this.db
            .prepare(
              `UPDATE users
               SET reserved_balance_usd = ROUND(MAX(0, reserved_balance_usd - ?), 2),
                   available_balance_usd = ROUND(available_balance_usd + ?, 2)
               WHERE id = ?`
            )
            .run(row.usd_amount, row.usd_amount, row.user_id);
        } else {
          this.db
            .prepare(
              `UPDATE users
               SET available_balance_usd = ROUND(available_balance_usd + ?, 2)
               WHERE id = ?`
            )
            .run(row.usd_amount, row.user_id);
        }

        const nextStatus: TransferStatus =
          input.eventType === 'payout_refund' ? 'TRANSFER_REFUNDED' : 'FUNDS_RELEASED';

        this.db
          .prepare(
            `UPDATE bank_transfers
             SET status = ?, failure_reason = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(nextStatus, reason, now, row.id);

        this.addLedgerEntry({
          userId: row.user_id,
          entryType: `NOMBA_WEBHOOK_${input.eventType.toUpperCase()}`,
          amountUsd: row.usd_amount,
          balanceBucket: 'AVAILABLE',
          refId: row.id,
          note: `Restored $${row.usd_amount.toFixed(2)} (${reason})`,
        });
      });
    }

    const updated = this.db
      .prepare('SELECT * FROM bank_transfers WHERE id = ?')
      .get(row.id) as unknown as TransferRow;

    return {
      transfer: this.mapTransferRow(updated),
      account: this.getAccountSummary(row.user_id)!,
      alreadyFinalized: false,
    };
  }

  getTransferById(transferId: string): BankTransferRecord | null {
    const row = this.db
      .prepare('SELECT * FROM bank_transfers WHERE id = ?')
      .get(transferId) as unknown as TransferRow | undefined;
    return row ? this.mapTransferRow(row) : null;
  }

  listFundingHistory(userId: string): FundingRecord[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM funding_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50'
      )
      .all(userId) as unknown as FundingRow[];
    return rows.map((r) => this.mapFundingRow(r));
  }

  listTransferHistory(userId: string): BankTransferRecord[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM bank_transfers WHERE user_id = ? ORDER BY created_at DESC LIMIT 50'
      )
      .all(userId) as unknown as TransferRow[];
    return rows.map((r) => this.mapTransferRow(r));
  }

  listLedgerEntries(userId: string): LedgerEntryRecord[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM ledger_entries WHERE user_id = ? ORDER BY created_at DESC LIMIT 100'
      )
      .all(userId) as unknown as Array<{
      id: string;
      user_id: string;
      entry_type: string;
      amount_usd: number;
      balance_bucket: string;
      ref_id: string;
      note: string;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      entryType: r.entry_type,
      amountUsd: r.amount_usd,
      balanceBucket: r.balance_bucket,
      refId: r.ref_id,
      note: r.note,
      createdAt: r.created_at,
    }));
  }

  private mapFundingRow(r: FundingRow): FundingRecord {
    return {
      id: r.id,
      userId: r.user_id,
      depositWalletAddress: r.deposit_wallet_address,
      asset: r.asset,
      cryptoAmount: r.crypto_amount,
      netFundingUsd: r.net_funding_usd,
      platformFeeUsd: r.platform_fee_usd,
      totalUsd: r.total_usd,
      assetPriceUsd: r.asset_price_usd,
      depositSignature: r.deposit_signature,
      explorerUrl: r.explorer_url,
      fundingVaultAddress: r.funding_vault_address,
      treasuryWalletAddress: r.treasury_wallet_address,
      status: r.status,
      createdAt: r.created_at,
    };
  }

  private mapTransferRow(r: TransferRow): BankTransferRecord {
    return {
      id: r.id,
      userId: r.user_id,
      merchantName: r.merchant_name,
      merchantUrl: r.merchant_url,
      channel: r.channel,
      bankCode: r.bank_code,
      bankName: r.bank_name,
      accountNumber: r.account_number,
      accountName: r.account_name,
      ngnAmount: r.ngn_amount,
      usdAmount: r.usd_amount,
      ngnPerUsdRate: r.ngn_per_usd_rate,
      solPriceAtCheckout: r.sol_price_at_checkout,
      solEquivalentAtCheckout: r.sol_equivalent_at_checkout,
      status: r.status,
      nombaTxRef: r.nomba_tx_ref,
      nombaOrderId: r.nomba_order_id,
      nombaProvider: r.nomba_provider,
      senderName: r.sender_name,
      narration: r.narration,
      failureReason: r.failure_reason,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }
}
