import { AppConfig } from '../config.js';

interface HeliusWebhookRecord {
  webhookID: string;
  wallet?: string;
  webhookURL: string;
  transactionTypes: string[];
  accountAddresses: string[];
  webhookType: string;
  authHeader?: string;
}

/**
 * Manages Helius Enhanced Webhooks on Solana Mainnet so deposits into any SPREE
 * user's generated deposit address trigger instant (~2s) sweeps & credits.
 */
export class HeliusWebhookService {
  private webhookId: string | null = null;
  private syncedAddresses = new Set<string>();
  private syncChain: Promise<void> = Promise.resolve();

  constructor(private readonly config: AppConfig) {}

  get enabled(): boolean {
    return Boolean(
      this.config.solanaNetwork === 'mainnet-beta' &&
        this.config.heliusApiKey &&
        this.config.heliusWebhookUrl
    );
  }

  get status(): {
    enabled: boolean;
    webhookId: string | null;
    watchedAddresses: number;
    webhookUrl: string | null;
  } {
    return {
      enabled: this.enabled,
      webhookId: this.webhookId,
      watchedAddresses: this.syncedAddresses.size,
      webhookUrl: this.enabled ? this.config.heliusWebhookUrl : null,
    };
  }

  private get expectedAuthHeader(): string {
    return this.config.heliusWebhookSecret
      ? `Bearer ${this.config.heliusWebhookSecret}`
      : '';
  }

  verifyAuthHeader(incomingHeader: string | undefined): boolean {
    if (!this.config.heliusWebhookSecret) return true;
    const raw = (incomingHeader ?? '').trim();
    return (
      raw === this.expectedAuthHeader ||
      raw === this.config.heliusWebhookSecret
    );
  }

  async syncAddresses(addresses: string[]): Promise<void> {
    if (!this.enabled) return;
    const clean = Array.from(new Set(addresses.map((a) => a.trim()).filter(Boolean)));
    if (clean.length === 0) return;

    this.syncChain = this.syncChain
      .then(() => this.performSync(clean))
      .catch((err) => {
        console.error(
          '[spree-helius] webhook sync error:',
          err instanceof Error ? err.message : err
        );
      });
    await this.syncChain;
  }

  async registerAddress(address: string): Promise<void> {
    if (!this.enabled || !address.trim()) return;
    if (this.syncedAddresses.has(address.trim())) return;
    const merged = Array.from(new Set([...this.syncedAddresses, address.trim()]));
    await this.syncAddresses(merged);
  }

  private async performSync(targetAddresses: string[]): Promise<void> {
    const apiKey = encodeURIComponent(this.config.heliusApiKey);
    const listRes = await fetch(`https://api.helius.xyz/v0/webhooks?api-key=${apiKey}`, {
      signal: AbortSignal.timeout(12_000),
    });
    if (!listRes.ok) {
      const text = await listRes.text().catch(() => '');
      throw new Error(`Helius list webhooks HTTP ${listRes.status}: ${text.slice(0, 180)}`);
    }

    const existingList = (await listRes.json()) as HeliusWebhookRecord[];
    const match = Array.isArray(existingList)
      ? existingList.find((w) => w.webhookURL === this.config.heliusWebhookUrl)
      : undefined;

    if (!match) {
      const createRes = await fetch(`https://api.helius.xyz/v0/webhooks?api-key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookURL: this.config.heliusWebhookUrl,
          transactionTypes: ['TRANSFER'],
          accountAddresses: targetAddresses,
          webhookType: 'enhanced',
          ...(this.expectedAuthHeader ? { authHeader: this.expectedAuthHeader } : {}),
        }),
        signal: AbortSignal.timeout(12_000),
      });
      if (!createRes.ok) {
        const text = await createRes.text().catch(() => '');
        throw new Error(`Helius create webhook HTTP ${createRes.status}: ${text.slice(0, 180)}`);
      }
      const created = (await createRes.json()) as HeliusWebhookRecord;
      this.webhookId = created.webhookID;
      this.syncedAddresses = new Set(created.accountAddresses ?? targetAddresses);
      console.log(
        `[spree-helius] created Enhanced Webhook ${this.webhookId} watching ${this.syncedAddresses.size} deposit address(es)`
      );
      return;
    }

    this.webhookId = match.webhookID;
    const merged = Array.from(new Set([...(match.accountAddresses ?? []), ...targetAddresses]));
    const needsAddressUpdate = merged.length !== (match.accountAddresses ?? []).length;
    const needsAuthUpdate =
      Boolean(this.expectedAuthHeader) && match.authHeader !== this.expectedAuthHeader;

    if (!needsAddressUpdate && !needsAuthUpdate) {
      this.syncedAddresses = new Set(merged);
      console.log(
        `[spree-helius] Enhanced Webhook ${this.webhookId} already synced (${this.syncedAddresses.size} address(es))`
      );
      return;
    }

    const updateRes = await fetch(
      `https://api.helius.xyz/v0/webhooks/${encodeURIComponent(match.webhookID)}?api-key=${apiKey}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookURL: this.config.heliusWebhookUrl,
          transactionTypes: ['TRANSFER'],
          accountAddresses: merged,
          webhookType: 'enhanced',
          ...(this.expectedAuthHeader ? { authHeader: this.expectedAuthHeader } : {}),
        }),
        signal: AbortSignal.timeout(12_000),
      }
    );
    if (!updateRes.ok) {
      const text = await updateRes.text().catch(() => '');
      throw new Error(`Helius update webhook HTTP ${updateRes.status}: ${text.slice(0, 180)}`);
    }

    this.syncedAddresses = new Set(merged);
    console.log(
      `[spree-helius] updated Enhanced Webhook ${this.webhookId} -> watching ${this.syncedAddresses.size} address(es)`
    );
  }
}
