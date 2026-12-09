import { roundCrypto, roundUsd, SupportedAsset } from '@spree/shared';
import { AppConfig } from '../config.js';
import { CoinGeckoService } from './coingecko.js';
import { LedgerService } from './ledger.js';
import { PajCashAdapter } from './paj.js';
import { fetchDevnetWalletBalances, sweepGeneratedWalletSplit } from './solana.js';

const MIN_DEPOSIT_USD = 0.5;

/**
 * Automatic background watcher for Spree:
 * 1) Watches every user's generated Solana deposit wallet for incoming USDC, USDT, or SOL.
 *    When >= $0.50 lands, automatically sweeps it into the hot wallet (taking the 0.5% fee)
 *    and credits the user's Spree balance: zero "Claim" button needed.
 * 2) Polls PAJ Cash for any TRANSFER_PENDING orders so receipts flip to TRANSFER_SUCCESS
 *    (or auto-refund on FAILED) automatically even when running on localhost without ngrok.
 */
export class BackgroundWatcher {
  private timer: NodeJS.Timeout | null = null;
  private pendingTimer: NodeJS.Timeout | null = null;
  private isTicking = false;
  private isSyncingPending = false;
  private readonly activeSweeps = new Set<string>();

  constructor(
    private readonly config: AppConfig,
    private readonly coingecko: CoinGeckoService,
    private readonly ledger: LedgerService,
    private readonly paj: PajCashAdapter | null
  ) { }

