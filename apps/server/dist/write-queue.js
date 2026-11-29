import { logger } from "./logger.js";
const closingAccounts = new Set();
class AccountQueue {
    high = [];
    low = [];
    running = false;
    enqueue(priority, task) {
        return new Promise((resolve, reject) => {
            const item = {
                task: task,
                resolve: resolve,
                reject,
            };
            if (priority === "high") {
                this.high.push(item);
            }
            else {
                this.low.push(item);
            }
            if (!this.running) {
                void this.drain();
            }
        });
    }
    discardPending() {
        const dropped = [...this.high, ...this.low];
        this.high = [];
        this.low = [];
        for (const item of dropped) {
            item.resolve(undefined);
        }
    }
    async drain() {
        if (this.running)
            return;
        this.running = true;
        try {
            while (this.high.length > 0 || this.low.length > 0) {
                const next = this.high.shift() ?? this.low.shift();
                if (!next)
                    break;
                try {
                    const result = await next.task();
                    next.resolve(result);
                }
                catch (err) {
                    logger.error({ err }, "Account write queue task failed");
                    next.reject(err);
                }
            }
        }
        finally {
            this.running = false;
        }
    }
}
const queues = new Map();
export function markAccountClosing(accountId, closing) {
    if (closing) {
        closingAccounts.add(accountId);
    }
    else {
        closingAccounts.delete(accountId);
    }
}
export function isAccountClosing(accountId) {
    return closingAccounts.has(accountId);
}
export function discardAccountWrites(accountId) {
    closingAccounts.add(accountId);
    const q = queues.get(accountId);
    if (q) {
        q.discardPending();
        queues.delete(accountId);
    }
}
export function enqueueAccountWrite(accountId, priority, task) {
    if (closingAccounts.has(accountId)) {
        return Promise.resolve(undefined);
    }
    let q = queues.get(accountId);
    if (!q) {
        q = new AccountQueue();
        queues.set(accountId, q);
    }
    return q.enqueue(priority, async () => {
        if (closingAccounts.has(accountId)) {
            return undefined;
        }
        return task();
    });
}
