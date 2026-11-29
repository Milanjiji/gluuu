import { logger } from "./logger.js";

type Priority = "high" | "low";

interface QueueItem<T> {
  task: () => Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

const closingAccounts = new Set<string>();

class AccountQueue {
  private high: Array<QueueItem<unknown>> = [];
  private low: Array<QueueItem<unknown>> = [];
  private running = false;

  public enqueue<T>(priority: Priority, task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const item: QueueItem<unknown> = {
        task: task as () => Promise<unknown>,
        resolve: resolve as (v: unknown) => void,
        reject,
      };
      if (priority === "high") {
        this.high.push(item);
      } else {
        this.low.push(item);
      }
      if (!this.running) {
        void this.drain();
      }
    });
  }

  public discardPending(): void {
    const dropped = [...this.high, ...this.low];
    this.high = [];
    this.low = [];
    for (const item of dropped) {
      item.resolve(undefined);
    }
  }

  private async drain(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      while (this.high.length > 0 || this.low.length > 0) {
        const next = this.high.shift() ?? this.low.shift();
        if (!next) break;
        try {
          const result = await next.task();
          next.resolve(result);
        } catch (err) {
          logger.error({ err }, "Account write queue task failed");
          next.reject(err);
        }
      }
    } finally {
      this.running = false;
    }
  }
}

const queues = new Map<string, AccountQueue>();

export function markAccountClosing(accountId: string, closing: boolean): void {
  if (closing) {
    closingAccounts.add(accountId);
  } else {
    closingAccounts.delete(accountId);
  }
}

export function isAccountClosing(accountId: string): boolean {
  return closingAccounts.has(accountId);
}

export function discardAccountWrites(accountId: string): void {
  closingAccounts.add(accountId);
  const q = queues.get(accountId);
  if (q) {
    q.discardPending();
    queues.delete(accountId);
  }
}

export function enqueueAccountWrite<T>(
  accountId: string,
  priority: Priority,
  task: () => Promise<T>
): Promise<T> {
  if (closingAccounts.has(accountId)) {
    return Promise.resolve(undefined as T);
  }
  let q = queues.get(accountId);
  if (!q) {
    q = new AccountQueue();
    queues.set(accountId, q);
  }
  return q.enqueue(priority, async () => {
    if (closingAccounts.has(accountId)) {
      return undefined as T;
    }
    return task();
  });
}
