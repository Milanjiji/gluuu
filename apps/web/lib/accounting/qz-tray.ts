/**
 * Lightweight WebSocket client for QZ Tray (https://qz.io) running on localhost.
 * Allows direct 1-click raw thermal printing (TSPL / ZPL) from the browser.
 */

const QZ_PORTS = ["wss://localhost:8181", "ws://localhost:8182"];

interface QzPendingCall {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
}

class QzClient {
  private ws: WebSocket | null = null;
  private uidCounter = 1;
  private pending = new Map<string, QzPendingCall>();

  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  async connect(): Promise<void> {
    if (this.isConnected()) return;
    if (typeof window === "undefined" || typeof WebSocket === "undefined") {
      throw new Error("WebSocket is not available in this browser.");
    }

    let lastErr: Error | null = null;
    for (const url of QZ_PORTS) {
      try {
        await this.tryOpen(url);
        return;
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error("Could not connect to QZ Tray");
      }
    }
    throw (
      lastErr ??
      new Error("QZ Tray is not running on this computer. Start QZ Tray or turn off Direct Print.")
    );
  }

  private tryOpen(url: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      let settled = false;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          ws.close();
        } catch {}
        reject(new Error("QZ Tray connection timed out."));
      }, 2200);

      ws.onopen = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.ws = ws;
        ws.onmessage = (evt) => this.handleMessage(evt.data);
        ws.onclose = () => {
          this.ws = null;
          for (const [, p] of this.pending) {
            p.reject(new Error("QZ Tray connection closed."));
          }
          this.pending.clear();
        };
        resolve();
      };

      ws.onerror = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(
          new Error("QZ Tray is not running on this computer. Start QZ Tray or turn off Direct Print.")
        );
      };
    });
  }

  private handleMessage(raw: unknown) {
    if (typeof raw !== "string") return;
    try {
      const msg = JSON.parse(raw) as {
        uid?: string;
        result?: unknown;
        error?: string;
      };
      if (!msg.uid) return;
      const entry = this.pending.get(msg.uid);
      if (!entry) return;
      this.pending.delete(msg.uid);
      if (msg.error) {
        entry.reject(new Error(msg.error));
      } else {
        entry.resolve(msg.result);
      }
    } catch {}
  }

  private call(method: string, params: unknown): Promise<unknown> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error("QZ Tray is not connected."));
    }
    const uid = `gluuu-${this.uidCounter++}`;
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        if (this.pending.delete(uid)) {
          reject(new Error(`QZ Tray ${method} timed out.`));
        }
      }, 8000);
      this.pending.set(uid, {
        resolve: (val) => {
          window.clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          window.clearTimeout(timer);
          reject(err);
        },
      });
      this.ws!.send(
        JSON.stringify({
          call: method,
          params,
          uid,
        })
      );
    });
  }

  async listPrinters(): Promise<string[]> {
    await this.connect();
    const res = await this.call("printers.find", {});
    if (Array.isArray(res)) {
      return res.filter((x): x is string => typeof x === "string");
    }
    if (typeof res === "string") return [res];
    return [];
  }

  async printRaw(printerName: string, rawData: string): Promise<void> {
    await this.connect();
    await this.call("print", {
      printer: { name: printerName },
      options: {},
      data: [{ type: "raw", format: "plain", data: rawData }],
    });
  }
}

export const qzClient = new QzClient();
