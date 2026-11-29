import fs from "node:fs";
import path from "node:path";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import pino from "pino";
import "./env.js";
const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === "production";
const REDACTED_KEYS = new Set([
    "mediaKey",
    "fileEncSha256",
    "fileSha256",
    "encHandle",
    "directPath",
    "initialHistBootstrapInlinePayload",
    "enc",
    "ephemeral",
    "eIdent",
    "eSkeyVal",
    "eSkeySig",
    "creds",
    "keys",
    "node",
    "helloMsg",
]);
const NOISE_PATTERNS = [
    "got history notification",
    /\bresyncing\s/i,
    /\brestored state of\s/i,
    /\bsynced\s.*\sto v/i,
    "injecting new app state sync keys",
    "app state sync key arrived",
    "archive setting updated",
    "identity changed",
    "Buffer timeout reached",
];
function isNoiseMessage(msg) {
    if (!msg)
        return false;
    const lower = msg.toLowerCase();
    for (const pat of NOISE_PATTERNS) {
        if (typeof pat === "string") {
            if (lower.includes(pat.toLowerCase()))
                return true;
        }
        else if (pat.test(msg)) {
            return true;
        }
    }
    return false;
}
export function truncateString(str) {
    if (str.length <= 300)
        return str;
    return `${str.slice(0, 120)}...[${str.length} chars]`;
}
export function cleanErrorStack(stack) {
    if (!stack)
        return undefined;
    const lines = stack
        .split("\n")
        .filter((line) => !line.includes("node_modules"))
        .slice(0, 5);
    return truncateString(lines.join("\n"));
}
function sanitizeValue(val, depth = 0, seen) {
    if (val === null || val === undefined)
        return val;
    if (typeof val === "string")
        return truncateString(val);
    if (typeof val === "number" || typeof val === "boolean")
        return val;
    if (typeof val === "bigint")
        return val.toString();
    if (Buffer.isBuffer(val) || val instanceof Uint8Array) {
        return `[Buffer ${val.byteLength} bytes]`;
    }
    if (val instanceof Error) {
        return {
            name: val.name,
            message: truncateString(val.message || ""),
            ...(val.stack ? { stack: cleanErrorStack(val.stack) } : {}),
            ...("code" in val && val.code !== undefined
                ? { code: val.code }
                : {}),
        };
    }
    if (typeof val !== "object")
        return String(val);
    if (depth >= 5)
        return "[Object]";
    const refs = seen ?? new WeakSet();
    if (refs.has(val))
        return "[Circular]";
    refs.add(val);
    if (Array.isArray(val)) {
        const out = val.slice(0, 20).map((item) => sanitizeValue(item, depth + 1, refs));
        if (val.length > 20)
            out.push(`...[${val.length - 20} more]`);
        return out;
    }
    const record = val;
    const out = {};
    for (const [k, v] of Object.entries(record)) {
        if (REDACTED_KEYS.has(k)) {
            out[k] = "[redacted]";
        }
        else {
            out[k] = sanitizeValue(v, depth + 1, refs);
        }
    }
    return out;
}
// Deduplicate identical warnings per (accountId, msg) within 60 seconds
const warnDedup = new Map();
const WARN_DEDUP_WINDOW_MS = 60_000;
function checkWarnDedup(accountId, msg) {
    const key = `${accountId || ""}:${msg}`;
    const now = Date.now();
    const entry = warnDedup.get(key);
    if (!entry) {
        warnDedup.set(key, { lastLoggedAt: now, suppressed: 0 });
        if (warnDedup.size > 1000) {
            const oldest = warnDedup.keys().next().value;
            if (oldest)
                warnDedup.delete(oldest);
        }
        return { emit: true, suffix: "" };
    }
    if (now - entry.lastLoggedAt < WARN_DEDUP_WINDOW_MS) {
        entry.suppressed += 1;
        return { emit: false, suffix: "" };
    }
    const suffix = entry.suppressed > 0 ? ` (repeated ${entry.suppressed} times)` : "";
    entry.lastLoggedAt = now;
    entry.suppressed = 0;
    return { emit: true, suffix };
}
// Rotating file stream (~5 MB) for development app logs
function createRotatingFileStream() {
    if (isProd)
        return null;
    const logDir = path.resolve(__dirname, "..", "logs");
    const logFile = path.join(logDir, "wa.log");
    const maxBytes = 5 * 1024 * 1024;
    try {
        fs.mkdirSync(logDir, { recursive: true });
    }
    catch {
        return null;
    }
    let currentSize = 0;
    try {
        if (fs.existsSync(logFile)) {
            currentSize = fs.statSync(logFile).size;
        }
    }
    catch { }
    let stream = fs.createWriteStream(logFile, { flags: "a" });
    return new Writable({
        write(chunk, _encoding, callback) {
            const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
            if (currentSize + buf.length > maxBytes) {
                try {
                    stream.end();
                    const rotated = `${logFile}.1`;
                    if (fs.existsSync(rotated))
                        fs.unlinkSync(rotated);
                    if (fs.existsSync(logFile))
                        fs.renameSync(logFile, rotated);
                    stream = fs.createWriteStream(logFile, { flags: "a" });
                    currentSize = 0;
                }
                catch {
                    // Ignore rotation errors
                }
            }
            currentSize += buf.length;
            stream.write(buf, callback);
        },
    });
}
function buildDevPrettyStream() {
    try {
        const pinoPretty = require("pino-pretty");
        return pinoPretty({
            colorize: true,
            singleLine: true,
            translateTime: "HH:MM:ss",
            ignore: "pid,hostname,module",
            messageFormat: (log, messageKey) => {
                const acc = typeof log.accountId === "string" ? `[${log.accountId.slice(-6)}] ` : "";
                const msg = typeof log[messageKey] === "string" ? log[messageKey] : "";
                return `${acc}${msg}`;
            },
            customPrettifiers: {
                accountId: (val) => {
                    const s = String(val ?? "");
                    return s.length > 6 ? s.slice(-6) : s;
                },
            },
        });
    }
    catch {
        return process.stdout;
    }
}
function buildDestination(includeFile) {
    if (isProd)
        return undefined;
    const prettyStream = buildDevPrettyStream();
    const fileStream = includeFile ? createRotatingFileStream() : null;
    if (!fileStream)
        return prettyStream;
    return pino.multistream([
        { level: "trace", stream: prettyStream },
        { level: "trace", stream: fileStream },
    ]);
}
function createConfiguredLogger(level, includeFile) {
    const dest = buildDestination(includeFile);
    const options = {
        level,
        timestamp: pino.stdTimeFunctions.isoTime,
        serializers: {
            err: (err) => sanitizeValue(err),
            error: (err) => sanitizeValue(err),
        },
        hooks: {
            logMethod(inputArgs, method, logLevel) {
                const args = [...inputArgs];
                const firstIsObj = typeof args[0] === "object" && args[0] !== null;
                const msgIdx = firstIsObj ? 1 : 0;
                const rawMsg = typeof args[msgIdx] === "string" ? args[msgIdx] : "";
                // Downgrade known Baileys/app noise to debug
                if (logLevel >= 30 && logLevel <= 40 && isNoiseMessage(rawMsg)) {
                    const currentMin = pino.levels.values[this.level] ?? 30;
                    if (currentMin > 20)
                        return;
                }
                // Deduplicate repeated warnings (same message + accountId within 60s)
                if (logLevel === 40 && rawMsg) {
                    const obj = firstIsObj ? args[0] : undefined;
                    const accId = typeof obj?.accountId === "string" ? obj.accountId : undefined;
                    const { emit, suffix } = checkWarnDedup(accId, rawMsg);
                    if (!emit)
                        return;
                    if (suffix) {
                        args[msgIdx] = `${rawMsg}${suffix}`;
                    }
                }
                // Sanitize, redact, and truncate all arguments
                for (let i = 0; i < args.length; i++) {
                    args[i] = sanitizeValue(args[i]);
                }
                method.apply(this, args);
            },
        },
    };
    return dest ? pino(options, dest) : pino(options);
}
const appLevel = process.env.LOG_LEVEL?.trim() || "info";
const baileysLevel = process.env.BAILEYS_LOG_LEVEL?.trim() || "warn";
export const logger = createConfiguredLogger(appLevel, true);
const baileysBaseLogger = createConfiguredLogger(baileysLevel, true);
export function createBaileysLogger(accountId) {
    return baileysBaseLogger.child({ module: "baileys", accountId });
}