  start(intervalMs = 12_000, pendingIntervalMs = 5_000): void {
    if (this.timer) return;
    console.log(
      `[spree-watcher] auto-watching generated Solana wallets (USDC/USDT/SOL) every ${intervalMs / 1000}s & pending PAJ orders every ${pendingIntervalMs / 1000}s`
    );
    this.timer = setInterval(() => {
      void this.tick();
    }, intervalMs);
    // Pending payouts get their own fast loop so a missed PAJ webhook never adds ~60s
    this.pendingTimer = setInterval(() => {
      void this.syncPendingSafely();
    }, pendingIntervalMs);
    // Run an initial check shortly after startup
    setTimeout(() => void this.tick(), 3_000);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.pendingTimer) {
      clearInterval(this.pendingTimer);
      this.pendingTimer = null;
    }
  }

  private async syncPendingSafely(): Promise<void> {
    if (this.isSyncingPending) return;
    this.isSyncingPending = true;
    try {
      await this.syncPendingPajOrders();
    } catch (err) {
      console.error('[spree-watcher] pending sync error:', err instanceof Error ? err.message : err);
    } finally {
      this.isSyncingPending = false;
    }
  }

  private computeNetFromGrossUsd(grossUsd: number): {
    netFundingUsd: number;
    platformFeeUsd: number;
  } {
    // 1% deposit fee deducted from incoming deposit; remaining 99% credits spending balance.
    const feeRate = this.config.platformFeeBps / 10_000;
    const platformFeeUsd = roundUsd(Math.max(0.01, grossUsd * feeRate));
    const netFundingUsd = roundUsd(Math.max(0, grossUsd - platformFeeUsd));
    return { netFundingUsd, platformFeeUsd };
  }

  async tick(): Promise<void> {
    if (this.isTicking) return;
    this.isTicking = true;
    try {
      await this.scanUserDeposits();
    } catch (err) {
      console.error('[spree-watcher] tick error:', err instanceof Error ? err.message : err);
    } finally {
      this.isTicking = false;
    }
  }

  async scanDepositAddress(depositAddress: string): Promise<boolean> {
    const user = await this.ledger.getUserByDepositAddress(depositAddress);
    if (!user) return false;
    const prices = await this.fetchLivePrices();
    if (!prices) return false;
    await this.scanSingleUser(user, prices);
    return true;
  }

  private async fetchLivePrices(): Promise<{ sol: number; usdc: number; usdt: number } | null> {
    try {
      const { data } = await this.coingecko.getSimplePrices();
      return {
        sol: Number(data.solana?.usd ?? 180),
        usdc: Number(data['usd-coin']?.usd ?? 1),
        usdt: Number(data.tether?.usd ?? 1),
      };
    } catch {
      return null;
    }
  }

  private async scanUserDeposits(): Promise<void> {
    const users = await this.ledger.listAllUserRows();
    if (users.length === 0) return;

    const prices = await this.fetchLivePrices();
    if (!prices) return;

    for (const user of users) {
      await this.scanSingleUser(user, prices);
    }
  }

  private async scanSingleUser(
    user: {
      id: string;
      email: string;
      deposit_wallet_address: string;
      deposit_secret_encrypted: string;
    },
    prices: { sol: number; usdc: number; usdt: number }
  ): Promise<void> {
    if (this.activeSweeps.has(user.id)) return;
    this.activeSweeps.add(user.id);
    try {
      const balances = await fetchDevnetWalletBalances(this.config, user.deposit_wallet_address);

      const candidates: Array<{ asset: SupportedAsset; amount: number; priceUsd: number }> = [
        { asset: 'USDC', amount: balances.usdc, priceUsd: prices.usdc },
        { asset: 'USDT', amount: balances.usdt, priceUsd: prices.usdt },
        { asset: 'SOL', amount: balances.sol, priceUsd: prices.sol },
      ];

      for (const item of candidates) {
        if (item.amount <= 0) continue;
        // If no hot wallet sponsors SOL gas, leave tiny 0.00002 SOL tx fee buffer
        const sweepableAmount =
          item.asset === 'SOL' && !this.config.hotWalletSecret
            ? Math.max(0, item.amount - 0.00002)
            : item.amount;

        const grossUsd = roundUsd(sweepableAmount * item.priceUsd);
        if (grossUsd < MIN_DEPOSIT_USD) continue;

        const { netFundingUsd, platformFeeUsd } = this.computeNetFromGrossUsd(grossUsd);
        if (netFundingUsd <= 0) continue;

        const feeRate = this.config.platformFeeBps / 10_000;
        const feeCrypto = roundCrypto(sweepableAmount * feeRate, 6);
        const netCrypto = roundCrypto(Math.max(0, sweepableAmount - feeCrypto), 6);
        if (netCrypto <= 0) continue;

        console.log(
          `[spree-watcher] detected ${item.amount} ${item.asset} ($${grossUsd}) in ${user.email}'s wallet: auto-sweeping (1% deposit fee)...`
        );

        const swept = await sweepGeneratedWalletSplit(this.config, {
          encryptedSecretKey: user.deposit_secret_encrypted,
          asset: item.asset,
          netCryptoAmount: netCrypto,
          feeCryptoAmount: feeCrypto,
        });

        await this.ledger.recordConfirmedDeposit({
          userId: user.id,
          asset: item.asset,
          netFundingUsd,
          platformFeeUsd,
          assetPriceUsd: item.priceUsd,
          depositSignature: swept.signature,
          explorerUrl: swept.explorerUrl,
        });

        console.log(
          `[spree-watcher] auto-credited $${netFundingUsd.toFixed(2)} (deducted $${platformFeeUsd.toFixed(2)} deposit fee) to ${user.email} | tx=${swept.signature}`
        );
      }
    } catch (err) {
      console.error(
        `[spree-watcher] sweep error for ${user.email}:`,
        err instanceof Error ? err.message : err
      );
    } finally {
      this.activeSweeps.delete(user.id);
    }
  }

  private async syncPendingPajOrders(): Promise<void> {
    if (!this.paj) return;
    if (!(await this.paj.hasActiveSession())) return;

    const pending = await this.ledger.listPendingTransfers();
    for (const transfer of pending) {
      if (!transfer.nombaOrderId || transfer.nombaOrderId.startsWith('nmb_sim_')) continue;
      try {
        const { status: pajStatus } = await this.paj.fetchOrderStatus(transfer.nombaOrderId);
        if (pajStatus === 'COMPLETED') {
          await this.ledger.reconcileNombaWebhook({
            nombaTxRef: transfer.nombaOrderId,
            eventType: 'payout_success',
          });
          console.log(`[spree-watcher] PAJ order ${transfer.nombaOrderId} COMPLETED: settled!`);
        } else if (pajStatus === 'FAILED' || pajStatus === 'ERROR') {
          await this.ledger.reconcileNombaWebhook({
            nombaTxRef: transfer.nombaOrderId,
            eventType: 'payout_refund',
            reason: 'PAJ payout failed: USD balance restored automatically',
          });
          console.log(`[spree-watcher] PAJ order ${transfer.nombaOrderId} FAILED: auto-refunded!`);
        }
      } catch {
        // Retry on next tick
      }
    }
  }
}
