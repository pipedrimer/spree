import crypto from 'node:crypto';
import {
  BankTransferRecord,
  calculateFundingFee,
  calculateTransactionFee,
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
import { SpreeDb, SpreeDbTx } from '../db.js';
import { NombaTransferAdapter } from './nomba.js';
import { BrandedEmailService } from './email.js';
import { generateUserSolanaDepositWallet } from './solana.js';

interface UserRow {
  id: string;
  full_name: string;
  email: string;
  deposit_wallet_address: string;
  deposit_secret_encrypted: string;
  available_balance_usd: number | string;
  reserved_balance_usd: number | string;
  total_funded_usd: number | string;
  total_fees_paid_usd: number | string;
  auth_user_id?: string | null;
  created_at: string | Date;
}

interface FundingRow {
  id: string;
  user_id: string;
  deposit_wallet_address: string;
  asset: SupportedAsset;
  crypto_amount: number | string;
  net_funding_usd: number | string;
  platform_fee_usd: number | string;
  total_usd: number | string;
  asset_price_usd: number | string;
  deposit_signature: string;
  explorer_url: string;
  funding_vault_address: string;
  treasury_wallet_address: string;
  status: FundingStatus;
  created_at: string | Date;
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
  ngn_amount: number | string;
  usd_amount: number | string;
  ngn_per_usd_rate: number | string;
  sol_price_at_checkout: number | string;
  sol_equivalent_at_checkout: number | string;
  status: TransferStatus;
  nomba_tx_ref: string;
  nomba_order_id: string | null;
  nomba_provider: PayoutProviderName;
  sender_name: string;
  narration: string;
  failure_reason: string | null;
  idempotency_key: string | null;
  created_at: string | Date;
  updated_at: string | Date;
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

function toIso(val: string | Date): string {
  return val instanceof Date ? val.toISOString() : String(val);
}

export class LedgerService {
  constructor(
    private readonly db: SpreeDb,
    private readonly config: AppConfig,
    private readonly nomba: NombaTransferAdapter,
    private readonly email?: BrandedEmailService
  ) {}

  private async addLedgerEntry(
    tx: SpreeDbTx,
    params: {
      userId: string;
      entryType: string;
      amountUsd: number;
      balanceBucket: 'AVAILABLE' | 'RESERVED' | 'PLATFORM_TREASURY' | 'NOMBA_SETTLEMENT';
      refId: string;
      note: string;
    }
  ): Promise<void> {
    await tx.run(
      `INSERT INTO ledger_entries (id, user_id, entry_type, amount_usd, balance_bucket, ref_id, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        `le_${crypto.randomBytes(6).toString('hex')}`,
        params.userId,
        params.entryType,
        roundUsd(params.amountUsd),
        params.balanceBucket,
        params.refId,
        params.note,
        new Date().toISOString(),
      ]
    );
  }

  /**
   * Signup or link an existing user by email (and optional Neon Better Auth `authUserId`).
   * Automatically generates a dedicated Solana deposit wallet for new users.
   */
  async signupOrGetUser(input: {
    fullName: string;
    email: string;
    authUserId?: string;
  }): Promise<{
    account: UserAccountSummary;
    isNewUser: boolean;
  }> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const cleanName = input.fullName.trim() || normalizedEmail.split('@')[0] || 'Spree User';

    const existing = input.authUserId
      ? (await this.db.get<UserRow>(
          'SELECT * FROM users WHERE auth_user_id = ? OR email = ? LIMIT 1',
          [input.authUserId, normalizedEmail]
        ))
      : await this.db.get<UserRow>('SELECT * FROM users WHERE email = ?', [normalizedEmail]);

    if (existing) {
      const existingName = (existing.full_name ?? '').trim();
      if (
        input.fullName.trim() &&
        (!existingName || existingName.toLowerCase() === 'spree user')
      ) {
        await this.db.run('UPDATE users SET full_name = ? WHERE id = ?', [cleanName, existing.id]);
      }
      if (input.authUserId && existing.auth_user_id !== input.authUserId) {
        await this.db.run('UPDATE users SET auth_user_id = ? WHERE id = ?', [
          input.authUserId,
          existing.id,
        ]);
      }
      return {
        account: (await this.getAccountSummary(existing.id))!,
        isNewUser: false,
      };
    }

    const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;
    const generatedWallet = generateUserSolanaDepositWallet(this.config.walletEncryptionSecret);
    const now = new Date().toISOString();

    await this.db.run(
      `INSERT INTO users (
        id, full_name, email, deposit_wallet_address, deposit_secret_encrypted, auth_user_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        cleanName,
        normalizedEmail,
        generatedWallet.publicKey,
        generatedWallet.encryptedSecretKey,
        input.authUserId ?? null,
        now,
      ]
    );

    return {
      account: (await this.getAccountSummary(userId))!,
      isNewUser: true,
    };
  }

  async assertUserMatchesAuth(
    userId: string,
    auth: { authUserId: string; email: string }
  ): Promise<boolean> {
    const row = await this.getUserRow(userId);
    if (!row) return false;
    if (row.auth_user_id && row.auth_user_id === auth.authUserId) return true;
    return row.email.toLowerCase() === auth.email.toLowerCase();
  }

  async getUserRow(userId: string): Promise<UserRow | null> {
    const row = await this.db.get<UserRow>('SELECT * FROM users WHERE id = ?', [userId]);
    return row ?? null;
  }

  async getUserByEmail(email: string): Promise<UserRow | null> {
    const row = await this.db.get<UserRow>('SELECT * FROM users WHERE email = ?', [
      email.trim().toLowerCase(),
    ]);
    return row ?? null;
  }

  async getUserByDepositAddress(depositWalletAddress: string): Promise<UserRow | null> {
    const row = await this.db.get<UserRow>(
      'SELECT * FROM users WHERE deposit_wallet_address = ?',
      [depositWalletAddress.trim()]
    );
    return row ?? null;
  }

  async listAllUserRows(): Promise<UserRow[]> {
    return this.db.all<UserRow>('SELECT * FROM users ORDER BY created_at DESC LIMIT 200');
  }

  async listPendingTransfers(): Promise<BankTransferRecord[]> {
    const rows = await this.db.all<TransferRow>(
      `SELECT * FROM bank_transfers
       WHERE status = 'TRANSFER_PENDING' AND nomba_order_id IS NOT NULL
       ORDER BY created_at DESC LIMIT 50`
    );
    return rows.map((r) => this.mapTransferRow(r));
  }

  async getAccountSummary(userId: string): Promise<UserAccountSummary | null> {
    const row = await this.getUserRow(userId);
    if (!row) return null;

    return {
      userId: row.id,
      fullName: row.full_name,
      email: row.email,
      depositWalletAddress: row.deposit_wallet_address,
      solanaNetwork: this.config.solanaNetwork,
      availableBalanceUsd: roundUsd(Number(row.available_balance_usd)),
      reservedBalanceUsd: roundUsd(Number(row.reserved_balance_usd)),
      totalFundedUsd: roundUsd(Number(row.total_funded_usd)),
      totalPlatformFeesPaidUsd: roundUsd(Number(row.total_fees_paid_usd)),
      nombaProvider: this.nomba.providerName,
      createdAt: toIso(row.created_at),
    };
  }

  /**
   * Credits a user's spending balance when crypto arrives in their generated Solana wallet.
   * Splits netFundingUsd -> user spending balance and platformFeeUsd -> Spree treasury wallet.
   * Idempotent on depositSignature.
   */
  async recordConfirmedDeposit(input: {
    userId: string;
    asset: SupportedAsset;
    netFundingUsd: number;
    platformFeeUsd?: number;
    assetPriceUsd: number;
    depositSignature: string;
    explorerUrl: string;
  }): Promise<{ funding: FundingRecord; account: UserAccountSummary; duplicate: boolean }> {
    const user = await this.getUserRow(input.userId);
    if (!user) throw new Error('User account not found. Sign up with your name and email first.');

    const existing = await this.db.get<FundingRow>(
      'SELECT * FROM funding_transactions WHERE deposit_signature = ?',
      [input.depositSignature]
    );

    if (existing) {
      return {
        funding: this.mapFundingRow(existing),
        account: (await this.getAccountSummary(input.userId))!,
        duplicate: true,
      };
    }

    const fees =
      input.platformFeeUsd !== undefined
        ? {
            netFundingUsd: roundUsd(input.netFundingUsd),
            platformFeeUsd: roundUsd(input.platformFeeUsd),
            totalChargeUsd: roundUsd(input.netFundingUsd + input.platformFeeUsd),
          }
        : calculateFundingFee(
            input.netFundingUsd,
            this.config.platformFeeBps,
            this.config.platformMinFeeUsd
          );
    const cryptoAmount = roundCrypto(fees.totalChargeUsd / input.assetPriceUsd, 6);
    const id = `fund_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();

    await this.db.transaction(async (tx) => {
      await tx.run(
        `INSERT INTO funding_transactions (
          id, user_id, deposit_wallet_address, asset, crypto_amount, net_funding_usd,
          platform_fee_usd, total_usd, asset_price_usd, deposit_signature, explorer_url,
          funding_vault_address, treasury_wallet_address, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'FUNDED', ?)`,
        [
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
          now,
        ]
      );

      await tx.run(
        `UPDATE users
         SET available_balance_usd = ROUND(available_balance_usd + ?, 2),
             total_funded_usd = ROUND(total_funded_usd + ?, 2),
             total_fees_paid_usd = ROUND(total_fees_paid_usd + ?, 2)
         WHERE id = ?`,
        [fees.netFundingUsd, fees.netFundingUsd, fees.platformFeeUsd, user.id]
      );

      await this.addLedgerEntry(tx, {
        userId: user.id,
        entryType: 'CRYPTO_DEPOSIT_CREDITED',
        amountUsd: fees.netFundingUsd,
        balanceBucket: 'AVAILABLE',
        refId: id,
        note: `Credited $${fees.netFundingUsd.toFixed(2)} from ${cryptoAmount} ${input.asset} sent to generated Solana wallet`,
      });

      await this.addLedgerEntry(tx, {
        userId: user.id,
        entryType: 'PLATFORM_FEE_COLLECTED',
        amountUsd: fees.platformFeeUsd,
        balanceBucket: 'PLATFORM_TREASURY',
        refId: id,
        note: `Spree platform fee ($${fees.platformFeeUsd.toFixed(2)}) routed to treasury wallet`,
      });
    });

    const row = (await this.db.get<FundingRow>(
      'SELECT * FROM funding_transactions WHERE id = ?',
      [id]
    ))!;
    const funding = this.mapFundingRow(row);
    const updatedAccount = (await this.getAccountSummary(user.id))!;

    if (this.email?.enabled) {
      void this.email
        .sendDepositReceiptEmail({
          to: updatedAccount.email,
          recipientName: updatedAccount.fullName,
          asset: funding.asset,
          cryptoAmount: funding.cryptoAmount,
          netFundingUsd: funding.netFundingUsd,
          platformFeeUsd: funding.platformFeeUsd,
          newBalanceUsd: updatedAccount.availableBalanceUsd,
          explorerUrl: funding.explorerUrl,
          depositSignature: funding.depositSignature,
          timestamp: funding.createdAt,
        })
        .then((res) =>
          console.log(`[spree-email] sent deposit receipt to ${updatedAccount.email} (resend=${res.id})`)
        )
        .catch((err) =>
          console.error('[spree-email] deposit receipt failed:', err instanceof Error ? err.message : err)
        );
    }

    return {
      funding,
      account: updatedAccount,
      duplicate: false,
    };
  }

  /**
   * Executes a Nigerian NGN Bank Transfer:
   * 1. Verifies destination NUBAN account name.
   * 2. Atomically reserves USD balance (`AVAILABLE -> RESERVED`) with row lock on Postgres.
   * 3. Sends exact Naira amount to the merchant's virtual account.
   * 4. On failure, automatically releases 100% back to `AVAILABLE` so user never loses funds.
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
    feeUsd?: number;
    ngnPerUsdRate: number;
    solPriceAtCheckout: number;
    narration?: string;
    idempotencyKey?: string;
    simulatePending?: boolean;
  }): Promise<{ transfer: BankTransferRecord; account: UserAccountSummary; message: string }> {
    if (input.idempotencyKey) {
      const existing = await this.db.get<TransferRow>(
        'SELECT * FROM bank_transfers WHERE idempotency_key = ?',
        [input.idempotencyKey]
      );
      if (existing) {
        return {
          transfer: this.mapTransferRow(existing),
          account: (await this.getAccountSummary(existing.user_id))!,
          message: 'Idempotent transfer returned.',
        };
      }
    }

    const account = await this.getAccountSummary(input.userId);
    if (!account) {
      throw new Error('User account not found. Sign up with your name and email first.');
    }

    const merchantUsd = roundUsd(input.usdAmount);
    const cleanNgn = roundUsd(input.ngnAmount);
    if (cleanNgn < MIN_TRANSFER_NGN) {
      throw new Error(`Minimum transaction amount is ₦${MIN_TRANSFER_NGN.toLocaleString()}.`);
    }
    if (merchantUsd <= 0) {
      throw new Error('Transfer amount must be greater than zero.');
    }
    // 1% transaction fee added ON TOP of the user's debit; merchant always receives exact cleanNgn
    const feeUsd =
      input.feeUsd !== undefined
        ? roundUsd(Math.max(0, input.feeUsd))
        : calculateTransactionFee(merchantUsd, this.config.platformFeeBps).feeAmount;
    const cleanUsd = roundUsd(merchantUsd + feeUsd);
    const feeNgn = calculateTransactionFee(cleanNgn, this.config.platformFeeBps).feeAmount;
    const totalNgnNeeded = roundUsd(cleanNgn + feeNgn);

    if (account.availableBalanceUsd < cleanUsd) {
      const availableNgn = Math.floor(account.availableBalanceUsd * input.ngnPerUsdRate);
      throw new Error(
        `Amount + 1% fee exceeds your Spree balance (₦${availableNgn.toLocaleString()} available, ₦${totalNgnNeeded.toLocaleString()} needed).`
      );
    }

    // Step 1: Verify Nigerian NUBAN account name BEFORE debiting/reserving
    const lookup = await this.nomba.lookupBankAccount({
      accountNumber: input.accountNumber,
      bankCode: input.bankNameOrCode,
      merchantHint: input.merchantName,
    });

    const id = `txf_${crypto.randomBytes(6).toString('hex')}`;
    const nombaTxRef = `SPREE_${Date.now()}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const now = new Date().toISOString();
    const solEquivalent = roundCrypto(cleanUsd / input.solPriceAtCheckout, 6);
    const narration = input.narration?.trim() || `Spree payment to ${input.merchantName}`;

    // Step 2: Atomic USD balance reservation
    await this.db.transaction(async (tx) => {
      const lockSuffix = tx.dialect === 'postgres' ? ' FOR UPDATE' : '';
      const fresh = await tx.get<{ available_balance_usd: number | string }>(
        `SELECT available_balance_usd FROM users WHERE id = ?${lockSuffix}`,
        [account.userId]
      );
      if (!fresh || Number(fresh.available_balance_usd) < cleanUsd) {
        throw new Error('Insufficient available balance during reservation.');
      }

      await tx.run(
        `UPDATE users
         SET available_balance_usd = ROUND(available_balance_usd - ?, 2),
             reserved_balance_usd = ROUND(reserved_balance_usd + ?, 2)
         WHERE id = ?`,
        [cleanUsd, cleanUsd, account.userId]
      );

      await tx.run(
        `INSERT INTO bank_transfers (
          id, user_id, merchant_name, merchant_url, channel,
          bank_code, bank_name, account_number, account_name,
          ngn_amount, usd_amount, ngn_per_usd_rate,
          sol_price_at_checkout, sol_equivalent_at_checkout,
          status, nomba_tx_ref, nomba_order_id, nomba_provider,
          sender_name, narration, failure_reason, idempotency_key,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACCOUNT_VERIFIED', ?, NULL, ?, ?, ?, NULL, ?, ?, ?)`,
        [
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
          now,
        ]
      );

      await this.addLedgerEntry(tx, {
        userId: account.userId,
        entryType: 'TRANSFER_RESERVE',
        amountUsd: -cleanUsd,
        balanceBucket: 'AVAILABLE',
        refId: id,
        note: `Reserved $${cleanUsd.toFixed(2)} ($${merchantUsd.toFixed(2)} + $${feeUsd.toFixed(2)} 1% fee) for exact ₦${cleanNgn.toLocaleString()} transfer to ${lookup.accountName}`,
      });
    });

    // Step 3: Dispatch exact NGN transfer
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
      await this.db.transaction(async (tx) => {
        await tx.run(
          `UPDATE users
           SET reserved_balance_usd = ROUND(
                 CASE WHEN reserved_balance_usd > ? THEN reserved_balance_usd - ? ELSE 0 END, 2
               ),
               total_fees_paid_usd = ROUND(total_fees_paid_usd + ?, 2)
           WHERE id = ?`,
          [cleanUsd, cleanUsd, feeUsd, account.userId]
        );

        await tx.run(
          `UPDATE bank_transfers
           SET status = 'TRANSFER_SUCCESS', nomba_order_id = ?, updated_at = ?
           WHERE id = ?`,
          [payout.nombaOrderId, settledAt, id]
        );

        await this.addLedgerEntry(tx, {
          userId: account.userId,
          entryType: 'NOMBA_NIP_SETTLED',
          amountUsd: -merchantUsd,
          balanceBucket: 'RESERVED',
          refId: id,
          note: `Settled exact ₦${cleanNgn.toLocaleString()} to ${lookup.bankName} ${lookup.accountNumber} (${nombaTxRef})`,
        });

        if (feeUsd > 0) {
          await this.addLedgerEntry(tx, {
            userId: account.userId,
            entryType: 'PLATFORM_FEE_COLLECTED',
            amountUsd: feeUsd,
            balanceBucket: 'PLATFORM_TREASURY',
            refId: id,
            note: `Spree 1% transaction fee ($${feeUsd.toFixed(2)}) collected on checkout`,
          });
        }
      });
    } else if (payout.status === 'TRANSFER_PENDING') {
      await this.db.run(
        `UPDATE bank_transfers
         SET status = 'TRANSFER_PENDING', nomba_order_id = ?, updated_at = ?
         WHERE id = ?`,
        [payout.nombaOrderId, settledAt, id]
      );
    } else {
      await this.db.transaction(async (tx) => {
        await tx.run(
          `UPDATE users
           SET reserved_balance_usd = ROUND(
                 CASE WHEN reserved_balance_usd > ? THEN reserved_balance_usd - ? ELSE 0 END, 2
               ),
               available_balance_usd = ROUND(available_balance_usd + ?, 2)
           WHERE id = ?`,
          [cleanUsd, cleanUsd, cleanUsd, account.userId]
        );

        await tx.run(
          `UPDATE bank_transfers
           SET status = 'FUNDS_RELEASED', nomba_order_id = ?, failure_reason = ?, updated_at = ?
           WHERE id = ?`,
          [payout.nombaOrderId, payout.message, settledAt, id]
        );

        await this.addLedgerEntry(tx, {
          userId: account.userId,
          entryType: 'NOMBA_FAILED_FUNDS_RELEASED',
          amountUsd: cleanUsd,
          balanceBucket: 'AVAILABLE',
          refId: id,
          note: `Auto-restored $${cleanUsd.toFixed(2)} after transfer failure/refund`,
        });
      });
    }

    const updated = (await this.db.get<TransferRow>('SELECT * FROM bank_transfers WHERE id = ?', [
      id,
    ]))!;
    const transfer = this.mapTransferRow(updated);
    const updatedAccount = (await this.getAccountSummary(account.userId))!;

    if (this.email?.enabled) {
      if (transfer.status === 'TRANSFER_SUCCESS') {
        void this.email
          .sendTransferReceiptEmail({
            to: updatedAccount.email,
            recipientName: updatedAccount.fullName,
            merchantName: transfer.merchantName,
            accountName: transfer.accountName,
            bankName: transfer.bankName,
            accountNumber: transfer.accountNumber,
            ngnAmount: transfer.ngnAmount,
            usdAmount: transfer.usdAmount,
            ngnPerUsdRate: transfer.ngnPerUsdRate,
            newBalanceUsd: updatedAccount.availableBalanceUsd,
            reference: transfer.nombaOrderId || transfer.nombaTxRef,
            timestamp: transfer.updatedAt,
          })
          .then((res) =>
            console.log(`[spree-email] sent payment receipt to ${updatedAccount.email} (resend=${res.id})`)
          )
          .catch((err) =>
            console.error('[spree-email] payment receipt failed:', err instanceof Error ? err.message : err)
          );
      } else if (transfer.status === 'FUNDS_RELEASED' || transfer.status === 'TRANSFER_REFUNDED') {
        void this.email
          .sendRefundReceiptEmail({
            to: updatedAccount.email,
            recipientName: updatedAccount.fullName,
            merchantName: transfer.merchantName,
            ngnAmount: transfer.ngnAmount,
            refundedUsd: transfer.usdAmount,
            newBalanceUsd: updatedAccount.availableBalanceUsd,
            reason: transfer.failureReason,
            reference: transfer.nombaOrderId || transfer.nombaTxRef,
            timestamp: transfer.updatedAt,
          })
          .then((res) =>
            console.log(`[spree-email] sent refund receipt to ${updatedAccount.email} (resend=${res.id})`)
          )
          .catch((err) =>
            console.error('[spree-email] refund receipt failed:', err instanceof Error ? err.message : err)
          );
      }
    }

    return {
      transfer,
      account: updatedAccount,
      message: payout.message,
    };
  }

  /**
   * Reconciles asynchronous payout webhooks (`payout_success`, `payout_failed`, `payout_refund`).
   */
  async reconcileNombaWebhook(input: {
    nombaTxRef: string;
    eventType: 'payout_success' | 'payout_failed' | 'payout_refund';
    reason?: string;
  }): Promise<{
    transfer: BankTransferRecord;
    account: UserAccountSummary;
    alreadyFinalized: boolean;
  }> {
    const row = await this.db.get<TransferRow>(
      'SELECT * FROM bank_transfers WHERE nomba_tx_ref = ? OR nomba_order_id = ?',
      [input.nombaTxRef, input.nombaTxRef]
    );

    if (!row) {
      throw new Error(`No Spree transfer found for payout reference ${input.nombaTxRef}.`);
    }

    if (row.status === 'TRANSFER_SUCCESS' && input.eventType === 'payout_success') {
      return {
        transfer: this.mapTransferRow(row),
        account: (await this.getAccountSummary(row.user_id))!,
        alreadyFinalized: true,
      };
    }
    if (row.status === 'FUNDS_RELEASED' || row.status === 'TRANSFER_REFUNDED') {
      return {
        transfer: this.mapTransferRow(row),
        account: (await this.getAccountSummary(row.user_id))!,
        alreadyFinalized: true,
      };
    }

    const now = new Date().toISOString();
    const rowUsd = roundUsd(Number(row.usd_amount));
    const rowNgn = roundUsd(Number(row.ngn_amount));
    // Webhook, watcher and status polls can race: re-check status under a row lock
    // so only the first caller settles or refunds.
    let raced = false;
    const lockFreshStatus = async (tx: SpreeDbTx): Promise<string | null> => {
      const lockSuffix = tx.dialect === 'postgres' ? ' FOR UPDATE' : '';
      const fresh = await tx.get<{ status: string }>(
        `SELECT status FROM bank_transfers WHERE id = ?${lockSuffix}`,
        [row.id]
      );
      const status = fresh?.status ?? null;
      if (
        status === 'FUNDS_RELEASED' ||
        status === 'TRANSFER_REFUNDED' ||
        (status === 'TRANSFER_SUCCESS' && input.eventType === 'payout_success')
      ) {
        raced = true;
        return null;
      }
      return status;
    };

    if (input.eventType === 'payout_success') {
      const rate = Number(row.ngn_per_usd_rate) || 1;
      const estimatedMerchantUsd = roundUsd(rowNgn / rate);
      const webhookFeeUsd = roundUsd(Math.max(0, rowUsd - estimatedMerchantUsd));

      await this.db.transaction(async (tx) => {
        if ((await lockFreshStatus(tx)) === null) return;
        await tx.run(
          `UPDATE users
           SET reserved_balance_usd = ROUND(
                 CASE WHEN reserved_balance_usd > ? THEN reserved_balance_usd - ? ELSE 0 END, 2
               ),
               total_fees_paid_usd = ROUND(total_fees_paid_usd + ?, 2)
           WHERE id = ?`,
          [rowUsd, rowUsd, webhookFeeUsd, row.user_id]
        );

        await tx.run(
          `UPDATE bank_transfers
           SET status = 'TRANSFER_SUCCESS', updated_at = ?
           WHERE id = ?`,
          [now, row.id]
        );

        await this.addLedgerEntry(tx, {
          userId: row.user_id,
          entryType: 'NOMBA_WEBHOOK_PAYOUT_SUCCESS',
          amountUsd: -roundUsd(rowUsd - webhookFeeUsd),
          balanceBucket: 'RESERVED',
          refId: row.id,
          note: `Webhook confirmed exact ₦${rowNgn.toLocaleString()} settled to ${row.account_name}`,
        });

        if (webhookFeeUsd > 0) {
          await this.addLedgerEntry(tx, {
            userId: row.user_id,
            entryType: 'PLATFORM_FEE_COLLECTED',
            amountUsd: webhookFeeUsd,
            balanceBucket: 'PLATFORM_TREASURY',
            refId: row.id,
            note: `Spree 1% transaction fee ($${webhookFeeUsd.toFixed(2)}) collected on checkout`,
          });
        }
      });
    } else {
      const reason =
        input.reason ||
        (input.eventType === 'payout_refund'
          ? 'Transfer could not complete: balance restored automatically'
          : 'Transfer failed: reserved balance restored automatically');

      await this.db.transaction(async (tx) => {
        const lockedStatus = await lockFreshStatus(tx);
        if (lockedStatus === null) return;
        const wasReserved =
          lockedStatus === 'TRANSFER_PENDING' || lockedStatus === 'ACCOUNT_VERIFIED';
        if (wasReserved) {
          await tx.run(
            `UPDATE users
             SET reserved_balance_usd = ROUND(
                   CASE WHEN reserved_balance_usd > ? THEN reserved_balance_usd - ? ELSE 0 END, 2
                 ),
                 available_balance_usd = ROUND(available_balance_usd + ?, 2)
             WHERE id = ?`,
            [rowUsd, rowUsd, rowUsd, row.user_id]
          );
        } else {
          await tx.run(
            `UPDATE users
             SET available_balance_usd = ROUND(available_balance_usd + ?, 2)
             WHERE id = ?`,
            [rowUsd, row.user_id]
          );
        }

        const nextStatus: TransferStatus =
          input.eventType === 'payout_refund' ? 'TRANSFER_REFUNDED' : 'FUNDS_RELEASED';

        await tx.run(
          `UPDATE bank_transfers
           SET status = ?, failure_reason = ?, updated_at = ?
           WHERE id = ?`,
          [nextStatus, reason, now, row.id]
        );

        await this.addLedgerEntry(tx, {
          userId: row.user_id,
          entryType: `NOMBA_WEBHOOK_${input.eventType.toUpperCase()}`,
          amountUsd: rowUsd,
          balanceBucket: 'AVAILABLE',
          refId: row.id,
          note: `Restored $${rowUsd.toFixed(2)} (${reason})`,
        });
      });
    }

    const updated = (await this.db.get<TransferRow>('SELECT * FROM bank_transfers WHERE id = ?', [
      row.id,
    ]))!;
    const transfer = this.mapTransferRow(updated);
    const updatedAccount = (await this.getAccountSummary(row.user_id))!;

    if (raced) {
      return { transfer, account: updatedAccount, alreadyFinalized: true };
    }

    if (this.email?.enabled) {
      if (transfer.status === 'TRANSFER_SUCCESS') {
        void this.email
          .sendTransferReceiptEmail({
            to: updatedAccount.email,
            recipientName: updatedAccount.fullName,
            merchantName: transfer.merchantName,
            accountName: transfer.accountName,
            bankName: transfer.bankName,
            accountNumber: transfer.accountNumber,
            ngnAmount: transfer.ngnAmount,
            usdAmount: transfer.usdAmount,
            ngnPerUsdRate: transfer.ngnPerUsdRate,
            newBalanceUsd: updatedAccount.availableBalanceUsd,
            reference: transfer.nombaOrderId || transfer.nombaTxRef,
            timestamp: transfer.updatedAt,
          })
          .then((res) =>
            console.log(`[spree-email] sent payment receipt to ${updatedAccount.email} (resend=${res.id})`)
          )
          .catch((err) =>
            console.error('[spree-email] payment receipt failed:', err instanceof Error ? err.message : err)
          );
      } else if (transfer.status === 'FUNDS_RELEASED' || transfer.status === 'TRANSFER_REFUNDED') {
        void this.email
          .sendRefundReceiptEmail({
            to: updatedAccount.email,
            recipientName: updatedAccount.fullName,
            merchantName: transfer.merchantName,
            ngnAmount: transfer.ngnAmount,
            refundedUsd: transfer.usdAmount,
            newBalanceUsd: updatedAccount.availableBalanceUsd,
            reason: transfer.failureReason,
            reference: transfer.nombaOrderId || transfer.nombaTxRef,
            timestamp: transfer.updatedAt,
          })
          .then((res) =>
            console.log(`[spree-email] sent refund receipt to ${updatedAccount.email} (resend=${res.id})`)
          )
          .catch((err) =>
            console.error('[spree-email] refund receipt failed:', err instanceof Error ? err.message : err)
          );
      }
    }

    return {
      transfer,
      account: updatedAccount,
      alreadyFinalized: false,
    };
  }

  async getTransferById(transferId: string): Promise<BankTransferRecord | null> {
    const row = await this.db.get<TransferRow>('SELECT * FROM bank_transfers WHERE id = ?', [
      transferId,
    ]);
    return row ? this.mapTransferRow(row) : null;
  }

  async listFundingHistory(userId: string): Promise<FundingRecord[]> {
    const rows = await this.db.all<FundingRow>(
      'SELECT * FROM funding_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
      [userId]
    );
    return rows.map((r) => this.mapFundingRow(r));
  }

  async listTransferHistory(userId: string): Promise<BankTransferRecord[]> {
    const rows = await this.db.all<TransferRow>(
      'SELECT * FROM bank_transfers WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
      [userId]
    );
    return rows.map((r) => this.mapTransferRow(r));
  }

  async listLedgerEntries(userId: string): Promise<LedgerEntryRecord[]> {
    const rows = await this.db.all<{
      id: string;
      user_id: string;
      entry_type: string;
      amount_usd: number | string;
      balance_bucket: string;
      ref_id: string;
      note: string;
      created_at: string | Date;
    }>('SELECT * FROM ledger_entries WHERE user_id = ? ORDER BY created_at DESC LIMIT 100', [
      userId,
    ]);

    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      entryType: r.entry_type,
      amountUsd: roundUsd(Number(r.amount_usd)),
      balanceBucket: r.balance_bucket,
      refId: r.ref_id,
      note: r.note,
      createdAt: toIso(r.created_at),
    }));
  }

  private mapFundingRow(r: FundingRow): FundingRecord {
    return {
      id: r.id,
      userId: r.user_id,
      depositWalletAddress: r.deposit_wallet_address,
      asset: r.asset,
      cryptoAmount: Number(r.crypto_amount),
      netFundingUsd: roundUsd(Number(r.net_funding_usd)),
      platformFeeUsd: roundUsd(Number(r.platform_fee_usd)),
      totalUsd: roundUsd(Number(r.total_usd)),
      assetPriceUsd: Number(r.asset_price_usd),
      depositSignature: r.deposit_signature,
      explorerUrl: r.explorer_url,
      fundingVaultAddress: r.funding_vault_address,
      treasuryWalletAddress: r.treasury_wallet_address,
      status: r.status,
      createdAt: toIso(r.created_at),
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
      ngnAmount: roundUsd(Number(r.ngn_amount)),
      usdAmount: roundUsd(Number(r.usd_amount)),
      ngnPerUsdRate: Number(r.ngn_per_usd_rate),
      solPriceAtCheckout: Number(r.sol_price_at_checkout),
      solEquivalentAtCheckout: Number(r.sol_equivalent_at_checkout),
      status: r.status,
      nombaTxRef: r.nomba_tx_ref,
      nombaOrderId: r.nomba_order_id,
      nombaProvider: r.nomba_provider,
      senderName: r.sender_name,
      narration: r.narration,
      failureReason: r.failure_reason,
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    };
  }
}
