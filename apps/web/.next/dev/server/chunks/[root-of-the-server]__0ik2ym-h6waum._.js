module.exports = [
"[externals]/crypto [external] (crypto, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("crypto", () => require("crypto"));

module.exports = mod;
}),
"[externals]/next/dist/compiled/@opentelemetry/api [external] (next/dist/compiled/@opentelemetry/api, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/compiled/@opentelemetry/api", () => require("next/dist/compiled/@opentelemetry/api"));

module.exports = mod;
}),
"[externals]/next/dist/compiled/next-server/app-page-turbo.runtime.dev.js [external] (next/dist/compiled/next-server/app-page-turbo.runtime.dev.js, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/compiled/next-server/app-page-turbo.runtime.dev.js", () => require("next/dist/compiled/next-server/app-page-turbo.runtime.dev.js"));

module.exports = mod;
}),
"[externals]/next/dist/compiled/next-server/app-route-turbo.runtime.dev.js [external] (next/dist/compiled/next-server/app-route-turbo.runtime.dev.js, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/compiled/next-server/app-route-turbo.runtime.dev.js", () => require("next/dist/compiled/next-server/app-route-turbo.runtime.dev.js"));

module.exports = mod;
}),
"[externals]/next/dist/server/app-render/work-async-storage.external.js [external] (next/dist/server/app-render/work-async-storage.external.js, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/app-render/work-async-storage.external.js", () => require("next/dist/server/app-render/work-async-storage.external.js"));

module.exports = mod;
}),
"[externals]/next/dist/server/app-render/work-unit-async-storage.external.js [external] (next/dist/server/app-render/work-unit-async-storage.external.js, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/app-render/work-unit-async-storage.external.js", () => require("next/dist/server/app-render/work-unit-async-storage.external.js"));

module.exports = mod;
}),
"[externals]/next/dist/server/runtime-reacts.external.js [external] (next/dist/server/runtime-reacts.external.js, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/runtime-reacts.external.js", () => require("next/dist/server/runtime-reacts.external.js"));

module.exports = mod;
}),
"[externals]/next/dist/shared/lib/no-fallback-error.external.js [external] (next/dist/shared/lib/no-fallback-error.external.js, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/shared/lib/no-fallback-error.external.js", () => require("next/dist/shared/lib/no-fallback-error.external.js"));

module.exports = mod;
}),
"[externals]/node:stream [external] (node:stream, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("node:stream", () => require("node:stream"));

module.exports = mod;
}),
"[externals]/path [external] (path, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("path", () => require("path"));

module.exports = mod;
}),
"[project]/apps/web/app/api/whatsapp/events/route.ts [app-route] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "GET",
    ()=>GET
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$proxy$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/apps/web/lib/whatsapp/proxy.ts [app-route] (ecmascript)");
;
async function GET(request) {
    const reqUrl = new URL(request.url);
    const search = reqUrl.search || "";
    try {
        const url = `${(0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$proxy$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getWaServiceUrl"])()}/events${search}`;
        const upstream = await fetch(url, {
            headers: {
                "x-wa-secret": (0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$proxy$2e$ts__$5b$app$2d$route$5d$__$28$ecmascript$29$__["getWaSecret"])()
            },
            cache: "no-store"
        });
        if (!upstream.ok || !upstream.body) {
            return new Response("Service unavailable", {
                status: 503
            });
        }
        return new Response(upstream.body, {
            headers: {
                "Content-Type": "text/event-stream",
                "Cache-Control": "no-cache, no-transform",
                Connection: "keep-alive",
                "X-Accel-Buffering": "no"
            }
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return new Response(`WhatsApp service not running: ${msg}`, {
            status: 503
        });
    }
}
}),
"[project]/apps/web/lib/whatsapp/proxy.ts [app-route] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "getWaSecret",
    ()=>getWaSecret,
    "getWaServiceUrl",
    ()=>getWaServiceUrl,
    "proxyToService",
    ()=>proxyToService
]);
function getWaServiceUrl() {
    const raw = process.env.WA_SERVICE_URL?.trim();
    if (raw) return raw.replace(/\/+$/, "");
    if ("TURBOPACK compile-time truthy", 1) {
        const port = process.env.WA_PORT || "4001";
        return `http://127.0.0.1:${port}`;
    }
    //TURBOPACK unreachable
    ;
}
function getWaSecret() {
    const secret = process.env.WA_SECRET?.trim();
    if (secret) return secret;
    if ("TURBOPACK compile-time truthy", 1) {
        return "gluuu_secret_wa_service_2026";
    }
    //TURBOPACK unreachable
    ;
}
async function proxyToService(subpath, req, overrideOptions) {
    let baseUrl = "";
    try {
        baseUrl = getWaServiceUrl();
        const waSecret = getWaSecret();
        const url = `${baseUrl}${subpath}`;
        const headers = new Headers(overrideOptions?.headers || (req ? req.headers : undefined));
        headers.set("x-wa-secret", waSecret);
        const contentType = req?.headers.get("content-type") || "";
        let body = overrideOptions?.body;
        const isMultipart = contentType.includes("multipart/form-data");
        if (body === undefined && req && (req.method === "POST" || req.method === "PUT" || req.method === "PATCH")) {
            if (isMultipart) {
                body = req.body;
            } else {
                try {
                    body = await req.text();
                } catch  {
                    body = null;
                }
            }
        }
        const res = await fetch(url, {
            method: overrideOptions?.method || req?.method || "GET",
            headers,
            body,
            cache: "no-store",
            // @ts-expect-error duplex is required for streaming request body in Node fetch
            duplex: isMultipart ? "half" : undefined,
            signal: req?.signal
        });
        const isBinaryOrStream = res.ok && res.headers.get("Content-Type") && !res.headers.get("Content-Type")?.includes("application/json") && !res.headers.get("Content-Type")?.includes("text/");
        if (isBinaryOrStream && res.body) {
            const responseHeaders = new Headers();
            const ct = res.headers.get("Content-Type");
            if (ct) responseHeaders.set("Content-Type", ct);
            const cl = res.headers.get("Content-Length");
            if (cl) responseHeaders.set("Content-Length", cl);
            const cd = res.headers.get("Content-Disposition");
            if (cd) responseHeaders.set("Content-Disposition", cd);
            const cc = res.headers.get("Cache-Control");
            if (cc) responseHeaders.set("Cache-Control", cc);
            return new Response(res.body, {
                status: res.status,
                headers: responseHeaders
            });
        }
        const data = await res.text();
        return new Response(data, {
            status: res.status,
            headers: {
                "Content-Type": res.headers.get("Content-Type") || "application/json"
            }
        });
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return Response.json({
            success: false,
            error: `WhatsApp service unreachable${baseUrl ? ` at ${baseUrl}` : ""}. Run 'npm run dev:all' or 'npm run dev:wa'. (${message})`
        }, {
            status: 503
        });
    }
}
}),
];

//# sourceMappingURL=%5Broot-of-the-server%5D__0ik2ym-h6waum._.js.map