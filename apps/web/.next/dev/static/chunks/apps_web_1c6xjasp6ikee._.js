(globalThis["TURBOPACK"] || (globalThis["TURBOPACK"] = [])).push([typeof document === "object" ? document.currentScript : undefined,
"[project]/apps/web/app/whatsapp/page.tsx [app-client] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>WhatsAppManagerPage
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/index.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$header$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/apps/web/components/header.tsx [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$whatsapp$2f$phone$2d$window$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/apps/web/components/whatsapp/phone-window.tsx [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$whatsapp$2f$whatsapp$2d$provider$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/apps/web/components/whatsapp/whatsapp-provider.tsx [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$ui$2f$toast$2d$provider$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/apps/web/components/ui/toast-provider.tsx [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$message$2d$square$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__MessageSquare$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/message-square.mjs [app-client] (ecmascript) <export default as MessageSquare>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$plus$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Plus$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/plus.mjs [app-client] (ecmascript) <export default as Plus>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/refresh-cw.mjs [app-client] (ecmascript) <export default as RefreshCw>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$x$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__X$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/x.mjs [app-client] (ecmascript) <export default as X>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$columns$2d$2$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Columns2$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/columns-2.mjs [app-client] (ecmascript) <export default as Columns2>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$maximize$2d$2$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Maximize2$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/maximize-2.mjs [app-client] (ecmascript) <export default as Maximize2>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$qr$2d$code$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__QrCode$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/qr-code.mjs [app-client] (ecmascript) <export default as QrCode>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$settings$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Settings$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/settings.mjs [app-client] (ecmascript) <export default as Settings>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$trash$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Trash2$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/trash.mjs [app-client] (ecmascript) <export default as Trash2>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$triangle$2d$exclamation$2d$point$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__AlertTriangle$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/triangle-exclamation-point.mjs [app-client] (ecmascript) <export default as AlertTriangle>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$hard$2d$drive$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__HardDrive$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/hard-drive.mjs [app-client] (ecmascript) <export default as HardDrive>");
var __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$media$2d$cache$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/apps/web/lib/whatsapp/media-cache.ts [app-client] (ecmascript)");
;
var _s = __turbopack_context__.k.signature();
"use client";
;
;
;
;
;
;
;
function WhatsAppManagerPage() {
    _s();
    const [instances, setInstances] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])([]);
    const [isLoading, setIsLoading] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(true);
    const [isCreateModalOpen, setIsCreateModalOpen] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [newInstanceName, setNewInstanceName] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])("");
    const toast = (0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$ui$2f$toast$2d$provider$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useToast"])();
    // Settings dropdown & purge states
    const [isSettingsOpen, setIsSettingsOpen] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [isPurgeModalOpen, setIsPurgeModalOpen] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [isPurging, setIsPurging] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [mediaUsageMB, setMediaUsageMB] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])("0.0");
    const [isClearingMedia, setIsClearingMedia] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const settingsRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    // Split-window layout states (persisted via localStorage)
    const [splitRatio, setSplitRatio] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])({
        "WhatsAppManagerPage.useState": ()=>{
            if ("TURBOPACK compile-time truthy", 1) {
                try {
                    const savedRatio = localStorage.getItem("gluuu_wa_split_ratio");
                    if (savedRatio !== null) {
                        const val = parseFloat(savedRatio);
                        if (!isNaN(val) && val >= 20 && val <= 80) return val;
                    }
                } catch  {}
            }
            return 50;
        }
    }["WhatsAppManagerPage.useState"]);
    const [showRightPane, setShowRightPane] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])({
        "WhatsAppManagerPage.useState": ()=>{
            if ("TURBOPACK compile-time truthy", 1) {
                try {
                    const savedShowRight = localStorage.getItem("gluuu_wa_show_right_pane");
                    if (savedShowRight !== null) return savedShowRight === "true";
                } catch  {}
            }
            return true;
        }
    }["WhatsAppManagerPage.useState"]);
    const [isDragging, setIsDragging] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const containerRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const splitRatioRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(splitRatio);
    // Sync splitRatioRef
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "WhatsAppManagerPage.useEffect": ()=>{
            splitRatioRef.current = splitRatio;
        }
    }["WhatsAppManagerPage.useEffect"], [
        splitRatio
    ]);
    const updateShowRightPane = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "WhatsAppManagerPage.useCallback[updateShowRightPane]": (show)=>{
            setShowRightPane(show);
            try {
                localStorage.setItem("gluuu_wa_show_right_pane", String(show));
            } catch  {}
        }
    }["WhatsAppManagerPage.useCallback[updateShowRightPane]"], []);
    const updateSplitRatio = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "WhatsAppManagerPage.useCallback[updateSplitRatio]": (ratio)=>{
            setSplitRatio(ratio);
            splitRatioRef.current = ratio;
            try {
                localStorage.setItem("gluuu_wa_split_ratio", String(ratio));
            } catch  {}
        }
    }["WhatsAppManagerPage.useCallback[updateSplitRatio]"], []);
    const triggerToast = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "WhatsAppManagerPage.useCallback[triggerToast]": (msg)=>{
            const lower = msg.toLowerCase();
            const variant = lower.includes("fail") || lower.includes("error") || lower.includes("large") ? "error" : "success";
            toast.show({
                title: msg,
                variant
            });
        }
    }["WhatsAppManagerPage.useCallback[triggerToast]"], [
        toast
    ]);
    // Close settings dropdown on click outside
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "WhatsAppManagerPage.useEffect": ()=>{
            const handleClickOutside = {
                "WhatsAppManagerPage.useEffect.handleClickOutside": (event)=>{
                    if (settingsRef.current && !settingsRef.current.contains(event.target)) {
                        setIsSettingsOpen(false);
                    }
                }
            }["WhatsAppManagerPage.useEffect.handleClickOutside"];
            if (isSettingsOpen) {
                document.addEventListener("mousedown", handleClickOutside);
            }
            return ({
                "WhatsAppManagerPage.useEffect": ()=>{
                    document.removeEventListener("mousedown", handleClickOutside);
                }
            })["WhatsAppManagerPage.useEffect"];
        }
    }["WhatsAppManagerPage.useEffect"], [
        isSettingsOpen
    ]);
    // Track downloaded media cache usage in settings
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "WhatsAppManagerPage.useEffect": ()=>{
            const refreshUsage = {
                "WhatsAppManagerPage.useEffect.refreshUsage": ()=>{
                    (0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$media$2d$cache$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["getMediaCacheUsage"])().then({
                        "WhatsAppManagerPage.useEffect.refreshUsage": (res)=>setMediaUsageMB(res.totalMB)
                    }["WhatsAppManagerPage.useEffect.refreshUsage"]).catch({
                        "WhatsAppManagerPage.useEffect.refreshUsage": ()=>{}
                    }["WhatsAppManagerPage.useEffect.refreshUsage"]);
                }
            }["WhatsAppManagerPage.useEffect.refreshUsage"];
            refreshUsage();
            window.addEventListener("wa:media-cache-updated", refreshUsage);
            return ({
                "WhatsAppManagerPage.useEffect": ()=>window.removeEventListener("wa:media-cache-updated", refreshUsage)
            })["WhatsAppManagerPage.useEffect"];
        }
    }["WhatsAppManagerPage.useEffect"], []);
    const handleClearDownloadedMedia = async ()=>{
        setIsClearingMedia(true);
        try {
            await (0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$media$2d$cache$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["clearMediaCache"])();
            setMediaUsageMB("0.0");
            triggerToast("Downloaded media cache cleared");
        } catch  {
            triggerToast("Failed to clear media cache");
        } finally{
            setIsClearingMedia(false);
        }
    };
    // Purge all data & sessions completely
    const handlePurgeAllData = async ()=>{
        setIsPurging(true);
        try {
            const res = await fetch("/api/whatsapp/purge", {
                method: "POST"
            });
            const data = await res.json();
            if (data.success) {
                setIsPurgeModalOpen(false);
                triggerToast("Complete sync wiped! WhatsApp reset to clean state.");
                try {
                    localStorage.removeItem("gluuu_wa_show_right_pane");
                    localStorage.removeItem("gluuu_wa_split_ratio");
                } catch  {}
                setShowRightPane(false);
                setSplitRatio(50);
                await fetchInstances();
            } else {
                triggerToast(data.error || "Failed to purge WhatsApp data");
            }
        } catch  {
            triggerToast("Failed to purge WhatsApp data");
        } finally{
            setIsPurging(false);
        }
    };
    // Fetch all instances
    const fetchInstances = async ()=>{
        try {
            const res = await fetch("/api/whatsapp/instances");
            const data = await res.json();
            if (data.success && Array.isArray(data.instances)) {
                setInstances(data.instances);
            }
        } catch (e) {
            console.error("Failed to load instances:", e);
        } finally{
            setIsLoading(false);
        }
    };
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "WhatsAppManagerPage.useEffect": ()=>{
            fetchInstances();
        }
    }["WhatsAppManagerPage.useEffect"], []);
    const waCtx = (0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$whatsapp$2f$whatsapp$2d$provider$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useWhatsAppContext"])();
    const sseConnected = waCtx?.sseConnected ?? false;
    // Reuse single shared SSE connection from root WhatsAppProvider
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "WhatsAppManagerPage.useEffect": ()=>{
            if (!waCtx) return;
            const unsubUpdate = waCtx.subscribeSSE("account:update", {
                "WhatsAppManagerPage.useEffect.unsubUpdate": (payload)=>{
                    const updatedAcc = payload.data;
                    if (!updatedAcc?.id) return;
                    setInstances({
                        "WhatsAppManagerPage.useEffect.unsubUpdate": (prev)=>{
                            const idx = prev.findIndex({
                                "WhatsAppManagerPage.useEffect.unsubUpdate.idx": (i)=>i.id === updatedAcc.id
                            }["WhatsAppManagerPage.useEffect.unsubUpdate.idx"]);
                            if (idx >= 0) {
                                const next = [
                                    ...prev
                                ];
                                next[idx] = {
                                    ...next[idx],
                                    ...updatedAcc
                                };
                                return next;
                            }
                            return [
                                ...prev,
                                updatedAcc
                            ];
                        }
                    }["WhatsAppManagerPage.useEffect.unsubUpdate"]);
                }
            }["WhatsAppManagerPage.useEffect.unsubUpdate"]);
            const unsubDelete = waCtx.subscribeSSE("account:delete", {
                "WhatsAppManagerPage.useEffect.unsubDelete": (payload)=>{
                    const deletedId = payload.data?.id;
                    if (deletedId) {
                        setInstances({
                            "WhatsAppManagerPage.useEffect.unsubDelete": (prev)=>prev.filter({
                                    "WhatsAppManagerPage.useEffect.unsubDelete": (i)=>i.id !== deletedId
                                }["WhatsAppManagerPage.useEffect.unsubDelete"])
                        }["WhatsAppManagerPage.useEffect.unsubDelete"]);
                    }
                }
            }["WhatsAppManagerPage.useEffect.unsubDelete"]);
            return ({
                "WhatsAppManagerPage.useEffect": ()=>{
                    unsubUpdate();
                    unsubDelete();
                }
            })["WhatsAppManagerPage.useEffect"];
        }
    }["WhatsAppManagerPage.useEffect"], [
        waCtx
    ]);
    const handleToggleShowOnline = async (instanceId, nextValue)=>{
        setInstances((prev)=>prev.map((i)=>i.id === instanceId ? {
                    ...i,
                    showOnline: nextValue
                } : i));
        try {
            const res = await fetch(`/api/whatsapp/instances/${encodeURIComponent(instanceId)}/settings`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    showOnline: nextValue
                })
            });
            const data = await res.json();
            if (!data.success) {
                setInstances((prev)=>prev.map((i)=>i.id === instanceId ? {
                            ...i,
                            showOnline: !nextValue
                        } : i));
                triggerToast(data.error || "Failed to update online visibility setting");
            }
        } catch  {
            setInstances((prev)=>prev.map((i)=>i.id === instanceId ? {
                        ...i,
                        showOnline: !nextValue
                    } : i));
            triggerToast("Failed to update online visibility setting");
        }
    };
    // Draggable splitter physics
    const startDragging = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "WhatsAppManagerPage.useCallback[startDragging]": (e)=>{
            e.preventDefault();
            setIsDragging(true);
        }
    }["WhatsAppManagerPage.useCallback[startDragging]"], []);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "WhatsAppManagerPage.useEffect": ()=>{
            if (!isDragging) return;
            const handleMouseMove = {
                "WhatsAppManagerPage.useEffect.handleMouseMove": (e)=>{
                    if (!containerRef.current) return;
                    const rect = containerRef.current.getBoundingClientRect();
                    const relativeX = e.clientX - rect.left;
                    const newRatio = relativeX / rect.width * 100;
                    // Clamp between 20% and 80% so both windows remain comfortably usable
                    const clamped = Math.max(20, Math.min(80, newRatio));
                    setSplitRatio(clamped);
                    splitRatioRef.current = clamped;
                }
            }["WhatsAppManagerPage.useEffect.handleMouseMove"];
            const handleMouseUp = {
                "WhatsAppManagerPage.useEffect.handleMouseUp": ()=>{
                    setIsDragging(false);
                    try {
                        localStorage.setItem("gluuu_wa_split_ratio", String(splitRatioRef.current));
                    } catch  {}
                }
            }["WhatsAppManagerPage.useEffect.handleMouseUp"];
            window.addEventListener("mousemove", handleMouseMove);
            window.addEventListener("mouseup", handleMouseUp);
            return ({
                "WhatsAppManagerPage.useEffect": ()=>{
                    window.removeEventListener("mousemove", handleMouseMove);
                    window.removeEventListener("mouseup", handleMouseUp);
                }
            })["WhatsAppManagerPage.useEffect"];
        }
    }["WhatsAppManagerPage.useEffect"], [
        isDragging
    ]);
    // Quick initial device connect
    const handleInitialConnect = async ()=>{
        try {
            const res = await fetch("/api/whatsapp/instances", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    name: "WhatsApp Primary"
                })
            });
            const data = await res.json();
            if (data.success && data.instance) {
                triggerToast("Creating session & generating QR code...");
                await handleConnect(data.instance.id);
                await fetchInstances();
            }
        } catch  {
            triggerToast("Failed to initialize session");
        }
    };
    // Create new instance from modal
    const handleCreateInstance = async (e)=>{
        e.preventDefault();
        try {
            const res = await fetch("/api/whatsapp/instances", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    name: newInstanceName.trim()
                })
            });
            const data = await res.json();
            if (data.success) {
                setIsCreateModalOpen(false);
                setNewInstanceName("");
                triggerToast(`Phone instance "${data.instance.name}" created!`);
                updateShowRightPane(true);
                await handleConnect(data.instance.id);
                await fetchInstances();
            }
        } catch  {
            triggerToast("Error creating instance");
        }
    };
    // Quick connect second device directly from right slot
    const handleQuickAddSecondDevice = async ()=>{
        try {
            const name = `WhatsApp Device ${instances.length + 1}`;
            const res = await fetch("/api/whatsapp/instances", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    name
                })
            });
            const data = await res.json();
            if (data.success && data.instance) {
                triggerToast(`Setting up "${name}"...`);
                updateShowRightPane(true);
                await handleConnect(data.instance.id);
                await fetchInstances();
            }
        } catch  {
            triggerToast("Failed to create device");
        }
    };
    // Connect & generate QR
    const handleConnect = async (id)=>{
        try {
            const res = await fetch(`/api/whatsapp/instances/${id}/connect`, {
                method: "POST"
            });
            const data = await res.json();
            if (data.success) {
                if (data.instance) {
                    setInstances((prev)=>prev.map((i)=>i.id === id ? {
                                ...i,
                                ...data.instance
                            } : i));
                }
                triggerToast("Generating QR code...");
                await fetchInstances();
            } else {
                triggerToast(data.error || "Connection failed");
            }
        } catch  {
            triggerToast("Failed to connect");
        }
    };
    // Disconnect session
    const handleDisconnect = async (id)=>{
        try {
            const res = await fetch(`/api/whatsapp/instances/${id}/disconnect`, {
                method: "POST"
            });
            const data = await res.json();
            if (data.success) {
                triggerToast("WhatsApp session disconnected");
                await fetchInstances();
            }
        } catch  {
            triggerToast("Failed to disconnect");
        }
    };
    // Delete instance
    const handleDelete = async (id, name)=>{
        if (!confirm(`Are you sure you want to delete "${name}"?`)) return;
        try {
            const res = await fetch(`/api/whatsapp/instances/${id}`, {
                method: "DELETE"
            });
            const data = await res.json();
            if (data.success) {
                triggerToast(`Instance "${name}" deleted`);
                await fetchInstances();
            }
        } catch  {
            triggerToast("Failed to delete instance");
        }
    };
    const primaryInstance = instances[0];
    const secondaryInstance = instances[1];
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
        className: "h-screen bg-[var(--bg-page)] text-[var(--text-main)] transition-colors duration-200 flex flex-col overflow-hidden select-none",
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$header$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {}, void 0, false, {
                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                lineNumber: 401,
                columnNumber: 7
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("main", {
                className: "flex-1 min-h-0 flex flex-col p-3 sm:p-4 gap-2.5 max-w-[1700px] w-full mx-auto",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        className: "flex items-center justify-between shrink-0 bg-[var(--bg-surface)] px-3.5 py-2 rounded-[2px] border border-[var(--border-subtle)] shadow-xs",
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "flex items-center gap-3",
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        className: "w-7 h-7 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs",
                                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$message$2d$square$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__MessageSquare$3e$__["MessageSquare"], {
                                            className: "w-3.5 h-3.5"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 409,
                                            columnNumber: 15
                                        }, this)
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                        lineNumber: 408,
                                        columnNumber: 13
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("h1", {
                                            className: "text-sm font-bold tracking-tight text-[var(--text-main)]",
                                            children: "WhatsApp Manager"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 412,
                                            columnNumber: 15
                                        }, this)
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                        lineNumber: 411,
                                        columnNumber: 13
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        className: "relative",
                                        ref: settingsRef,
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                type: "button",
                                                onClick: ()=>setIsSettingsOpen((prev)=>!prev),
                                                className: `p-1.5 rounded-[2px] border transition-colors cursor-pointer ${isSettingsOpen ? "border-[#6B5B7B] bg-[#6B5B7B]/10 text-[#6B5B7B]" : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B]"}`,
                                                title: "Settings & Data Management",
                                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$settings$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Settings$3e$__["Settings"], {
                                                    className: "w-3.5 h-3.5"
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                    lineNumber: 429,
                                                    columnNumber: 17
                                                }, this)
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                lineNumber: 419,
                                                columnNumber: 15
                                            }, this),
                                            isSettingsOpen && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                className: "absolute left-0 mt-1.5 w-72 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-lg p-1 z-50 animate-pop-in",
                                                children: [
                                                    primaryInstance && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                        className: "p-2 border-b border-[var(--border-subtle)] mb-1 space-y-1.5",
                                                        children: [
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                className: "text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1",
                                                                children: "Presence & Privacy"
                                                            }, void 0, false, {
                                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                lineNumber: 437,
                                                                columnNumber: 23
                                                            }, this),
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                className: "flex items-center justify-between gap-2",
                                                                children: [
                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                        className: "text-xs font-medium text-[var(--text-main)] leading-snug",
                                                                        children: "Show me as online while I use the website"
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                        lineNumber: 441,
                                                                        columnNumber: 25
                                                                    }, this),
                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                        type: "button",
                                                                        role: "switch",
                                                                        "aria-checked": Boolean(primaryInstance.showOnline),
                                                                        onClick: ()=>handleToggleShowOnline(primaryInstance.id, !Boolean(primaryInstance.showOnline)),
                                                                        className: `relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-[2px] border border-transparent transition-colors duration-150 ease-in-out focus:outline-none ${primaryInstance.showOnline ? "bg-[#F2C14E]" : "bg-[var(--border-subtle)]"}`,
                                                                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                            className: `pointer-events-none inline-block h-5 w-5 transform rounded-[2px] bg-white dark:bg-[#28282E] shadow-sm transition duration-150 ease-in-out mt-[1px] ${primaryInstance.showOnline ? "translate-x-5" : "translate-x-0.5"}`
                                                                        }, void 0, false, {
                                                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                            lineNumber: 458,
                                                                            columnNumber: 27
                                                                        }, this)
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                        lineNumber: 444,
                                                                        columnNumber: 25
                                                                    }, this)
                                                                ]
                                                            }, void 0, true, {
                                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                lineNumber: 440,
                                                                columnNumber: 23
                                                            }, this),
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                                                className: "text-[10px] text-[var(--text-muted)] leading-snug",
                                                                children: "While this is on, WhatsApp may stop sending notifications to your phone."
                                                            }, void 0, false, {
                                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                lineNumber: 465,
                                                                columnNumber: 23
                                                            }, this)
                                                        ]
                                                    }, void 0, true, {
                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                        lineNumber: 436,
                                                        columnNumber: 21
                                                    }, this),
                                                    waCtx && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                        className: "p-2 border-b border-[var(--border-subtle)] mb-1 space-y-2.5",
                                                        children: [
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                className: "text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]",
                                                                children: "Notifications"
                                                            }, void 0, false, {
                                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                lineNumber: 473,
                                                                columnNumber: 23
                                                            }, this),
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                className: "space-y-1",
                                                                children: [
                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                        className: "flex items-center justify-between gap-2",
                                                                        children: [
                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                className: "text-xs font-medium text-[var(--text-main)]",
                                                                                children: "Desktop notifications"
                                                                            }, void 0, false, {
                                                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                                lineNumber: 479,
                                                                                columnNumber: 27
                                                                            }, this),
                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                                type: "button",
                                                                                role: "switch",
                                                                                "aria-checked": waCtx.notificationSettings.desktop && waCtx.desktopPermission === "granted",
                                                                                onClick: ()=>void waCtx.toggleDesktopNotifications(),
                                                                                className: `relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-[2px] border border-transparent transition-colors duration-150 ease-in-out focus:outline-none ${waCtx.notificationSettings.desktop && waCtx.desktopPermission === "granted" ? "bg-[#6B5B7B]" : "bg-[var(--border-subtle)]"}`,
                                                                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                    className: `pointer-events-none inline-block h-5 w-5 transform rounded-[2px] bg-white dark:bg-[#28282E] shadow-sm transition duration-150 ease-in-out mt-[1px] ${waCtx.notificationSettings.desktop && waCtx.desktopPermission === "granted" ? "translate-x-5" : "translate-x-0.5"}`
                                                                                }, void 0, false, {
                                                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                                    lineNumber: 497,
                                                                                    columnNumber: 29
                                                                                }, this)
                                                                            }, void 0, false, {
                                                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                                lineNumber: 482,
                                                                                columnNumber: 27
                                                                            }, this)
                                                                        ]
                                                                    }, void 0, true, {
                                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                        lineNumber: 478,
                                                                        columnNumber: 25
                                                                    }, this),
                                                                    waCtx.desktopPermission === "denied" && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                                                        className: "text-[10px] text-[var(--text-muted)] leading-snug",
                                                                        children: "Blocked by browser. Enable Notifications in your browser's site settings to turn this on."
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                        lineNumber: 508,
                                                                        columnNumber: 27
                                                                    }, this)
                                                                ]
                                                            }, void 0, true, {
                                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                lineNumber: 477,
                                                                columnNumber: 23
                                                            }, this),
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                className: "flex items-center justify-between gap-2",
                                                                children: [
                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                        className: "text-xs font-medium text-[var(--text-main)]",
                                                                        children: "In-site notifications"
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                        lineNumber: 515,
                                                                        columnNumber: 25
                                                                    }, this),
                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                        type: "button",
                                                                        role: "switch",
                                                                        "aria-checked": waCtx.notificationSettings.inSite,
                                                                        onClick: waCtx.toggleInSiteNotifications,
                                                                        className: `relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-[2px] border border-transparent transition-colors duration-150 ease-in-out focus:outline-none ${waCtx.notificationSettings.inSite ? "bg-[#6B5B7B]" : "bg-[var(--border-subtle)]"}`,
                                                                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                            className: `pointer-events-none inline-block h-5 w-5 transform rounded-[2px] bg-white dark:bg-[#28282E] shadow-sm transition duration-150 ease-in-out mt-[1px] ${waCtx.notificationSettings.inSite ? "translate-x-5" : "translate-x-0.5"}`
                                                                        }, void 0, false, {
                                                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                            lineNumber: 529,
                                                                            columnNumber: 27
                                                                        }, this)
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                        lineNumber: 518,
                                                                        columnNumber: 25
                                                                    }, this)
                                                                ]
                                                            }, void 0, true, {
                                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                lineNumber: 514,
                                                                columnNumber: 23
                                                            }, this)
                                                        ]
                                                    }, void 0, true, {
                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                        lineNumber: 472,
                                                        columnNumber: 21
                                                    }, this),
                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                        className: "px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)] mb-1",
                                                        children: "Data & Sync Management"
                                                    }, void 0, false, {
                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                        lineNumber: 539,
                                                        columnNumber: 19
                                                    }, this),
                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                        className: "p-2 border-b border-[var(--border-subtle)] mb-1",
                                                        children: [
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                className: "flex items-center justify-between text-xs mb-1.5",
                                                                children: [
                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                        className: "text-[var(--text-muted)]",
                                                                        children: "Downloaded Media"
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                        lineNumber: 546,
                                                                        columnNumber: 23
                                                                    }, this),
                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                        className: "font-mono text-[11px] font-semibold text-[var(--text-main)]",
                                                                        children: [
                                                                            mediaUsageMB,
                                                                            " MB"
                                                                        ]
                                                                    }, void 0, true, {
                                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                        lineNumber: 547,
                                                                        columnNumber: 23
                                                                    }, this)
                                                                ]
                                                            }, void 0, true, {
                                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                lineNumber: 545,
                                                                columnNumber: 21
                                                            }, this),
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                type: "button",
                                                                onClick: handleClearDownloadedMedia,
                                                                disabled: isClearingMedia || mediaUsageMB === "0.0",
                                                                className: "w-full text-left px-2 py-1.5 text-xs font-medium rounded-[2px] text-[#6B5B7B] hover:bg-[#6B5B7B]/10 disabled:opacity-50 disabled:pointer-events-none transition-colors flex items-center gap-2 cursor-pointer",
                                                                children: [
                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$hard$2d$drive$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__HardDrive$3e$__["HardDrive"], {
                                                                        className: "w-3.5 h-3.5 text-[#6B5B7B] shrink-0"
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                        lineNumber: 557,
                                                                        columnNumber: 23
                                                                    }, this),
                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                        children: isClearingMedia ? "Clearing..." : "Clear downloaded media"
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                        lineNumber: 558,
                                                                        columnNumber: 23
                                                                    }, this)
                                                                ]
                                                            }, void 0, true, {
                                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                lineNumber: 551,
                                                                columnNumber: 21
                                                            }, this)
                                                        ]
                                                    }, void 0, true, {
                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                        lineNumber: 544,
                                                        columnNumber: 19
                                                    }, this),
                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                        type: "button",
                                                        onClick: ()=>{
                                                            setIsSettingsOpen(false);
                                                            setIsPurgeModalOpen(true);
                                                        },
                                                        className: "w-full text-left px-2.5 py-2 text-xs font-medium rounded-[2px] text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 hover:text-rose-600 transition-colors flex items-center gap-2.5 cursor-pointer group",
                                                        children: [
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$trash$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Trash2$3e$__["Trash2"], {
                                                                className: "w-3.5 h-3.5 text-rose-500 group-hover:scale-110 transition-transform shrink-0"
                                                            }, void 0, false, {
                                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                lineNumber: 570,
                                                                columnNumber: 21
                                                            }, this),
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                children: [
                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                        className: "font-semibold text-xs leading-none",
                                                                        children: "Delete Complete Sync"
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                        lineNumber: 572,
                                                                        columnNumber: 23
                                                                    }, this),
                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                        className: "text-[10px] text-[var(--text-muted)] mt-1",
                                                                        children: "Wipe all chats, sessions & caches"
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                        lineNumber: 573,
                                                                        columnNumber: 23
                                                                    }, this)
                                                                ]
                                                            }, void 0, true, {
                                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                lineNumber: 571,
                                                                columnNumber: 21
                                                            }, this)
                                                        ]
                                                    }, void 0, true, {
                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                        lineNumber: 562,
                                                        columnNumber: 19
                                                    }, this)
                                                ]
                                            }, void 0, true, {
                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                lineNumber: 434,
                                                columnNumber: 17
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                        lineNumber: 418,
                                        columnNumber: 13
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                lineNumber: 407,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "flex items-center gap-2",
                                children: [
                                    primaryInstance && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Fragment"], {
                                        children: showRightPane ? /* Windows 11 Alignment Presets */ /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "hidden md:flex items-center gap-1 px-1 py-0.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-mono",
                                            children: [
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                    onClick: ()=>updateSplitRatio(50),
                                                    className: `px-2 py-1 rounded-[2px] transition-colors ${Math.round(splitRatio) === 50 ? "bg-[#6B5B7B] text-white font-semibold shadow-xs" : "text-[var(--text-muted)] hover:text-[var(--text-main)]"}`,
                                                    title: "Split 50% / 50%",
                                                    children: "50:50"
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                    lineNumber: 588,
                                                    columnNumber: 21
                                                }, this),
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                    onClick: ()=>updateSplitRatio(65),
                                                    className: `px-2 py-1 rounded-[2px] transition-colors ${Math.round(splitRatio) === 65 ? "bg-[#6B5B7B] text-white font-semibold shadow-xs" : "text-[var(--text-muted)] hover:text-[var(--text-main)]"}`,
                                                    title: "Wide Left: 65% / 35%",
                                                    children: "65:35"
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                    lineNumber: 599,
                                                    columnNumber: 21
                                                }, this),
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                    onClick: ()=>updateSplitRatio(35),
                                                    className: `px-2 py-1 rounded-[2px] transition-colors ${Math.round(splitRatio) === 35 ? "bg-[#6B5B7B] text-white font-semibold shadow-xs" : "text-[var(--text-muted)] hover:text-[var(--text-main)]"}`,
                                                    title: "Wide Right: 35% / 65%",
                                                    children: "35:65"
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                    lineNumber: 610,
                                                    columnNumber: 21
                                                }, this),
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                    onClick: ()=>updateShowRightPane(false),
                                                    className: "px-2 py-1 rounded-[2px] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)] transition-colors inline-flex items-center gap-1 cursor-pointer",
                                                    title: "Maximize to Single Window",
                                                    children: [
                                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$maximize$2d$2$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Maximize2$3e$__["Maximize2"], {
                                                            className: "w-3 h-3"
                                                        }, void 0, false, {
                                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                            lineNumber: 626,
                                                            columnNumber: 23
                                                        }, this),
                                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                            className: "hidden lg:inline",
                                                            children: "Single"
                                                        }, void 0, false, {
                                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                            lineNumber: 627,
                                                            columnNumber: 23
                                                        }, this)
                                                    ]
                                                }, void 0, true, {
                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                    lineNumber: 621,
                                                    columnNumber: 21
                                                }, this)
                                            ]
                                        }, void 0, true, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 587,
                                            columnNumber: 19
                                        }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                            onClick: ()=>{
                                                updateShowRightPane(true);
                                                updateSplitRatio(50);
                                            },
                                            className: "px-3 py-1.5 text-xs font-semibold rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white shadow-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer",
                                            children: [
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$columns$2d$2$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Columns2$3e$__["Columns2"], {
                                                    className: "w-3.5 h-3.5"
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                    lineNumber: 638,
                                                    columnNumber: 21
                                                }, this),
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                    children: "+ Split Window"
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                    lineNumber: 639,
                                                    columnNumber: 21
                                                }, this)
                                            ]
                                        }, void 0, true, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 631,
                                            columnNumber: 19
                                        }, this)
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                        lineNumber: 584,
                                        columnNumber: 15
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        className: "flex items-center gap-1.5 px-2 py-1 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-muted)]",
                                        title: sseConnected ? "Live real-time SSE stream connected" : "Connecting to SSE stream...",
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                className: `w-1.5 h-1.5 rounded-full ${sseConnected ? "bg-emerald-400 shadow-xs" : "bg-rose-400 animate-pulse"}`
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                lineNumber: 649,
                                                columnNumber: 15
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                className: "hidden sm:inline",
                                                children: sseConnected ? "Live" : "Offline"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                lineNumber: 654,
                                                columnNumber: 15
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                        lineNumber: 645,
                                        columnNumber: 13
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                        onClick: ()=>fetchInstances(),
                                        className: "p-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer",
                                        title: "Refresh sessions",
                                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                            className: "w-3.5 h-3.5"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 662,
                                            columnNumber: 15
                                        }, this)
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                        lineNumber: 657,
                                        columnNumber: 13
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                        onClick: ()=>setIsCreateModalOpen(true),
                                        className: "px-3 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs inline-flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer",
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$plus$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Plus$3e$__["Plus"], {
                                                className: "w-3.5 h-3.5"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                lineNumber: 669,
                                                columnNumber: 15
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                className: "hidden sm:inline",
                                                children: "Add Device"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                lineNumber: 670,
                                                columnNumber: 15
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                        lineNumber: 665,
                                        columnNumber: 13
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                lineNumber: 582,
                                columnNumber: 11
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                        lineNumber: 406,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        ref: containerRef,
                        className: "relative flex-1 min-h-0 w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xs flex overflow-hidden",
                        children: [
                            isLoading ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "flex-1 flex items-center justify-center text-xs text-[var(--text-muted)]",
                                children: "Loading WhatsApp sessions..."
                            }, void 0, false, {
                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                lineNumber: 683,
                                columnNumber: 13
                            }, this) : instances.length === 0 ? /* =========================================================
               STATE 0: NO PHONES CONNECTED -> CLEAN PLUS SLOT
               ========================================================= */ /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "flex-1 flex flex-col items-center justify-center p-8 text-center bg-[var(--bg-surface)]",
                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    onClick: handleInitialConnect,
                                    className: "w-full max-w-md p-10 rounded-[2px] border-2 border-dashed border-[var(--border-subtle)] hover:border-[#F2C14E] bg-[var(--bg-elevated)]/40 hover:bg-[#F2C14E]/5 transition-all cursor-pointer flex flex-col items-center space-y-4 group shadow-xs",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "w-16 h-16 rounded-[2px] bg-[#F2C14E]/10 border border-[#F2C14E]/30 text-[#28282E] dark:text-[#F2C14E] flex items-center justify-center group-hover:scale-110 transition-transform shadow-xs",
                                            children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$plus$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Plus$3e$__["Plus"], {
                                                className: "w-8 h-8 stroke-[2.5]"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                lineNumber: 696,
                                                columnNumber: 19
                                            }, this)
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 695,
                                            columnNumber: 17
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "space-y-1",
                                            children: [
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("h3", {
                                                    className: "font-bold text-base text-[var(--text-main)]",
                                                    children: "Connect WhatsApp Phone"
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                    lineNumber: 699,
                                                    columnNumber: 19
                                                }, this),
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                                    className: "text-xs text-[var(--text-muted)] max-w-xs mx-auto",
                                                    children: "Link your phone using a fast QR code scan to start managing chats right inside this window."
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                    lineNumber: 700,
                                                    columnNumber: 19
                                                }, this)
                                            ]
                                        }, void 0, true, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 698,
                                            columnNumber: 17
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                            className: "px-5 py-2.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-xs font-bold shadow-xs transition-transform group-hover:scale-105",
                                            children: "+ Connect WhatsApp"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 704,
                                            columnNumber: 17
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                    lineNumber: 691,
                                    columnNumber: 15
                                }, this)
                            }, void 0, false, {
                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                lineNumber: 690,
                                columnNumber: 13
                            }, this) : /* =========================================================
               STATE 1 & 2: CONNECTED WHATSAPP WITH WINDOW 11 SPLITTER
               ========================================================= */ /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Fragment"], {
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        style: {
                                            width: showRightPane ? `${splitRatio}%` : "100%"
                                        },
                                        className: "h-full overflow-hidden flex flex-col min-w-[280px] transition-[width] duration-75",
                                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$whatsapp$2f$phone$2d$window$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                            instance: primaryInstance,
                                            onConnect: handleConnect,
                                            onDisconnect: handleDisconnect,
                                            onDelete: handleDelete,
                                            onTriggerToast: triggerToast
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 721,
                                            columnNumber: 17
                                        }, this)
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                        lineNumber: 715,
                                        columnNumber: 15
                                    }, this),
                                    showRightPane && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        onMouseDown: startDragging,
                                        onDoubleClick: ()=>updateSplitRatio(50),
                                        title: "Drag to resize windows • Double-click to reset 50:50",
                                        className: `w-2 shrink-0 bg-[var(--bg-elevated)] hover:bg-[#6B5B7B]/30 active:bg-[#F2C14E]/40 border-x border-[var(--border-subtle)] cursor-col-resize flex items-center justify-center select-none transition-colors group relative z-20 ${isDragging ? "bg-[#6B5B7B]/40 ring-1 ring-[#6B5B7B]" : ""}`,
                                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "w-0.5 h-8 rounded-[2px] bg-[var(--text-muted)]/50 group-hover:bg-[#6B5B7B] group-active:bg-[#F2C14E] transition-colors"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 741,
                                            columnNumber: 19
                                        }, this)
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                        lineNumber: 732,
                                        columnNumber: 17
                                    }, this),
                                    showRightPane && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        style: {
                                            width: `${100 - splitRatio}%`
                                        },
                                        className: "h-full overflow-hidden flex flex-col min-w-[280px] bg-[var(--bg-surface)] relative transition-[width] duration-75",
                                        children: secondaryInstance ? /* Second Connected Phone Window */ /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$whatsapp$2f$phone$2d$window$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                            instance: secondaryInstance,
                                            onConnect: handleConnect,
                                            onDisconnect: handleDisconnect,
                                            onDelete: handleDelete,
                                            onTriggerToast: triggerToast,
                                            onCloseSplit: ()=>updateShowRightPane(false)
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 755,
                                            columnNumber: 21
                                        }, this) : /* Clean Right Plus Slot to Connect Second WhatsApp */ /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "w-full h-full flex flex-col bg-[var(--bg-surface)]",
                                            children: [
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                    className: "h-[46px] bg-[#28282E] text-white px-3.5 flex items-center justify-between shrink-0 shadow-xs border-b border-black/20 text-xs",
                                                    children: [
                                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                            className: "flex items-center gap-2",
                                                            children: [
                                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                    className: "w-6 h-6 rounded-[2px] bg-[#F2C14E] text-[#28282E] flex items-center justify-center text-xs font-bold shrink-0 shadow-xs",
                                                                    children: "+"
                                                                }, void 0, false, {
                                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                    lineNumber: 769,
                                                                    columnNumber: 27
                                                                }, this),
                                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                    className: "text-xs font-semibold text-white",
                                                                    children: "Link Second Device"
                                                                }, void 0, false, {
                                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                    lineNumber: 772,
                                                                    columnNumber: 27
                                                                }, this)
                                                            ]
                                                        }, void 0, true, {
                                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                            lineNumber: 768,
                                                            columnNumber: 25
                                                        }, this),
                                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                            onClick: ()=>updateShowRightPane(false),
                                                            className: "p-1.5 hover:bg-white/10 text-white/70 hover:text-white rounded-[2px] transition-colors cursor-pointer",
                                                            title: "Close split pane (expand left window)",
                                                            children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$x$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__X$3e$__["X"], {
                                                                className: "w-3.5 h-3.5"
                                                            }, void 0, false, {
                                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                lineNumber: 781,
                                                                columnNumber: 27
                                                            }, this)
                                                        }, void 0, false, {
                                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                            lineNumber: 776,
                                                            columnNumber: 25
                                                        }, this)
                                                    ]
                                                }, void 0, true, {
                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                    lineNumber: 767,
                                                    columnNumber: 23
                                                }, this),
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                    className: "flex-1 flex flex-col items-center justify-center p-6 text-center overflow-y-auto",
                                                    children: [
                                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                            onClick: handleQuickAddSecondDevice,
                                                            className: "w-full max-w-sm p-8 rounded-[2px] border-2 border-dashed border-[var(--border-subtle)] hover:border-[#F2C14E] bg-[var(--bg-elevated)]/30 hover:bg-[#F2C14E]/5 transition-all cursor-pointer flex flex-col items-center space-y-4 group shadow-xs",
                                                            children: [
                                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                    className: "w-14 h-14 rounded-[2px] bg-[#F2C14E]/10 border border-[#F2C14E]/30 text-[#28282E] dark:text-[#F2C14E] flex items-center justify-center group-hover:scale-110 transition-transform shadow-xs",
                                                                    children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$plus$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Plus$3e$__["Plus"], {
                                                                        className: "w-7 h-7 stroke-[2.5]"
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                        lineNumber: 792,
                                                                        columnNumber: 29
                                                                    }, this)
                                                                }, void 0, false, {
                                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                    lineNumber: 791,
                                                                    columnNumber: 27
                                                                }, this),
                                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                    className: "space-y-1",
                                                                    children: [
                                                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("h3", {
                                                                            className: "font-bold text-sm text-[var(--text-main)]",
                                                                            children: "Add Another WhatsApp"
                                                                        }, void 0, false, {
                                                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                            lineNumber: 795,
                                                                            columnNumber: 29
                                                                        }, this),
                                                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                                                            className: "text-xs text-[var(--text-muted)] max-w-[240px] mx-auto",
                                                                            children: "Run a second WhatsApp number side-by-side with real-time sync."
                                                                        }, void 0, false, {
                                                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                            lineNumber: 798,
                                                                            columnNumber: 29
                                                                        }, this)
                                                                    ]
                                                                }, void 0, true, {
                                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                    lineNumber: 794,
                                                                    columnNumber: 27
                                                                }, this),
                                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                    type: "button",
                                                                    onClick: (e)=>{
                                                                        e.stopPropagation();
                                                                        handleQuickAddSecondDevice();
                                                                    },
                                                                    className: "px-4 py-2 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-bold shadow-xs transition-transform group-hover:scale-105 cursor-pointer inline-flex items-center gap-1.5",
                                                                    children: [
                                                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$qr$2d$code$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__QrCode$3e$__["QrCode"], {
                                                                            className: "w-3.5 h-3.5"
                                                                        }, void 0, false, {
                                                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                            lineNumber: 810,
                                                                            columnNumber: 29
                                                                        }, this),
                                                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                            children: "Link Second Device"
                                                                        }, void 0, false, {
                                                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                            lineNumber: 811,
                                                                            columnNumber: 29
                                                                        }, this)
                                                                    ]
                                                                }, void 0, true, {
                                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                    lineNumber: 802,
                                                                    columnNumber: 27
                                                                }, this)
                                                            ]
                                                        }, void 0, true, {
                                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                            lineNumber: 787,
                                                            columnNumber: 25
                                                        }, this),
                                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                            className: "mt-6",
                                                            children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                onClick: ()=>updateShowRightPane(false),
                                                                className: "text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] underline underline-offset-4 cursor-pointer",
                                                                children: "Close split & fill with existing WhatsApp"
                                                            }, void 0, false, {
                                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                                lineNumber: 816,
                                                                columnNumber: 27
                                                            }, this)
                                                        }, void 0, false, {
                                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                            lineNumber: 815,
                                                            columnNumber: 25
                                                        }, this)
                                                    ]
                                                }, void 0, true, {
                                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                    lineNumber: 786,
                                                    columnNumber: 23
                                                }, this)
                                            ]
                                        }, void 0, true, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 765,
                                            columnNumber: 21
                                        }, this)
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                        lineNumber: 747,
                                        columnNumber: 17
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                lineNumber: 713,
                                columnNumber: 13
                            }, this),
                            isDragging && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "fixed inset-0 z-50 cursor-col-resize select-none",
                                style: {
                                    userSelect: "none",
                                    cursor: "col-resize"
                                }
                            }, void 0, false, {
                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                lineNumber: 833,
                                columnNumber: 13
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                        lineNumber: 678,
                        columnNumber: 9
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                lineNumber: 404,
                columnNumber: 7
            }, this),
            isCreateModalOpen && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                className: "fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-pop-in",
                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                    className: "w-full max-w-md bg-[var(--bg-surface)] rounded-[2px] border border-[var(--border-subtle)] shadow-2xl p-6 space-y-5",
                    children: [
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "flex items-center justify-between border-b border-[var(--border-subtle)] pb-3",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "flex items-center gap-2",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "w-6 h-6 rounded-[2px] bg-[#F2C14E] text-[#28282E] flex items-center justify-center text-xs font-bold",
                                            children: "+"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 847,
                                            columnNumber: 17
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("h3", {
                                            className: "text-sm font-bold text-[var(--text-main)]",
                                            children: "Add WhatsApp Phone Window"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 850,
                                            columnNumber: 17
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                    lineNumber: 846,
                                    columnNumber: 15
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                    onClick: ()=>setIsCreateModalOpen(false),
                                    className: "p-1 rounded-[2px] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer",
                                    children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$x$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__X$3e$__["X"], {
                                        className: "w-4 h-4"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                        lineNumber: 856,
                                        columnNumber: 17
                                    }, this)
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                    lineNumber: 852,
                                    columnNumber: 15
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                            lineNumber: 845,
                            columnNumber: 13
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("form", {
                            onSubmit: handleCreateInstance,
                            className: "space-y-4",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "space-y-1.5",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("label", {
                                            className: "block text-xs font-medium text-[var(--text-main)]",
                                            children: "Phone Window Name / Department"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 862,
                                            columnNumber: 17
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("input", {
                                            type: "text",
                                            placeholder: "e.g. Support Phone, Sales Desk, Personal WhatsApp",
                                            value: newInstanceName,
                                            onChange: (e)=>setNewInstanceName(e.target.value),
                                            autoFocus: true,
                                            required: true,
                                            className: "w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 865,
                                            columnNumber: 17
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                            className: "text-[11px] text-[var(--text-muted)]",
                                            children: "Creates an isolated phone window where you can scan and pair a new WhatsApp account."
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 874,
                                            columnNumber: 17
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                    lineNumber: 861,
                                    columnNumber: 15
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                            type: "button",
                                            onClick: ()=>setIsCreateModalOpen(false),
                                            className: "px-3.5 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--border-subtle)]/30 transition-colors cursor-pointer",
                                            children: "Cancel"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 880,
                                            columnNumber: 17
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                            type: "submit",
                                            className: "px-4 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs transition-colors cursor-pointer",
                                            children: "Add & Connect"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 887,
                                            columnNumber: 17
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                    lineNumber: 879,
                                    columnNumber: 15
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                            lineNumber: 860,
                            columnNumber: 13
                        }, this)
                    ]
                }, void 0, true, {
                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                    lineNumber: 844,
                    columnNumber: 11
                }, this)
            }, void 0, false, {
                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                lineNumber: 843,
                columnNumber: 9
            }, this),
            isPurgeModalOpen && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                className: "fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-pop-in",
                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                    className: "w-full max-w-md bg-[var(--bg-surface)] rounded-[2px] border border-rose-500/30 shadow-2xl p-6 space-y-4",
                    children: [
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "flex items-start gap-3.5",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "w-10 h-10 rounded-[2px] bg-rose-500/10 border border-rose-500/30 text-rose-500 flex items-center justify-center shrink-0 shadow-xs",
                                    children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$triangle$2d$exclamation$2d$point$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__AlertTriangle$3e$__["AlertTriangle"], {
                                        className: "w-5 h-5 stroke-[2.2]"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                        lineNumber: 905,
                                        columnNumber: 17
                                    }, this)
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                    lineNumber: 904,
                                    columnNumber: 15
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "space-y-1",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("h3", {
                                            className: "text-sm font-bold text-[var(--text-main)]",
                                            children: "Delete Complete Sync & Wipe Everything?"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 908,
                                            columnNumber: 17
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                            className: "text-xs text-[var(--text-muted)] leading-relaxed",
                                            children: "This will permanently disconnect all phones and wipe all synced data from disk and memory:"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 911,
                                            columnNumber: 17
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                    lineNumber: 907,
                                    columnNumber: 15
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                            lineNumber: 903,
                            columnNumber: 13
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "p-3 rounded-[2px] bg-rose-500/5 border border-rose-500/20 text-[11px] text-[var(--text-main)] space-y-1.5",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "flex items-center gap-2 text-rose-600 dark:text-rose-400 font-medium",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                            className: "w-1.5 h-1.5 rounded-full bg-rose-500"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 919,
                                            columnNumber: 17
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                            children: "Disconnects all phones & linked WhatsApp accounts"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 920,
                                            columnNumber: 17
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                    lineNumber: 918,
                                    columnNumber: 15
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "flex items-center gap-2 text-rose-600 dark:text-rose-400 font-medium",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                            className: "w-1.5 h-1.5 rounded-full bg-rose-500"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 923,
                                            columnNumber: 17
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                            children: "Permanently deletes all cached messages, chats, and contacts"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 924,
                                            columnNumber: 17
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                    lineNumber: 922,
                                    columnNumber: 15
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "flex items-center gap-2 text-rose-600 dark:text-rose-400 font-medium",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                            className: "w-1.5 h-1.5 rounded-full bg-rose-500"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 927,
                                            columnNumber: 17
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                            children: "Deletes all authentication files & resets to a clean state"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                            lineNumber: 928,
                                            columnNumber: 17
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                    lineNumber: 926,
                                    columnNumber: 15
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                            lineNumber: 917,
                            columnNumber: 13
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                    type: "button",
                                    onClick: ()=>setIsPurgeModalOpen(false),
                                    disabled: isPurging,
                                    className: "px-3.5 py-1.5 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer",
                                    children: "Cancel"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                    lineNumber: 933,
                                    columnNumber: 15
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                    type: "button",
                                    onClick: handlePurgeAllData,
                                    disabled: isPurging,
                                    className: "px-4 py-1.5 text-xs font-bold rounded-[2px] bg-rose-600 hover:bg-rose-700 text-white shadow-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50",
                                    children: isPurging ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Fragment"], {
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                                className: "w-3.5 h-3.5 animate-spin"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                lineNumber: 949,
                                                columnNumber: 21
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                children: "Wiping Everything..."
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                lineNumber: 950,
                                                columnNumber: 21
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                        lineNumber: 948,
                                        columnNumber: 19
                                    }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Fragment"], {
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$trash$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Trash2$3e$__["Trash2"], {
                                                className: "w-3.5 h-3.5"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                lineNumber: 954,
                                                columnNumber: 21
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                children: "Yes, Delete Complete Sync"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                                lineNumber: 955,
                                                columnNumber: 21
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                        lineNumber: 953,
                                        columnNumber: 19
                                    }, this)
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                                    lineNumber: 941,
                                    columnNumber: 15
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                            lineNumber: 932,
                            columnNumber: 13
                        }, this)
                    ]
                }, void 0, true, {
                    fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                    lineNumber: 902,
                    columnNumber: 11
                }, this)
            }, void 0, false, {
                fileName: "[project]/apps/web/app/whatsapp/page.tsx",
                lineNumber: 901,
                columnNumber: 9
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/apps/web/app/whatsapp/page.tsx",
        lineNumber: 400,
        columnNumber: 5
    }, this);
}
_s(WhatsAppManagerPage, "gbUD2nGRXGHYzxDZTk0siFNZFFA=", false, function() {
    return [
        __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$ui$2f$toast$2d$provider$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useToast"],
        __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$whatsapp$2f$whatsapp$2d$provider$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useWhatsAppContext"]
    ];
});
_c = WhatsAppManagerPage;
var _c;
__turbopack_context__.k.register(_c, "WhatsAppManagerPage");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),
"[project]/apps/web/components/header.tsx [app-client] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>Header
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/index.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/client/app-dir/link.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/navigation.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$moon$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Moon$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/moon.mjs [app-client] (ecmascript) <export default as Moon>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$sun$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Sun$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/sun.mjs [app-client] (ecmascript) <export default as Sun>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$bell$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Bell$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/bell.mjs [app-client] (ecmascript) <export default as Bell>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$message$2d$square$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__MessageSquare$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/message-square.mjs [app-client] (ecmascript) <export default as MessageSquare>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$layers$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Layers$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/layers.mjs [app-client] (ecmascript) <export default as Layers>");
;
var _s = __turbopack_context__.k.signature();
"use client";
;
;
;
;
function subscribe(callback) {
    if (typeof document === "undefined") return ()=>{};
    const observer = new MutationObserver(callback);
    observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: [
            "class"
        ]
    });
    return ()=>observer.disconnect();
}
function getSnapshot() {
    return typeof document !== "undefined" && document.documentElement.classList.contains("dark");
}
function getServerSnapshot() {
    return false;
}
function Header() {
    _s();
    const pathname = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["usePathname"])();
    const isDark = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useSyncExternalStore"])(subscribe, getSnapshot, getServerSnapshot);
    const toggleTheme = ()=>{
        const nextDark = !isDark;
        if (nextDark) {
            document.documentElement.classList.add("dark");
            try {
                localStorage.setItem("theme", "dark");
            } catch  {}
        } else {
            document.documentElement.classList.remove("dark");
            try {
                localStorage.setItem("theme", "light");
            } catch  {}
        }
    };
    const navLinks = [
        {
            href: "/",
            label: "Design System & Showcase",
            icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$layers$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Layers$3e$__["Layers"]
        },
        {
            href: "/whatsapp",
            label: "WhatsApp Manager",
            icon: __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$message$2d$square$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__MessageSquare$3e$__["MessageSquare"]
        }
    ];
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("header", {
        className: "sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md",
        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
            className: "max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4",
            children: [
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                    href: "/",
                    className: "flex items-center gap-3 group",
                    children: [
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "w-8 h-8 bg-[#6B5B7B] rounded-[2px] flex items-center justify-center text-white font-bold text-sm shadow-sm ring-1 ring-[#28282E]/10 group-hover:bg-[#8E7D9F] transition-colors",
                            children: "G"
                        }, void 0, false, {
                            fileName: "[project]/apps/web/components/header.tsx",
                            lineNumber: 48,
                            columnNumber: 11
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "flex items-center gap-2",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                            className: "font-semibold tracking-tight text-sm text-[var(--text-main)]",
                                            children: "GLUUU"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/header.tsx",
                                            lineNumber: 53,
                                            columnNumber: 15
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                            className: "px-1.5 py-0.5 text-[10px] font-mono font-medium uppercase tracking-wider bg-[#F2C14E] text-[#28282E] rounded-[2px]",
                                            children: "2PX RADIUS"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/header.tsx",
                                            lineNumber: 54,
                                            columnNumber: 15
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/components/header.tsx",
                                    lineNumber: 52,
                                    columnNumber: 13
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                    className: "text-[11px] text-[var(--text-muted)] hidden sm:block",
                                    children: "Web Application Platform"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/header.tsx",
                                    lineNumber: 58,
                                    columnNumber: 13
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/header.tsx",
                            lineNumber: 51,
                            columnNumber: 11
                        }, this)
                    ]
                }, void 0, true, {
                    fileName: "[project]/apps/web/components/header.tsx",
                    lineNumber: 47,
                    columnNumber: 9
                }, this),
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("nav", {
                    className: "flex items-center space-x-1",
                    children: navLinks.map((item)=>{
                        const isActive = pathname === item.href;
                        const Icon = item.icon;
                        return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                            href: item.href,
                            className: `px-3 py-1.5 text-xs font-medium rounded-[2px] transition-all duration-150 inline-flex items-center gap-1.5 ${isActive ? "bg-[#6B5B7B] text-white shadow-xs" : "text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)]/40"}`,
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(Icon, {
                                    className: "w-3.5 h-3.5"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/header.tsx",
                                    lineNumber: 79,
                                    columnNumber: 17
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                    children: item.label
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/header.tsx",
                                    lineNumber: 80,
                                    columnNumber: 17
                                }, this)
                            ]
                        }, item.href, true, {
                            fileName: "[project]/apps/web/components/header.tsx",
                            lineNumber: 70,
                            columnNumber: 15
                        }, this);
                    })
                }, void 0, false, {
                    fileName: "[project]/apps/web/components/header.tsx",
                    lineNumber: 65,
                    columnNumber: 9
                }, this),
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                    className: "flex items-center gap-2",
                    children: [
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                            onClick: toggleTheme,
                            type: "button",
                            className: "p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer",
                            title: isDark ? "Switch to Light Mode" : "Switch to Charcoal Dark Mode",
                            children: isDark ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$sun$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Sun$3e$__["Sun"], {
                                className: "w-4 h-4 text-[#F2C14E]"
                            }, void 0, false, {
                                fileName: "[project]/apps/web/components/header.tsx",
                                lineNumber: 95,
                                columnNumber: 23
                            }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$moon$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Moon$3e$__["Moon"], {
                                className: "w-4 h-4 text-[#6B5B7B]"
                            }, void 0, false, {
                                fileName: "[project]/apps/web/components/header.tsx",
                                lineNumber: 95,
                                columnNumber: 68
                            }, this)
                        }, void 0, false, {
                            fileName: "[project]/apps/web/components/header.tsx",
                            lineNumber: 89,
                            columnNumber: 11
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                            type: "button",
                            className: "relative p-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer",
                            title: "Notifications",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$bell$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Bell$3e$__["Bell"], {
                                    className: "w-4 h-4"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/header.tsx",
                                    lineNumber: 104,
                                    columnNumber: 13
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                    className: "absolute top-1.5 right-1.5 w-2 h-2 bg-[#F2C14E] rounded-full ring-2 ring-[var(--bg-surface)]"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/header.tsx",
                                    lineNumber: 105,
                                    columnNumber: 13
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/header.tsx",
                            lineNumber: 99,
                            columnNumber: 11
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "flex items-center gap-2 pl-2 border-l border-[var(--border-subtle)]",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "w-7 h-7 rounded-[2px] bg-[#28282E] text-[#F2C14E] flex items-center justify-center font-bold text-xs ring-1 ring-[var(--border-subtle)]",
                                    children: "JD"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/header.tsx",
                                    lineNumber: 110,
                                    columnNumber: 13
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                    className: "text-xs font-medium hidden lg:inline-block text-[var(--text-main)]",
                                    children: "John Doe"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/header.tsx",
                                    lineNumber: 113,
                                    columnNumber: 13
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/header.tsx",
                            lineNumber: 109,
                            columnNumber: 11
                        }, this)
                    ]
                }, void 0, true, {
                    fileName: "[project]/apps/web/components/header.tsx",
                    lineNumber: 87,
                    columnNumber: 9
                }, this)
            ]
        }, void 0, true, {
            fileName: "[project]/apps/web/components/header.tsx",
            lineNumber: 45,
            columnNumber: 7
        }, this)
    }, void 0, false, {
        fileName: "[project]/apps/web/components/header.tsx",
        lineNumber: 44,
        columnNumber: 5
    }, this);
}
_s(Header, "C4UOk/Ta4AA7sILtesNhlkpvKsU=", false, function() {
    return [
        __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$navigation$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["usePathname"],
        __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useSyncExternalStore"]
    ];
});
_c = Header;
var _c;
__turbopack_context__.k.register(_c, "Header");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),
"[project]/apps/web/components/whatsapp/avatar.tsx [app-client] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>WhatsAppAvatar
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/index.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$avatar$2d$cache$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/apps/web/lib/whatsapp/avatar-cache.ts [app-client] (ecmascript)");
;
var _s = __turbopack_context__.k.signature();
"use client";
;
;
function getInitials(name) {
    const parts = (name || "?").trim().split(/\s+/);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return (name || "?").slice(0, 2).toUpperCase();
}
function WhatsAppAvatar({ accountId, jid, name, size = "preview", className = "w-10 h-10 text-xs" }) {
    _s();
    const containerRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const [avatarUrl, setAvatarUrl] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(null);
    const [isVisible, setIsVisible] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(size === "image");
    const [refreshTick, setRefreshTick] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(0);
    // Observe visibility so we only load avatars for items currently in view
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "WhatsAppAvatar.useEffect": ()=>{
            if (size === "image") {
                return;
            }
            const el = containerRef.current;
            if (!el || typeof IntersectionObserver === "undefined") {
                const t = setTimeout({
                    "WhatsAppAvatar.useEffect.t": ()=>setIsVisible(true)
                }["WhatsAppAvatar.useEffect.t"], 0);
                return ({
                    "WhatsAppAvatar.useEffect": ()=>clearTimeout(t)
                })["WhatsAppAvatar.useEffect"];
            }
            const observer = new IntersectionObserver({
                "WhatsAppAvatar.useEffect": (entries)=>{
                    if (entries.some({
                        "WhatsAppAvatar.useEffect": (e)=>e.isIntersecting
                    }["WhatsAppAvatar.useEffect"])) {
                        setIsVisible(true);
                        observer.disconnect();
                    }
                }
            }["WhatsAppAvatar.useEffect"], {
                rootMargin: "100px"
            });
            observer.observe(el);
            return ({
                "WhatsAppAvatar.useEffect": ()=>observer.disconnect()
            })["WhatsAppAvatar.useEffect"];
        }
    }["WhatsAppAvatar.useEffect"], [
        size,
        accountId,
        jid
    ]);
    // Listen for avatar invalidation events (contacts.update / picture change)
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "WhatsAppAvatar.useEffect": ()=>{
            return (0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$avatar$2d$cache$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["subscribeAvatarInvalidation"])({
                "WhatsAppAvatar.useEffect": (invAccId, invJid)=>{
                    if (invAccId === accountId && invJid === jid) {
                        setRefreshTick({
                            "WhatsAppAvatar.useEffect": (t)=>t + 1
                        }["WhatsAppAvatar.useEffect"]);
                    }
                }
            }["WhatsAppAvatar.useEffect"]);
        }
    }["WhatsAppAvatar.useEffect"], [
        accountId,
        jid
    ]);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "WhatsAppAvatar.useEffect": ()=>{
            if (!isVisible || !accountId || !jid) return;
            let active = true;
            ({
                "WhatsAppAvatar.useEffect": async ()=>{
                    const cached = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$avatar$2d$cache$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["getCachedAvatarUrl"])(accountId, jid, size);
                    if (!active) return;
                    let hasFallbackUrl = Boolean(cached.url);
                    if (cached.url) {
                        setAvatarUrl(cached.url);
                    } else if (size === "image") {
                        const previewCached = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$avatar$2d$cache$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["getCachedAvatarUrl"])(accountId, jid, "preview");
                        if (!active) return;
                        if (previewCached.url) {
                            setAvatarUrl(previewCached.url);
                            hasFallbackUrl = true;
                        }
                    }
                    if (cached.needsFetch) {
                        const fetched = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$avatar$2d$cache$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["fetchAvatarWithQueue"])(accountId, jid, size);
                        if (active && fetched) {
                            setAvatarUrl(fetched);
                        } else if (active && !hasFallbackUrl) {
                            setAvatarUrl(null);
                        }
                    }
                }
            })["WhatsAppAvatar.useEffect"]();
            return ({
                "WhatsAppAvatar.useEffect": ()=>{
                    active = false;
                }
            })["WhatsAppAvatar.useEffect"];
        }
    }["WhatsAppAvatar.useEffect"], [
        isVisible,
        accountId,
        jid,
        size,
        refreshTick
    ]);
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
        ref: containerRef,
        className: `${className} rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center font-bold shrink-0 shadow-xs ring-1 ring-black/10 overflow-hidden`,
        children: avatarUrl ? /* eslint-disable-next-line @next/next/no-img-element */ /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("img", {
            src: avatarUrl,
            alt: name || "Avatar",
            className: "w-full h-full object-cover",
            onError: ()=>setAvatarUrl(null)
        }, void 0, false, {
            fileName: "[project]/apps/web/components/whatsapp/avatar.tsx",
            lineNumber: 113,
            columnNumber: 9
        }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
            children: getInitials(name)
        }, void 0, false, {
            fileName: "[project]/apps/web/components/whatsapp/avatar.tsx",
            lineNumber: 120,
            columnNumber: 9
        }, this)
    }, void 0, false, {
        fileName: "[project]/apps/web/components/whatsapp/avatar.tsx",
        lineNumber: 107,
        columnNumber: 5
    }, this);
}
_s(WhatsAppAvatar, "+Wh8rLqxpdf9M79OSmHMh/GLRqM=");
_c = WhatsAppAvatar;
var _c;
__turbopack_context__.k.register(_c, "WhatsAppAvatar");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),
"[project]/apps/web/components/whatsapp/phone-window.tsx [app-client] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>PhoneWindow,
    "mergeMessages",
    ()=>mergeMessages
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/index.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$arrow$2d$left$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ArrowLeft$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/arrow-left.mjs [app-client] (ecmascript) <export default as ArrowLeft>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$search$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Search$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/search.mjs [app-client] (ecmascript) <export default as Search>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$ellipsis$2d$vertical$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__MoreVertical$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/ellipsis-vertical.mjs [app-client] (ecmascript) <export default as MoreVertical>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$phone$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Phone$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/phone.mjs [app-client] (ecmascript) <export default as Phone>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$video$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Video$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/video.mjs [app-client] (ecmascript) <export default as Video>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$send$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Send$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/send.mjs [app-client] (ecmascript) <export default as Send>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$plus$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Plus$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/plus.mjs [app-client] (ecmascript) <export default as Plus>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$face$2d$slightly$2d$smiling$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Smile$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/face-slightly-smiling.mjs [app-client] (ecmascript) <export default as Smile>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$mic$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Mic$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/mic.mjs [app-client] (ecmascript) <export default as Mic>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$check$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Check$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/check.mjs [app-client] (ecmascript) <export default as Check>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$check$2d$check$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__CheckCheck$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/check-check.mjs [app-client] (ecmascript) <export default as CheckCheck>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$clock$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Clock$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/clock.mjs [app-client] (ecmascript) <export default as Clock>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$qr$2d$code$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__QrCode$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/qr-code.mjs [app-client] (ecmascript) <export default as QrCode>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/refresh-cw.mjs [app-client] (ecmascript) <export default as RefreshCw>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$trash$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Trash2$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/trash.mjs [app-client] (ecmascript) <export default as Trash2>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$message$2d$square$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__MessageSquare$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/message-square.mjs [app-client] (ecmascript) <export default as MessageSquare>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$x$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__X$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/x.mjs [app-client] (ecmascript) <export default as X>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$users$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Users$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/users.mjs [app-client] (ecmascript) <export default as Users>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$paperclip$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Paperclip$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/paperclip.mjs [app-client] (ecmascript) <export default as Paperclip>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$file$2d$text$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__FileText$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/file-text.mjs [app-client] (ecmascript) <export default as FileText>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$download$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Download$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/download.mjs [app-client] (ecmascript) <export default as Download>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$volume$2d$2$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Volume2$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/volume-2.mjs [app-client] (ecmascript) <export default as Volume2>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$circle$2d$exclamation$2d$point$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__AlertCircle$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/circle-exclamation-point.mjs [app-client] (ecmascript) <export default as AlertCircle>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$loader$2d$circle$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Loader2$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/loader-circle.mjs [app-client] (ecmascript) <export default as Loader2>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$chevron$2d$down$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ChevronDown$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/chevron-down.mjs [app-client] (ecmascript) <export default as ChevronDown>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$chevron$2d$left$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ChevronLeft$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/chevron-left.mjs [app-client] (ecmascript) <export default as ChevronLeft>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$chevron$2d$right$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ChevronRight$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/chevron-right.mjs [app-client] (ecmascript) <export default as ChevronRight>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$forward$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Forward$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/forward.mjs [app-client] (ecmascript) <export default as Forward>");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$pin$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Pin$3e$__ = __turbopack_context__.i("[project]/node_modules/lucide-react/dist/esm/icons/pin.mjs [app-client] (ecmascript) <export default as Pin>");
var __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$media$2d$cache$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/apps/web/lib/whatsapp/media-cache.ts [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$whatsapp$2f$avatar$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/apps/web/components/whatsapp/avatar.tsx [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$whatsapp$2f$whatsapp$2d$provider$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/apps/web/components/whatsapp/whatsapp-provider.tsx [app-client] (ecmascript)");
;
var _s = __turbopack_context__.k.signature();
"use client";
;
;
;
;
;
function getDownloadFilename(msg) {
    if (msg.fileName && msg.fileName.trim()) {
        return msg.fileName.trim();
    }
    const mime = (msg.mediaMime || "").toLowerCase();
    let ext = "";
    if (mime.includes("jpeg") || mime.includes("jpg")) ext = ".jpg";
    else if (mime.includes("png")) ext = ".png";
    else if (mime.includes("webp")) ext = ".webp";
    else if (mime.includes("gif")) ext = ".gif";
    else if (mime.includes("mp4")) ext = ".mp4";
    else if (mime.includes("webm")) ext = ".webm";
    else if (mime.includes("ogg") || mime.includes("opus")) ext = ".ogg";
    else if (mime.includes("mpeg") || mime.includes("mp3")) ext = ".mp3";
    else if (mime.includes("pdf")) ext = ".pdf";
    else if (msg.type === "image") ext = ".jpg";
    else if (msg.type === "video") ext = ".mp4";
    else if (msg.type === "audio") ext = ".ogg";
    else if (msg.type === "sticker") ext = ".webp";
    else ext = ".bin";
    const shortId = (msg.id || "file").replace(/[^a-zA-Z0-9_-]/g, "").slice(-8) || "file";
    return `${msg.type || "media"}_${shortId}${ext}`;
}
function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function formatDuration(seconds) {
    if (!seconds || seconds <= 0) return "";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}
function sortChats(list) {
    return [
        ...list
    ].sort((a, b)=>{
        // 1. Pinned chats first (newest pin time first)
        const pinA = a.pinned || 0;
        const pinB = b.pinned || 0;
        if (pinA > 0 || pinB > 0) {
            if (pinA > 0 && pinB > 0) return pinB - pinA;
            return pinA > 0 ? -1 : 1;
        }
        // 2. Then other chats by newest last message timestamp first
        const tsA = a.timestamp;
        const tsB = b.timestamp;
        if (tsA !== null && tsA !== undefined && tsB !== null && tsB !== undefined) {
            return tsB - tsA;
        }
        // Chats with no known timestamp go to the bottom (never the top)
        if (tsA !== null && tsA !== undefined && (tsB === null || tsB === undefined)) return -1;
        if ((tsA === null || tsA === undefined) && tsB !== null && tsB !== undefined) return 1;
        return 0;
    });
}
function formatDisplayName(name, jid, phone) {
    // 1. Clean real name (not a JID, not raw phone digits, not LID)
    if (name && !name.includes("@lid") && !name.includes("@s.whatsapp.net") && !name.match(/^\+?\d{7,}$/)) {
        return name;
    }
    // 2. Phone number (clean, not a LID)
    if (phone && !phone.includes("@lid")) {
        const cleanPhone = phone.replace("@s.whatsapp.net", "").split(":")[0];
        if (cleanPhone && !cleanPhone.includes("@") && cleanPhone.match(/\d{7,}/)) {
            return cleanPhone.startsWith("+") ? cleanPhone : `+${cleanPhone}`;
        }
    }
    // 3. Group
    if (jid && jid.endsWith("@g.us")) {
        return name || "Group Chat";
    }
    // 4. Standard JID → phone
    if (jid && jid.endsWith("@s.whatsapp.net")) {
        const num = jid.replace("@s.whatsapp.net", "").split(":")[0];
        if (num && num.length >= 7 && num !== "0") {
            return `+${num}`;
        }
    }
    // 5. Never display digits of a @lid as a phone number
    if (jid && jid.endsWith("@lid") || name && name.includes("@lid")) {
        return "Unknown contact";
    }
    // 6. name is a numeric phone with @s.whatsapp.net
    if (name && name.includes("@s.whatsapp.net")) {
        const num = name.replace("@s.whatsapp.net", "").split(":")[0];
        if (num && num.length >= 7 && num !== "0") {
            return `+${num}`;
        }
    }
    return "Unknown contact";
}
function getInitials(name) {
    if (!name) return "WA";
    const clean = name.replace(/^\+/, "").trim();
    const words = clean.split(/\s+/);
    if (words.length >= 2) {
        return (words[0][0] + words[1][0]).toUpperCase();
    }
    return clean.substring(0, 2).toUpperCase();
}
const STATUS_RANK = {
    pending: 1,
    sent: 2,
    delivered: 3,
    read: 4,
    deleted: 5
};
function getStatusRank(status) {
    if (!status) return 0;
    return STATUS_RANK[status] || 0;
}
function mergeMessages(existing, incoming) {
    const incomingList = Array.isArray(incoming) ? incoming : [
        incoming
    ];
    if (incomingList.length === 0) return existing;
    const map = new Map();
    // 1. Seed existing messages
    for (const msg of existing){
        if (!msg || !msg.id) continue;
        map.set(msg.id, msg);
    }
    // 2. Merge incoming messages (incoming wins, keep more advanced status & real text)
    for (const inc of incomingList){
        if (!inc || !inc.id) continue;
        const prev = map.get(inc.id);
        if (!prev) {
            map.set(inc.id, inc);
        } else {
            const prevRank = getStatusRank(prev.status);
            const incRank = getStatusRank(inc.status);
            const bestStatus = incRank >= prevRank ? inc.status || prev.status : prev.status;
            const bestText = inc.text && inc.text.trim() ? inc.text : prev.text;
            const bestReactions = inc.reactions !== undefined ? inc.reactions : prev.reactions;
            map.set(inc.id, {
                ...prev,
                ...inc,
                status: bestStatus,
                text: bestText,
                reactions: bestReactions
            });
        }
    }
    // 3. Sort ascending by numeric timestamp, then seq (never fall back to id)
    return Array.from(map.values()).sort((a, b)=>{
        const tsA = a.timestamp != null ? Number(a.timestamp) : null;
        const tsB = b.timestamp != null ? Number(b.timestamp) : null;
        if (tsA === null && tsB !== null) return -1;
        if (tsA !== null && tsB === null) return 1;
        if (tsA !== null && tsB !== null && tsA !== tsB) {
            return tsA - tsB;
        }
        const seqA = a.seq ?? 0;
        const seqB = b.seq ?? 0;
        return seqA - seqB;
    });
}
function getScrollStorageKey(accountId, chatJid) {
    return `gluuu_wa_scroll:${accountId}:${chatJid}`;
}
function loadScrollState(accountId, chatJid) {
    try {
        const raw = localStorage.getItem(getScrollStorageKey(accountId, chatJid));
        if (!raw) return null;
        return JSON.parse(raw);
    } catch  {
        return null;
    }
}
function saveScrollState(accountId, chatJid, state) {
    try {
        const data = {
            ...state,
            updatedAt: Date.now()
        };
        localStorage.setItem(getScrollStorageKey(accountId, chatJid), JSON.stringify(data));
    } catch  {}
}
function clearScrollState(accountId, chatJid) {
    try {
        if (chatJid) {
            localStorage.removeItem(getScrollStorageKey(accountId, chatJid));
        } else {
            const prefix = `gluuu_wa_scroll:${accountId}:`;
            const toRemove = [];
            for(let i = 0; i < localStorage.length; i++){
                const key = localStorage.key(i);
                if (key && key.startsWith(prefix)) {
                    toRemove.push(key);
                }
            }
            for (const k of toRemove)localStorage.removeItem(k);
        }
    } catch  {}
}
function pruneOldScrollStates() {
    try {
        const prefix = "gluuu_wa_scroll:";
        const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
        const toRemove = [];
        for(let i = 0; i < localStorage.length; i++){
            const key = localStorage.key(i);
            if (key && key.startsWith(prefix)) {
                try {
                    const val = JSON.parse(localStorage.getItem(key) || "{}");
                    if (val.updatedAt && val.updatedAt < thirtyDaysAgo) {
                        toRemove.push(key);
                    }
                } catch  {
                    toRemove.push(key);
                }
            }
        }
        for (const k of toRemove)localStorage.removeItem(k);
    } catch  {}
}
function computeCurrentScrollState(container) {
    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    const atBottom = distanceFromBottom <= 150;
    if (atBottom) {
        return {
            atBottom: true,
            anchorMessageId: null,
            anchorOffset: 0
        };
    }
    const cRect = container.getBoundingClientRect();
    const messageNodes = container.querySelectorAll("[data-msg-id]");
    let anchorMessageId = null;
    let anchorOffset = 0;
    for(let i = 0; i < messageNodes.length; i++){
        const node = messageNodes[i];
        const nRect = node.getBoundingClientRect();
        if (nRect.bottom > cRect.top) {
            anchorMessageId = node.getAttribute("data-msg-id");
            anchorOffset = cRect.top - nRect.top;
            break;
        }
    }
    return {
        atBottom,
        anchorMessageId,
        anchorOffset
    };
}
function restoreScrollPosition(container, saved) {
    if (!saved || saved.atBottom) {
        container.scrollTop = container.scrollHeight;
        return true;
    }
    if (saved.anchorMessageId) {
        const target = container.querySelector(`[data-msg-id="${saved.anchorMessageId}"]`);
        if (target) {
            const cRect = container.getBoundingClientRect();
            const tRect = target.getBoundingClientRect();
            const currentOffset = cRect.top - tRect.top;
            container.scrollTop += saved.anchorOffset - currentOffset;
            return true;
        }
    }
    return false;
}
function PhoneWindow({ instance, onConnect, onDisconnect, onDelete, onTriggerToast, onCloseSplit }) {
    _s();
    const [activeChatJid, setActiveChatJid] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(null);
    const [chats, setChats] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])([]);
    const [contacts, setContacts] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])([]);
    const [activeTab, setActiveTab] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])("chats");
    const [syncingContactJid, setSyncingContactJid] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(null);
    const [activeChat, setActiveChat] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(null);
    const [isLoadingMessages, setIsLoadingMessages] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [chatSearch, setChatSearch] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])("");
    const [messageInput, setMessageInput] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])("");
    const [isSending, setIsSending] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [newChatModalOpen, setNewChatModalOpen] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [newChatNumber, setNewChatNumber] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])("");
    const [isRefreshing, setIsRefreshing] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [isPositionRestored, setIsPositionRestored] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(true);
    const [showScrollBottomBtn, setShowScrollBottomBtn] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [unseenCount, setUnseenCount] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(0);
    // History sync & Setup states
    const [setupStartedAt, setSetupStartedAt] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(null);
    const [setupElapsedSec, setSetupElapsedSec] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(0);
    const [isRetryingSetup, setIsRetryingSetup] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [isSyncingChats, setIsSyncingChats] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [visibleChatCount, setVisibleChatCount] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(50);
    const syncSilenceTimerRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const lastChatFetchTimeRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(0);
    const chatBatchTimerRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const lastContactsFetchTimeRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(0);
    const contactsBatchTimerRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const prevChatsCountRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(instance.chatsCount);
    const hasSeenChatsRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(Boolean(chats.length > 0 || (instance.chatsCount ?? 0) > 0));
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "PhoneWindow.useEffect": ()=>{
            if (chats.length > 0) {
                hasSeenChatsRef.current = true;
                setSetupStartedAt(null);
                setSetupElapsedSec(0);
            }
        }
    }["PhoneWindow.useEffect"], [
        chats.length
    ]);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "PhoneWindow.useEffect": ()=>{
            if (instance.uiStatus !== "connected") {
                if ((instance.chatsCount ?? 0) > 0) {
                    hasSeenChatsRef.current = true;
                }
                setSetupStartedAt(null);
                setSetupElapsedSec(0);
                return;
            }
            if (chats.length === 0 && (instance.chatsCount ?? 0) === 0 && !hasSeenChatsRef.current) {
                setSetupStartedAt({
                    "PhoneWindow.useEffect": (prev)=>prev ?? Date.now()
                }["PhoneWindow.useEffect"]);
            }
        }
    }["PhoneWindow.useEffect"], [
        instance.uiStatus,
        instance.chatsCount,
        chats.length
    ]);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "PhoneWindow.useEffect": ()=>{
            if (!setupStartedAt) return;
            const updateElapsed = {
                "PhoneWindow.useEffect.updateElapsed": ()=>{
                    setSetupElapsedSec(Math.max(0, Math.floor((Date.now() - setupStartedAt) / 1000)));
                }
            }["PhoneWindow.useEffect.updateElapsed"];
            updateElapsed();
            const interval = setInterval(updateElapsed, 1000);
            return ({
                "PhoneWindow.useEffect": ()=>clearInterval(interval)
            })["PhoneWindow.useEffect"];
        }
    }["PhoneWindow.useEffect"], [
        setupStartedAt
    ]);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "PhoneWindow.useEffect": ()=>{
            if (instance.chatsCount !== prevChatsCountRef.current) {
                prevChatsCountRef.current = instance.chatsCount;
                if (instance.uiStatus === "connected") {
                    void fetchChatsRef.current(true);
                }
            }
        }
    }["PhoneWindow.useEffect"], [
        instance.chatsCount,
        instance.uiStatus
    ]);
    const handleRetrySetupConnect = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[handleRetrySetupConnect]": async ()=>{
            if (isRetryingSetup) return;
            setIsRetryingSetup(true);
            try {
                await fetch(`/api/whatsapp/instances/${instance.id}/connect`, {
                    method: "POST"
                });
                setSetupStartedAt(Date.now());
                setSetupElapsedSec(0);
            } catch  {
            // Ignore; user can retry again
            } finally{
                setIsRetryingSetup(false);
            }
        }
    }["PhoneWindow.useCallback[handleRetrySetupConnect]"], [
        instance.id,
        isRetryingSetup
    ]);
    const setupTimedOut = setupStartedAt !== null && setupElapsedSec >= 600;
    const isSettingUp = instance.uiStatus === "connected" && chats.length === 0 && setupStartedAt !== null;
    const formatSetupElapsed = (totalSec)=>{
        const mins = Math.floor(totalSec / 60);
        const secs = totalSec % 60;
        return `${mins}:${secs.toString().padStart(2, "0")}`;
    };
    const isLinkedAccount = Boolean(instance.phoneNumber || chats.length > 0 || instance.chatsCount && instance.chatsCount > 0);
    const messagesEndRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const messagesContainerRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const activeChatJidRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const isAtBottomRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(true);
    const scrollDebounceRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const prependingRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const pendingRestoreRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const waCtx = (0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$whatsapp$2f$whatsapp$2d$provider$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useWhatsAppContext"])();
    const isTypingRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(false);
    const markedOpenKeyRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const autoSyncSafetyTimerRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const canMarkAsReadNow = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[canMarkAsReadNow]": ()=>{
            if (typeof document === "undefined") return false;
            return document.visibilityState === "visible" && document.hasFocus();
        }
    }["PhoneWindow.useCallback[canMarkAsReadNow]"], []);
    const markChatReadIfEligible = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[markChatReadIfEligible]": (chatJid, forceUnread = false)=>{
            if (!canMarkAsReadNow()) return;
            if (activeChatJidRef.current !== chatJid || !isAtBottomRef.current) return;
            const openKey = `${instance.id}:${chatJid}`;
            if (!forceUnread && markedOpenKeyRef.current === openKey) return;
            markedOpenKeyRef.current = openKey;
            fetch(`/api/whatsapp/instances/${instance.id}/chats/${encodeURIComponent(chatJid)}`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    clientId: waCtx?.clientId
                })
            }).catch({
                "PhoneWindow.useCallback[markChatReadIfEligible]": ()=>{}
            }["PhoneWindow.useCallback[markChatReadIfEligible]"]);
        }
    }["PhoneWindow.useCallback[markChatReadIfEligible]"], [
        canMarkAsReadNow,
        instance.id,
        waCtx?.clientId
    ]);
    const sendPausedPresence = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[sendPausedPresence]": (chatJid)=>{
            const target = chatJid || activeChatJidRef.current;
            if (!target || !isTypingRef.current) return;
            isTypingRef.current = false;
            if (typingTimerRef.current) {
                clearTimeout(typingTimerRef.current);
                typingTimerRef.current = null;
            }
            if (instance.uiStatus === "connected") {
                fetch(`/api/whatsapp/instances/${instance.id}/presence`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        chatJid: target,
                        presence: "paused"
                    })
                }).catch({
                    "PhoneWindow.useCallback[sendPausedPresence]": ()=>{}
                }["PhoneWindow.useCallback[sendPausedPresence]"]);
            }
        }
    }["PhoneWindow.useCallback[sendPausedPresence]"], [
        instance.id,
        instance.uiStatus
    ]);
    // Sync unread count to root WhatsAppProvider for document.title
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "PhoneWindow.useEffect": ()=>{
            if (!waCtx) return;
            const total = chats.reduce({
                "PhoneWindow.useEffect.total": (acc, c)=>acc + (c.unreadCount || 0)
            }["PhoneWindow.useEffect.total"], 0);
            waCtx.syncUnreadCounts(instance.id, total);
        }
    }["PhoneWindow.useEffect"], [
        chats,
        instance.id,
        waCtx
    ]);
    // Clear activeChatJid on tab hidden, window blur, and page unload; mark read when refocused at bottom
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "PhoneWindow.useEffect": ()=>{
            const clearServerActiveChat = {
                "PhoneWindow.useEffect.clearServerActiveChat": (useBeacon = false)=>{
                    const openJid = activeChatJidRef.current;
                    if (!openJid) return;
                    const url = `/api/whatsapp/instances/${instance.id}/chats/close`;
                    const body = JSON.stringify({
                        jid: openJid,
                        clientId: waCtx?.clientId
                    });
                    if (useBeacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
                        navigator.sendBeacon(url, new Blob([
                            body
                        ], {
                            type: "application/json"
                        }));
                    } else {
                        fetch(url, {
                            method: "POST",
                            headers: {
                                "Content-Type": "application/json"
                            },
                            body
                        }).catch({
                            "PhoneWindow.useEffect.clearServerActiveChat": ()=>{}
                        }["PhoneWindow.useEffect.clearServerActiveChat"]);
                    }
                }
            }["PhoneWindow.useEffect.clearServerActiveChat"];
            const onVisibilityOrBlur = {
                "PhoneWindow.useEffect.onVisibilityOrBlur": ()=>{
                    if (document.visibilityState !== "visible" || !document.hasFocus()) {
                        sendPausedPresence();
                        clearServerActiveChat(false);
                    } else if (activeChatJidRef.current && isAtBottomRef.current) {
                        markChatReadIfEligible(activeChatJidRef.current);
                    }
                }
            }["PhoneWindow.useEffect.onVisibilityOrBlur"];
            const onPageHide = {
                "PhoneWindow.useEffect.onPageHide": ()=>{
                    sendPausedPresence();
                    clearServerActiveChat(true);
                }
            }["PhoneWindow.useEffect.onPageHide"];
            document.addEventListener("visibilitychange", onVisibilityOrBlur);
            window.addEventListener("blur", onVisibilityOrBlur);
            window.addEventListener("focus", onVisibilityOrBlur);
            window.addEventListener("pagehide", onPageHide);
            window.addEventListener("beforeunload", onPageHide);
            return ({
                "PhoneWindow.useEffect": ()=>{
                    document.removeEventListener("visibilitychange", onVisibilityOrBlur);
                    window.removeEventListener("blur", onVisibilityOrBlur);
                    window.removeEventListener("focus", onVisibilityOrBlur);
                    window.removeEventListener("pagehide", onPageHide);
                    window.removeEventListener("beforeunload", onPageHide);
                }
            })["PhoneWindow.useEffect"];
        }
    }["PhoneWindow.useEffect"], [
        instance.id,
        waCtx?.clientId,
        markChatReadIfEligible,
        sendPausedPresence
    ]);
    const instanceStatusRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])({
        uiStatus: instance.uiStatus,
        phoneNumber: instance.phoneNumber
    });
    instanceStatusRef.current = {
        uiStatus: instance.uiStatus,
        phoneNumber: instance.phoneNumber
    };
    const chatsInFlightRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(false);
    const contactsInFlightRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(false);
    const lastChatsFullFetchRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(0);
    const lastContactsFullFetchRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(0);
    // Fetch chats whenever instance is connected or already linked (with in-flight + 5s gap guard)
    const fetchChats = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[fetchChats]": async (force = false)=>{
            const { uiStatus, phoneNumber } = instanceStatusRef.current;
            if (uiStatus === "disconnected" && !phoneNumber) return;
            if (chatsInFlightRef.current) return;
            const now = Date.now();
            if (!force && now - lastChatsFullFetchRef.current < 5000) return;
            chatsInFlightRef.current = true;
            lastChatsFullFetchRef.current = now;
            try {
                const res = await fetch(`/api/whatsapp/instances/${instance.id}/chats`);
                const data = await res.json();
                if (data.success && Array.isArray(data.chats)) {
                    const sorted = sortChats(data.chats);
                    setChats(sorted);
                    // Update active chat only if still open
                    const currentOpen = activeChatJidRef.current;
                    if (currentOpen) {
                        const current = sorted.find({
                            "PhoneWindow.useCallback[fetchChats].current": (c)=>c.jid === currentOpen
                        }["PhoneWindow.useCallback[fetchChats].current"]);
                        if (current && activeChatJidRef.current === currentOpen) {
                            setActiveChat({
                                "PhoneWindow.useCallback[fetchChats]": (prev)=>{
                                    if (!prev || prev.jid !== currentOpen) return null;
                                    return {
                                        ...current,
                                        messages: prev.messages ?? []
                                    };
                                }
                            }["PhoneWindow.useCallback[fetchChats]"]);
                        }
                    }
                }
            } catch (e) {
                console.error("Failed to load chats:", e);
            } finally{
                chatsInFlightRef.current = false;
            }
        }
    }["PhoneWindow.useCallback[fetchChats]"], [
        instance.id
    ]);
    // Fetch contacts whenever instance is connected or already linked (with in-flight + 5s gap guard)
    const fetchContacts = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[fetchContacts]": async (force = false)=>{
            const { uiStatus, phoneNumber } = instanceStatusRef.current;
            if (uiStatus === "disconnected" && !phoneNumber) return;
            if (contactsInFlightRef.current) return;
            const now = Date.now();
            if (!force && now - lastContactsFullFetchRef.current < 5000) return;
            contactsInFlightRef.current = true;
            lastContactsFullFetchRef.current = now;
            try {
                const res = await fetch(`/api/whatsapp/instances/${instance.id}/contacts`);
                const data = await res.json();
                if (data.success && Array.isArray(data.contacts)) {
                    setContacts(data.contacts);
                }
            } catch (e) {
                console.error("Failed to load contacts:", e);
            } finally{
                contactsInFlightRef.current = false;
            }
        }
    }["PhoneWindow.useCallback[fetchContacts]"], [
        instance.id
    ]);
    const handleManualRefresh = async ()=>{
        setIsRefreshing(true);
        try {
            await Promise.all([
                fetchChats(true),
                fetchContacts(true)
            ]);
        } finally{
            setIsRefreshing(false);
        }
    };
    const [syncStatus, setSyncStatus] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])("idle");
    const [isContactTyping, setIsContactTyping] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [isLoadingOlder, setIsLoadingOlder] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const [hasMoreOlder, setHasMoreOlder] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(true);
    const typingTimerRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const fileInputRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    // Sync state tracking
    const syncTriggerRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    const [sessionCompleteJids, setSessionCompleteJids] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])({
        "PhoneWindow.useState": ()=>new Set()
    }["PhoneWindow.useState"]);
    const zeroNewMessagesRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(new Set());
    // Media caching and downloading states (Requirements 3, 5 & 6)
    const [cachedMediaUrls, setCachedMediaUrls] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])({});
    const [downloadingMediaIds, setDownloadingMediaIds] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(new Set());
    const [downloadProgress, setDownloadProgress] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])({});
    const [unavailableMediaIds, setUnavailableMediaIds] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(new Set());
    // Lightbox popup state (Part A)
    const [lightboxMsgId, setLightboxMsgId] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(null);
    const lightboxRestoreFocusRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(null);
    // Forward chat picker state (Part C)
    const [forwardTargetMsg, setForwardTargetMsg] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(null);
    const [forwardSearch, setForwardSearch] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])("");
    const [forwardSelectedJids, setForwardSelectedJids] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])([]);
    const [forwardStatus, setForwardStatus] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])("idle");
    const [forwardResults, setForwardResults] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])({});
    // Upload feedback state (Part D)
    const [uploadProgressMap, setUploadProgressMap] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])({});
    const [failedUploadIds, setFailedUploadIds] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(new Set());
    const [uploadingFileSignatures, setUploadingFileSignatures] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(new Set());
    const uploadXhrMapRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(new Map());
    const uploadFileMapRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(new Map());
    const handleDownloadMedia = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[handleDownloadMedia]": async (msg, isRetry = false)=>{
            setDownloadingMediaIds({
                "PhoneWindow.useCallback[handleDownloadMedia]": (prev)=>new Set(prev).add(msg.id)
            }["PhoneWindow.useCallback[handleDownloadMedia]"]);
            setDownloadProgress({
                "PhoneWindow.useCallback[handleDownloadMedia]": (prev)=>({
                        ...prev,
                        [msg.id]: 0
                    })
            }["PhoneWindow.useCallback[handleDownloadMedia]"]);
            setUnavailableMediaIds({
                "PhoneWindow.useCallback[handleDownloadMedia]": (prev)=>{
                    const next = new Set(prev);
                    next.delete(msg.id);
                    return next;
                }
            }["PhoneWindow.useCallback[handleDownloadMedia]"]);
            try {
                const res = await fetch(`/api/whatsapp/instances/${instance.id}/media/${encodeURIComponent(msg.id)}/download${isRetry ? "?retry=true" : ""}`, {
                    method: isRetry ? "POST" : "GET"
                });
                if (res.status === 410 || res.status === 404) {
                    setUnavailableMediaIds({
                        "PhoneWindow.useCallback[handleDownloadMedia]": (prev)=>new Set(prev).add(msg.id)
                    }["PhoneWindow.useCallback[handleDownloadMedia]"]);
                    return null;
                }
                if (!res.ok) {
                    if (res.status === 429) {
                        onTriggerToast("Download limit reached. Try again shortly.");
                    } else {
                        onTriggerToast("Failed to download media");
                    }
                    return null;
                }
                const contentLengthHeader = res.headers.get("Content-Length");
                const totalBytes = contentLengthHeader ? parseInt(contentLengthHeader, 10) : msg.fileSize || 0;
                let blob;
                if (res.body && typeof res.body.getReader === "function") {
                    const reader = res.body.getReader();
                    const chunks = [];
                    let received = 0;
                    while(true){
                        const { done, value } = await reader.read();
                        if (done) break;
                        if (value) {
                            chunks.push(value);
                            received += value.length;
                            if (totalBytes > 0) {
                                const pct = Math.min(99, Math.round(received / totalBytes * 100));
                                setDownloadProgress({
                                    "PhoneWindow.useCallback[handleDownloadMedia]": (prev)=>({
                                            ...prev,
                                            [msg.id]: pct
                                        })
                                }["PhoneWindow.useCallback[handleDownloadMedia]"]);
                            }
                        }
                    }
                    const mimeType = res.headers.get("Content-Type") || msg.mediaMime || "application/octet-stream";
                    blob = new Blob(chunks, {
                        type: mimeType
                    });
                } else {
                    blob = await res.blob();
                }
                const mime = blob.type || msg.mediaMime || "application/octet-stream";
                await (0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$media$2d$cache$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["saveMediaToCache"])(instance.id, msg.id, blob, mime);
                const url = URL.createObjectURL(blob);
                setCachedMediaUrls({
                    "PhoneWindow.useCallback[handleDownloadMedia]": (prev)=>({
                            ...prev,
                            [msg.id]: url
                        })
                }["PhoneWindow.useCallback[handleDownloadMedia]"]);
                setDownloadProgress({
                    "PhoneWindow.useCallback[handleDownloadMedia]": (prev)=>({
                            ...prev,
                            [msg.id]: 100
                        })
                }["PhoneWindow.useCallback[handleDownloadMedia]"]);
                return url;
            } catch (err) {
                console.error("Error downloading media:", err);
                onTriggerToast("Network error while downloading media");
                return null;
            } finally{
                setDownloadingMediaIds({
                    "PhoneWindow.useCallback[handleDownloadMedia]": (prev)=>{
                        const next = new Set(prev);
                        next.delete(msg.id);
                        return next;
                    }
                }["PhoneWindow.useCallback[handleDownloadMedia]"]);
            }
        }
    }["PhoneWindow.useCallback[handleDownloadMedia]"], [
        instance.id,
        onTriggerToast
    ]);
    const handleSaveMediaToComputer = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[handleSaveMediaToComputer]": async (msg)=>{
            try {
                let blob = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$media$2d$cache$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["getCachedMediaBlob"])(instance.id, msg.id);
                if (!blob) {
                    const url = await handleDownloadMedia(msg);
                    if (!url) return;
                    blob = await (0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$media$2d$cache$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["getCachedMediaBlob"])(instance.id, msg.id);
                    if (!blob) {
                        const resp = await fetch(url);
                        blob = await resp.blob();
                    }
                }
                const downloadUrl = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = downloadUrl;
                a.download = getDownloadFilename(msg);
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout({
                    "PhoneWindow.useCallback[handleSaveMediaToComputer]": ()=>URL.revokeObjectURL(downloadUrl)
                }["PhoneWindow.useCallback[handleSaveMediaToComputer]"], 1000);
            } catch (err) {
                console.error("Error saving media to computer:", err);
                onTriggerToast("Failed to save file");
            }
        }
    }["PhoneWindow.useCallback[handleSaveMediaToComputer]"], [
        instance.id,
        handleDownloadMedia,
        onTriggerToast
    ]);
    // Check IndexedDB cache for messages in the active chat (Requirements 3 & 6)
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "PhoneWindow.useEffect": ()=>{
            if (!activeChat || !activeChat.messages) return;
            let isMounted = true;
            for (const msg of activeChat.messages){
                const isMedia = msg.type === "image" || msg.type === "video" || msg.type === "audio" || msg.type === "document" || msg.type === "sticker";
                if (!isMedia) continue;
                if (!cachedMediaUrls[msg.id]) {
                    (0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$media$2d$cache$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["getCachedMediaBlob"])(instance.id, msg.id).then({
                        "PhoneWindow.useEffect": (blob)=>{
                            if (!isMounted) return;
                            if (blob) {
                                const url = URL.createObjectURL(blob);
                                setCachedMediaUrls({
                                    "PhoneWindow.useEffect": (prev)=>({
                                            ...prev,
                                            [msg.id]: url
                                        })
                                }["PhoneWindow.useEffect"]);
                            } else if (msg.type === "sticker" && msg.fileSize && msg.fileSize < 100 * 1024 && msg.mediaStatus !== "unavailable") {
                                // Requirement 3: Stickers download automatically only if smaller than 100 KB
                                void handleDownloadMedia(msg);
                            }
                        }
                    }["PhoneWindow.useEffect"]);
                }
            }
            return ({
                "PhoneWindow.useEffect": ()=>{
                    isMounted = false;
                }
            })["PhoneWindow.useEffect"];
        }
    }["PhoneWindow.useEffect"], [
        activeChat,
        activeChat?.messages,
        instance.id,
        cachedMediaUrls,
        handleDownloadMedia
    ]);
    // Listen for media cache clear action from settings (Requirement 6)
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "PhoneWindow.useEffect": ()=>{
            const onCacheCleared = {
                "PhoneWindow.useEffect.onCacheCleared": ()=>{
                    Object.values(cachedMediaUrls).forEach({
                        "PhoneWindow.useEffect.onCacheCleared": (url)=>{
                            try {
                                URL.revokeObjectURL(url);
                            } catch  {}
                        }
                    }["PhoneWindow.useEffect.onCacheCleared"]);
                    setCachedMediaUrls({});
                }
            }["PhoneWindow.useEffect.onCacheCleared"];
            window.addEventListener("wa:media-cache-cleared", onCacheCleared);
            return ({
                "PhoneWindow.useEffect": ()=>window.removeEventListener("wa:media-cache-cleared", onCacheCleared)
            })["PhoneWindow.useEffect"];
        }
    }["PhoneWindow.useEffect"], [
        cachedMediaUrls
    ]);
    // Stable references for fetch functions to avoid re-running SSE subscriptions
    const fetchChatsRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(fetchChats);
    const fetchContactsRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(fetchContacts);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "PhoneWindow.useEffect": ()=>{
            fetchChatsRef.current = fetchChats;
            fetchContactsRef.current = fetchContacts;
        }
    }["PhoneWindow.useEffect"]);
    // Open chat requested by system/in-site notification click
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "PhoneWindow.useEffect": ()=>{
            const onOpenChatEvent = {
                "PhoneWindow.useEffect.onOpenChatEvent": (e)=>{
                    const detail = e.detail;
                    if (detail?.accountId !== instance.id || !detail?.chatJid) return;
                    const targetJid = detail.chatJid;
                    const found = chats.find({
                        "PhoneWindow.useEffect.onOpenChatEvent.found": (c)=>c.jid === targetJid
                    }["PhoneWindow.useEffect.onOpenChatEvent.found"]);
                    if (found) {
                        handleOpenChat(found);
                    } else {
                        handleOpenChat({
                            jid: targetJid,
                            name: targetJid,
                            lastMessage: "",
                            timestamp: Date.now(),
                            unreadCount: 0
                        });
                    }
                }
            }["PhoneWindow.useEffect.onOpenChatEvent"];
            window.addEventListener("wa:open-chat", onOpenChatEvent);
            return ({
                "PhoneWindow.useEffect": ()=>window.removeEventListener("wa:open-chat", onOpenChatEvent)
            })["PhoneWindow.useEffect"];
        }
    }["PhoneWindow.useEffect"]);
    const markChatReadRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(markChatReadIfEligible);
    const canMarkAsReadRef = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useRef"])(canMarkAsReadNow);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "PhoneWindow.useEffect": ()=>{
            markChatReadRef.current = markChatReadIfEligible;
            canMarkAsReadRef.current = canMarkAsReadNow;
        }
    }["PhoneWindow.useEffect"]);
    // Fetch once on mount for this accountId, once on SSE open/reconnect, and batch SSE updates
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "PhoneWindow.useEffect": ()=>{
            const initialTimer = setTimeout({
                "PhoneWindow.useEffect.initialTimer": ()=>{
                    void fetchChatsRef.current(true);
                    void fetchContactsRef.current(true);
                }
            }["PhoneWindow.useEffect.initialTimer"], 0);
            if (!waCtx) {
                return ({
                    "PhoneWindow.useEffect": ()=>clearTimeout(initialTimer)
                })["PhoneWindow.useEffect"];
            }
            const triggerThrottledChatsUpdate = {
                "PhoneWindow.useEffect.triggerThrottledChatsUpdate": (isHistorySync = false)=>{
                    if (isHistorySync) {
                        setIsSyncingChats(true);
                        if (syncSilenceTimerRef.current) {
                            clearTimeout(syncSilenceTimerRef.current);
                        }
                        syncSilenceTimerRef.current = setTimeout({
                            "PhoneWindow.useEffect.triggerThrottledChatsUpdate": ()=>{
                                setIsSyncingChats(false);
                            }
                        }["PhoneWindow.useEffect.triggerThrottledChatsUpdate"], 2500);
                    }
                    if (chatBatchTimerRef.current) return;
                    chatBatchTimerRef.current = setTimeout({
                        "PhoneWindow.useEffect.triggerThrottledChatsUpdate": ()=>{
                            chatBatchTimerRef.current = null;
                            void fetchChatsRef.current(false);
                        }
                    }["PhoneWindow.useEffect.triggerThrottledChatsUpdate"], 2000);
                }
            }["PhoneWindow.useEffect.triggerThrottledChatsUpdate"];
            const triggerThrottledContactsUpdate = {
                "PhoneWindow.useEffect.triggerThrottledContactsUpdate": ()=>{
                    if (contactsBatchTimerRef.current) return;
                    contactsBatchTimerRef.current = setTimeout({
                        "PhoneWindow.useEffect.triggerThrottledContactsUpdate": ()=>{
                            contactsBatchTimerRef.current = null;
                            void fetchContactsRef.current(false);
                        }
                    }["PhoneWindow.useEffect.triggerThrottledContactsUpdate"], 2000);
                }
            }["PhoneWindow.useEffect.triggerThrottledContactsUpdate"];
            const unsubs = [];
            const es = {
                addEventListener: {
                    "PhoneWindow.useEffect": (eventType, cb)=>{
                        unsubs.push(waCtx.subscribeSSE(eventType, {
                            "PhoneWindow.useEffect": (payload)=>{
                                cb({
                                    data: JSON.stringify(payload)
                                });
                            }
                        }["PhoneWindow.useEffect"]));
                    }
                }["PhoneWindow.useEffect"]
            };
            const connectSSE = {
                "PhoneWindow.useEffect.connectSSE": ()=>{
                    es.addEventListener("sse:open", {
                        "PhoneWindow.useEffect.connectSSE": ()=>{
                            void fetchChatsRef.current(true);
                            void fetchContactsRef.current(true);
                        }
                    }["PhoneWindow.useEffect.connectSSE"]);
                    es.addEventListener("chats:update", {
                        "PhoneWindow.useEffect.connectSSE": (e)=>{
                            try {
                                const payload = JSON.parse(e.data);
                                if (payload.accountId === instance.id) {
                                    triggerThrottledChatsUpdate(Boolean(payload.data?.isHistorySync));
                                }
                            } catch  {}
                        }
                    }["PhoneWindow.useEffect.connectSSE"]);
                    es.addEventListener("chats:upsert", {
                        "PhoneWindow.useEffect.connectSSE": (e)=>{
                            try {
                                const payload = JSON.parse(e.data);
                                if (payload.accountId === instance.id) {
                                    triggerThrottledChatsUpdate();
                                }
                            } catch  {}
                        }
                    }["PhoneWindow.useEffect.connectSSE"]);
                    es.addEventListener("forward:progress", {
                        "PhoneWindow.useEffect.connectSSE": (e)=>{
                            try {
                                const payload = JSON.parse(e.data);
                                if (payload.accountId === instance.id && payload.data?.chatJid) {
                                    const targetJid = payload.data.chatJid;
                                    const ok = Boolean(payload.data.success);
                                    const errText = payload.data.error;
                                    setForwardResults({
                                        "PhoneWindow.useEffect.connectSSE": (prev)=>{
                                            if (!prev[targetJid]) return prev;
                                            return {
                                                ...prev,
                                                [targetJid]: ok ? {
                                                    status: "sent"
                                                } : {
                                                    status: "failed",
                                                    error: errText || "Failed"
                                                }
                                            };
                                        }
                                    }["PhoneWindow.useEffect.connectSSE"]);
                                }
                            } catch  {}
                        }
                    }["PhoneWindow.useEffect.connectSSE"]);
                    es.addEventListener("message:new", {
                        "PhoneWindow.useEffect.connectSSE": (e)=>{
                            try {
                                const payload = JSON.parse(e.data);
                                if (payload.accountId === instance.id && payload.data?.message) {
                                    const newMsg = payload.data.message;
                                    const chatJid = payload.data.chatJid;
                                    const tempId = payload.data.tempId;
                                    if (tempId) {
                                        setCachedMediaUrls({
                                            "PhoneWindow.useEffect.connectSSE": (prev)=>{
                                                if (prev[tempId] && !prev[newMsg.id]) {
                                                    return {
                                                        ...prev,
                                                        [newMsg.id]: prev[tempId]
                                                    };
                                                }
                                                return prev;
                                            }
                                        }["PhoneWindow.useEffect.connectSSE"]);
                                    }
                                    // If the chat is open, merge message
                                    if (activeChatJidRef.current === chatJid) {
                                        setActiveChat({
                                            "PhoneWindow.useEffect.connectSSE": (prev)=>{
                                                if (!prev || prev.jid !== chatJid) return prev;
                                                let current = prev.messages ?? [];
                                                // If this is an echoed message sent by me, remove matching optimistic temp entry
                                                if (newMsg.fromMe) {
                                                    const matchingTemp = tempId ? current.find({
                                                        "PhoneWindow.useEffect.connectSSE": (m)=>m.id === tempId
                                                    }["PhoneWindow.useEffect.connectSSE"]) : current.find({
                                                        "PhoneWindow.useEffect.connectSSE": (m)=>m.id.startsWith("temp_") && m.text === newMsg.text && (m.type || "text") === (newMsg.type || "text")
                                                    }["PhoneWindow.useEffect.connectSSE"]);
                                                    if (matchingTemp) {
                                                        current = current.filter({
                                                            "PhoneWindow.useEffect.connectSSE": (m)=>m.id !== matchingTemp.id
                                                        }["PhoneWindow.useEffect.connectSSE"]);
                                                    }
                                                }
                                                return {
                                                    ...prev,
                                                    lastMessage: newMsg.text || `[${newMsg.type || "media"}]`,
                                                    timestamp: newMsg.timestamp,
                                                    messages: mergeMessages(current, newMsg)
                                                };
                                            }
                                        }["PhoneWindow.useEffect.connectSSE"]);
                                        if (newMsg.fromMe) {
                                            // Sent by me: scroll to bottom immediately and reset unseen count
                                            setUnseenCount(0);
                                            setShowScrollBottomBtn(false);
                                            isAtBottomRef.current = true;
                                            saveScrollState(instance.id, chatJid, {
                                                atBottom: true,
                                                anchorMessageId: null,
                                                anchorOffset: 0
                                            });
                                            requestAnimationFrame({
                                                "PhoneWindow.useEffect.connectSSE": ()=>{
                                                    if (messagesContainerRef.current) {
                                                        messagesContainerRef.current.scrollTo({
                                                            top: messagesContainerRef.current.scrollHeight,
                                                            behavior: "smooth"
                                                        });
                                                    }
                                                }
                                            }["PhoneWindow.useEffect.connectSSE"]);
                                        } else {
                                            // Incoming message from other contact
                                            if (isAtBottomRef.current) {
                                                // User is at bottom: stay pinned to bottom and mark read ONLY if tab visible & focused
                                                requestAnimationFrame({
                                                    "PhoneWindow.useEffect.connectSSE": ()=>{
                                                        if (messagesContainerRef.current) {
                                                            messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
                                                        }
                                                    }
                                                }["PhoneWindow.useEffect.connectSSE"]);
                                                markChatReadRef.current(chatJid, true);
                                            } else {
                                                // User is scrolled up (> 150px): count badge increment and do not mark read
                                                setUnseenCount({
                                                    "PhoneWindow.useEffect.connectSSE": (prev)=>prev + 1
                                                }["PhoneWindow.useEffect.connectSSE"]);
                                                setShowScrollBottomBtn(true);
                                            }
                                        }
                                    }
                                    const shouldResetUnread = activeChatJidRef.current === chatJid && isAtBottomRef.current && canMarkAsReadRef.current();
                                    // Update chat list, newest first
                                    setChats({
                                        "PhoneWindow.useEffect.connectSSE": (prev)=>{
                                            const updated = prev.map({
                                                "PhoneWindow.useEffect.connectSSE.updated": (c)=>c.jid === chatJid ? {
                                                        ...c,
                                                        lastMessage: newMsg.text || `[${newMsg.type || "media"}]`,
                                                        timestamp: newMsg.timestamp,
                                                        unreadCount: shouldResetUnread ? 0 : newMsg.fromMe ? c.unreadCount : c.unreadCount + 1
                                                    } : c
                                            }["PhoneWindow.useEffect.connectSSE.updated"]);
                                            return sortChats(updated);
                                        }
                                    }["PhoneWindow.useEffect.connectSSE"]);
                                }
                            } catch  {}
                        }
                    }["PhoneWindow.useEffect.connectSSE"]);
                    es.addEventListener("contacts:update", {
                        "PhoneWindow.useEffect.connectSSE": (e)=>{
                            try {
                                const payload = JSON.parse(e.data);
                                if (payload.accountId === instance.id) {
                                    triggerThrottledContactsUpdate();
                                }
                            } catch  {}
                        }
                    }["PhoneWindow.useEffect.connectSSE"]);
                    es.addEventListener("contacts:upsert", {
                        "PhoneWindow.useEffect.connectSSE": (e)=>{
                            try {
                                const payload = JSON.parse(e.data);
                                if (payload.accountId === instance.id) {
                                    triggerThrottledContactsUpdate();
                                }
                            } catch  {}
                        }
                    }["PhoneWindow.useEffect.connectSSE"]);
                    es.addEventListener("message:update", {
                        "PhoneWindow.useEffect.connectSSE": (e)=>{
                            try {
                                const payload = JSON.parse(e.data);
                                if (payload.accountId === instance.id && payload.data?.messageId) {
                                    const { chatJid, messageId, status, text, reactions } = payload.data;
                                    if (activeChatJidRef.current === chatJid) {
                                        setActiveChat({
                                            "PhoneWindow.useEffect.connectSSE": (prev)=>{
                                                if (!prev || prev.jid !== chatJid) return prev;
                                                const prevMsgs = prev.messages ?? [];
                                                const target = prevMsgs.find({
                                                    "PhoneWindow.useEffect.connectSSE.target": (m)=>m.id === messageId
                                                }["PhoneWindow.useEffect.connectSSE.target"]);
                                                if (!target) return prev;
                                                const updated = {
                                                    ...target,
                                                    ...status ? {
                                                        status
                                                    } : {},
                                                    ...text ? {
                                                        text
                                                    } : {},
                                                    ...reactions !== undefined ? {
                                                        reactions
                                                    } : {}
                                                };
                                                return {
                                                    ...prev,
                                                    messages: mergeMessages(prevMsgs, updated)
                                                };
                                            }
                                        }["PhoneWindow.useEffect.connectSSE"]);
                                    }
                                }
                            } catch  {}
                        }
                    }["PhoneWindow.useEffect.connectSSE"]);
                    es.addEventListener("sync:start", {
                        "PhoneWindow.useEffect.connectSSE": (e)=>{
                            try {
                                const payload = JSON.parse(e.data);
                                if (payload.accountId === instance.id && payload.data?.chatJid === activeChatJidRef.current) {
                                    setSyncStatus("syncing");
                                }
                            } catch  {}
                        }
                    }["PhoneWindow.useEffect.connectSSE"]);
                    es.addEventListener("sync:done", {
                        "PhoneWindow.useEffect.connectSSE": (e)=>{
                            try {
                                const payload = JSON.parse(e.data);
                                if (payload.accountId === instance.id && payload.data?.chatJid === activeChatJidRef.current) {
                                    if (autoSyncSafetyTimerRef.current) {
                                        clearTimeout(autoSyncSafetyTimerRef.current);
                                        autoSyncSafetyTimerRef.current = null;
                                    }
                                    const newMessages = typeof payload.data?.newMessages === "number" ? payload.data.newMessages : 0;
                                    const isComplete = Boolean(payload.data?.historyComplete);
                                    if (newMessages === 0) {
                                        zeroNewMessagesRef.current.add(payload.data.chatJid);
                                    }
                                    if (isComplete) {
                                        setHasMoreOlder(false);
                                        setSessionCompleteJids({
                                            "PhoneWindow.useEffect.connectSSE": (prev)=>new Set(prev).add(payload.data.chatJid)
                                        }["PhoneWindow.useEffect.connectSSE"]);
                                        setActiveChat({
                                            "PhoneWindow.useEffect.connectSSE": (prev)=>prev ? {
                                                    ...prev,
                                                    historyComplete: true
                                                } : null
                                        }["PhoneWindow.useEffect.connectSSE"]);
                                        setChats({
                                            "PhoneWindow.useEffect.connectSSE": (prev)=>prev.map({
                                                    "PhoneWindow.useEffect.connectSSE": (c)=>c.jid === payload.data.chatJid ? {
                                                            ...c,
                                                            historyComplete: true
                                                        } : c
                                                }["PhoneWindow.useEffect.connectSSE"])
                                        }["PhoneWindow.useEffect.connectSSE"]);
                                    }
                                    if (newMessages > 0) {
                                        setSyncStatus("idle");
                                        // Reload latest messages for active chat
                                        const openJid = activeChatJidRef.current;
                                        if (openJid) {
                                            fetch(`/api/whatsapp/instances/${instance.id}/messages?chat=${encodeURIComponent(openJid)}&limit=50`).then({
                                                "PhoneWindow.useEffect.connectSSE": (r)=>r.json()
                                            }["PhoneWindow.useEffect.connectSSE"]).then({
                                                "PhoneWindow.useEffect.connectSSE": (d)=>{
                                                    if (d.success && Array.isArray(d.messages) && activeChatJidRef.current === openJid) {
                                                        setActiveChat({
                                                            "PhoneWindow.useEffect.connectSSE": (prev)=>{
                                                                if (!prev || prev.jid !== openJid) return prev;
                                                                return {
                                                                    ...prev,
                                                                    messages: mergeMessages(prev.messages ?? [], d.messages)
                                                                };
                                                            }
                                                        }["PhoneWindow.useEffect.connectSSE"]);
                                                    }
                                                }
                                            }["PhoneWindow.useEffect.connectSSE"]).catch({
                                                "PhoneWindow.useEffect.connectSSE": ()=>{}
                                            }["PhoneWindow.useEffect.connectSSE"]);
                                        }
                                    } else {
                                        setHasMoreOlder(false);
                                        setSyncStatus("idle");
                                    }
                                }
                            } catch  {}
                        }
                    }["PhoneWindow.useEffect.connectSSE"]);
                    es.addEventListener("sync:timeout", {
                        "PhoneWindow.useEffect.connectSSE": (e)=>{
                            try {
                                const payload = JSON.parse(e.data);
                                if (payload.accountId === instance.id && payload.data?.chatJid === activeChatJidRef.current) {
                                    if (autoSyncSafetyTimerRef.current) {
                                        clearTimeout(autoSyncSafetyTimerRef.current);
                                        autoSyncSafetyTimerRef.current = null;
                                    }
                                    const trigger = payload.data?.trigger || syncTriggerRef.current;
                                    if (trigger === "auto_open" || trigger === "closed") {
                                        // Soft timeout for auto-open: do not show yellow warning and persist complete state in UI
                                        setSyncStatus("idle");
                                        setHasMoreOlder(false);
                                        setSessionCompleteJids({
                                            "PhoneWindow.useEffect.connectSSE": (prev)=>new Set(prev).add(payload.data.chatJid)
                                        }["PhoneWindow.useEffect.connectSSE"]);
                                        setActiveChat({
                                            "PhoneWindow.useEffect.connectSSE": (prev)=>prev ? {
                                                    ...prev,
                                                    historyComplete: true
                                                } : null
                                        }["PhoneWindow.useEffect.connectSSE"]);
                                        setChats({
                                            "PhoneWindow.useEffect.connectSSE": (prev)=>prev.map({
                                                    "PhoneWindow.useEffect.connectSSE": (c)=>c.jid === payload.data.chatJid ? {
                                                            ...c,
                                                            historyComplete: true
                                                        } : c
                                                }["PhoneWindow.useEffect.connectSSE"])
                                        }["PhoneWindow.useEffect.connectSSE"]);
                                    } else {
                                        // User-initiated sync (scrolled up or clicked Retry): show yellow warning
                                        setSyncStatus("timeout");
                                    }
                                }
                            } catch  {}
                        }
                    }["PhoneWindow.useEffect.connectSSE"]);
                    es.addEventListener("presence:update", {
                        "PhoneWindow.useEffect.connectSSE": (e)=>{
                            try {
                                const payload = JSON.parse(e.data);
                                if (payload.accountId === instance.id && payload.data?.chatJid === activeChatJidRef.current) {
                                    setIsContactTyping(Boolean(payload.data.isTyping));
                                }
                            } catch  {}
                        }
                    }["PhoneWindow.useEffect.connectSSE"]);
                }
            }["PhoneWindow.useEffect.connectSSE"];
            connectSSE();
            return ({
                "PhoneWindow.useEffect": ()=>{
                    clearTimeout(initialTimer);
                    if (syncSilenceTimerRef.current) clearTimeout(syncSilenceTimerRef.current);
                    if (chatBatchTimerRef.current) clearTimeout(chatBatchTimerRef.current);
                    if (contactsBatchTimerRef.current) clearTimeout(contactsBatchTimerRef.current);
                    for (const unsub of unsubs)unsub();
                }
            })["PhoneWindow.useEffect"];
        }
    }["PhoneWindow.useEffect"], [
        instance.id,
        waCtx
    ]);
    // Memoized deduplicated messages for the active conversation (render safety net)
    const renderedMessages = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useMemo"])({
        "PhoneWindow.useMemo[renderedMessages]": ()=>{
            if (!activeChat || !activeChat.messages) return [];
            const seen = new Set();
            const deduped = [];
            for (const m of activeChat.messages){
                if (!m || !m.id || seen.has(m.id)) continue;
                seen.add(m.id);
                deduped.push(m);
            }
            return deduped;
        }
    }["PhoneWindow.useMemo[renderedMessages]"], [
        activeChat
    ]);
    // Layout effect to restore scroll position or adjust scroll during pagination
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useLayoutEffect"])({
        "PhoneWindow.useLayoutEffect": ()=>{
            const container = messagesContainerRef.current;
            if (!container) return;
            // Case 1: Prepending older messages (pagination)
            if (prependingRef.current) {
                const heightDelta = container.scrollHeight - prependingRef.current.prevScrollHeight;
                container.scrollTop = prependingRef.current.prevScrollTop + heightDelta;
                prependingRef.current = null;
                return;
            }
            // Case 2: Opening / restoring a chat
            if (pendingRestoreRef.current && pendingRestoreRef.current.chatJid === activeChatJidRef.current) {
                const { chatJid, savedState } = pendingRestoreRef.current;
                const restored = restoreScrollPosition(container, savedState);
                if (!restored) {
                    container.scrollTop = container.scrollHeight;
                }
                pendingRestoreRef.current = null;
                setIsPositionRestored(true);
                const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
                const isAtBottom = distanceFromBottom <= 150;
                isAtBottomRef.current = isAtBottom;
                setShowScrollBottomBtn(!isAtBottom);
                waCtx?.setActiveChatView(instance.id, chatJid, isAtBottom);
                if (isAtBottom) {
                    // Mark as read only once per open when user is at the bottom AND tab is visible + focused
                    markChatReadRef.current(chatJid);
                }
            }
        }
    }["PhoneWindow.useLayoutEffect"], [
        renderedMessages,
        instance.id,
        waCtx
    ]);
    // Lifecycle: prune scroll state older than 30 days and save on unmount
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "PhoneWindow.useEffect": ()=>{
            pruneOldScrollStates();
            const container = messagesContainerRef.current;
            return ({
                "PhoneWindow.useEffect": ()=>{
                    if (activeChatJidRef.current && container) {
                        const state = computeCurrentScrollState(container);
                        saveScrollState(instance.id, activeChatJidRef.current, state);
                    }
                    if (scrollDebounceRef.current) {
                        clearTimeout(scrollDebounceRef.current);
                    }
                }
            })["PhoneWindow.useEffect"];
        }
    }["PhoneWindow.useEffect"], [
        instance.id
    ]);
    const handleOpenChat = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[handleOpenChat]": (chat)=>{
            // Send paused presence for previous chat if typing
            if (activeChatJidRef.current && activeChatJidRef.current !== chat.jid) {
                sendPausedPresence(activeChatJidRef.current);
            }
            // Save scroll position of currently open chat before switching
            if (activeChatJidRef.current && messagesContainerRef.current) {
                const state = computeCurrentScrollState(messagesContainerRef.current);
                saveScrollState(instance.id, activeChatJidRef.current, state);
            }
            if (scrollDebounceRef.current) {
                clearTimeout(scrollDebounceRef.current);
            }
            activeChatJidRef.current = chat.jid;
            setActiveChatJid(chat.jid);
            waCtx?.setActiveChatView(instance.id, chat.jid, true);
            setIsPositionRestored(false);
            setShowScrollBottomBtn(false);
            setUnseenCount(0);
            setIsLoadingMessages(true);
            setActiveChat({
                ...chat,
                messages: "messages" in chat && Array.isArray(chat.messages) ? mergeMessages([], chat.messages) : []
            });
            setSyncStatus("idle");
            setHasMoreOlder(true);
            setIsContactTyping(false);
            const savedState = loadScrollState(instance.id, chat.jid);
            // Fetch latest 50 messages from DB
            ({
                "PhoneWindow.useCallback[handleOpenChat]": async ()=>{
                    try {
                        const res = await fetch(`/api/whatsapp/instances/${instance.id}/messages?chat=${encodeURIComponent(chat.jid)}&limit=50`);
                        const data = await res.json();
                        if (activeChatJidRef.current !== chat.jid) return;
                        let fetchedMessages = data.success && Array.isArray(data.messages) ? data.messages : [];
                        // If not at bottom and anchor message is saved, search up to 10 older pages if anchor not in first 50
                        if (savedState && !savedState.atBottom && savedState.anchorMessageId) {
                            let pageCount = 0;
                            while(pageCount < 10 && fetchedMessages.length > 0 && !fetchedMessages.some({
                                "PhoneWindow.useCallback[handleOpenChat]": (m)=>m.id === savedState.anchorMessageId
                            }["PhoneWindow.useCallback[handleOpenChat]"])){
                                pageCount++;
                                const oldestMsg = fetchedMessages[0];
                                const oldestTs = oldestMsg.timestamp;
                                const oldestSeq = oldestMsg.seq ?? 0;
                                if (oldestTs == null) break;
                                try {
                                    const pRes = await fetch(`/api/whatsapp/instances/${instance.id}/messages?chat=${encodeURIComponent(chat.jid)}&before=${oldestTs}&beforeSeq=${oldestSeq}&limit=50`);
                                    const pData = await pRes.json();
                                    if (pData.success && Array.isArray(pData.messages) && pData.messages.length > 0) {
                                        fetchedMessages = mergeMessages(pData.messages, fetchedMessages);
                                        if (fetchedMessages.some({
                                            "PhoneWindow.useCallback[handleOpenChat]": (m)=>m.id === savedState.anchorMessageId
                                        }["PhoneWindow.useCallback[handleOpenChat]"])) {
                                            break;
                                        }
                                    } else {
                                        break;
                                    }
                                } catch  {
                                    break;
                                }
                            }
                        }
                        if (activeChatJidRef.current !== chat.jid) return;
                        pendingRestoreRef.current = {
                            chatJid: chat.jid,
                            savedState: savedState || {
                                atBottom: true,
                                anchorMessageId: null,
                                anchorOffset: 0,
                                updatedAt: Date.now()
                            }
                        };
                        const serverComplete = Boolean(data.historyComplete);
                        if (serverComplete) {
                            setSessionCompleteJids({
                                "PhoneWindow.useCallback[handleOpenChat]": (prev)=>new Set(prev).add(chat.jid)
                            }["PhoneWindow.useCallback[handleOpenChat]"]);
                            setChats({
                                "PhoneWindow.useCallback[handleOpenChat]": (prev)=>prev.map({
                                        "PhoneWindow.useCallback[handleOpenChat]": (c)=>c.jid === chat.jid ? {
                                                ...c,
                                                historyComplete: true
                                            } : c
                                    }["PhoneWindow.useCallback[handleOpenChat]"])
                            }["PhoneWindow.useCallback[handleOpenChat]"]);
                        }
                        setActiveChat({
                            "PhoneWindow.useCallback[handleOpenChat]": (prev)=>{
                                if (!prev || prev.jid !== chat.jid) return prev;
                                return {
                                    ...prev,
                                    historyComplete: serverComplete || prev.historyComplete,
                                    messages: mergeMessages([], fetchedMessages)
                                };
                            }
                        }["PhoneWindow.useCallback[handleOpenChat]"]);
                        setIsLoadingMessages(false);
                        // Trigger sync once when chat is opened if !historyComplete and local messages < 50
                        const isComplete = Boolean(serverComplete || chat.historyComplete || sessionCompleteJids.has(chat.jid));
                        if (!isComplete && fetchedMessages.length < 50) {
                            syncTriggerRef.current = "auto_open";
                            setSyncStatus("syncing");
                            if (autoSyncSafetyTimerRef.current) clearTimeout(autoSyncSafetyTimerRef.current);
                            autoSyncSafetyTimerRef.current = setTimeout({
                                "PhoneWindow.useCallback[handleOpenChat]": ()=>{
                                    autoSyncSafetyTimerRef.current = null;
                                    if (activeChatJidRef.current === chat.jid && syncTriggerRef.current === "auto_open") {
                                        setSyncStatus("idle");
                                        setHasMoreOlder(false);
                                        setSessionCompleteJids({
                                            "PhoneWindow.useCallback[handleOpenChat]": (prev)=>new Set(prev).add(chat.jid)
                                        }["PhoneWindow.useCallback[handleOpenChat]"]);
                                        setActiveChat({
                                            "PhoneWindow.useCallback[handleOpenChat]": (prev)=>prev ? {
                                                    ...prev,
                                                    historyComplete: true
                                                } : null
                                        }["PhoneWindow.useCallback[handleOpenChat]"]);
                                    }
                                }
                            }["PhoneWindow.useCallback[handleOpenChat]"], 10_000);
                            fetch(`/api/whatsapp/instances/${instance.id}/chats/${encodeURIComponent(chat.jid)}/sync`, {
                                method: "POST",
                                headers: {
                                    "Content-Type": "application/json"
                                },
                                body: JSON.stringify({
                                    trigger: "auto_open"
                                })
                            }).catch({
                                "PhoneWindow.useCallback[handleOpenChat]": ()=>{}
                            }["PhoneWindow.useCallback[handleOpenChat]"]);
                        } else {
                            setSyncStatus("idle");
                            if (isComplete || fetchedMessages.length >= 50) setHasMoreOlder(false);
                        }
                    } catch (err) {
                        console.error("Failed to fetch messages for chat:", err);
                        if (activeChatJidRef.current === chat.jid) {
                            setIsLoadingMessages(false);
                            setIsPositionRestored(true);
                        }
                    }
                }
            })["PhoneWindow.useCallback[handleOpenChat]"]();
        }
    }["PhoneWindow.useCallback[handleOpenChat]"], [
        instance.id,
        sessionCompleteJids,
        sendPausedPresence,
        waCtx
    ]);
    const handleBackToChats = ()=>{
        sendPausedPresence();
        if (activeChatJidRef.current && messagesContainerRef.current) {
            const state = computeCurrentScrollState(messagesContainerRef.current);
            saveScrollState(instance.id, activeChatJidRef.current, state);
        }
        if (scrollDebounceRef.current) {
            clearTimeout(scrollDebounceRef.current);
        }
        const closedJid = activeChatJidRef.current;
        markedOpenKeyRef.current = null;
        if (autoSyncSafetyTimerRef.current) {
            clearTimeout(autoSyncSafetyTimerRef.current);
            autoSyncSafetyTimerRef.current = null;
        }
        activeChatJidRef.current = null;
        setActiveChatJid(null);
        waCtx?.setActiveChatView(instance.id, null, false);
        setActiveChat(null);
        setIsLoadingMessages(false);
        setSyncStatus("idle");
        syncTriggerRef.current = null;
        setIsContactTyping(false);
        setShowScrollBottomBtn(false);
        setUnseenCount(0);
        if (closedJid) {
            fetch(`/api/whatsapp/instances/${instance.id}/chats/close`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    jid: closedJid,
                    clientId: waCtx?.clientId
                })
            }).catch(()=>{});
        }
    };
    const handleScrollToBottom = ()=>{
        if (messagesContainerRef.current) {
            messagesContainerRef.current.scrollTo({
                top: messagesContainerRef.current.scrollHeight,
                behavior: "smooth"
            });
        }
        setUnseenCount(0);
        setShowScrollBottomBtn(false);
        isAtBottomRef.current = true;
        if (activeChatJidRef.current) {
            waCtx?.setActiveChatView(instance.id, activeChatJidRef.current, true);
            saveScrollState(instance.id, activeChatJidRef.current, {
                atBottom: true,
                anchorMessageId: null,
                anchorOffset: 0
            });
            markChatReadIfEligible(activeChatJidRef.current);
        }
    };
    const handleRetrySync = ()=>{
        if (!activeChat) return;
        syncTriggerRef.current = "user";
        setSyncStatus("syncing");
        fetch(`/api/whatsapp/instances/${instance.id}/chats/${encodeURIComponent(activeChat.jid)}/sync`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                trigger: "user"
            })
        }).catch(()=>{});
    };
    const handleMessagesScroll = async (e)=>{
        const el = e.currentTarget;
        const msgs = activeChat?.messages ?? [];
        const isScrollable = el.scrollHeight > el.clientHeight + 10;
        const isComplete = Boolean(activeChat?.historyComplete || activeChat && sessionCompleteJids.has(activeChat.jid));
        const returnedZero = Boolean(activeChat && zeroNewMessagesRef.current.has(activeChat.jid));
        // Calculate distance from bottom
        const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
        const isAtBottom = distanceFromBottom <= 150;
        isAtBottomRef.current = isAtBottom;
        if (activeChatJidRef.current) {
            waCtx?.setActiveChatView(instance.id, activeChatJidRef.current, isAtBottom);
        }
        if (isAtBottom) {
            setShowScrollBottomBtn(false);
            setUnseenCount(0);
            if (activeChatJidRef.current) {
                markChatReadIfEligible(activeChatJidRef.current);
            }
        } else {
            setShowScrollBottomBtn(true);
        }
        // Debounced scroll persistence (~200ms)
        if (scrollDebounceRef.current) clearTimeout(scrollDebounceRef.current);
        scrollDebounceRef.current = setTimeout(()=>{
            if (activeChatJidRef.current && messagesContainerRef.current) {
                const state = computeCurrentScrollState(messagesContainerRef.current);
                saveScrollState(instance.id, activeChatJidRef.current, state);
            }
        }, 200);
        // Infinite scroll up / pagination
        if (el.scrollTop === 0 && isScrollable && !isLoadingOlder && syncStatus !== "syncing" && hasMoreOlder && !isComplete && !returnedZero && activeChat && msgs.length > 0) {
            const oldest = msgs[0];
            if (!oldest) return;
            setIsLoadingOlder(true);
            prependingRef.current = {
                prevScrollHeight: el.scrollHeight,
                prevScrollTop: el.scrollTop
            };
            try {
                const oldestSeq = oldest.seq ?? 0;
                const res = await fetch(`/api/whatsapp/instances/${instance.id}/messages?chat=${encodeURIComponent(activeChat.jid)}&before=${oldest.timestamp}&beforeSeq=${oldestSeq}&limit=50`);
                const data = await res.json();
                if (data.success && Array.isArray(data.messages)) {
                    if (data.messages.length === 0) {
                        prependingRef.current = null;
                        // Local messages exhausted. Trigger phone fetch if history is not complete.
                        if (!isComplete && !returnedZero) {
                            syncTriggerRef.current = "user";
                            setSyncStatus("syncing");
                            fetch(`/api/whatsapp/instances/${instance.id}/chats/${encodeURIComponent(activeChat.jid)}/sync`, {
                                method: "POST",
                                headers: {
                                    "Content-Type": "application/json"
                                },
                                body: JSON.stringify({
                                    trigger: "user"
                                })
                            }).catch(()=>{});
                        } else {
                            setHasMoreOlder(false);
                        }
                    } else {
                        setActiveChat((prev)=>{
                            if (!prev || prev.jid !== activeChat.jid) return prev;
                            return {
                                ...prev,
                                messages: mergeMessages(data.messages, prev.messages ?? [])
                            };
                        });
                    }
                } else {
                    prependingRef.current = null;
                }
            } catch (err) {
                prependingRef.current = null;
                console.error("Failed to load older messages:", err);
            } finally{
                setIsLoadingOlder(false);
            }
        }
    };
    const handleSelectContact = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[handleSelectContact]": async (contact)=>{
            setSyncingContactJid(contact.jid);
            try {
                const res = await fetch(`/api/whatsapp/instances/${instance.id}/chats`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        jid: contact.jid
                    })
                });
                const data = await res.json();
                if (data.success && data.chat) {
                    const normalizedChat = {
                        jid: data.chat.jid,
                        name: data.chat.name,
                        phoneNumber: data.chat.phoneNumber,
                        avatar: data.chat.avatar,
                        lastMessage: data.chat.lastMessage || "Conversation started",
                        timestamp: data.chat.timestamp || Date.now(),
                        unreadCount: data.chat.unreadCount || 0,
                        historyComplete: data.chat.historyComplete
                    };
                    setChats({
                        "PhoneWindow.useCallback[handleSelectContact]": (prev)=>{
                            const exists = prev.findIndex({
                                "PhoneWindow.useCallback[handleSelectContact].exists": (c)=>c.jid === normalizedChat.jid
                            }["PhoneWindow.useCallback[handleSelectContact].exists"]);
                            if (exists >= 0) {
                                const next = [
                                    ...prev
                                ];
                                next[exists] = normalizedChat;
                                return next;
                            }
                            return [
                                normalizedChat,
                                ...prev
                            ];
                        }
                    }["PhoneWindow.useCallback[handleSelectContact]"]);
                    setContacts({
                        "PhoneWindow.useCallback[handleSelectContact]": (prev)=>prev.map({
                                "PhoneWindow.useCallback[handleSelectContact]": (c)=>c.jid === contact.jid ? {
                                        ...c,
                                        hasChat: true
                                    } : c
                            }["PhoneWindow.useCallback[handleSelectContact]"])
                    }["PhoneWindow.useCallback[handleSelectContact]"]);
                    handleOpenChat(normalizedChat);
                    onTriggerToast(`Synced chat with ${contact.name}`);
                } else {
                    const fallbackNow = Date.now();
                    const placeholderChat = {
                        jid: contact.jid,
                        name: contact.name,
                        phoneNumber: contact.phoneNumber,
                        lastMessage: contact.lastMessage || "Conversation started",
                        timestamp: contact.timestamp || fallbackNow,
                        unreadCount: 0
                    };
                    handleOpenChat(placeholderChat);
                }
            } catch (e) {
                console.error("Failed to sync contact:", e);
            } finally{
                setSyncingContactJid(null);
            }
        }
    }["PhoneWindow.useCallback[handleSelectContact]"], [
        instance.id,
        handleOpenChat,
        onTriggerToast
    ]);
    const handleRemoveChatFromActive = async (e, jid)=>{
        e.stopPropagation();
        try {
            await fetch(`/api/whatsapp/instances/${instance.id}/chats/${encodeURIComponent(jid)}`, {
                method: "DELETE"
            });
            clearScrollState(instance.id, jid);
            setChats((prev)=>prev.filter((c)=>c.jid !== jid));
            setContacts((prev)=>prev.map((c)=>c.jid === jid ? {
                        ...c,
                        hasChat: false
                    } : c));
            if (activeChatJid === jid) {
                setActiveChat(null);
                setActiveChatJid(null);
            }
            onTriggerToast("Removed from active view");
        } catch (e) {
            console.error("Failed to remove chat:", e);
        }
    };
    const handleSendMessage = async (e)=>{
        e.preventDefault();
        if (!messageInput.trim() || !activeChat) return;
        const textToSend = messageInput.trim();
        const chatJid = activeChat.jid;
        setMessageInput("");
        setIsSending(true);
        const tempId = `temp_${Date.now()}`;
        const optimisticMsg = {
            id: tempId,
            sender: "me",
            text: textToSend,
            timestamp: Date.now(),
            fromMe: true,
            status: "pending"
        };
        // Optimistically update conversation view
        sendPausedPresence(chatJid);
        setActiveChat((prev)=>{
            if (!prev || prev.jid !== chatJid) return prev;
            return {
                ...prev,
                lastMessage: textToSend,
                timestamp: Date.now(),
                messages: mergeMessages(prev.messages ?? [], optimisticMsg)
            };
        });
        // Requirement 16: Sent messages always scroll to bottom immediately and reset count
        setUnseenCount(0);
        setShowScrollBottomBtn(false);
        isAtBottomRef.current = true;
        saveScrollState(instance.id, chatJid, {
            atBottom: true,
            anchorMessageId: null,
            anchorOffset: 0
        });
        requestAnimationFrame(()=>{
            if (messagesContainerRef.current) {
                messagesContainerRef.current.scrollTo({
                    top: messagesContainerRef.current.scrollHeight,
                    behavior: "smooth"
                });
            }
        });
        try {
            const res = await fetch(`/api/whatsapp/instances/${instance.id}/messages`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    to: chatJid,
                    text: textToSend
                })
            });
            const data = await res.json();
            if (data.success && data.message) {
                const realMsg = data.message;
                setActiveChat((prev)=>{
                    if (!prev || prev.jid !== chatJid) return prev;
                    const remaining = (prev.messages ?? []).filter((m)=>m.id !== tempId);
                    return {
                        ...prev,
                        lastMessage: realMsg.text,
                        timestamp: realMsg.timestamp,
                        messages: mergeMessages(remaining, realMsg)
                    };
                });
                setChats((prev)=>prev.map((c)=>c.jid === chatJid ? {
                            ...c,
                            lastMessage: realMsg.text,
                            timestamp: realMsg.timestamp
                        } : c));
                setTimeout(()=>{
                    fetchChats();
                }, 1500);
            } else {
                // Rollback optimistic message if failed
                setActiveChat((prev)=>{
                    if (!prev || prev.jid !== chatJid) return prev;
                    return {
                        ...prev,
                        messages: (prev.messages ?? []).filter((m)=>m.id !== tempId)
                    };
                });
                onTriggerToast(data.error || "Failed to send message");
            }
        } catch (err) {
            setActiveChat((prev)=>{
                if (!prev || prev.jid !== chatJid) return prev;
                return {
                    ...prev,
                    messages: (prev.messages ?? []).filter((m)=>m.id !== tempId)
                };
            });
            const errMsg = err instanceof Error ? err.message : "Network error sending message";
            onTriggerToast(errMsg);
        } finally{
            setIsSending(false);
        }
    };
    const handleMessageInputChange = (e)=>{
        const val = e.target.value;
        setMessageInput(val);
        if (!activeChat || instance.uiStatus !== "connected") return;
        if (!val.trim()) {
            sendPausedPresence(activeChat.jid);
            return;
        }
        isTypingRef.current = true;
        fetch(`/api/whatsapp/instances/${instance.id}/presence`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                chatJid: activeChat.jid,
                presence: "composing"
            })
        }).catch(()=>{});
        if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
        typingTimerRef.current = setTimeout(()=>{
            sendPausedPresence(activeChatJidRef.current);
        }, 2000);
    };
    const startUploadWithXhr = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[startUploadWithXhr]": (tempId, file, recipient, mediaType, caption, signature, localUrl)=>{
            const formData = new FormData();
            formData.append("file", file);
            formData.append("recipient", recipient);
            formData.append("mediaType", mediaType || "document");
            formData.append("tempId", tempId);
            if (caption) formData.append("caption", caption);
            if (file.name) formData.append("fileName", file.name);
            setUploadProgressMap({
                "PhoneWindow.useCallback[startUploadWithXhr]": (prev)=>({
                        ...prev,
                        [tempId]: 0
                    })
            }["PhoneWindow.useCallback[startUploadWithXhr]"]);
            setFailedUploadIds({
                "PhoneWindow.useCallback[startUploadWithXhr]": (prev)=>{
                    const next = new Set(prev);
                    next.delete(tempId);
                    return next;
                }
            }["PhoneWindow.useCallback[startUploadWithXhr]"]);
            setUploadingFileSignatures({
                "PhoneWindow.useCallback[startUploadWithXhr]": (prev)=>new Set(prev).add(signature)
            }["PhoneWindow.useCallback[startUploadWithXhr]"]);
            uploadFileMapRef.current.set(tempId, {
                file,
                recipient,
                mediaType,
                caption,
                signature
            });
            const xhr = new XMLHttpRequest();
            uploadXhrMapRef.current.set(tempId, xhr);
            xhr.upload.onprogress = ({
                "PhoneWindow.useCallback[startUploadWithXhr]": (ev)=>{
                    if (ev.lengthComputable && ev.total > 0) {
                        const pct = Math.min(99, Math.round(ev.loaded / ev.total * 100));
                        setUploadProgressMap({
                            "PhoneWindow.useCallback[startUploadWithXhr]": (prev)=>({
                                    ...prev,
                                    [tempId]: pct
                                })
                        }["PhoneWindow.useCallback[startUploadWithXhr]"]);
                    }
                }
            })["PhoneWindow.useCallback[startUploadWithXhr]"];
            const markFailed = {
                "PhoneWindow.useCallback[startUploadWithXhr].markFailed": (errMsg)=>{
                    uploadXhrMapRef.current.delete(tempId);
                    setUploadingFileSignatures({
                        "PhoneWindow.useCallback[startUploadWithXhr].markFailed": (prev)=>{
                            const next = new Set(prev);
                            next.delete(signature);
                            return next;
                        }
                    }["PhoneWindow.useCallback[startUploadWithXhr].markFailed"]);
                    setFailedUploadIds({
                        "PhoneWindow.useCallback[startUploadWithXhr].markFailed": (prev)=>new Set(prev).add(tempId)
                    }["PhoneWindow.useCallback[startUploadWithXhr].markFailed"]);
                    setActiveChat({
                        "PhoneWindow.useCallback[startUploadWithXhr].markFailed": (prev)=>{
                            if (!prev || prev.jid !== recipient) return prev;
                            return {
                                ...prev,
                                messages: (prev.messages ?? []).map({
                                    "PhoneWindow.useCallback[startUploadWithXhr].markFailed": (m)=>m.id === tempId ? {
                                            ...m,
                                            status: "error"
                                        } : m
                                }["PhoneWindow.useCallback[startUploadWithXhr].markFailed"])
                            };
                        }
                    }["PhoneWindow.useCallback[startUploadWithXhr].markFailed"]);
                    onTriggerToast(errMsg);
                }
            }["PhoneWindow.useCallback[startUploadWithXhr].markFailed"];
            xhr.onload = ({
                "PhoneWindow.useCallback[startUploadWithXhr]": async ()=>{
                    uploadXhrMapRef.current.delete(tempId);
                    setUploadingFileSignatures({
                        "PhoneWindow.useCallback[startUploadWithXhr]": (prev)=>{
                            const next = new Set(prev);
                            next.delete(signature);
                            return next;
                        }
                    }["PhoneWindow.useCallback[startUploadWithXhr]"]);
                    try {
                        const data = JSON.parse(xhr.responseText || "{}");
                        if (xhr.status >= 200 && xhr.status < 300 && data.success && data.message) {
                            const realMsg = data.message;
                            uploadFileMapRef.current.delete(tempId);
                            setUploadProgressMap({
                                "PhoneWindow.useCallback[startUploadWithXhr]": (prev)=>{
                                    const next = {
                                        ...prev
                                    };
                                    delete next[tempId];
                                    return next;
                                }
                            }["PhoneWindow.useCallback[startUploadWithXhr]"]);
                            // Keep sent file's blob in browser cache under real message ID
                            setCachedMediaUrls({
                                "PhoneWindow.useCallback[startUploadWithXhr]": (prev)=>({
                                        ...prev,
                                        [realMsg.id]: localUrl
                                    })
                            }["PhoneWindow.useCallback[startUploadWithXhr]"]);
                            await (0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$media$2d$cache$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["saveMediaToCache"])(instance.id, realMsg.id, file, file.type || "application/octet-stream");
                            setActiveChat({
                                "PhoneWindow.useCallback[startUploadWithXhr]": (prev)=>{
                                    if (!prev || prev.jid !== recipient) return prev;
                                    const withoutTemp = (prev.messages ?? []).filter({
                                        "PhoneWindow.useCallback[startUploadWithXhr].withoutTemp": (m)=>m.id !== tempId
                                    }["PhoneWindow.useCallback[startUploadWithXhr].withoutTemp"]);
                                    return {
                                        ...prev,
                                        lastMessage: realMsg.text || `[${realMsg.type || "media"}]`,
                                        timestamp: realMsg.timestamp,
                                        messages: mergeMessages(withoutTemp, realMsg)
                                    };
                                }
                            }["PhoneWindow.useCallback[startUploadWithXhr]"]);
                            setTimeout({
                                "PhoneWindow.useCallback[startUploadWithXhr]": ()=>{
                                    fetchChats();
                                }
                            }["PhoneWindow.useCallback[startUploadWithXhr]"], 800);
                        } else {
                            markFailed(data.error || "Failed to send file");
                        }
                    } catch  {
                        markFailed("Failed to send file");
                    }
                }
            })["PhoneWindow.useCallback[startUploadWithXhr]"];
            xhr.onerror = ({
                "PhoneWindow.useCallback[startUploadWithXhr]": ()=>{
                    markFailed("Network error sending file");
                }
            })["PhoneWindow.useCallback[startUploadWithXhr]"];
            xhr.ontimeout = ({
                "PhoneWindow.useCallback[startUploadWithXhr]": ()=>{
                    markFailed("Upload timed out");
                }
            })["PhoneWindow.useCallback[startUploadWithXhr]"];
            xhr.onabort = ({
                "PhoneWindow.useCallback[startUploadWithXhr]": ()=>{
                    uploadXhrMapRef.current.delete(tempId);
                    uploadFileMapRef.current.delete(tempId);
                    setUploadingFileSignatures({
                        "PhoneWindow.useCallback[startUploadWithXhr]": (prev)=>{
                            const next = new Set(prev);
                            next.delete(signature);
                            return next;
                        }
                    }["PhoneWindow.useCallback[startUploadWithXhr]"]);
                    setUploadProgressMap({
                        "PhoneWindow.useCallback[startUploadWithXhr]": (prev)=>{
                            const next = {
                                ...prev
                            };
                            delete next[tempId];
                            return next;
                        }
                    }["PhoneWindow.useCallback[startUploadWithXhr]"]);
                    setFailedUploadIds({
                        "PhoneWindow.useCallback[startUploadWithXhr]": (prev)=>{
                            const next = new Set(prev);
                            next.delete(tempId);
                            return next;
                        }
                    }["PhoneWindow.useCallback[startUploadWithXhr]"]);
                    setActiveChat({
                        "PhoneWindow.useCallback[startUploadWithXhr]": (prev)=>{
                            if (!prev || prev.jid !== recipient) return prev;
                            return {
                                ...prev,
                                messages: (prev.messages ?? []).filter({
                                    "PhoneWindow.useCallback[startUploadWithXhr]": (m)=>m.id !== tempId
                                }["PhoneWindow.useCallback[startUploadWithXhr]"])
                            };
                        }
                    }["PhoneWindow.useCallback[startUploadWithXhr]"]);
                }
            })["PhoneWindow.useCallback[startUploadWithXhr]"];
            xhr.open("POST", `/api/whatsapp/instances/${instance.id}/messages`);
            xhr.send(formData);
        }
    }["PhoneWindow.useCallback[startUploadWithXhr]"], [
        instance.id,
        onTriggerToast,
        fetchChats
    ]);
    const handleCancelUpload = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[handleCancelUpload]": (tempId)=>{
            const xhr = uploadXhrMapRef.current.get(tempId);
            if (xhr) {
                xhr.abort();
            }
        }
    }["PhoneWindow.useCallback[handleCancelUpload]"], []);
    const handleDeleteFailedUpload = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[handleDeleteFailedUpload]": (tempId)=>{
            uploadFileMapRef.current.delete(tempId);
            setFailedUploadIds({
                "PhoneWindow.useCallback[handleDeleteFailedUpload]": (prev)=>{
                    const next = new Set(prev);
                    next.delete(tempId);
                    return next;
                }
            }["PhoneWindow.useCallback[handleDeleteFailedUpload]"]);
            setUploadProgressMap({
                "PhoneWindow.useCallback[handleDeleteFailedUpload]": (prev)=>{
                    const next = {
                        ...prev
                    };
                    delete next[tempId];
                    return next;
                }
            }["PhoneWindow.useCallback[handleDeleteFailedUpload]"]);
            setActiveChat({
                "PhoneWindow.useCallback[handleDeleteFailedUpload]": (prev)=>{
                    if (!prev) return prev;
                    return {
                        ...prev,
                        messages: (prev.messages ?? []).filter({
                            "PhoneWindow.useCallback[handleDeleteFailedUpload]": (m)=>m.id !== tempId
                        }["PhoneWindow.useCallback[handleDeleteFailedUpload]"])
                    };
                }
            }["PhoneWindow.useCallback[handleDeleteFailedUpload]"]);
        }
    }["PhoneWindow.useCallback[handleDeleteFailedUpload]"], []);
    const handleRetryUpload = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[handleRetryUpload]": (tempId)=>{
            const info = uploadFileMapRef.current.get(tempId);
            if (!info) return;
            const localUrl = cachedMediaUrls[tempId] || URL.createObjectURL(info.file);
            setActiveChat({
                "PhoneWindow.useCallback[handleRetryUpload]": (prev)=>{
                    if (!prev || prev.jid !== info.recipient) return prev;
                    return {
                        ...prev,
                        messages: (prev.messages ?? []).map({
                            "PhoneWindow.useCallback[handleRetryUpload]": (m)=>m.id === tempId ? {
                                    ...m,
                                    status: "pending"
                                } : m
                        }["PhoneWindow.useCallback[handleRetryUpload]"])
                    };
                }
            }["PhoneWindow.useCallback[handleRetryUpload]"]);
            startUploadWithXhr(tempId, info.file, info.recipient, info.mediaType, info.caption, info.signature, localUrl);
        }
    }["PhoneWindow.useCallback[handleRetryUpload]"], [
        cachedMediaUrls,
        startUploadWithXhr
    ]);
    const handleFileSelect = async (e)=>{
        const file = e.target.files?.[0];
        if (!file || !activeChat) return;
        e.target.value = "";
        const isDoc = !file.type.startsWith("image/") && !file.type.startsWith("video/") && !file.type.startsWith("audio/");
        const maxBytes = isDoc ? 100 * 1024 * 1024 : 16 * 1024 * 1024;
        if (file.size > maxBytes) {
            onTriggerToast(`File too large. Max allowed is ${isDoc ? "100MB" : "16MB"}`);
            return;
        }
        const signature = `${file.name}:${file.size}:${file.lastModified}`;
        if (uploadingFileSignatures.has(signature)) {
            onTriggerToast("This file is already uploading");
            return;
        }
        let mediaType = "document";
        if (file.type.startsWith("image/")) mediaType = "image";
        else if (file.type.startsWith("video/")) mediaType = "video";
        else if (file.type.startsWith("audio/")) mediaType = "audio";
        // 1. Immediately create local Blob URL and optimistic bubble without waiting for server
        const localUrl = URL.createObjectURL(file);
        const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const caption = messageInput.trim();
        setMessageInput("");
        setCachedMediaUrls((prev)=>({
                ...prev,
                [tempId]: localUrl
            }));
        await (0, __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$lib$2f$whatsapp$2f$media$2d$cache$2e$ts__$5b$app$2d$client$5d$__$28$ecmascript$29$__["saveMediaToCache"])(instance.id, tempId, file, file.type || "application/octet-stream");
        const optimisticMsg = {
            id: tempId,
            sender: "me",
            text: caption,
            timestamp: Date.now(),
            fromMe: true,
            status: "pending",
            type: mediaType,
            mediaMime: file.type || "application/octet-stream",
            fileSize: file.size,
            fileName: file.name,
            mediaStatus: "ready"
        };
        const recipientJid = activeChat.jid;
        setActiveChat((prev)=>{
            if (!prev || prev.jid !== recipientJid) return prev;
            return {
                ...prev,
                messages: mergeMessages(prev.messages ?? [], optimisticMsg)
            };
        });
        requestAnimationFrame(()=>{
            if (messagesContainerRef.current) {
                messagesContainerRef.current.scrollTo({
                    top: messagesContainerRef.current.scrollHeight,
                    behavior: "smooth"
                });
            }
        });
        // 2. Upload via XHR with real progress
        startUploadWithXhr(tempId, file, recipientJid, mediaType, caption, signature, localUrl);
    };
    // Part A: Lightbox helpers
    const lightboxMediaList = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useMemo"])({
        "PhoneWindow.useMemo[lightboxMediaList]": ()=>{
            if (!activeChat?.messages) return [];
            return activeChat.messages.filter({
                "PhoneWindow.useMemo[lightboxMediaList]": (m)=>m.type === "image" || m.type === "video"
            }["PhoneWindow.useMemo[lightboxMediaList]"]);
        }
    }["PhoneWindow.useMemo[lightboxMediaList]"], [
        activeChat
    ]);
    const lightboxIndex = lightboxMsgId ? lightboxMediaList.findIndex((m)=>m.id === lightboxMsgId) : -1;
    const lightboxMsg = lightboxIndex >= 0 ? lightboxMediaList[lightboxIndex] : null;
    const openLightbox = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[openLightbox]": (msg)=>{
            lightboxRestoreFocusRef.current = document.activeElement;
            setLightboxMsgId(msg.id);
            if (!cachedMediaUrls[msg.id] && msg.mediaStatus !== "unavailable" && !unavailableMediaIds.has(msg.id) && !downloadingMediaIds.has(msg.id)) {
                void handleDownloadMedia(msg);
            }
        }
    }["PhoneWindow.useCallback[openLightbox]"], [
        cachedMediaUrls,
        unavailableMediaIds,
        downloadingMediaIds,
        handleDownloadMedia
    ]);
    const closeLightbox = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[closeLightbox]": ()=>{
            setLightboxMsgId(null);
            requestAnimationFrame({
                "PhoneWindow.useCallback[closeLightbox]": ()=>{
                    lightboxRestoreFocusRef.current?.focus();
                }
            }["PhoneWindow.useCallback[closeLightbox]"]);
        }
    }["PhoneWindow.useCallback[closeLightbox]"], []);
    const navigateLightbox = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[navigateLightbox]": (dir)=>{
            if (lightboxIndex < 0) return;
            const nextIdx = lightboxIndex + dir;
            if (nextIdx < 0 || nextIdx >= lightboxMediaList.length) return;
            const nextMsg = lightboxMediaList[nextIdx];
            setLightboxMsgId(nextMsg.id);
            if (!cachedMediaUrls[nextMsg.id] && nextMsg.mediaStatus !== "unavailable" && !unavailableMediaIds.has(nextMsg.id) && !downloadingMediaIds.has(nextMsg.id)) {
                void handleDownloadMedia(nextMsg);
            }
        }
    }["PhoneWindow.useCallback[navigateLightbox]"], [
        lightboxIndex,
        lightboxMediaList,
        cachedMediaUrls,
        unavailableMediaIds,
        downloadingMediaIds,
        handleDownloadMedia
    ]);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "PhoneWindow.useEffect": ()=>{
            if (!lightboxMsgId) return;
            const prevOverflow = document.body.style.overflow;
            document.body.style.overflow = "hidden";
            const onKeyDown = {
                "PhoneWindow.useEffect.onKeyDown": (e)=>{
                    if (e.key === "Escape") {
                        e.preventDefault();
                        closeLightbox();
                    } else if (e.key === "ArrowLeft") {
                        e.preventDefault();
                        navigateLightbox(-1);
                    } else if (e.key === "ArrowRight") {
                        e.preventDefault();
                        navigateLightbox(1);
                    }
                }
            }["PhoneWindow.useEffect.onKeyDown"];
            window.addEventListener("keydown", onKeyDown);
            return ({
                "PhoneWindow.useEffect": ()=>{
                    document.body.style.overflow = prevOverflow;
                    window.removeEventListener("keydown", onKeyDown);
                }
            })["PhoneWindow.useEffect"];
        }
    }["PhoneWindow.useEffect"], [
        lightboxMsgId,
        closeLightbox,
        navigateLightbox
    ]);
    // Part C: Forward Picker helpers
    const openForwardPicker = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[openForwardPicker]": (msg)=>{
            setForwardTargetMsg(msg);
            setForwardSearch("");
            setForwardSelectedJids([]);
            setForwardStatus("idle");
            setForwardResults({});
        }
    }["PhoneWindow.useCallback[openForwardPicker]"], []);
    const closeForwardPicker = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[closeForwardPicker]": ()=>{
            setForwardTargetMsg(null);
            setForwardSearch("");
            setForwardSelectedJids([]);
            setForwardStatus("idle");
            setForwardResults({});
        }
    }["PhoneWindow.useCallback[closeForwardPicker]"], []);
    const toggleForwardTarget = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[toggleForwardTarget]": (jid)=>{
            if (forwardStatus !== "idle") return;
            setForwardSelectedJids({
                "PhoneWindow.useCallback[toggleForwardTarget]": (prev)=>{
                    if (prev.includes(jid)) {
                        return prev.filter({
                            "PhoneWindow.useCallback[toggleForwardTarget]": (item)=>item !== jid
                        }["PhoneWindow.useCallback[toggleForwardTarget]"]);
                    }
                    if (prev.length >= 5) {
                        onTriggerToast("You can forward to at most 5 chats at a time");
                        return prev;
                    }
                    return [
                        ...prev,
                        jid
                    ];
                }
            }["PhoneWindow.useCallback[toggleForwardTarget]"]);
        }
    }["PhoneWindow.useCallback[toggleForwardTarget]"], [
        forwardStatus,
        onTriggerToast
    ]);
    const handleStartForward = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[handleStartForward]": async ()=>{
            if (!forwardTargetMsg || forwardSelectedJids.length === 0) return;
            setForwardStatus("sending");
            const initialResults = {};
            for (const jid of forwardSelectedJids){
                initialResults[jid] = {
                    status: "sending"
                };
            }
            setForwardResults(initialResults);
            try {
                const resp = await fetch(`/api/whatsapp/instances/${instance.id}/messages/forward`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        messageId: forwardTargetMsg.id,
                        chatJids: forwardSelectedJids
                    })
                });
                const data = await resp.json();
                if (data.success && Array.isArray(data.results)) {
                    const nextResults = {};
                    for (const r of data.results){
                        nextResults[r.chatJid] = r.success ? {
                            status: "sent"
                        } : {
                            status: "failed",
                            error: r.error || "Failed to forward"
                        };
                    }
                    setForwardResults({
                        "PhoneWindow.useCallback[handleStartForward]": (prev)=>({
                                ...prev,
                                ...nextResults
                            })
                    }["PhoneWindow.useCallback[handleStartForward]"]);
                    setForwardStatus("done");
                    setTimeout({
                        "PhoneWindow.useCallback[handleStartForward]": ()=>{
                            fetchChats();
                        }
                    }["PhoneWindow.useCallback[handleStartForward]"], 500);
                } else {
                    const errText = data.error || "Failed to forward message";
                    const failedAll = {};
                    for (const jid of forwardSelectedJids){
                        failedAll[jid] = {
                            status: "failed",
                            error: errText
                        };
                    }
                    setForwardResults(failedAll);
                    setForwardStatus("done");
                }
            } catch (err) {
                const errText = err instanceof Error ? err.message : "Network error";
                const failedAll = {};
                for (const jid of forwardSelectedJids){
                    failedAll[jid] = {
                        status: "failed",
                        error: errText
                    };
                }
                setForwardResults(failedAll);
                setForwardStatus("done");
            }
        }
    }["PhoneWindow.useCallback[handleStartForward]"], [
        forwardTargetMsg,
        forwardSelectedJids,
        instance.id,
        fetchChats
    ]);
    const handleRetryForwardTarget = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "PhoneWindow.useCallback[handleRetryForwardTarget]": async (chatJid)=>{
            if (!forwardTargetMsg) return;
            setForwardResults({
                "PhoneWindow.useCallback[handleRetryForwardTarget]": (prev)=>({
                        ...prev,
                        [chatJid]: {
                            status: "sending"
                        }
                    })
            }["PhoneWindow.useCallback[handleRetryForwardTarget]"]);
            try {
                const resp = await fetch(`/api/whatsapp/instances/${instance.id}/messages/forward`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        messageId: forwardTargetMsg.id,
                        chatJids: [
                            chatJid
                        ]
                    })
                });
                const data = await resp.json();
                const r = Array.isArray(data.results) ? data.results[0] : null;
                if (data.success && r?.success) {
                    setForwardResults({
                        "PhoneWindow.useCallback[handleRetryForwardTarget]": (prev)=>({
                                ...prev,
                                [chatJid]: {
                                    status: "sent"
                                }
                            })
                    }["PhoneWindow.useCallback[handleRetryForwardTarget]"]);
                    fetchChats();
                } else {
                    setForwardResults({
                        "PhoneWindow.useCallback[handleRetryForwardTarget]": (prev)=>({
                                ...prev,
                                [chatJid]: {
                                    status: "failed",
                                    error: r?.error || data.error || "Failed"
                                }
                            })
                    }["PhoneWindow.useCallback[handleRetryForwardTarget]"]);
                }
            } catch (err) {
                setForwardResults({
                    "PhoneWindow.useCallback[handleRetryForwardTarget]": (prev)=>({
                            ...prev,
                            [chatJid]: {
                                status: "failed",
                                error: err instanceof Error ? err.message : "Network error"
                            }
                        })
                }["PhoneWindow.useCallback[handleRetryForwardTarget]"]);
            }
        }
    }["PhoneWindow.useCallback[handleRetryForwardTarget]"], [
        forwardTargetMsg,
        instance.id,
        fetchChats
    ]);
    const handleStartNewChat = async (e)=>{
        e.preventDefault();
        if (!newChatNumber.trim()) return;
        let clean = newChatNumber.replace(/\D/g, "");
        if (!clean.endsWith("@s.whatsapp.net")) {
            clean = `${clean}@s.whatsapp.net`;
        }
        const placeholderChat = {
            jid: clean,
            name: `+${clean.replace("@s.whatsapp.net", "")}`,
            phoneNumber: `+${clean.replace("@s.whatsapp.net", "")}`,
            lastMessage: "Conversation initialized",
            timestamp: Date.now(),
            unreadCount: 0
        };
        handleOpenChat(placeholderChat);
        setNewChatModalOpen(false);
        setNewChatNumber("");
    };
    const searchLower = chatSearch.toLowerCase();
    const isSystemJid = (jid)=>{
        if (!jid) return true;
        if (jid === "0@s.whatsapp.net" || jid === "status@broadcast" || jid.endsWith("@broadcast") || jid.endsWith("@newsletter")) return true;
        if (!jid.endsWith("@g.us")) {
            const num = jid.split("@")[0].split(":")[0];
            if (num === "0" || num.length < 7 && !jid.endsWith("@lid")) return true;
        }
        return false;
    };
    const filteredChats = chats.filter((c)=>{
        if (isSystemJid(c.jid)) return false;
        const nameMatch = c.name?.toLowerCase().includes(searchLower) ?? false;
        const phoneMatch = c.phoneNumber ? c.phoneNumber.includes(chatSearch) : false;
        const msgMatch = c.lastMessage?.toLowerCase().includes(searchLower) ?? false;
        return nameMatch || phoneMatch || msgMatch;
    });
    const filteredContacts = contacts.filter((c)=>{
        if (isSystemJid(c.jid)) return false;
        const nameMatch = c.name?.toLowerCase().includes(searchLower) ?? false;
        const phoneMatch = c.phoneNumber ? c.phoneNumber.includes(chatSearch) : false;
        const msgMatch = c.lastMessage ? c.lastMessage.toLowerCase().includes(searchLower) : false;
        return nameMatch || phoneMatch || msgMatch;
    });
    const matchingUnopenedContacts = contacts.filter((c)=>{
        if (isSystemJid(c.jid)) return false;
        if (!chatSearch.trim()) return false;
        const matches = (c.name?.toLowerCase().includes(searchLower) ?? false) || (c.phoneNumber ? c.phoneNumber.includes(chatSearch) : false);
        const inChats = filteredChats.some((fc)=>fc.jid === c.jid || c.phoneNumber && fc.phoneNumber === c.phoneNumber);
        return matches && !inChats;
    });
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
        className: "w-full h-full flex flex-col bg-[var(--bg-surface)] overflow-hidden rounded-[2px] relative select-none",
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                className: "h-[46px] bg-[#28282E] text-white px-3.5 flex items-center justify-between shrink-0 shadow-xs border-b border-black/20 text-xs",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        className: "flex items-center gap-2 min-w-0",
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "w-6 h-6 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs",
                                children: (instance.profileName || instance.name || "WA").substring(0, 2).toUpperCase()
                            }, void 0, false, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 2408,
                                columnNumber: 11
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "min-w-0 flex items-center gap-1.5",
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                        className: "font-semibold text-xs text-white truncate",
                                        children: instance.profileName || instance.name || "WhatsApp User"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2412,
                                        columnNumber: 13
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                        className: "text-[10px] font-mono text-white/50 truncate hidden sm:inline",
                                        children: [
                                            "(",
                                            instance.name,
                                            ")"
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2415,
                                        columnNumber: 13
                                    }, this),
                                    instance.uiStatus === "connected" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                        className: "inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400 pl-1.5 border-l border-white/20",
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                className: "w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2420,
                                                columnNumber: 17
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                children: instance.phoneNumber || "Active"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2421,
                                                columnNumber: 17
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2419,
                                        columnNumber: 15
                                    }, this) : instance.uiStatus === "connecting" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                        className: "inline-flex items-center gap-1 text-[10px] font-mono text-[#F2C14E] pl-1.5 border-l border-white/20",
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                                className: "w-2.5 h-2.5 animate-spin text-[#F2C14E]"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2425,
                                                columnNumber: 17
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                children: "Connecting"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2426,
                                                columnNumber: 17
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2424,
                                        columnNumber: 15
                                    }, this) : instance.uiStatus === "scan_qr" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                        className: "inline-flex items-center gap-1 text-[10px] font-mono text-[#F2C14E] pl-1.5 border-l border-white/20",
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                className: "w-1.5 h-1.5 rounded-full bg-[#F2C14E] animate-ping"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2430,
                                                columnNumber: 17
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                children: "Scan QR"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2431,
                                                columnNumber: 17
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2429,
                                        columnNumber: 15
                                    }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                        className: "inline-flex items-center gap-1 text-[10px] font-mono text-neutral-400 pl-1.5 border-l border-white/20",
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                className: "w-1.5 h-1.5 rounded-full bg-neutral-400"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2435,
                                                columnNumber: 17
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                children: "Offline"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2436,
                                                columnNumber: 17
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2434,
                                        columnNumber: 15
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 2411,
                                columnNumber: 11
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                        lineNumber: 2407,
                        columnNumber: 9
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        className: "flex items-center gap-1.5 text-white/80",
                        children: [
                            instance.uiStatus === "connected" && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                onClick: ()=>{
                                    clearScrollState(instance.id);
                                    onDisconnect(instance.id);
                                },
                                className: "px-2 py-1 text-[11px] font-medium rounded-[2px] hover:bg-white/10 hover:text-rose-400 text-white/80 transition-colors cursor-pointer",
                                title: "Unlink Phone",
                                children: "Unlink"
                            }, void 0, false, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 2445,
                                columnNumber: 13
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                onClick: ()=>{
                                    clearScrollState(instance.id);
                                    onDelete(instance.id, instance.name);
                                },
                                className: "p-1.5 hover:text-rose-400 hover:bg-white/10 rounded-[2px] text-white/70 transition-colors cursor-pointer",
                                title: "Delete this WhatsApp window",
                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$trash$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Trash2$3e$__["Trash2"], {
                                    className: "w-3.5 h-3.5"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2464,
                                    columnNumber: 13
                                }, this)
                            }, void 0, false, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 2456,
                                columnNumber: 11
                            }, this),
                            onCloseSplit && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                onClick: onCloseSplit,
                                className: "p-1.5 hover:text-white hover:bg-white/15 rounded-[2px] text-white/80 transition-colors ml-1 border-l border-white/20 pl-2 cursor-pointer",
                                title: "Close split pane (expand left window)",
                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$x$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__X$3e$__["X"], {
                                    className: "w-3.5 h-3.5"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2472,
                                    columnNumber: 15
                                }, this)
                            }, void 0, false, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 2467,
                                columnNumber: 13
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                        lineNumber: 2443,
                        columnNumber: 9
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                lineNumber: 2406,
                columnNumber: 7
            }, this),
            (!isLinkedAccount || instance.uiStatus === "scan_qr") && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                className: "flex-1 bg-[var(--bg-surface)] flex flex-col justify-between p-6 text-center animate-pop-in overflow-y-auto",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        className: "space-y-1 pt-4",
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "w-10 h-10 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center mx-auto shadow-sm",
                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$message$2d$square$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__MessageSquare$3e$__["MessageSquare"], {
                                    className: "w-5 h-5"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2485,
                                    columnNumber: 15
                                }, this)
                            }, void 0, false, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 2484,
                                columnNumber: 13
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("h3", {
                                className: "text-base font-bold text-[var(--text-main)] pt-2",
                                children: "Link WhatsApp Account"
                            }, void 0, false, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 2487,
                                columnNumber: 13
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                className: "text-xs text-[var(--text-muted)] max-w-xs mx-auto",
                                children: "Open WhatsApp on your phone > Settings > Linked Devices > Link a Device."
                            }, void 0, false, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 2488,
                                columnNumber: 13
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                        lineNumber: 2483,
                        columnNumber: 11
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        className: "py-4 flex flex-col items-center justify-center",
                        children: instance.uiStatus === "scan_qr" && instance.qr ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "space-y-3",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "p-2 bg-white rounded-[2px] border-2 border-[#F2C14E] shadow-sm inline-block",
                                    children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("img", {
                                        src: instance.qr,
                                        alt: "WhatsApp Pairing QR",
                                        className: "w-48 h-48 object-contain rounded-[2px]"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2498,
                                        columnNumber: 19
                                    }, this)
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2496,
                                    columnNumber: 17
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "space-y-0.5",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                            className: "text-[11px] font-semibold text-[var(--text-main)] block",
                                            children: "Point your camera at this code"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 2505,
                                            columnNumber: 19
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                            className: "text-[10px] text-[var(--text-muted)] font-mono block",
                                            children: "Code refreshes automatically"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 2508,
                                            columnNumber: 19
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2504,
                                    columnNumber: 17
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                    onClick: ()=>onConnect(instance.id),
                                    className: "px-3 py-1 text-[11px] font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] inline-flex items-center gap-1.5 text-[var(--text-muted)]",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                            className: "w-3 h-3"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 2516,
                                            columnNumber: 19
                                        }, this),
                                        " Refresh QR"
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2512,
                                    columnNumber: 17
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 2495,
                            columnNumber: 15
                        }, this) : instance.uiStatus === "connecting" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "space-y-3",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "w-10 h-10 border-2 border-[#6B5B7B] border-t-transparent rounded-[2px] animate-spin mx-auto"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2521,
                                    columnNumber: 17
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                    className: "text-xs font-medium text-[var(--text-main)]",
                                    children: "Connecting to WhatsApp..."
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2522,
                                    columnNumber: 17
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 2520,
                            columnNumber: 15
                        }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "space-y-4 max-w-xs mx-auto",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "w-14 h-14 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center mx-auto text-[#6B5B7B]",
                                    children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$qr$2d$code$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__QrCode$3e$__["QrCode"], {
                                        className: "w-7 h-7"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2527,
                                        columnNumber: 19
                                    }, this)
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2526,
                                    columnNumber: 17
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                    onClick: ()=>onConnect(instance.id),
                                    className: "w-full max-w-[260px] px-6 py-2.5 text-xs font-bold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs cursor-pointer inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] mx-auto text-center",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$qr$2d$code$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__QrCode$3e$__["QrCode"], {
                                            className: "w-4 h-4 shrink-0"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 2533,
                                            columnNumber: 19
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                            className: "whitespace-nowrap",
                                            children: "Connect & Generate QR Code"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 2534,
                                            columnNumber: 19
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2529,
                                    columnNumber: 17
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 2525,
                            columnNumber: 15
                        }, this)
                    }, void 0, false, {
                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                        lineNumber: 2493,
                        columnNumber: 11
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        className: "text-[10px] text-[var(--text-muted)] font-mono border-t border-[var(--border-subtle)] pt-3",
                        children: "Multi-Device Protocol • End-to-End Encrypted"
                    }, void 0, false, {
                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                        lineNumber: 2540,
                        columnNumber: 11
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                lineNumber: 2482,
                columnNumber: 9
            }, this),
            isLinkedAccount && instance.uiStatus !== "scan_qr" && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                className: "flex-1 flex flex-col bg-[var(--bg-surface)] overflow-hidden",
                children: !activeChat ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                    className: "flex-1 flex flex-col h-full animate-pop-in relative",
                    children: [
                        instance.uiStatus === "connecting" && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "py-1 px-3 text-center text-[10px] text-[#6B5B7B] bg-[#6B5B7B]/10 border-b border-[#6B5B7B]/20 flex items-center justify-center gap-1.5 shrink-0",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                    className: "w-2.5 h-2.5 animate-spin text-[#6B5B7B]"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2557,
                                    columnNumber: 19
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                    children: "Connecting to WhatsApp..."
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2558,
                                    columnNumber: 19
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 2556,
                            columnNumber: 17
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "p-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] shrink-0",
                            children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "relative",
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$search$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Search$3e$__["Search"], {
                                        className: "w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-2"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2565,
                                        columnNumber: 19
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("input", {
                                        type: "text",
                                        placeholder: activeTab === "contacts" ? "Search phone contacts by name or number..." : "Search chats & phone contacts...",
                                        value: chatSearch,
                                        onChange: (e)=>{
                                            setChatSearch(e.target.value);
                                            setVisibleChatCount(50);
                                        },
                                        className: "w-full pl-8 pr-7 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B]"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2566,
                                        columnNumber: 19
                                    }, this),
                                    chatSearch && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                        onClick: ()=>{
                                            setChatSearch("");
                                            setVisibleChatCount(50);
                                        },
                                        className: "absolute right-2 top-2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer",
                                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$x$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__X$3e$__["X"], {
                                            className: "w-3.5 h-3.5"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 2588,
                                            columnNumber: 23
                                        }, this)
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2581,
                                        columnNumber: 21
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 2564,
                                columnNumber: 17
                            }, this)
                        }, void 0, false, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 2563,
                            columnNumber: 15
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "px-2 py-1.5 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0 text-[10px]",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "flex items-center gap-1.5",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                            onClick: ()=>setActiveTab("chats"),
                                            className: `px-2 py-0.5 rounded-[2px] font-semibold transition-colors cursor-pointer ${activeTab === "chats" ? "bg-[#6B5B7B] text-white" : "bg-[var(--bg-elevated)] hover:bg-[var(--border-subtle)] text-[var(--text-muted)]"}`,
                                            children: [
                                                "Chats (",
                                                chats.length,
                                                ")"
                                            ]
                                        }, void 0, true, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 2597,
                                            columnNumber: 19
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                            onClick: ()=>setActiveTab("contacts"),
                                            className: `px-2 py-0.5 rounded-[2px] font-semibold transition-colors cursor-pointer flex items-center gap-1 ${activeTab === "contacts" ? "bg-[#6B5B7B] text-white" : "bg-[var(--bg-elevated)] hover:bg-[var(--border-subtle)] text-[var(--text-muted)]"}`,
                                            children: [
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                    children: "Contacts"
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 2615,
                                                    columnNumber: 21
                                                }, this),
                                                contacts.length > 0 && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                    className: `px-1 py-0 text-[9px] rounded-[2px] font-mono ${activeTab === "contacts" ? "bg-white/20 text-white" : "bg-black/10 text-[var(--text-muted)]"}`,
                                                    children: contacts.length
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 2617,
                                                    columnNumber: 23
                                                }, this)
                                            ]
                                        }, void 0, true, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 2607,
                                            columnNumber: 19
                                        }, this),
                                        chats.reduce((acc, c)=>acc + c.unreadCount, 0) > 0 && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                            className: "px-1.5 py-0.5 bg-[#F2C14E] text-[#28282E] rounded-[2px] font-bold font-mono",
                                            children: [
                                                chats.reduce((acc, c)=>acc + c.unreadCount, 0),
                                                " unread"
                                            ]
                                        }, void 0, true, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 2629,
                                            columnNumber: 21
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2596,
                                    columnNumber: 17
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                    onClick: handleManualRefresh,
                                    className: "p-1 hover:bg-[var(--bg-elevated)] rounded-[2px] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer",
                                    title: "Refresh chats and contacts",
                                    children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                        className: `w-3 h-3 ${isRefreshing ? "animate-spin text-[#6B5B7B]" : ""}`
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2639,
                                        columnNumber: 19
                                    }, this)
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2634,
                                    columnNumber: 17
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 2595,
                            columnNumber: 15
                        }, this),
                        isSyncingChats && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "py-1 px-3 text-center text-[10px] text-[#6B5B7B] bg-[#6B5B7B]/10 border-b border-[#6B5B7B]/20 flex items-center justify-center gap-1.5 shrink-0",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                    className: "w-2.5 h-2.5 animate-spin text-[#6B5B7B]"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2646,
                                    columnNumber: 19
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                    children: "Syncing chats..."
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2647,
                                    columnNumber: 19
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 2645,
                            columnNumber: 17
                        }, this),
                        isSettingUp ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "flex-1 flex items-center justify-center p-8 text-center bg-[var(--bg-surface)]",
                            children: setupTimedOut ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "space-y-3",
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                        className: "text-xs font-semibold text-[var(--text-main)]",
                                        children: "Still waiting for WhatsApp"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2656,
                                        columnNumber: 23
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                        className: "text-[11px] text-[var(--text-muted)] max-w-xs mx-auto leading-relaxed",
                                        children: [
                                            "WhatsApp has not sent your chat list yet (",
                                            formatSetupElapsed(setupElapsedSec),
                                            ")."
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2657,
                                        columnNumber: 23
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                        type: "button",
                                        onClick: handleRetrySetupConnect,
                                        disabled: isRetryingSetup,
                                        className: "px-3 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60",
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                                className: `w-3.5 h-3.5 ${isRetryingSetup ? "animate-spin" : ""}`
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2666,
                                                columnNumber: 25
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                children: isRetryingSetup ? "Retrying..." : "Retry"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2667,
                                                columnNumber: 25
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2660,
                                        columnNumber: 23
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 2655,
                                columnNumber: 21
                            }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "space-y-3",
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        className: "w-10 h-10 border-2 border-[#6B5B7B] border-t-transparent rounded-[2px] animate-spin mx-auto"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2672,
                                        columnNumber: 23
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                        className: "text-xs font-semibold text-[var(--text-main)]",
                                        children: "Setting up your chats..."
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2673,
                                        columnNumber: 23
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                        className: "text-[11px] text-[var(--text-muted)] max-w-xs mx-auto leading-relaxed",
                                        children: "Syncing your chats from WhatsApp. If you have many chats this can take up to 5 minutes. Please be patient and keep WhatsApp open on your phone."
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2674,
                                        columnNumber: 23
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                        className: "text-[11px] font-mono text-[var(--text-muted)]",
                                        children: formatSetupElapsed(setupElapsedSec)
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2677,
                                        columnNumber: 23
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 2671,
                                columnNumber: 21
                            }, this)
                        }, void 0, false, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 2653,
                            columnNumber: 17
                        }, this) : activeTab === "contacts" ? /* VIEW A: CONTACTS DIRECTORY */ /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]",
                            children: filteredContacts.length === 0 ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "p-8 text-center text-xs text-[var(--text-muted)] space-y-3",
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        className: "w-12 h-12 rounded-[2px] bg-[#6B5B7B]/10 text-[#6B5B7B] flex items-center justify-center mx-auto shadow-xs",
                                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$users$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Users$3e$__["Users"], {
                                            className: "w-6 h-6"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 2689,
                                            columnNumber: 25
                                        }, this)
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2688,
                                        columnNumber: 23
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        className: "space-y-1",
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                                className: "font-bold text-sm text-[var(--text-main)]",
                                                children: chatSearch ? "No contacts match search" : "No synced contacts yet"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2692,
                                                columnNumber: 25
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                                className: "text-[11px] max-w-[240px] mx-auto text-[var(--text-muted)] leading-relaxed",
                                                children: chatSearch ? "Try searching by another name or phone number." : "Contacts will automatically appear here as WhatsApp finishes syncing in the background."
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2695,
                                                columnNumber: 25
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2691,
                                        columnNumber: 23
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                        onClick: handleManualRefresh,
                                        className: "px-3 py-1.5 rounded-[2px] bg-[var(--bg-elevated)] hover:bg-[var(--border-subtle)] text-[var(--text-main)] border border-[var(--border-subtle)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer",
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                                className: `w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-[#6B5B7B]" : ""}`
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2705,
                                                columnNumber: 25
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                children: "Refresh Contacts"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2706,
                                                columnNumber: 25
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2701,
                                        columnNumber: 23
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 2687,
                                columnNumber: 21
                            }, this) : filteredContacts.map((contact)=>{
                                const isSyncing = syncingContactJid === contact.jid;
                                const hasActiveChat = contact.hasChat || chats.some((c)=>c.jid === contact.jid);
                                return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    onClick: ()=>handleSelectContact(contact),
                                    className: "p-3 hover:bg-[var(--bg-elevated)]/60 cursor-pointer flex items-center gap-3 transition-colors duration-100 group",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$whatsapp$2f$avatar$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                            accountId: instance.id,
                                            jid: contact.jid,
                                            name: contact.name,
                                            className: "w-10 h-10 text-xs"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 2719,
                                            columnNumber: 27
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "flex-1 min-w-0",
                                            children: [
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                    className: "flex items-center justify-between",
                                                    children: [
                                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                            className: "font-semibold text-xs text-[var(--text-main)] truncate",
                                                            children: contact.name
                                                        }, void 0, false, {
                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                            lineNumber: 2727,
                                                            columnNumber: 31
                                                        }, this),
                                                        isSyncing ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                                            className: "w-3.5 h-3.5 text-[#6B5B7B] animate-spin shrink-0"
                                                        }, void 0, false, {
                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                            lineNumber: 2731,
                                                            columnNumber: 33
                                                        }, this) : hasActiveChat ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                            className: "px-1.5 py-0.5 rounded-[2px] bg-[#6B5B7B]/10 text-[#6B5B7B] text-[9px] font-semibold border border-[#6B5B7B]/20 shrink-0",
                                                            children: "Active Chat"
                                                        }, void 0, false, {
                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                            lineNumber: 2733,
                                                            columnNumber: 33
                                                        }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                            className: "px-2 py-0.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-[9px] font-bold shadow-xs shrink-0 inline-flex items-center gap-0.5",
                                                            children: [
                                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$plus$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Plus$3e$__["Plus"], {
                                                                    className: "w-2.5 h-2.5 stroke-[2.5]"
                                                                }, void 0, false, {
                                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                    lineNumber: 2738,
                                                                    columnNumber: 35
                                                                }, this),
                                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                    children: "Sync"
                                                                }, void 0, false, {
                                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                    lineNumber: 2739,
                                                                    columnNumber: 35
                                                                }, this)
                                                            ]
                                                        }, void 0, true, {
                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                            lineNumber: 2737,
                                                            columnNumber: 33
                                                        }, this)
                                                    ]
                                                }, void 0, true, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 2726,
                                                    columnNumber: 29
                                                }, this),
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                    className: "flex items-center justify-between mt-0.5",
                                                    children: [
                                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                            className: "text-[11px] text-[var(--text-muted)] font-mono truncate",
                                                            children: contact.phoneNumber && !contact.phoneNumber.includes("@lid") ? contact.phoneNumber : contact.isGroup ? "Group" : ""
                                                        }, void 0, false, {
                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                            lineNumber: 2744,
                                                            columnNumber: 31
                                                        }, this),
                                                        contact.lastMessage && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                            className: "text-[10px] text-[var(--text-muted)] truncate max-w-[140px] ml-1",
                                                            children: contact.lastMessage
                                                        }, void 0, false, {
                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                            lineNumber: 2748,
                                                            columnNumber: 33
                                                        }, this)
                                                    ]
                                                }, void 0, true, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 2743,
                                                    columnNumber: 29
                                                }, this)
                                            ]
                                        }, void 0, true, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 2725,
                                            columnNumber: 27
                                        }, this)
                                    ]
                                }, contact.jid, true, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2714,
                                    columnNumber: 25
                                }, this);
                            })
                        }, void 0, false, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 2685,
                            columnNumber: 17
                        }, this) : /* VIEW B: ACTIVE CHATS LIST */ /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            onScroll: (e)=>{
                                const el = e.currentTarget;
                                if (el.scrollHeight - el.scrollTop - el.clientHeight < 200) {
                                    setVisibleChatCount((prev)=>Math.min(filteredChats.length, prev + 50));
                                }
                            },
                            className: "flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]",
                            children: [
                                filteredChats.length === 0 ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "p-8 text-center text-xs text-[var(--text-muted)] space-y-3",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "w-12 h-12 rounded-[2px] bg-[#6B5B7B]/10 text-[#6B5B7B] flex items-center justify-center mx-auto shadow-xs",
                                            children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$users$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Users$3e$__["Users"], {
                                                className: "w-6 h-6"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2773,
                                                columnNumber: 25
                                            }, this)
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 2772,
                                            columnNumber: 23
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "space-y-1",
                                            children: [
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                                    className: "font-bold text-sm text-[var(--text-main)]",
                                                    children: "Selective Sync Active"
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 2776,
                                                    columnNumber: 25
                                                }, this),
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                                    className: "text-[11px] max-w-[260px] mx-auto text-[var(--text-muted)] leading-relaxed",
                                                    children: "Your phone history is kept lean to prevent slow downloads. Search contacts above or pick a contact from the Contacts tab to sync and view their previous messages."
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 2777,
                                                    columnNumber: 25
                                                }, this)
                                            ]
                                        }, void 0, true, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 2775,
                                            columnNumber: 23
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "pt-2 flex items-center justify-center gap-2",
                                            children: [
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                    onClick: ()=>setActiveTab("contacts"),
                                                    className: "px-3.5 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs",
                                                    children: [
                                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$users$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Users$3e$__["Users"], {
                                                            className: "w-3.5 h-3.5"
                                                        }, void 0, false, {
                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                            lineNumber: 2786,
                                                            columnNumber: 27
                                                        }, this),
                                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                            children: [
                                                                "Browse Contacts (",
                                                                contacts.length,
                                                                ")"
                                                            ]
                                                        }, void 0, true, {
                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                            lineNumber: 2787,
                                                            columnNumber: 27
                                                        }, this)
                                                    ]
                                                }, void 0, true, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 2782,
                                                    columnNumber: 25
                                                }, this),
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                    onClick: ()=>setNewChatModalOpen(true),
                                                    className: "px-3 py-1.5 rounded-[2px] bg-[var(--bg-elevated)] hover:bg-[var(--border-subtle)] text-[var(--text-main)] border border-[var(--border-subtle)] text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer",
                                                    children: [
                                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$plus$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Plus$3e$__["Plus"], {
                                                            className: "w-3.5 h-3.5"
                                                        }, void 0, false, {
                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                            lineNumber: 2793,
                                                            columnNumber: 27
                                                        }, this),
                                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                            children: "New Chat"
                                                        }, void 0, false, {
                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                            lineNumber: 2794,
                                                            columnNumber: 27
                                                        }, this)
                                                    ]
                                                }, void 0, true, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 2789,
                                                    columnNumber: 25
                                                }, this)
                                            ]
                                        }, void 0, true, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 2781,
                                            columnNumber: 23
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2771,
                                    columnNumber: 21
                                }, this) : filteredChats.slice(0, visibleChatCount).map((chat)=>{
                                    const displayName = formatDisplayName(chat.name, chat.jid, chat.phoneNumber);
                                    const isPinned = chat.pinned && chat.pinned > 0;
                                    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        onClick: ()=>handleOpenChat(chat),
                                        className: "p-3 hover:bg-[var(--bg-elevated)]/60 cursor-pointer flex items-center gap-3 transition-colors duration-100 group relative",
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$whatsapp$2f$avatar$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                                accountId: instance.id,
                                                jid: chat.jid,
                                                name: displayName,
                                                className: "w-10 h-10 text-xs"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2808,
                                                columnNumber: 27
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                className: "flex-1 min-w-0",
                                                children: [
                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                        className: "flex items-center justify-between",
                                                        children: [
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                className: "flex items-center gap-1.5 min-w-0",
                                                                children: [
                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                        className: "font-semibold text-xs text-[var(--text-main)] truncate",
                                                                        children: displayName
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                        lineNumber: 2817,
                                                                        columnNumber: 33
                                                                    }, this),
                                                                    isPinned ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$pin$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Pin$3e$__["Pin"], {
                                                                        className: "w-2.5 h-2.5 text-[#6B5B7B] shrink-0"
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                        lineNumber: 2821,
                                                                        columnNumber: 35
                                                                    }, this) : null
                                                                ]
                                                            }, void 0, true, {
                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                lineNumber: 2816,
                                                                columnNumber: 31
                                                            }, this),
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                className: "flex items-center gap-1 ml-1 shrink-0",
                                                                children: [
                                                                    chat.timestamp ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                        className: "text-[10px] text-[var(--text-muted)] font-mono",
                                                                        children: new Date(chat.timestamp).toLocaleTimeString([], {
                                                                            hour: "2-digit",
                                                                            minute: "2-digit"
                                                                        })
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                        lineNumber: 2826,
                                                                        columnNumber: 35
                                                                    }, this) : null,
                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                        type: "button",
                                                                        onClick: (e)=>handleRemoveChatFromActive(e, chat.jid),
                                                                        className: "opacity-0 group-hover:opacity-100 p-0.5 hover:bg-[var(--border-subtle)] rounded-[2px] text-[var(--text-muted)] hover:text-rose-400 transition-opacity",
                                                                        title: "Remove from active chats view",
                                                                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$x$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__X$3e$__["X"], {
                                                                            className: "w-3 h-3"
                                                                        }, void 0, false, {
                                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                            lineNumber: 2839,
                                                                            columnNumber: 35
                                                                        }, this)
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                        lineNumber: 2833,
                                                                        columnNumber: 33
                                                                    }, this)
                                                                ]
                                                            }, void 0, true, {
                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                lineNumber: 2824,
                                                                columnNumber: 31
                                                            }, this)
                                                        ]
                                                    }, void 0, true, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 2815,
                                                        columnNumber: 29
                                                    }, this),
                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                        className: "flex items-center justify-between mt-0.5",
                                                        children: [
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                                                className: "text-[11px] text-[var(--text-muted)] truncate max-w-[220px]",
                                                                children: chat.lastMessage
                                                            }, void 0, false, {
                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                lineNumber: 2844,
                                                                columnNumber: 31
                                                            }, this),
                                                            chat.unreadCount > 0 && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                className: "w-4 h-4 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-[10px] font-bold font-mono flex items-center justify-center shrink-0 shadow-xs",
                                                                children: chat.unreadCount
                                                            }, void 0, false, {
                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                lineNumber: 2848,
                                                                columnNumber: 33
                                                            }, this)
                                                        ]
                                                    }, void 0, true, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 2843,
                                                        columnNumber: 29
                                                    }, this)
                                                ]
                                            }, void 0, true, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2814,
                                                columnNumber: 27
                                            }, this)
                                        ]
                                    }, chat.jid, true, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2803,
                                        columnNumber: 25
                                    }, this);
                                }),
                                matchingUnopenedContacts.length > 0 && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "pt-2",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "px-3 py-1.5 bg-[var(--bg-elevated)] border-y border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider flex items-center justify-between",
                                            children: [
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                    children: [
                                                        "Contacts from Phone (",
                                                        matchingUnopenedContacts.length,
                                                        ")"
                                                    ]
                                                }, void 0, true, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 2863,
                                                    columnNumber: 25
                                                }, this),
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                    className: "text-[9px] text-[#6B5B7B] font-semibold",
                                                    children: "Click to sync & open"
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 2864,
                                                    columnNumber: 25
                                                }, this)
                                            ]
                                        }, void 0, true, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 2862,
                                            columnNumber: 23
                                        }, this),
                                        matchingUnopenedContacts.map((contact)=>{
                                            const isSyncing = syncingContactJid === contact.jid;
                                            return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                onClick: ()=>handleSelectContact(contact),
                                                className: "p-3 hover:bg-[var(--bg-elevated)]/60 cursor-pointer flex items-center gap-3 transition-colors duration-100",
                                                children: [
                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                        className: "w-9 h-9 rounded-[2px] bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)] flex items-center justify-center font-bold text-xs shrink-0",
                                                        children: getInitials(contact.name)
                                                    }, void 0, false, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 2874,
                                                        columnNumber: 29
                                                    }, this),
                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                        className: "flex-1 min-w-0",
                                                        children: [
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                className: "flex items-center justify-between",
                                                                children: [
                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                        className: "font-semibold text-xs text-[var(--text-main)] truncate",
                                                                        children: contact.name
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                        lineNumber: 2879,
                                                                        columnNumber: 33
                                                                    }, this),
                                                                    isSyncing ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                                                        className: "w-3.5 h-3.5 text-[#6B5B7B] animate-spin shrink-0"
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                        lineNumber: 2883,
                                                                        columnNumber: 35
                                                                    }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                        className: "px-2 py-0.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-[9px] font-bold shadow-xs shrink-0 flex items-center gap-0.5",
                                                                        children: [
                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$plus$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Plus$3e$__["Plus"], {
                                                                                className: "w-2.5 h-2.5 stroke-[2.5]"
                                                                            }, void 0, false, {
                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                lineNumber: 2886,
                                                                                columnNumber: 37
                                                                            }, this),
                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                children: "Sync"
                                                                            }, void 0, false, {
                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                lineNumber: 2887,
                                                                                columnNumber: 37
                                                                            }, this)
                                                                        ]
                                                                    }, void 0, true, {
                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                        lineNumber: 2885,
                                                                        columnNumber: 35
                                                                    }, this)
                                                                ]
                                                            }, void 0, true, {
                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                lineNumber: 2878,
                                                                columnNumber: 31
                                                            }, this),
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                className: "text-[10px] text-[var(--text-muted)] font-mono block truncate mt-0.5",
                                                                children: contact.phoneNumber && !contact.phoneNumber.includes("@lid") ? contact.phoneNumber : contact.isGroup ? "Group" : ""
                                                            }, void 0, false, {
                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                lineNumber: 2891,
                                                                columnNumber: 31
                                                            }, this)
                                                        ]
                                                    }, void 0, true, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 2877,
                                                        columnNumber: 29
                                                    }, this)
                                                ]
                                            }, contact.jid, true, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2869,
                                                columnNumber: 27
                                            }, this);
                                        })
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2861,
                                    columnNumber: 21
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 2761,
                            columnNumber: 17
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                            onClick: ()=>setNewChatModalOpen(true),
                            className: "absolute bottom-4 right-4 w-11 h-11 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xl flex items-center justify-center cursor-pointer transition-transform hover:scale-105 active:scale-95 z-10",
                            title: "Start a new chat with any number",
                            children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$plus$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Plus$3e$__["Plus"], {
                                className: "w-5 h-5 stroke-[2.5]"
                            }, void 0, false, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 2909,
                                columnNumber: 17
                            }, this)
                        }, void 0, false, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 2904,
                            columnNumber: 15
                        }, this)
                    ]
                }, void 0, true, {
                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                    lineNumber: 2553,
                    columnNumber: 13
                }, this) : /* SCREEN 2: ACTIVE CONVERSATION */ /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                    className: "flex-1 flex flex-col h-full animate-pop-in",
                    children: [
                        (()=>{
                            const activeDisplayName = formatDisplayName(activeChat.name, activeChat.jid, activeChat.phoneNumber);
                            return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "h-[46px] bg-[var(--bg-elevated)] text-[var(--text-main)] px-3.5 flex items-center justify-between shrink-0 shadow-xs border-b border-[var(--border-subtle)] text-xs",
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        className: "flex items-center gap-2.5 min-w-0",
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                onClick: handleBackToChats,
                                                className: "p-1.5 hover:bg-[var(--bg-surface)] rounded-[2px] text-[var(--text-main)] transition-colors cursor-pointer",
                                                title: "Back to all chats",
                                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$arrow$2d$left$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ArrowLeft$3e$__["ArrowLeft"], {
                                                    className: "w-4 h-4"
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 2930,
                                                    columnNumber: 25
                                                }, this)
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2925,
                                                columnNumber: 23
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$whatsapp$2f$avatar$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                                accountId: instance.id,
                                                jid: activeChat.jid,
                                                name: activeDisplayName,
                                                size: "image",
                                                className: "w-7 h-7 text-xs"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2933,
                                                columnNumber: 23
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                className: "min-w-0",
                                                children: [
                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                        className: "font-bold text-xs text-[var(--text-main)] truncate max-w-[200px] sm:max-w-md",
                                                        children: activeDisplayName
                                                    }, void 0, false, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 2942,
                                                        columnNumber: 25
                                                    }, this),
                                                    isContactTyping ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                        className: "text-[10px] text-[#6B5B7B] font-medium animate-pulse",
                                                        children: "typing..."
                                                    }, void 0, false, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 2946,
                                                        columnNumber: 27
                                                    }, this) : activeChat.phoneNumber && !activeChat.phoneNumber.includes("@lid") && activeChat.phoneNumber !== "Group" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                        className: "text-[10px] text-[var(--text-muted)] font-mono mt-0.5 truncate",
                                                        children: activeChat.phoneNumber.startsWith("+") ? activeChat.phoneNumber : `+${activeChat.phoneNumber}`
                                                    }, void 0, false, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 2950,
                                                        columnNumber: 27
                                                    }, this) : null
                                                ]
                                            }, void 0, true, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2941,
                                                columnNumber: 23
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2924,
                                        columnNumber: 21
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        className: "flex items-center gap-1 text-[var(--text-muted)]",
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                type: "button",
                                                disabled: true,
                                                className: "p-1.5 opacity-40 cursor-not-allowed rounded-[2px] transition-colors",
                                                title: "Video calls are not supported on WhatsApp Web multi-device",
                                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$video$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Video$3e$__["Video"], {
                                                    className: "w-4 h-4"
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 2964,
                                                    columnNumber: 25
                                                }, this)
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2958,
                                                columnNumber: 23
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                type: "button",
                                                disabled: true,
                                                className: "p-1.5 opacity-40 cursor-not-allowed rounded-[2px] transition-colors",
                                                title: "Voice calls are not supported on WhatsApp Web multi-device",
                                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$phone$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Phone$3e$__["Phone"], {
                                                    className: "w-4 h-4"
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 2972,
                                                    columnNumber: 25
                                                }, this)
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2966,
                                                columnNumber: 23
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                type: "button",
                                                className: "p-1.5 hover:bg-[var(--bg-elevated)] hover:text-[#6B5B7B] rounded-[2px] transition-colors cursor-pointer",
                                                title: "More Options",
                                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$ellipsis$2d$vertical$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__MoreVertical$3e$__["MoreVertical"], {
                                                    className: "w-4 h-4"
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 2979,
                                                    columnNumber: 25
                                                }, this)
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 2974,
                                                columnNumber: 23
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 2957,
                                        columnNumber: 21
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 2923,
                                columnNumber: 19
                            }, this);
                        })(),
                        instance.uiStatus === "connecting" && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "py-1 px-3 text-center text-[10px] text-[#6B5B7B] bg-[#6B5B7B]/10 border-b border-[#6B5B7B]/20 flex items-center justify-center gap-1.5 shrink-0",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                    className: "w-2.5 h-2.5 animate-spin text-[#6B5B7B]"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2989,
                                    columnNumber: 19
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                    children: "Connecting to WhatsApp..."
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2990,
                                    columnNumber: 19
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 2988,
                            columnNumber: 17
                        }, this),
                        syncStatus === "syncing" && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "py-1 px-3 text-center text-[10px] text-[#6B5B7B] bg-[#6B5B7B]/10 border-b border-[#6B5B7B]/20 flex items-center justify-center gap-1.5 shrink-0",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                    className: "w-2.5 h-2.5 animate-spin"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2997,
                                    columnNumber: 19
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                    children: "Syncing older messages from phone..."
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 2998,
                                    columnNumber: 19
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 2996,
                            columnNumber: 17
                        }, this),
                        syncStatus === "timeout" && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "py-1 px-3 text-center text-[10px] text-amber-600 dark:text-amber-400 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-center gap-2 shrink-0",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                    children: "Couldn't load older messages, phone may be offline."
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3003,
                                    columnNumber: 19
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                    onClick: handleRetrySync,
                                    className: "underline font-semibold cursor-pointer hover:opacity-80",
                                    children: "Retry"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3004,
                                    columnNumber: 19
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 3002,
                            columnNumber: 17
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "flex-1 relative overflow-hidden flex flex-col",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    ref: messagesContainerRef,
                                    onScroll: handleMessagesScroll,
                                    style: {
                                        visibility: isPositionRestored ? "visible" : "hidden"
                                    },
                                    className: "flex-1 overflow-y-auto p-3 space-y-2 bg-[var(--bg-elevated)]/70 relative",
                                    children: [
                                        isLoadingOlder && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "text-center py-1",
                                            children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                className: "px-2 py-0.5 text-[9px] font-mono text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] inline-flex items-center gap-1",
                                                children: [
                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                                        className: "w-2.5 h-2.5 animate-spin"
                                                    }, void 0, false, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 3021,
                                                        columnNumber: 23
                                                    }, this),
                                                    " Loading older..."
                                                ]
                                            }, void 0, true, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 3020,
                                                columnNumber: 21
                                            }, this)
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3019,
                                            columnNumber: 19
                                        }, this),
                                        (activeChat.historyComplete || sessionCompleteJids.has(activeChat.jid)) && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "text-center my-1",
                                            children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                className: "text-[10px] text-[var(--text-muted)] font-mono",
                                                children: "Start of conversation"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 3028,
                                                columnNumber: 21
                                            }, this)
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3027,
                                            columnNumber: 19
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "text-center my-1",
                                            children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                className: "px-2 py-0.5 text-[9px] font-mono uppercase bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[2px] shadow-2xs",
                                                children: "MESSAGES"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 3035,
                                                columnNumber: 19
                                            }, this)
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3034,
                                            columnNumber: 17
                                        }, this),
                                        isLoadingMessages ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "text-center py-8",
                                            children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                className: "px-2.5 py-1 text-[10px] font-mono text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] inline-flex items-center gap-1.5 shadow-2xs",
                                                children: [
                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                                        className: "w-3 h-3 animate-spin text-[#6B5B7B]"
                                                    }, void 0, false, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 3043,
                                                        columnNumber: 23
                                                    }, this),
                                                    " Loading messages..."
                                                ]
                                            }, void 0, true, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 3042,
                                                columnNumber: 21
                                            }, this)
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3041,
                                            columnNumber: 19
                                        }, this) : renderedMessages.length === 0 ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "p-4 rounded-[2px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-center text-xs text-[var(--text-muted)] max-w-xs mx-auto my-8",
                                            children: [
                                                "This is the beginning of your chat with ",
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("strong", {
                                                    children: activeChat.name
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 3048,
                                                    columnNumber: 61
                                                }, this),
                                                ". Send a message below!"
                                            ]
                                        }, void 0, true, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3047,
                                            columnNumber: 19
                                        }, this) : renderedMessages.map((msg)=>{
                                            const isMe = msg.fromMe;
                                            if (msg.type === "system") {
                                                return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                    "data-msg-id": msg.id,
                                                    className: "text-center my-1.5",
                                                    children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                        className: "px-2.5 py-1 text-[10px] font-medium text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xs inline-block",
                                                        children: msg.text
                                                    }, void 0, false, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 3056,
                                                        columnNumber: 27
                                                    }, this)
                                                }, msg.id, false, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 3055,
                                                    columnNumber: 25
                                                }, this);
                                            }
                                            const isMediaMsg = msg.type === "image" || msg.type === "video" || msg.type === "audio" || msg.type === "document" || msg.type === "sticker";
                                            const uploadPct = uploadProgressMap[msg.id];
                                            const isUploading = uploadPct !== undefined && !failedUploadIds.has(msg.id) && msg.status === "pending";
                                            const isUploadFailed = failedUploadIds.has(msg.id) || msg.status === "error";
                                            return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                "data-msg-id": msg.id,
                                                className: `flex flex-col ${isMe ? "items-end" : "items-start"} group/msg`,
                                                children: [
                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                        className: `flex items-center gap-1.5 max-w-[92%] ${isMe ? "flex-row-reverse" : "flex-row"}`,
                                                        children: [
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                className: `px-3 py-1.5 rounded-[2px] text-xs max-w-full shadow-xs break-words ${isMe ? "bg-[#6B5B7B] text-white" : "bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-main)]"}`,
                                                                children: [
                                                                    msg.isForwarded && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                        className: "flex items-center gap-1 text-[9px] italic opacity-75 mb-0.5",
                                                                        children: [
                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$forward$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Forward$3e$__["Forward"], {
                                                                                className: "w-2.5 h-2.5"
                                                                            }, void 0, false, {
                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                lineNumber: 3089,
                                                                                columnNumber: 33
                                                                            }, this),
                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                children: "Forwarded"
                                                                            }, void 0, false, {
                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                lineNumber: 3090,
                                                                                columnNumber: 33
                                                                            }, this)
                                                                        ]
                                                                    }, void 0, true, {
                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                        lineNumber: 3088,
                                                                        columnNumber: 31
                                                                    }, this),
                                                                    msg.status === "deleted" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                                                        className: "italic text-[11px] opacity-75",
                                                                        children: "This message was deleted"
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                        lineNumber: 3094,
                                                                        columnNumber: 31
                                                                    }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Fragment"], {
                                                                        children: [
                                                                            (()=>{
                                                                                if (!isMediaMsg) return null;
                                                                                const cachedUrl = cachedMediaUrls[msg.id];
                                                                                const isDownloading = downloadingMediaIds.has(msg.id);
                                                                                const dlPct = downloadProgress[msg.id];
                                                                                const isUnavailable = msg.mediaStatus === "unavailable" || unavailableMediaIds.has(msg.id);
                                                                                if (cachedUrl) {
                                                                                    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                        className: "mb-1 rounded-[2px] overflow-hidden relative",
                                                                                        children: [
                                                                                            msg.type === "image" ? /* eslint-disable-next-line @next/next/no-img-element */ /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("img", {
                                                                                                src: cachedUrl,
                                                                                                alt: msg.text || "Image",
                                                                                                className: "max-h-60 rounded-[2px] object-cover cursor-pointer hover:opacity-95 transition-opacity",
                                                                                                onClick: ()=>openLightbox(msg)
                                                                                            }, void 0, false, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3112,
                                                                                                columnNumber: 43
                                                                                            }, this) : msg.type === "video" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                onClick: ()=>openLightbox(msg),
                                                                                                className: "relative cursor-pointer group/vid rounded-[2px] overflow-hidden bg-black/40",
                                                                                                title: "Click to view video",
                                                                                                children: [
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("video", {
                                                                                                        src: cachedUrl,
                                                                                                        muted: true,
                                                                                                        playsInline: true,
                                                                                                        preload: "metadata",
                                                                                                        className: "max-h-60 rounded-[2px] pointer-events-none"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3124,
                                                                                                        columnNumber: 45
                                                                                                    }, this),
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                        className: "absolute inset-0 flex items-center justify-center bg-black/20 group-hover/vid:bg-black/30 transition-colors",
                                                                                                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                            className: "w-9 h-9 rounded-[2px] bg-[#28282E]/85 text-[#F2C14E] border border-white/20 flex items-center justify-center shadow-sm",
                                                                                                            children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                                                className: "ml-0.5 text-xs",
                                                                                                                children: "▶"
                                                                                                            }, void 0, false, {
                                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                lineNumber: 3133,
                                                                                                                columnNumber: 49
                                                                                                            }, this)
                                                                                                        }, void 0, false, {
                                                                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                            lineNumber: 3132,
                                                                                                            columnNumber: 47
                                                                                                        }, this)
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3131,
                                                                                                        columnNumber: 45
                                                                                                    }, this)
                                                                                                ]
                                                                                            }, void 0, true, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3119,
                                                                                                columnNumber: 43
                                                                                            }, this) : msg.type === "audio" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("audio", {
                                                                                                src: cachedUrl,
                                                                                                controls: true,
                                                                                                className: "w-full max-w-xs h-8"
                                                                                            }, void 0, false, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3138,
                                                                                                columnNumber: 43
                                                                                            }, this) : msg.type === "sticker" ? /* eslint-disable-next-line @next/next/no-img-element */ /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("img", {
                                                                                                src: cachedUrl,
                                                                                                alt: "Sticker",
                                                                                                className: "w-28 h-28 object-contain"
                                                                                            }, void 0, false, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3145,
                                                                                                columnNumber: 43
                                                                                            }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                className: `flex items-center justify-between gap-2 p-2 rounded-[2px] text-xs font-medium border ${isMe ? "bg-white/10 border-white/20 text-white" : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-main)]"}`,
                                                                                                children: [
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                        className: "flex items-center gap-1.5 truncate",
                                                                                                        children: [
                                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$file$2d$text$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__FileText$3e$__["FileText"], {
                                                                                                                className: "w-4 h-4 shrink-0 text-[#F2C14E]"
                                                                                                            }, void 0, false, {
                                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                lineNumber: 3159,
                                                                                                                columnNumber: 47
                                                                                                            }, this),
                                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                                                className: "truncate",
                                                                                                                children: msg.fileName || "Document"
                                                                                                            }, void 0, false, {
                                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                lineNumber: 3160,
                                                                                                                columnNumber: 47
                                                                                                            }, this),
                                                                                                            msg.fileSize && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                                                className: "text-[10px] opacity-75 shrink-0",
                                                                                                                children: [
                                                                                                                    "(",
                                                                                                                    formatBytes(msg.fileSize),
                                                                                                                    ")"
                                                                                                                ]
                                                                                                            }, void 0, true, {
                                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                lineNumber: 3162,
                                                                                                                columnNumber: 49
                                                                                                            }, this)
                                                                                                        ]
                                                                                                    }, void 0, true, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3158,
                                                                                                        columnNumber: 45
                                                                                                    }, this),
                                                                                                    !isUploading && !isUploadFailed && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                                                        type: "button",
                                                                                                        onClick: ()=>handleSaveMediaToComputer(msg),
                                                                                                        className: "px-2 py-1 rounded-[2px] bg-[#F2C14E] text-[#28282E] hover:bg-[#DFAC37] font-semibold text-[11px] shrink-0 transition-colors cursor-pointer",
                                                                                                        children: "Save"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3168,
                                                                                                        columnNumber: 47
                                                                                                    }, this)
                                                                                                ]
                                                                                            }, void 0, true, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3151,
                                                                                                columnNumber: 43
                                                                                            }, this),
                                                                                            isUploading && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                className: "mt-1 p-1.5 rounded-[2px] bg-black/40 border border-white/15 text-white flex items-center justify-between gap-2 text-[10px]",
                                                                                                children: [
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                        className: "flex-1 min-w-0",
                                                                                                        children: [
                                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                                className: "flex items-center justify-between mb-1",
                                                                                                                children: [
                                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                                                        className: "font-medium",
                                                                                                                        children: "Uploading..."
                                                                                                                    }, void 0, false, {
                                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                        lineNumber: 3184,
                                                                                                                        columnNumber: 49
                                                                                                                    }, this),
                                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                                                        className: "font-mono",
                                                                                                                        children: [
                                                                                                                            uploadPct,
                                                                                                                            "%"
                                                                                                                        ]
                                                                                                                    }, void 0, true, {
                                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                        lineNumber: 3185,
                                                                                                                        columnNumber: 49
                                                                                                                    }, this)
                                                                                                                ]
                                                                                                            }, void 0, true, {
                                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                lineNumber: 3183,
                                                                                                                columnNumber: 47
                                                                                                            }, this),
                                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                                className: "w-full h-1 bg-white/20 rounded-[2px] overflow-hidden",
                                                                                                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                                    className: "h-full bg-[#F2C14E] transition-all duration-150",
                                                                                                                    style: {
                                                                                                                        width: `${uploadPct}%`
                                                                                                                    }
                                                                                                                }, void 0, false, {
                                                                                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                    lineNumber: 3188,
                                                                                                                    columnNumber: 49
                                                                                                                }, this)
                                                                                                            }, void 0, false, {
                                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                lineNumber: 3187,
                                                                                                                columnNumber: 47
                                                                                                            }, this)
                                                                                                        ]
                                                                                                    }, void 0, true, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3182,
                                                                                                        columnNumber: 45
                                                                                                    }, this),
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                                                        type: "button",
                                                                                                        onClick: ()=>handleCancelUpload(msg.id),
                                                                                                        className: "px-1.5 py-0.5 rounded-[2px] bg-white/15 hover:bg-rose-500/80 text-white text-[10px] font-medium cursor-pointer shrink-0 transition-colors",
                                                                                                        children: "Cancel"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3194,
                                                                                                        columnNumber: 45
                                                                                                    }, this)
                                                                                                ]
                                                                                            }, void 0, true, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3181,
                                                                                                columnNumber: 43
                                                                                            }, this),
                                                                                            isUploadFailed && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                className: "mt-1 p-1.5 rounded-[2px] bg-rose-950/70 border border-rose-400/40 text-white flex items-center justify-between gap-2 text-[10px]",
                                                                                                children: [
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                        className: "flex items-center gap-1 text-rose-200",
                                                                                                        children: [
                                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$circle$2d$exclamation$2d$point$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__AlertCircle$3e$__["AlertCircle"], {
                                                                                                                className: "w-3 h-3 shrink-0"
                                                                                                            }, void 0, false, {
                                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                lineNumber: 3208,
                                                                                                                columnNumber: 47
                                                                                                            }, this),
                                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                                                children: "Failed to send"
                                                                                                            }, void 0, false, {
                                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                lineNumber: 3209,
                                                                                                                columnNumber: 47
                                                                                                            }, this)
                                                                                                        ]
                                                                                                    }, void 0, true, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3207,
                                                                                                        columnNumber: 45
                                                                                                    }, this),
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                        className: "flex items-center gap-1 shrink-0",
                                                                                                        children: [
                                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                                                                type: "button",
                                                                                                                onClick: ()=>handleRetryUpload(msg.id),
                                                                                                                className: "px-1.5 py-0.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] hover:bg-[#DFAC37] font-semibold cursor-pointer",
                                                                                                                children: "Retry"
                                                                                                            }, void 0, false, {
                                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                lineNumber: 3212,
                                                                                                                columnNumber: 47
                                                                                                            }, this),
                                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                                                                type: "button",
                                                                                                                onClick: ()=>handleDeleteFailedUpload(msg.id),
                                                                                                                className: "px-1.5 py-0.5 rounded-[2px] bg-white/15 hover:bg-rose-500/80 text-white cursor-pointer",
                                                                                                                children: "Delete"
                                                                                                            }, void 0, false, {
                                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                lineNumber: 3219,
                                                                                                                columnNumber: 47
                                                                                                            }, this)
                                                                                                        ]
                                                                                                    }, void 0, true, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3211,
                                                                                                        columnNumber: 45
                                                                                                    }, this)
                                                                                                ]
                                                                                            }, void 0, true, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3206,
                                                                                                columnNumber: 43
                                                                                            }, this)
                                                                                        ]
                                                                                    }, void 0, true, {
                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                        lineNumber: 3109,
                                                                                        columnNumber: 39
                                                                                    }, this);
                                                                                }
                                                                                if (isUnavailable) {
                                                                                    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                        className: `mb-1 p-2 rounded-[2px] flex items-center justify-between gap-2 text-xs border ${isMe ? "bg-black/20 border-white/20 text-white" : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)]"}`,
                                                                                        children: [
                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                className: "flex items-center gap-1.5 text-[11px]",
                                                                                                children: [
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$circle$2d$exclamation$2d$point$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__AlertCircle$3e$__["AlertCircle"], {
                                                                                                        className: "w-3.5 h-3.5 text-rose-400 shrink-0"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3243,
                                                                                                        columnNumber: 43
                                                                                                    }, this),
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                                        children: "No longer available"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3244,
                                                                                                        columnNumber: 43
                                                                                                    }, this)
                                                                                                ]
                                                                                            }, void 0, true, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3242,
                                                                                                columnNumber: 41
                                                                                            }, this),
                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                                                type: "button",
                                                                                                onClick: ()=>handleDownloadMedia(msg, true),
                                                                                                disabled: isDownloading,
                                                                                                className: "px-2 py-0.5 rounded-[2px] text-[10px] font-medium border border-current/30 hover:bg-white/10 transition-colors flex items-center gap-1 cursor-pointer",
                                                                                                children: [
                                                                                                    isDownloading ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$loader$2d$circle$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Loader2$3e$__["Loader2"], {
                                                                                                        className: "w-3 h-3 animate-spin"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3253,
                                                                                                        columnNumber: 45
                                                                                                    }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                                                                                        className: "w-3 h-3"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3255,
                                                                                                        columnNumber: 45
                                                                                                    }, this),
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                                        children: "Retry"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3257,
                                                                                                        columnNumber: 43
                                                                                                    }, this)
                                                                                                ]
                                                                                            }, void 0, true, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3246,
                                                                                                columnNumber: 41
                                                                                            }, this)
                                                                                        ]
                                                                                    }, void 0, true, {
                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                        lineNumber: 3235,
                                                                                        columnNumber: 39
                                                                                    }, this);
                                                                                }
                                                                                if (msg.type === "image" || msg.type === "video") {
                                                                                    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                        onClick: ()=>openLightbox(msg),
                                                                                        className: "relative mb-1 rounded-[2px] overflow-hidden w-56 h-36 bg-black/30 flex items-center justify-center cursor-pointer",
                                                                                        children: [
                                                                                            msg.thumbnail ? /* eslint-disable-next-line @next/next/no-img-element */ /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("img", {
                                                                                                src: msg.thumbnail,
                                                                                                alt: "Thumbnail",
                                                                                                className: "absolute inset-0 w-full h-full object-cover filter blur-[2px] scale-105 opacity-60"
                                                                                            }, void 0, false, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3271,
                                                                                                columnNumber: 43
                                                                                            }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                className: "absolute inset-0 bg-gradient-to-br from-black/40 to-black/70"
                                                                                            }, void 0, false, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3277,
                                                                                                columnNumber: 43
                                                                                            }, this),
                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                className: "relative z-10 flex flex-col items-center gap-1.5 p-2",
                                                                                                children: [
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                                                        type: "button",
                                                                                                        onClick: (e)=>{
                                                                                                            e.stopPropagation();
                                                                                                            openLightbox(msg);
                                                                                                        },
                                                                                                        disabled: isDownloading,
                                                                                                        className: "px-2.5 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] hover:bg-[#DFAC37] active:scale-98 text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer",
                                                                                                        children: isDownloading ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Fragment"], {
                                                                                                            children: [
                                                                                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$loader$2d$circle$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Loader2$3e$__["Loader2"], {
                                                                                                                    className: "w-3.5 h-3.5 animate-spin"
                                                                                                                }, void 0, false, {
                                                                                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                    lineNumber: 3291,
                                                                                                                    columnNumber: 49
                                                                                                                }, this),
                                                                                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                                                    children: dlPct && dlPct > 0 ? `Downloading ${dlPct}%` : "Downloading..."
                                                                                                                }, void 0, false, {
                                                                                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                    lineNumber: 3292,
                                                                                                                    columnNumber: 49
                                                                                                                }, this)
                                                                                                            ]
                                                                                                        }, void 0, true, {
                                                                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                            lineNumber: 3290,
                                                                                                            columnNumber: 47
                                                                                                        }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Fragment"], {
                                                                                                            children: [
                                                                                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$download$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Download$3e$__["Download"], {
                                                                                                                    className: "w-3.5 h-3.5"
                                                                                                                }, void 0, false, {
                                                                                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                    lineNumber: 3298,
                                                                                                                    columnNumber: 49
                                                                                                                }, this),
                                                                                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                                                    children: [
                                                                                                                        "Download ",
                                                                                                                        msg.fileSize ? formatBytes(msg.fileSize) : ""
                                                                                                                    ]
                                                                                                                }, void 0, true, {
                                                                                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                    lineNumber: 3299,
                                                                                                                    columnNumber: 49
                                                                                                                }, this)
                                                                                                            ]
                                                                                                        }, void 0, true, {
                                                                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                            lineNumber: 3297,
                                                                                                            columnNumber: 47
                                                                                                        }, this)
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3280,
                                                                                                        columnNumber: 43
                                                                                                    }, this),
                                                                                                    msg.type === "video" && msg.duration ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                                        className: "text-[10px] font-mono px-1 py-0.5 rounded-[2px] bg-black/60 text-white",
                                                                                                        children: formatDuration(msg.duration)
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3306,
                                                                                                        columnNumber: 45
                                                                                                    }, this) : null
                                                                                                ]
                                                                                            }, void 0, true, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3279,
                                                                                                columnNumber: 41
                                                                                            }, this)
                                                                                        ]
                                                                                    }, void 0, true, {
                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                        lineNumber: 3265,
                                                                                        columnNumber: 39
                                                                                    }, this);
                                                                                }
                                                                                if (msg.type === "document") {
                                                                                    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                        className: `mb-1 p-2 rounded-[2px] flex items-center justify-between gap-2 text-xs border ${isMe ? "bg-white/10 border-white/20 text-white" : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-main)]"}`,
                                                                                        children: [
                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                className: "flex items-center gap-1.5 min-w-0",
                                                                                                children: [
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$file$2d$text$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__FileText$3e$__["FileText"], {
                                                                                                        className: "w-4 h-4 shrink-0 text-[#F2C14E]"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3325,
                                                                                                        columnNumber: 43
                                                                                                    }, this),
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                        className: "truncate text-left",
                                                                                                        children: [
                                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                                className: "truncate font-medium",
                                                                                                                children: msg.fileName || "Document"
                                                                                                            }, void 0, false, {
                                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                lineNumber: 3327,
                                                                                                                columnNumber: 45
                                                                                                            }, this),
                                                                                                            msg.fileSize && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                                className: "text-[10px] opacity-75",
                                                                                                                children: formatBytes(msg.fileSize)
                                                                                                            }, void 0, false, {
                                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                lineNumber: 3329,
                                                                                                                columnNumber: 47
                                                                                                            }, this)
                                                                                                        ]
                                                                                                    }, void 0, true, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3326,
                                                                                                        columnNumber: 43
                                                                                                    }, this)
                                                                                                ]
                                                                                            }, void 0, true, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3324,
                                                                                                columnNumber: 41
                                                                                            }, this),
                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                                                type: "button",
                                                                                                onClick: ()=>handleDownloadMedia(msg),
                                                                                                disabled: isDownloading,
                                                                                                className: "px-2.5 py-1 rounded-[2px] bg-[#F2C14E] text-[#28282E] hover:bg-[#DFAC37] active:scale-98 text-xs font-semibold shrink-0 transition-all flex items-center gap-1 cursor-pointer",
                                                                                                children: [
                                                                                                    isDownloading ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$loader$2d$circle$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Loader2$3e$__["Loader2"], {
                                                                                                        className: "w-3.5 h-3.5 animate-spin"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3342,
                                                                                                        columnNumber: 45
                                                                                                    }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$download$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Download$3e$__["Download"], {
                                                                                                        className: "w-3.5 h-3.5"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3344,
                                                                                                        columnNumber: 45
                                                                                                    }, this),
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                                        children: isDownloading && dlPct && dlPct > 0 ? `${dlPct}%` : "Download"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3346,
                                                                                                        columnNumber: 43
                                                                                                    }, this)
                                                                                                ]
                                                                                            }, void 0, true, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3335,
                                                                                                columnNumber: 41
                                                                                            }, this)
                                                                                        ]
                                                                                    }, void 0, true, {
                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                        lineNumber: 3317,
                                                                                        columnNumber: 39
                                                                                    }, this);
                                                                                }
                                                                                if (msg.type === "audio") {
                                                                                    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                        className: `mb-1 p-2 rounded-[2px] flex items-center justify-between gap-2 text-xs border ${isMe ? "bg-white/10 border-white/20 text-white" : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-main)]"}`,
                                                                                        children: [
                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                className: "flex items-center gap-2",
                                                                                                children: [
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$volume$2d$2$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Volume2$3e$__["Volume2"], {
                                                                                                        className: "w-4 h-4 shrink-0 text-[#F2C14E]"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3362,
                                                                                                        columnNumber: 41
                                                                                                    }, this),
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                        className: "text-left",
                                                                                                        children: [
                                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                                className: "font-medium text-xs",
                                                                                                                children: "Audio message"
                                                                                                            }, void 0, false, {
                                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                lineNumber: 3364,
                                                                                                                columnNumber: 43
                                                                                                            }, this),
                                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                                                className: "text-[10px] opacity-75 flex items-center gap-1 font-mono",
                                                                                                                children: [
                                                                                                                    msg.duration && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                                                        children: formatDuration(msg.duration)
                                                                                                                    }, void 0, false, {
                                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                        lineNumber: 3366,
                                                                                                                        columnNumber: 62
                                                                                                                    }, this),
                                                                                                                    msg.fileSize && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                                                        children: [
                                                                                                                            "(",
                                                                                                                            formatBytes(msg.fileSize),
                                                                                                                            ")"
                                                                                                                        ]
                                                                                                                    }, void 0, true, {
                                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                        lineNumber: 3367,
                                                                                                                        columnNumber: 62
                                                                                                                    }, this)
                                                                                                                ]
                                                                                                            }, void 0, true, {
                                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                                lineNumber: 3365,
                                                                                                                columnNumber: 43
                                                                                                            }, this)
                                                                                                        ]
                                                                                                    }, void 0, true, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3363,
                                                                                                        columnNumber: 41
                                                                                                    }, this)
                                                                                                ]
                                                                                            }, void 0, true, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3361,
                                                                                                columnNumber: 39
                                                                                            }, this),
                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                                                type: "button",
                                                                                                onClick: ()=>handleDownloadMedia(msg),
                                                                                                disabled: isDownloading,
                                                                                                className: "px-2.5 py-1 rounded-[2px] bg-[#F2C14E] text-[#28282E] hover:bg-[#DFAC37] active:scale-98 text-xs font-semibold shrink-0 transition-all flex items-center gap-1 cursor-pointer",
                                                                                                children: [
                                                                                                    isDownloading ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$loader$2d$circle$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Loader2$3e$__["Loader2"], {
                                                                                                        className: "w-3.5 h-3.5 animate-spin"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3378,
                                                                                                        columnNumber: 43
                                                                                                    }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$download$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Download$3e$__["Download"], {
                                                                                                        className: "w-3.5 h-3.5"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3380,
                                                                                                        columnNumber: 43
                                                                                                    }, this),
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                                        children: "Download"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3382,
                                                                                                        columnNumber: 41
                                                                                                    }, this)
                                                                                                ]
                                                                                            }, void 0, true, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3371,
                                                                                                columnNumber: 39
                                                                                            }, this)
                                                                                        ]
                                                                                    }, void 0, true, {
                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                        lineNumber: 3354,
                                                                                        columnNumber: 37
                                                                                    }, this);
                                                                                }
                                                                                if (msg.type === "sticker") {
                                                                                    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                                        className: `mb-1 p-2 rounded-[2px] flex items-center gap-2 text-xs border ${isMe ? "bg-white/10 border-white/20 text-white" : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-main)]"}`,
                                                                                        children: [
                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$face$2d$slightly$2d$smiling$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Smile$3e$__["Smile"], {
                                                                                                className: "w-4 h-4 shrink-0 text-[#F2C14E]"
                                                                                            }, void 0, false, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3397,
                                                                                                columnNumber: 39
                                                                                            }, this),
                                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                                                type: "button",
                                                                                                onClick: ()=>handleDownloadMedia(msg),
                                                                                                disabled: isDownloading,
                                                                                                className: "px-2.5 py-1 rounded-[2px] bg-[#F2C14E] text-[#28282E] hover:bg-[#DFAC37] active:scale-98 text-xs font-semibold transition-all flex items-center gap-1 cursor-pointer",
                                                                                                children: [
                                                                                                    isDownloading ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$loader$2d$circle$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Loader2$3e$__["Loader2"], {
                                                                                                        className: "w-3.5 h-3.5 animate-spin"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3405,
                                                                                                        columnNumber: 43
                                                                                                    }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$download$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Download$3e$__["Download"], {
                                                                                                        className: "w-3.5 h-3.5"
                                                                                                    }, void 0, false, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3407,
                                                                                                        columnNumber: 43
                                                                                                    }, this),
                                                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                                        children: [
                                                                                                            "Download Sticker ",
                                                                                                            msg.fileSize ? `(${formatBytes(msg.fileSize)})` : ""
                                                                                                        ]
                                                                                                    }, void 0, true, {
                                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                        lineNumber: 3409,
                                                                                                        columnNumber: 41
                                                                                                    }, this)
                                                                                                ]
                                                                                            }, void 0, true, {
                                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                                lineNumber: 3398,
                                                                                                columnNumber: 39
                                                                                            }, this)
                                                                                        ]
                                                                                    }, void 0, true, {
                                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                        lineNumber: 3390,
                                                                                        columnNumber: 37
                                                                                    }, this);
                                                                                }
                                                                                return null;
                                                                            })(),
                                                                            msg.type === "unsupported" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                                                                className: "italic text-[11px] opacity-80",
                                                                                children: "Unsupported message"
                                                                            }, void 0, false, {
                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                lineNumber: 3419,
                                                                                columnNumber: 33
                                                                            }, this) : msg.text ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                                                                className: "leading-relaxed",
                                                                                children: msg.text
                                                                            }, void 0, false, {
                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                lineNumber: 3421,
                                                                                columnNumber: 33
                                                                            }, this) : null
                                                                        ]
                                                                    }, void 0, true, {
                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                        lineNumber: 3096,
                                                                        columnNumber: 31
                                                                    }, this),
                                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                        className: `flex items-center justify-end gap-1 text-[9px] font-mono mt-0.5 ${isMe ? "text-white/70" : "text-[var(--text-muted)]"}`,
                                                                        children: [
                                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                children: new Date(msg.timestamp).toLocaleTimeString([], {
                                                                                    hour: "2-digit",
                                                                                    minute: "2-digit"
                                                                                })
                                                                            }, void 0, false, {
                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                lineNumber: 3431,
                                                                                columnNumber: 29
                                                                            }, this),
                                                                            isMe && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                                className: "inline-flex items-center ml-1",
                                                                                title: msg.status === "read" ? "Read" : msg.status === "delivered" ? "Delivered" : msg.status === "pending" ? "Sending..." : "Sent",
                                                                                children: msg.status === "read" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$check$2d$check$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__CheckCheck$3e$__["CheckCheck"], {
                                                                                    className: "w-3.5 h-3.5 text-[#53BDEB]"
                                                                                }, void 0, false, {
                                                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                    lineNumber: 3451,
                                                                                    columnNumber: 35
                                                                                }, this) : msg.status === "delivered" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$check$2d$check$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__CheckCheck$3e$__["CheckCheck"], {
                                                                                    className: "w-3.5 h-3.5 text-white/60"
                                                                                }, void 0, false, {
                                                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                    lineNumber: 3453,
                                                                                    columnNumber: 35
                                                                                }, this) : msg.status === "pending" ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$clock$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Clock$3e$__["Clock"], {
                                                                                    className: "w-2.5 h-2.5 text-white/60 animate-pulse"
                                                                                }, void 0, false, {
                                                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                    lineNumber: 3455,
                                                                                    columnNumber: 35
                                                                                }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$check$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Check$3e$__["Check"], {
                                                                                    className: "w-3 h-3 text-white/60"
                                                                                }, void 0, false, {
                                                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                    lineNumber: 3457,
                                                                                    columnNumber: 35
                                                                                }, this)
                                                                            }, void 0, false, {
                                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                                lineNumber: 3438,
                                                                                columnNumber: 31
                                                                            }, this)
                                                                        ]
                                                                    }, void 0, true, {
                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                        lineNumber: 3426,
                                                                        columnNumber: 27
                                                                    }, this)
                                                                ]
                                                            }, void 0, true, {
                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                lineNumber: 3080,
                                                                columnNumber: 27
                                                            }, this),
                                                            msg.status !== "deleted" && !isUploading && !isUploadFailed && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                className: "opacity-0 group-hover/msg:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity duration-150 flex items-center gap-1 shrink-0",
                                                                children: [
                                                                    isMediaMsg && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                        type: "button",
                                                                        onClick: ()=>handleSaveMediaToComputer(msg),
                                                                        disabled: downloadingMediaIds.has(msg.id),
                                                                        title: "Download",
                                                                        "aria-label": "Download media",
                                                                        className: "w-6 h-6 rounded-[2px] flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[#6B5B7B] hover:border-[#6B5B7B] shadow-2xs cursor-pointer transition-colors",
                                                                        children: downloadingMediaIds.has(msg.id) ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$loader$2d$circle$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Loader2$3e$__["Loader2"], {
                                                                            className: "w-3 h-3 animate-spin"
                                                                        }, void 0, false, {
                                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                            lineNumber: 3477,
                                                                            columnNumber: 37
                                                                        }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$download$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Download$3e$__["Download"], {
                                                                            className: "w-3 h-3"
                                                                        }, void 0, false, {
                                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                            lineNumber: 3479,
                                                                            columnNumber: 37
                                                                        }, this)
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                        lineNumber: 3468,
                                                                        columnNumber: 33
                                                                    }, this),
                                                                    msg.type !== "unsupported" && !msg.id.startsWith("temp_") && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                        type: "button",
                                                                        onClick: ()=>openForwardPicker(msg),
                                                                        title: "Forward",
                                                                        "aria-label": "Forward message",
                                                                        className: "w-6 h-6 rounded-[2px] flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[#6B5B7B] hover:border-[#6B5B7B] shadow-2xs cursor-pointer transition-colors",
                                                                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$forward$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Forward$3e$__["Forward"], {
                                                                            className: "w-3 h-3"
                                                                        }, void 0, false, {
                                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                            lineNumber: 3491,
                                                                            columnNumber: 35
                                                                        }, this)
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                        lineNumber: 3484,
                                                                        columnNumber: 33
                                                                    }, this),
                                                                    isMediaMsg && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                                        type: "button",
                                                                        onClick: ()=>{},
                                                                        title: "Pin",
                                                                        "aria-label": "Pin media",
                                                                        className: "w-6 h-6 rounded-[2px] flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[#6B5B7B] hover:border-[#6B5B7B] shadow-2xs cursor-pointer transition-colors",
                                                                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$pin$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Pin$3e$__["Pin"], {
                                                                            className: "w-3 h-3"
                                                                        }, void 0, false, {
                                                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                            lineNumber: 3502,
                                                                            columnNumber: 35
                                                                        }, this)
                                                                    }, void 0, false, {
                                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                        lineNumber: 3495,
                                                                        columnNumber: 33
                                                                    }, this)
                                                                ]
                                                            }, void 0, true, {
                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                lineNumber: 3466,
                                                                columnNumber: 29
                                                            }, this)
                                                        ]
                                                    }, void 0, true, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 3079,
                                                        columnNumber: 25
                                                    }, this),
                                                    msg.reactions && msg.reactions.length > 0 && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                        className: `flex flex-wrap gap-1 mt-1 ${isMe ? "justify-end" : "justify-start"}`,
                                                        children: msg.reactions.map((r, rIdx)=>/*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                className: "px-1.5 py-0.5 rounded-[2px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10px] shadow-2xs inline-flex items-center gap-0.5 select-none",
                                                                children: r.text
                                                            }, rIdx, false, {
                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                lineNumber: 3513,
                                                                columnNumber: 31
                                                            }, this))
                                                    }, void 0, false, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 3511,
                                                        columnNumber: 27
                                                    }, this)
                                                ]
                                            }, msg.id, true, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 3074,
                                                columnNumber: 23
                                            }, this);
                                        }),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            ref: messagesEndRef
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3526,
                                            columnNumber: 17
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3012,
                                    columnNumber: 17
                                }, this),
                                showScrollBottomBtn && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                    type: "button",
                                    onClick: handleScrollToBottom,
                                    className: "absolute bottom-4 right-4 z-20 w-9 h-9 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shadow-md flex items-center justify-center text-[var(--text-main)] hover:text-[#6B5B7B] transition-all cursor-pointer group",
                                    title: "Scroll to bottom",
                                    "aria-label": "Scroll to bottom",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$chevron$2d$down$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ChevronDown$3e$__["ChevronDown"], {
                                            className: "w-5 h-5 transition-transform group-hover:translate-y-0.5"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3538,
                                            columnNumber: 19
                                        }, this),
                                        unseenCount > 0 && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                            className: "absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-[#F2C14E] text-[#28282E] text-[10px] font-bold rounded-[2px] flex items-center justify-center shadow-xs",
                                            children: unseenCount > 99 ? "99+" : unseenCount
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3540,
                                            columnNumber: 21
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3531,
                                    columnNumber: 17
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 3011,
                            columnNumber: 15
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("form", {
                            onSubmit: handleSendMessage,
                            className: "p-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-1.5 shrink-0",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("input", {
                                    type: "file",
                                    ref: fileInputRef,
                                    onChange: handleFileSelect,
                                    className: "hidden",
                                    tabIndex: -1
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3553,
                                    columnNumber: 17
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                    type: "button",
                                    disabled: instance.uiStatus !== "connected",
                                    onClick: ()=>fileInputRef.current?.click(),
                                    className: "p-1.5 text-[var(--text-muted)] hover:text-[#6B5B7B] rounded-[2px] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                                    title: "Attach file or photo",
                                    children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$paperclip$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Paperclip$3e$__["Paperclip"], {
                                        className: "w-4 h-4"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 3568,
                                        columnNumber: 19
                                    }, this)
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3561,
                                    columnNumber: 17
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                    type: "button",
                                    disabled: instance.uiStatus !== "connected",
                                    className: "p-1.5 text-[var(--text-muted)] hover:text-[#6B5B7B] rounded-[2px] disabled:opacity-50 disabled:cursor-not-allowed",
                                    children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$face$2d$slightly$2d$smiling$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Smile$3e$__["Smile"], {
                                        className: "w-4 h-4"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 3576,
                                        columnNumber: 19
                                    }, this)
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3571,
                                    columnNumber: 17
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("input", {
                                    type: "text",
                                    placeholder: instance.uiStatus === "connecting" ? "Reconnecting to WhatsApp..." : instance.uiStatus !== "connected" ? "Disconnected from WhatsApp" : "Type a message...",
                                    disabled: instance.uiStatus !== "connected" || isSending,
                                    value: messageInput,
                                    onChange: handleMessageInputChange,
                                    className: "flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] disabled:opacity-50 disabled:cursor-not-allowed"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3579,
                                    columnNumber: 17
                                }, this),
                                messageInput.trim() ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                    type: "submit",
                                    disabled: isSending || instance.uiStatus !== "connected",
                                    className: "p-1.5 bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] rounded-[2px] transition-transform active:scale-95 cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed",
                                    children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$send$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Send$3e$__["Send"], {
                                        className: "w-4 h-4"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 3600,
                                        columnNumber: 21
                                    }, this)
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3595,
                                    columnNumber: 19
                                }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                    type: "button",
                                    disabled: instance.uiStatus !== "connected",
                                    className: "p-1.5 text-[var(--text-muted)] hover:text-[#6B5B7B] rounded-[2px] disabled:opacity-50 disabled:cursor-not-allowed",
                                    children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$mic$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Mic$3e$__["Mic"], {
                                        className: "w-4 h-4"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 3608,
                                        columnNumber: 21
                                    }, this)
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3603,
                                    columnNumber: 19
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 3549,
                            columnNumber: 15
                        }, this)
                    ]
                }, void 0, true, {
                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                    lineNumber: 2914,
                    columnNumber: 13
                }, this)
            }, void 0, false, {
                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                lineNumber: 2550,
                columnNumber: 9
            }, this),
            newChatModalOpen && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                className: "absolute inset-0 z-30 bg-black/60 backdrop-blur-2xs p-4 flex items-center justify-center animate-pop-in",
                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                    className: "w-full max-w-sm bg-[var(--bg-surface)] p-4 rounded-[2px] border border-[var(--border-subtle)] shadow-xl space-y-3",
                    children: [
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "flex items-center justify-between border-b border-[var(--border-subtle)] pb-2",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                    className: "font-bold text-xs text-[var(--text-main)]",
                                    children: "New WhatsApp Chat"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3622,
                                    columnNumber: 15
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                    onClick: ()=>setNewChatModalOpen(false),
                                    className: "p-0.5 text-[var(--text-muted)] hover:text-[var(--text-main)]",
                                    children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$x$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__X$3e$__["X"], {
                                        className: "w-3.5 h-3.5"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 3627,
                                        columnNumber: 17
                                    }, this)
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3623,
                                    columnNumber: 15
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 3621,
                            columnNumber: 13
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("form", {
                            onSubmit: handleStartNewChat,
                            className: "space-y-3",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "space-y-1",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("label", {
                                            className: "text-[10px] font-medium text-[var(--text-main)]",
                                            children: "Phone Number (Country Code + Number)"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3633,
                                            columnNumber: 17
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("input", {
                                            type: "text",
                                            placeholder: "e.g. 15551234567 or 919876543210",
                                            value: newChatNumber,
                                            onChange: (e)=>setNewChatNumber(e.target.value),
                                            autoFocus: true,
                                            required: true,
                                            className: "w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3636,
                                            columnNumber: 17
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                            className: "text-[9px] text-[var(--text-muted)]",
                                            children: "Enter digits with country code, no + or spaces."
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3645,
                                            columnNumber: 17
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3632,
                                    columnNumber: 15
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "flex items-center justify-end gap-2 pt-1",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                            type: "button",
                                            onClick: ()=>setNewChatModalOpen(false),
                                            className: "px-2.5 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)]",
                                            children: "Cancel"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3651,
                                            columnNumber: 17
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                            type: "submit",
                                            className: "px-3 py-1 text-xs font-semibold rounded-[2px] bg-[#F2C14E] text-[#28282E]",
                                            children: "Open Chat"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3658,
                                            columnNumber: 17
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3650,
                                    columnNumber: 15
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 3631,
                            columnNumber: 13
                        }, this)
                    ]
                }, void 0, true, {
                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                    lineNumber: 3620,
                    columnNumber: 11
                }, this)
            }, void 0, false, {
                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                lineNumber: 3619,
                columnNumber: 9
            }, this),
            lightboxMsg && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                role: "dialog",
                "aria-modal": "true",
                "aria-label": "Media preview",
                onClick: closeLightbox,
                className: "fixed inset-0 z-50 bg-black/80 backdrop-blur-2xs flex items-center justify-center p-4",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        onClick: (e)=>e.stopPropagation(),
                        className: "fixed top-4 right-4 z-50 flex items-center gap-2",
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                type: "button",
                                onClick: ()=>openForwardPicker(lightboxMsg),
                                title: "Forward",
                                "aria-label": "Forward media",
                                className: "w-9 h-9 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white border border-white/15 flex items-center justify-center shadow-md cursor-pointer transition-colors",
                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$forward$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Forward$3e$__["Forward"], {
                                    className: "w-4 h-4"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3691,
                                    columnNumber: 15
                                }, this)
                            }, void 0, false, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 3684,
                                columnNumber: 13
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                type: "button",
                                onClick: ()=>handleSaveMediaToComputer(lightboxMsg),
                                disabled: downloadingMediaIds.has(lightboxMsg.id),
                                title: "Download",
                                "aria-label": "Download media",
                                className: "w-9 h-9 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white border border-white/15 flex items-center justify-center shadow-md cursor-pointer transition-colors",
                                children: downloadingMediaIds.has(lightboxMsg.id) ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$loader$2d$circle$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Loader2$3e$__["Loader2"], {
                                    className: "w-4 h-4 animate-spin"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3702,
                                    columnNumber: 17
                                }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$download$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Download$3e$__["Download"], {
                                    className: "w-4 h-4"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3704,
                                    columnNumber: 17
                                }, this)
                            }, void 0, false, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 3693,
                                columnNumber: 13
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                type: "button",
                                onClick: closeLightbox,
                                title: "Close (Esc)",
                                "aria-label": "Close preview",
                                autoFocus: true,
                                className: "w-9 h-9 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white border border-white/15 flex items-center justify-center shadow-md cursor-pointer transition-colors",
                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$x$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__X$3e$__["X"], {
                                    className: "w-4 h-4"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3715,
                                    columnNumber: 15
                                }, this)
                            }, void 0, false, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 3707,
                                columnNumber: 13
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                        lineNumber: 3680,
                        columnNumber: 11
                    }, this),
                    lightboxIndex > 0 && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                        type: "button",
                        onClick: (e)=>{
                            e.stopPropagation();
                            navigateLightbox(-1);
                        },
                        title: "Previous (Left Arrow)",
                        "aria-label": "Previous media",
                        className: "fixed left-4 top-1/2 -translate-y-1/2 z-50 w-10 h-10 rounded-[2px] bg-[#28282E]/90 hover:bg-[#3D3D47] text-white border border-white/15 flex items-center justify-center shadow-md cursor-pointer transition-colors",
                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$chevron$2d$left$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ChevronLeft$3e$__["ChevronLeft"], {
                            className: "w-5 h-5"
                        }, void 0, false, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 3731,
                            columnNumber: 15
                        }, this)
                    }, void 0, false, {
                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                        lineNumber: 3721,
                        columnNumber: 13
                    }, this),
                    lightboxIndex >= 0 && lightboxIndex < lightboxMediaList.length - 1 && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                        type: "button",
                        onClick: (e)=>{
                            e.stopPropagation();
                            navigateLightbox(1);
                        },
                        title: "Next (Right Arrow)",
                        "aria-label": "Next media",
                        className: "fixed right-4 top-1/2 -translate-y-1/2 z-50 w-10 h-10 rounded-[2px] bg-[#28282E]/90 hover:bg-[#3D3D47] text-white border border-white/15 flex items-center justify-center shadow-md cursor-pointer transition-colors",
                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$chevron$2d$right$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__ChevronRight$3e$__["ChevronRight"], {
                            className: "w-5 h-5"
                        }, void 0, false, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 3747,
                            columnNumber: 15
                        }, this)
                    }, void 0, false, {
                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                        lineNumber: 3737,
                        columnNumber: 13
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        onClick: (e)=>e.stopPropagation(),
                        className: "relative flex flex-col items-center justify-center max-w-[80vw] max-h-[80vh]",
                        children: (()=>{
                            const cachedUrl = cachedMediaUrls[lightboxMsg.id];
                            const isUnavailable = lightboxMsg.mediaStatus === "unavailable" || unavailableMediaIds.has(lightboxMsg.id);
                            const isDownloading = downloadingMediaIds.has(lightboxMsg.id);
                            const dlPct = downloadProgress[lightboxMsg.id];
                            if (cachedUrl) {
                                if (lightboxMsg.type === "video") {
                                    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("video", {
                                        src: cachedUrl,
                                        controls: true,
                                        autoPlay: true,
                                        className: "max-w-[80vw] max-h-[80vh] object-contain rounded-[2px] shadow-2xl bg-black"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 3766,
                                        columnNumber: 21
                                    }, this);
                                }
                                return /* eslint-disable-next-line @next/next/no-img-element */ /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("img", {
                                    src: cachedUrl,
                                    alt: lightboxMsg.text || "Image",
                                    className: "max-w-[80vw] max-h-[80vh] object-contain rounded-[2px] shadow-2xl"
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3776,
                                    columnNumber: 19
                                }, this);
                            }
                            if (isUnavailable) {
                                return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "p-6 rounded-[2px] bg-[#28282E] border border-white/15 text-white text-center space-y-3 shadow-xl",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$circle$2d$exclamation$2d$point$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__AlertCircle$3e$__["AlertCircle"], {
                                            className: "w-8 h-8 text-rose-400 mx-auto"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3787,
                                            columnNumber: 21
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                            className: "text-xs font-medium",
                                            children: "No longer available"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3788,
                                            columnNumber: 21
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                            type: "button",
                                            onClick: ()=>handleDownloadMedia(lightboxMsg, true),
                                            disabled: isDownloading,
                                            className: "px-3 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer",
                                            children: [
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$refresh$2d$cw$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__RefreshCw$3e$__["RefreshCw"], {
                                                    className: "w-3.5 h-3.5"
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 3795,
                                                    columnNumber: 23
                                                }, this),
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                    children: "Retry"
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 3796,
                                                    columnNumber: 23
                                                }, this)
                                            ]
                                        }, void 0, true, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3789,
                                            columnNumber: 21
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3786,
                                    columnNumber: 19
                                }, this);
                            }
                            return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "relative flex items-center justify-center min-w-[260px] min-h-[200px] max-w-[80vw] max-h-[80vh] rounded-[2px] overflow-hidden bg-[#1A1A1E] border border-white/15",
                                children: [
                                    lightboxMsg.thumbnail && /* eslint-disable-next-line @next/next/no-img-element */ /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("img", {
                                        src: lightboxMsg.thumbnail,
                                        alt: "Loading preview",
                                        className: "max-w-[80vw] max-h-[80vh] object-contain filter blur-[6px] opacity-60"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 3806,
                                        columnNumber: 21
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        className: "absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/40 text-white p-4",
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$loader$2d$circle$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Loader2$3e$__["Loader2"], {
                                                className: "w-7 h-7 animate-spin text-[#F2C14E]"
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 3813,
                                                columnNumber: 21
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                className: "text-xs font-mono",
                                                children: dlPct && dlPct > 0 ? `Downloading... ${dlPct}%` : "Downloading..."
                                            }, void 0, false, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 3814,
                                                columnNumber: 21
                                            }, this)
                                        ]
                                    }, void 0, true, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 3812,
                                        columnNumber: 19
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 3803,
                                columnNumber: 17
                            }, this);
                        })()
                    }, void 0, false, {
                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                        lineNumber: 3752,
                        columnNumber: 11
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                lineNumber: 3672,
                columnNumber: 9
            }, this),
            forwardTargetMsg && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                onClick: ()=>{
                    if (forwardStatus !== "sending") closeForwardPicker();
                },
                className: "fixed inset-0 z-50 bg-black/60 backdrop-blur-2xs p-4 flex items-center justify-center animate-pop-in",
                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                    onClick: (e)=>e.stopPropagation(),
                    className: "w-full max-w-sm bg-[var(--bg-surface)] rounded-[2px] border border-[var(--border-subtle)] shadow-xl flex flex-col max-h-[80vh]",
                    children: [
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)] shrink-0",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "flex items-center gap-2",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$forward$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Forward$3e$__["Forward"], {
                                            className: "w-4 h-4 text-[#6B5B7B]"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3839,
                                            columnNumber: 17
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                            className: "font-bold text-xs text-[var(--text-main)]",
                                            children: [
                                                "Forward message ",
                                                forwardStatus === "idle" ? `(${forwardSelectedJids.length}/5)` : ""
                                            ]
                                        }, void 0, true, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3840,
                                            columnNumber: 17
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3838,
                                    columnNumber: 15
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                    type: "button",
                                    onClick: closeForwardPicker,
                                    className: "p-0.5 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer",
                                    children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$x$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__X$3e$__["X"], {
                                        className: "w-4 h-4"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 3849,
                                        columnNumber: 17
                                    }, this)
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3844,
                                    columnNumber: 15
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 3837,
                            columnNumber: 13
                        }, this),
                        forwardStatus === "idle" && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "p-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] shrink-0",
                            children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "relative",
                                children: [
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$search$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Search$3e$__["Search"], {
                                        className: "w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-2"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 3856,
                                        columnNumber: 19
                                    }, this),
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("input", {
                                        type: "text",
                                        placeholder: "Search chats...",
                                        value: forwardSearch,
                                        onChange: (e)=>setForwardSearch(e.target.value),
                                        autoFocus: true,
                                        className: "w-full pl-8 pr-7 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B]"
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 3857,
                                        columnNumber: 19
                                    }, this),
                                    forwardSearch && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                        type: "button",
                                        onClick: ()=>setForwardSearch(""),
                                        className: "absolute right-2 top-2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer",
                                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$x$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__X$3e$__["X"], {
                                            className: "w-3.5 h-3.5"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3871,
                                            columnNumber: 23
                                        }, this)
                                    }, void 0, false, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 3866,
                                        columnNumber: 21
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 3855,
                                columnNumber: 17
                            }, this)
                        }, void 0, false, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 3854,
                            columnNumber: 15
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]",
                            children: forwardStatus === "idle" ? chats.filter((c)=>{
                                if (isSystemJid(c.jid)) return false;
                                if (!forwardSearch.trim()) return true;
                                const q = forwardSearch.toLowerCase();
                                const dName = formatDisplayName(c.name, c.jid, c.phoneNumber).toLowerCase();
                                return dName.includes(q) || (c.phoneNumber || "").toLowerCase().includes(q);
                            }).map((c)=>{
                                const checked = forwardSelectedJids.includes(c.jid);
                                const disabled = !checked && forwardSelectedJids.length >= 5;
                                const dName = formatDisplayName(c.name, c.jid, c.phoneNumber);
                                return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("label", {
                                    className: `px-3 py-2 flex items-center gap-3 text-xs transition-colors ${disabled ? "opacity-50 cursor-not-allowed" : "hover:bg-[var(--bg-elevated)]/60 cursor-pointer"}`,
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("input", {
                                            type: "checkbox",
                                            checked: checked,
                                            disabled: disabled,
                                            onChange: ()=>toggleForwardTarget(c.jid),
                                            className: "w-3.5 h-3.5 rounded-[2px] accent-[#6B5B7B] cursor-pointer"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3901,
                                            columnNumber: 25
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$whatsapp$2f$avatar$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                            accountId: instance.id,
                                            jid: c.jid,
                                            name: dName,
                                            className: "w-7 h-7 text-[10px]"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3908,
                                            columnNumber: 25
                                        }, this),
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                            className: "flex-1 min-w-0",
                                            children: [
                                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                    className: "font-semibold text-[var(--text-main)] truncate",
                                                    children: dName
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 3915,
                                                    columnNumber: 27
                                                }, this),
                                                c.phoneNumber && !c.phoneNumber.includes("@lid") && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                    className: "text-[10px] text-[var(--text-muted)] font-mono truncate",
                                                    children: c.phoneNumber
                                                }, void 0, false, {
                                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                    lineNumber: 3917,
                                                    columnNumber: 29
                                                }, this)
                                            ]
                                        }, void 0, true, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3914,
                                            columnNumber: 25
                                        }, this)
                                    ]
                                }, c.jid, true, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3893,
                                    columnNumber: 23
                                }, this);
                            }) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                className: "divide-y divide-[var(--border-subtle)]",
                                children: forwardSelectedJids.map((jid)=>{
                                    const chatObj = chats.find((c)=>c.jid === jid);
                                    const dName = chatObj ? formatDisplayName(chatObj.name, chatObj.jid, chatObj.phoneNumber) : jid;
                                    const resState = forwardResults[jid] || {
                                        status: "pending"
                                    };
                                    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                        className: "px-3 py-2.5 flex items-center justify-between gap-2 text-xs",
                                        children: [
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                className: "flex items-center gap-2 min-w-0",
                                                children: [
                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$whatsapp$2f$avatar$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                                        accountId: instance.id,
                                                        jid: jid,
                                                        name: dName,
                                                        className: "w-7 h-7 text-[10px]"
                                                    }, void 0, false, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 3936,
                                                        columnNumber: 27
                                                    }, this),
                                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                        className: "min-w-0",
                                                        children: [
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                className: "font-semibold text-[var(--text-main)] truncate",
                                                                children: dName
                                                            }, void 0, false, {
                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                lineNumber: 3943,
                                                                columnNumber: 29
                                                            }, this),
                                                            resState.status === "failed" && resState.error && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                                className: "text-[10px] text-rose-500 truncate",
                                                                children: resState.error
                                                            }, void 0, false, {
                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                lineNumber: 3945,
                                                                columnNumber: 31
                                                            }, this)
                                                        ]
                                                    }, void 0, true, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 3942,
                                                        columnNumber: 27
                                                    }, this)
                                                ]
                                            }, void 0, true, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 3935,
                                                columnNumber: 25
                                            }, this),
                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                                className: "shrink-0 flex items-center gap-1.5",
                                                children: [
                                                    resState.status === "sending" && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                        className: "inline-flex items-center gap-1 text-[10px] text-[#6B5B7B] font-medium",
                                                        children: [
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$loader$2d$circle$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Loader2$3e$__["Loader2"], {
                                                                className: "w-3 h-3 animate-spin"
                                                            }, void 0, false, {
                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                lineNumber: 3952,
                                                                columnNumber: 31
                                                            }, this),
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                children: "Sending..."
                                                            }, void 0, false, {
                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                lineNumber: 3953,
                                                                columnNumber: 31
                                                            }, this)
                                                        ]
                                                    }, void 0, true, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 3951,
                                                        columnNumber: 29
                                                    }, this),
                                                    resState.status === "sent" && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                        className: "inline-flex items-center gap-1 text-[10px] text-emerald-500 font-semibold",
                                                        children: [
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$lucide$2d$react$2f$dist$2f$esm$2f$icons$2f$check$2e$mjs__$5b$app$2d$client$5d$__$28$ecmascript$29$__$3c$export__default__as__Check$3e$__["Check"], {
                                                                className: "w-3.5 h-3.5"
                                                            }, void 0, false, {
                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                lineNumber: 3958,
                                                                columnNumber: 31
                                                            }, this),
                                                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                                                children: "Sent"
                                                            }, void 0, false, {
                                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                                lineNumber: 3959,
                                                                columnNumber: 31
                                                            }, this)
                                                        ]
                                                    }, void 0, true, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 3957,
                                                        columnNumber: 29
                                                    }, this),
                                                    resState.status === "failed" && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                                        type: "button",
                                                        onClick: ()=>handleRetryForwardTarget(jid),
                                                        className: "px-2 py-0.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-[10px] font-semibold cursor-pointer",
                                                        children: "Retry"
                                                    }, void 0, false, {
                                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                        lineNumber: 3963,
                                                        columnNumber: 29
                                                    }, this)
                                                ]
                                            }, void 0, true, {
                                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                                lineNumber: 3949,
                                                columnNumber: 25
                                            }, this)
                                        ]
                                    }, jid, true, {
                                        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                        lineNumber: 3934,
                                        columnNumber: 23
                                    }, this);
                                })
                            }, void 0, false, {
                                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                lineNumber: 3926,
                                columnNumber: 17
                            }, this)
                        }, void 0, false, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 3878,
                            columnNumber: 13
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                            className: "px-4 py-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0 bg-[var(--bg-elevated)]",
                            children: [
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "text-[11px] text-[var(--text-muted)]",
                                    children: forwardStatus === "done" && (()=>{
                                        const vals = Object.values(forwardResults);
                                        const sentCount = vals.filter((v)=>v.status === "sent").length;
                                        const failCount = vals.filter((v)=>v.status === "failed").length;
                                        return failCount === 0 ? `Sent to ${sentCount} of ${vals.length} chats` : `${sentCount} sent, ${failCount} failed`;
                                    })()
                                }, void 0, false, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3980,
                                    columnNumber: 15
                                }, this),
                                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                                    className: "flex items-center gap-2",
                                    children: [
                                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                            type: "button",
                                            onClick: closeForwardPicker,
                                            className: "px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer",
                                            children: forwardStatus === "done" ? "Close" : "Cancel"
                                        }, void 0, false, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3991,
                                            columnNumber: 17
                                        }, this),
                                        forwardStatus === "idle" && /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                                            type: "button",
                                            disabled: forwardSelectedJids.length === 0,
                                            onClick: handleStartForward,
                                            className: "px-3.5 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer",
                                            children: [
                                                "Send (",
                                                forwardSelectedJids.length,
                                                ")"
                                            ]
                                        }, void 0, true, {
                                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                            lineNumber: 3999,
                                            columnNumber: 19
                                        }, this)
                                    ]
                                }, void 0, true, {
                                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                                    lineNumber: 3990,
                                    columnNumber: 15
                                }, this)
                            ]
                        }, void 0, true, {
                            fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                            lineNumber: 3979,
                            columnNumber: 13
                        }, this)
                    ]
                }, void 0, true, {
                    fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                    lineNumber: 3833,
                    columnNumber: 11
                }, this)
            }, void 0, false, {
                fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
                lineNumber: 3827,
                columnNumber: 9
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/apps/web/components/whatsapp/phone-window.tsx",
        lineNumber: 2402,
        columnNumber: 5
    }, this);
}
_s(PhoneWindow, "VZfeiXDJZyRoSk9YWC+K0btkicE=", false, function() {
    return [
        __TURBOPACK__imported__module__$5b$project$5d2f$apps$2f$web$2f$components$2f$whatsapp$2f$whatsapp$2d$provider$2e$tsx__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useWhatsAppContext"]
    ];
});
_c = PhoneWindow;
var _c;
__turbopack_context__.k.register(_c, "PhoneWindow");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),
"[project]/apps/web/lib/whatsapp/media-cache.ts [app-client] (ecmascript)", ((__turbopack_context__) => {
"use strict";

/**
 * Browser-side media caching using IndexedDB with LRU eviction.
 * Stores downloaded Blobs keyed by accountId + messageId.
 */ // Easy to change configurable cache limit (Requirement 6: 500 MB)
__turbopack_context__.s([
    "MAX_MEDIA_CACHE_BYTES",
    ()=>MAX_MEDIA_CACHE_BYTES,
    "clearMediaCache",
    ()=>clearMediaCache,
    "getCachedMediaBlob",
    ()=>getCachedMediaBlob,
    "getMediaCacheUsage",
    ()=>getMediaCacheUsage,
    "initStoragePersistence",
    ()=>initStoragePersistence,
    "saveMediaToCache",
    ()=>saveMediaToCache
]);
const MAX_MEDIA_CACHE_BYTES = 500 * 1024 * 1024; // 500 MB
const DB_NAME = "whatsapp_media_cache_v1";
const STORE_NAME = "media";
let persistenceRequested = false;
function initStoragePersistence() {
    if (persistenceRequested) return;
    if (("TURBOPACK compile-time value", "object") === "undefined" || typeof navigator === "undefined") return;
    persistenceRequested = true;
    if (navigator.storage && typeof navigator.storage.persist === "function") {
        navigator.storage.persist().catch(()=>{});
    }
}
function openDb() {
    return new Promise((resolve, reject)=>{
        if (("TURBOPACK compile-time value", "object") === "undefined" || !window.indexedDB) {
            reject(new Error("IndexedDB not available"));
            return;
        }
        const request = window.indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = ()=>{
            const db = request.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                const store = db.createObjectStore(STORE_NAME, {
                    keyPath: "key"
                });
                store.createIndex("by_accessed", "accessedAt", {
                    unique: false
                });
                store.createIndex("by_account", "accountId", {
                    unique: false
                });
            }
        };
        request.onsuccess = ()=>resolve(request.result);
        request.onerror = ()=>reject(request.error);
    });
}
async function getCachedMediaBlob(accountId, messageId) {
    try {
        initStoragePersistence();
        const db = await openDb();
        const key = `${accountId}:${messageId}`;
        return await new Promise((resolve)=>{
            const tx = db.transaction(STORE_NAME, "readwrite");
            const store = tx.objectStore(STORE_NAME);
            const getReq = store.get(key);
            getReq.onsuccess = ()=>{
                const record = getReq.result;
                if (!record || !record.blob) {
                    resolve(null);
                    return;
                }
                // Update accessedAt for LRU
                record.accessedAt = Date.now();
                store.put(record);
                resolve(record.blob);
            };
            getReq.onerror = ()=>resolve(null);
            tx.onabort = ()=>resolve(null);
        });
    } catch  {
        return null;
    }
}
async function saveMediaToCache(accountId, messageId, blob, mimeType) {
    try {
        initStoragePersistence();
        const db = await openDb();
        const key = `${accountId}:${messageId}`;
        const newSize = blob.size;
        // 1. Check total size and evict least recently used items if necessary
        await new Promise((resolve, reject)=>{
            const tx = db.transaction(STORE_NAME, "readwrite");
            const store = tx.objectStore(STORE_NAME);
            const index = store.index("by_accessed");
            const getAllReq = store.getAll();
            getAllReq.onsuccess = ()=>{
                const items = getAllReq.result || [];
                let totalBytes = items.reduce((acc, it)=>acc + (it.size || 0), 0);
                if (totalBytes + newSize <= MAX_MEDIA_CACHE_BYTES) {
                    resolve();
                    return;
                }
                // Need eviction: open cursor ordered by accessedAt ascending (oldest first)
                const cursorReq = index.openCursor();
                cursorReq.onsuccess = ()=>{
                    const cursor = cursorReq.result;
                    if (cursor && totalBytes + newSize > MAX_MEDIA_CACHE_BYTES) {
                        const item = cursor.value;
                        // Don't evict the one we are about to update
                        if (item.key !== key) {
                            totalBytes -= item.size || 0;
                            cursor.delete();
                        }
                        cursor.continue();
                    } else {
                        resolve();
                    }
                };
                cursorReq.onerror = ()=>resolve();
            };
            getAllReq.onerror = ()=>resolve();
            tx.oncomplete = ()=>resolve();
            tx.onerror = ()=>reject(tx.error);
        });
        // 2. Put the new record
        await new Promise((resolve, reject)=>{
            const tx = db.transaction(STORE_NAME, "readwrite");
            const store = tx.objectStore(STORE_NAME);
            const record = {
                key,
                accountId,
                messageId,
                blob,
                mimeType,
                size: newSize,
                accessedAt: Date.now()
            };
            store.put(record);
            tx.oncomplete = ()=>{
                if ("TURBOPACK compile-time truthy", 1) {
                    window.dispatchEvent(new CustomEvent("wa:media-cache-updated"));
                }
                resolve();
            };
            tx.onerror = ()=>reject(tx.error);
        });
    } catch (err) {
        console.warn("Failed to save media to cache:", err);
    }
}
async function getMediaCacheUsage() {
    try {
        const db = await openDb();
        return await new Promise((resolve)=>{
            const tx = db.transaction(STORE_NAME, "readonly");
            const store = tx.objectStore(STORE_NAME);
            const req = store.getAll();
            req.onsuccess = ()=>{
                const items = req.result || [];
                const totalBytes = items.reduce((acc, it)=>acc + (it.size || 0), 0);
                const totalMB = (totalBytes / (1024 * 1024)).toFixed(1);
                resolve({
                    totalBytes,
                    totalMB,
                    count: items.length
                });
            };
            req.onerror = ()=>resolve({
                    totalBytes: 0,
                    totalMB: "0.0",
                    count: 0
                });
        });
    } catch  {
        return {
            totalBytes: 0,
            totalMB: "0.0",
            count: 0
        };
    }
}
async function clearMediaCache() {
    try {
        const db = await openDb();
        await new Promise((resolve, reject)=>{
            const tx = db.transaction(STORE_NAME, "readwrite");
            const store = tx.objectStore(STORE_NAME);
            store.clear();
            tx.oncomplete = ()=>{
                if ("TURBOPACK compile-time truthy", 1) {
                    window.dispatchEvent(new CustomEvent("wa:media-cache-cleared"));
                    window.dispatchEvent(new CustomEvent("wa:media-cache-updated"));
                }
                resolve();
            };
            tx.onerror = ()=>reject(tx.error);
        });
    } catch (err) {
        console.warn("Failed to clear media cache:", err);
    }
}
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),
]);

//# sourceMappingURL=apps_web_1c6xjasp6ikee._.js.map