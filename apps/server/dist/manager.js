import { BaileysInstance } from "./baileys-instance.js";
import { getAccounts, getAccount, upsertAccount, deleteAccount as dbDeleteAccount, purgeAllData as dbPurgeAll, resetAccountStatusesOnStartup, mapAccountStatusToUI, } from "./db.js";
import { logger } from "./logger.js";
import { discardAccountWrites, markAccountClosing } from "./write-queue.js";
export class WhatsAppManager {
    instances = new Map();
    orphanCheckTimer = null;
    loggedOrphans = new Set();
    async init() {
        // Honest status on startup: reset stored states to idle in Postgres before connecting
        await resetAccountStatusesOnStartup();
        const accounts = await getAccounts();
        logger.info({ count: accounts.length }, "Initializing WhatsApp manager with existing accounts");
        if (accounts.length === 0) {
            const defaultId = "primary";
            await upsertAccount({
                id: defaultId,
                name: "WhatsApp Primary",
                status: "idle",
            });
            this.instances.set(defaultId, new BaileysInstance(defaultId));
        }
        else {
            for (const acc of accounts) {
                this.instances.set(acc.id, new BaileysInstance(acc.id, acc.status));
            }
        }
        // Safety check at startup and every 5 minutes for orphan sockets
        await this.cleanupOrphanSockets();
        if (!this.orphanCheckTimer) {
            this.orphanCheckTimer = setInterval(() => {
                void this.cleanupOrphanSockets().catch((err) => logger.error({ err }, "Orphan socket cleanup check failed"));
            }, 5 * 60 * 1000);
            this.orphanCheckTimer.unref?.();
        }
        // Auto-connect linked accounts with saved creds sequentially
        void this.autoConnectLinkedAccounts().catch((err) => logger.error({ err }, "autoConnectLinkedAccounts failed"));
    }
    async cleanupOrphanSockets() {
        const accounts = await getAccounts();
        const validIds = new Set(accounts.map((a) => a.id));
        for (const [id, inst] of this.instances.entries()) {
            if (!validIds.has(id)) {
                if (!this.loggedOrphans.has(id)) {
                    this.loggedOrphans.add(id);
                    logger.warn({ accountId: id }, "Ending orphan socket for deleted/missing account");
                }
                markAccountClosing(id, true);
                inst.cleanupSocket();
                discardAccountWrites(id);
                this.instances.delete(id);
            }
        }
    }
    async autoConnectLinkedAccounts() {
        const accounts = await getAccounts();
        const linkedAccounts = [];
        for (const acc of accounts) {
            if (acc.status === "unlinked")
                continue;
            const inst = this.getInstance(acc.id);
            if (await inst.hasCreds()) {
                linkedAccounts.push(acc);
            }
        }
        if (linkedAccounts.length === 0) {
            logger.info("No accounts with saved credentials to auto-connect on startup");
            return;
        }
        logger.info({ count: linkedAccounts.length }, "Auto-connecting linked accounts on startup sequentially");
        for (const acc of linkedAccounts) {
            const inst = this.getInstance(acc.id);
            try {
                await inst.connect({ reason: "startup" });
            }
            catch (err) {
                logger.error({ err, accountId: acc.id }, "Auto-connect failed on startup");
            }
            // 1 to 2 second gap between accounts
            await new Promise((resolve) => setTimeout(resolve, 1500));
        }
    }
    async connectIfIdleWithCreds(accountId, reason = "sse-attach") {
        const inst = this.getInstance(accountId);
        if (inst.status === "idle" && (await inst.hasCreds())) {
            logger.info({ accountId, reason }, `Account is ${inst.status} with creds, triggering auto-connect on ${reason}`);
            inst.connect({ reason }).catch((err) => {
                logger.error({ err, accountId, reason }, `Auto-connect on ${reason} failed`);
            });
        }
    }
    async connectAllIdleWithCreds(reason = "sse-attach") {
        const accounts = await getAccounts();
        for (const acc of accounts) {
            if (acc.status !== "unlinked") {
                await this.connectIfIdleWithCreds(acc.id, reason);
            }
        }
    }
    getInstance(id) {
        let inst = this.instances.get(id);
        if (!inst) {
            inst = new BaileysInstance(id);
            this.instances.set(id, inst);
        }
        return inst;
    }
    async listAccounts() {
        const accounts = await getAccounts();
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
    async getAccount(id) {
        const acc = await getAccount(id);
        if (!acc)
            return null;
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
    async createAccount(name) {
        const id = `inst_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        markAccountClosing(id, false);
        await upsertAccount({
            id,
            name: name || "WhatsApp Account",
            status: "idle",
        });
        this.instances.set(id, new BaileysInstance(id));
        return (await this.getAccount(id));
    }
    async connect(id, forceNewQR = false, reason = "manual") {
        const inst = this.getInstance(id);
        return inst.connect({ forceNewQR, reason });
    }
    async disconnect(id) {
        const inst = this.instances.get(id);
        if (inst) {
            return inst.disconnect();
        }
        return false;
    }
    async unlink(id) {
        markAccountClosing(id, true);
        const inst = this.instances.get(id);
        if (inst) {
            await inst.unlink();
            this.instances.delete(id);
            return true;
        }
        discardAccountWrites(id);
        await dbDeleteAccount(id);
        return true;
    }
    async purgeAll() {
        logger.info("Executing safe purgeAll across all WhatsApp instances");
        // 1-4: Mark closing, cancel timers, remove listeners & end sockets, discard queued writes
        for (const [id, inst] of this.instances.entries()) {
            markAccountClosing(id, true);
            inst.markClosingAndTeardown();
            discardAccountWrites(id);
        }
        this.instances.clear();
        // 5: Delete DB rows
        await dbPurgeAll();
        // 6: Create single clean default instance
        const defaultId = "primary";
        markAccountClosing(defaultId, false);
        await upsertAccount({
            id: defaultId,
            name: "WhatsApp Primary",
            status: "idle",
        });
        this.instances.set(defaultId, new BaileysInstance(defaultId));
        return true;
    }
}
export const manager = new WhatsAppManager();
