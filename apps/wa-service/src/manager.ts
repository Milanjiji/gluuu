import fs from "node:fs";
import path from "node:path";
import { BaileysInstance } from "./baileys-instance";
import {
  getAccounts,
  getAccount,
  upsertAccount,
  deleteAccount as dbDeleteAccount,
  purgeAllData as dbPurgeAll,
  resetAccountStatusesOnStartup,
  mapAccountStatusToUI,
} from "./db";
import { logger } from "./logger";
import type { WhatsAppAccount } from "./types";

const DATA_DIR = path.resolve(process.cwd(), ".data");
const AUTH_DIR = path.join(DATA_DIR, "auth");

export class WhatsAppManager {
  private instances = new Map<string, BaileysInstance>();

  public init() {
    // Honest status on startup: reset stored states to idle in SQLite before connecting
    resetAccountStatusesOnStartup();

    const accounts = getAccounts();
    logger.info({ count: accounts.length }, "Initializing WhatsApp manager with existing accounts");

    if (accounts.length === 0) {
      const defaultId = "primary";
      upsertAccount({
        id: defaultId,
        name: "WhatsApp Primary",
        status: "idle",
      });
      this.instances.set(defaultId, new BaileysInstance(defaultId));
    } else {
      for (const acc of accounts) {
        this.instances.set(acc.id, new BaileysInstance(acc.id));
      }
    }

    // Auto-connect linked accounts with saved creds sequentially
    this.autoConnectLinkedAccounts();
  }

  private async autoConnectLinkedAccounts() {
    const accounts = getAccounts();
    const linkedAccounts = accounts.filter((acc) => {
      if (acc.status === "unlinked") return false;
      const inst = this.getInstance(acc.id);
      return inst.hasCreds();
    });

    if (linkedAccounts.length === 0) {
      logger.info("No accounts with saved credentials to auto-connect on startup");
      return;
    }

    logger.info(
      { count: linkedAccounts.length },
      "Auto-connecting linked accounts on startup sequentially"
    );

    for (const acc of linkedAccounts) {
      const inst = this.getInstance(acc.id);
      try {
        await inst.connect({ reason: "startup" });
      } catch (err) {
        logger.error({ err, accountId: acc.id }, "Auto-connect failed on startup");
      }
      // 1 to 2 second gap between accounts
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }

  public async connectIfIdleWithCreds(
    accountId: string,
    reason: "startup" | "sse-attach" | "send-recovery" | "manual" = "sse-attach"
  ): Promise<void> {
    const inst = this.getInstance(accountId);
    if (inst.status === "idle" && inst.hasCreds()) {
      logger.info({ accountId, reason }, `Account is ${inst.status} with creds, triggering auto-connect on ${reason}`);
      inst.connect({ reason }).catch((err) => {
        logger.error({ err, accountId, reason }, `Auto-connect on ${reason} failed`);
      });
    }
  }

  public async connectAllIdleWithCreds(
    reason: "startup" | "sse-attach" | "send-recovery" | "manual" = "sse-attach"
  ): Promise<void> {
    const accounts = getAccounts();
    for (const acc of accounts) {
      if (acc.status !== "unlinked") {
        await this.connectIfIdleWithCreds(acc.id, reason);
      }
    }
  }

  public getInstance(id: string): BaileysInstance {
    let inst = this.instances.get(id);
    if (!inst) {
      inst = new BaileysInstance(id);
      this.instances.set(id, inst);
    }
    return inst;
  }

  public listAccounts(): WhatsAppAccount[] {
    const accounts = getAccounts();
    return accounts.map((acc) => {
      const inst = this.instances.get(acc.id);
      if (inst) {
        const honestStatus = inst.status;
        return {
          ...acc,
          status: honestStatus,
          uiStatus: mapAccountStatusToUI(honestStatus),
          qr: honestStatus === "qr" ? inst.getCurrentQR() : null,
        };
      }
      return acc;
    });
  }

  public getAccount(id: string): WhatsAppAccount | null {
    const acc = getAccount(id);
    if (!acc) return null;
    const inst = this.instances.get(id);
    if (inst) {
      const honestStatus = inst.status;
      return {
        ...acc,
        status: honestStatus,
        uiStatus: mapAccountStatusToUI(honestStatus),
        qr: honestStatus === "qr" ? inst.getCurrentQR() : null,
      };
    }
    return acc;
  }

  public createAccount(name: string): WhatsAppAccount {
    const id = `inst_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    upsertAccount({
      id,
      name: name || "WhatsApp Account",
      status: "idle",
    });
    this.instances.set(id, new BaileysInstance(id));
    return this.getAccount(id)!;
  }

  public async connect(
    id: string,
    forceNewQR = false,
    reason: "startup" | "sse-attach" | "send-recovery" | "manual" = "manual"
  ): Promise<WhatsAppAccount> {
    const inst = this.getInstance(id);
    return inst.connect({ forceNewQR, reason });
  }

  public disconnect(id: string): boolean {
    const inst = this.instances.get(id);
    if (inst) {
      return inst.disconnect();
    }
    return false;
  }

  public async unlink(id: string): Promise<boolean> {
    const inst = this.instances.get(id);
    if (inst) {
      await inst.unlink();
      this.instances.delete(id);
      return true;
    }
    dbDeleteAccount(id);
    return true;
  }

  public async purgeAll(): Promise<boolean> {
    logger.info("Executing safe purgeAll across all WhatsApp instances");
    // 1. Teardown all sockets cleanly
    for (const inst of this.instances.values()) {
      inst.cleanupSocket();
    }
    this.instances.clear();

    // 2. Wipe disk directories
    if (fs.existsSync(AUTH_DIR)) {
      try {
        fs.rmSync(AUTH_DIR, { recursive: true, force: true });
        fs.mkdirSync(AUTH_DIR, { recursive: true });
      } catch (err) {
        logger.error({ err }, "Error wiping auth directory during purgeAll");
      }
    }

    const mediaDir = path.join(DATA_DIR, "media");
    if (fs.existsSync(mediaDir)) {
      try {
        fs.rmSync(mediaDir, { recursive: true, force: true });
      } catch (err) {
        logger.error({ err }, "Error wiping media directory during purgeAll");
      }
    }

    // 3. Purge SQLite
    dbPurgeAll();

    // 4. Create single clean default instance
    const defaultId = "primary";
    upsertAccount({
      id: defaultId,
      name: "WhatsApp Primary",
      status: "idle",
    });
    this.instances.set(defaultId, new BaileysInstance(defaultId));

    return true;
  }
}

export const manager = new WhatsAppManager();
