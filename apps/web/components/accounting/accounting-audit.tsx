"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Download, Loader2, RefreshCw, X } from "lucide-react";
import { AccountingSelect } from "@/components/accounting/accounting-ui";

export interface AuditRow {
  id: string;
  seq: string | number;
  actor_label: string | null;
  actor_role: string | null;
  source: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  entity_label: string | null;
  summary: string;
  changes: unknown;
  snapshot: unknown;
  related: unknown;
  ip: string | null;
  user_agent: string | null;
  created_at: string;
}

const PRESETS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "all", label: "All time" },
] as const;
type Preset = (typeof PRESETS)[number]["value"];

function presetRange(preset: Preset): { from: string | null; to: string | null } {
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const now = new Date();
  const to = fmt(now);
  if (preset === "today") return { from: to, to };
  if (preset === "all") return { from: null, to: null };
  const days = preset === "7d" ? 6 : 29;
  return { from: fmt(new Date(now.getTime() - days * 86400000)), to };
}

export function fmtAuditDateTime(v: string): string {
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: true,
  });
}

export function sourceBadge(source: string): string {
  switch (source) {
    case "recurring": return "bg-[#6B5B7B]/10 text-[#6B5B7B]";
    case "bank": return "bg-emerald-500/10 text-emerald-700";
    case "auth": return "bg-[#F2C14E]/20 text-[#B8891B]";
    default: return "bg-[var(--bg-elevated)] text-[var(--text-muted)]";
  }
}

/** Audit text renders as React text nodes only (auto-escaped, never HTML). */
export function PrettyJson({ value }: { value: unknown }) {
  if (value === null || value === undefined) {
    return <span className="text-[var(--text-faint)]">—</span>;
  }
  return (
    <pre className="whitespace-pre-wrap break-words text-[11px] leading-relaxed text-[var(--text-main)]">
      {typeof value === "string" ? value : JSON.stringify(value, null, 2)}
    </pre>
  );
}

export interface AuditFiltersData {
  actors: Array<{ actor_user_id: string; actor_label: string | null; actor_role: string | null }>;
  entityTypes: string[];
  actions: string[];
}


export function AuditDetailPanel({ row, onClose }: { row: AuditRow; onClose: () => void }) {
  const labelCls = "text-[var(--text-faint)]";
  const sectionCls = "rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-2";
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-[var(--text-main)]">{row.action}</h3>
          <p className="text-[11px] text-[var(--text-muted)]">
            {fmtAuditDateTime(row.created_at)} · {row.actor_label || "System"} ({row.source})
          </p>
        </div>
        <button
          type="button" onClick={onClose} aria-label="Close details"
          className="rounded-[2px] p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--border-subtle)]/40 hover:text-[var(--text-main)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3 text-xs">
        <p className="text-[var(--text-main)]">{row.summary}</p>
        <div className="grid grid-cols-2 gap-2 text-[var(--text-muted)]">
          <div><span className={labelCls}>Entity</span><br />{row.entity_type}{row.entity_id ? ` · ${row.entity_id}` : ""}</div>
          <div><span className={labelCls}>IP (masked)</span><br />{row.ip || "—"}</div>
        </div>
        {row.user_agent && (
          <div className="text-[var(--text-muted)]"><span className={labelCls}>Device</span><br />{row.user_agent}</div>
        )}
        <section>
          <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Changes</h4>
          <div className={sectionCls}><PrettyJson value={row.changes} /></div>
        </section>
        <section>
          <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Snapshot</h4>
          <div className={sectionCls}><PrettyJson value={row.snapshot} /></div>
        </section>
        <section>
          <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Related</h4>
          <div className={sectionCls}><PrettyJson value={row.related} /></div>
        </section>
      </div>
    </div>
  );
}

/** Owner-only per-entity history section (invoice/bill/payment/expense/etc.). */
export function AuditEntityHistory({ entityType, entityId }: { entityType: string; entityId: string }) {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hidden, setHidden] = useState(false);

  const loadPage = useCallback(
    async (cur: string | null, append: boolean) => {
      const sp = new URLSearchParams({ limit: "20" });
      if (cur) sp.set("cursor", cur);
      const res = await fetch(`/api/accounting/audit/entity/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}?${sp.toString()}`);
      if (res.status === 403) { setHidden(true); return; }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) return;
      setRows((prev) => (append ? [...prev, ...(data.rows ?? [])] : (data.rows ?? [])));
      setCursor(data.nextCursor ?? null);
    },
    [entityType, entityId]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await loadPage(null, false);
      } catch { /* history is additive chrome */ }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [loadPage]);
  if (hidden || rows.length === 0) return null;

  return (
    <section className="space-y-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
      <h4 className="text-xs font-semibold text-[var(--text-main)]">History</h4>
      <ul className="space-y-1.5">
        {rows.map((r) => (
          <li key={String(r.id)} className="flex flex-wrap items-baseline gap-x-2 text-xs">
            <span className="text-[var(--text-faint)]">{fmtAuditDateTime(r.created_at)}</span>
            <span className={`inline-flex rounded-[2px] px-1.5 py-0.5 text-[10px] font-medium ${sourceBadge(r.source)}`}>{r.source}</span>
            <span className="font-mono text-[11px] text-[var(--text-main)]">{r.action}</span>
            <span className="text-[var(--text-muted)]">{r.summary}</span>
            <span className="text-[var(--text-faint)]">· {r.actor_label || "System"}</span>
          </li>
        ))}
      </ul>
      {cursor && (
        <button
          type="button" onClick={() => { setLoading(true); void loadPage(cursor, true).finally(() => setLoading(false)); }} disabled={loading}
          className="rounded-[2px] border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-main)] transition-colors hover:border-[#6B5B7B] hover:text-[#6B5B7B] disabled:opacity-60"
        >
          {loading ? "Loading…" : "Load more history"}
        </button>
      )}
    </section>
  );
}


export function AccountingAuditManager() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [preset, setPreset] = useState<Preset>("30d");
  const [actor, setActor] = useState("all");
  const [entityType, setEntityType] = useState("all");
  const [action, setAction] = useState("all");
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<AuditFiltersData>({ actors: [], entityTypes: [], actions: [] });
  const [selected, setSelected] = useState<AuditRow | null>(null);
  const [exporting, setExporting] = useState(false);
  const requestIdRef = useRef(0);

  const buildQuery = useCallback((cursor: string | null) => {
    const { from, to } = presetRange(preset);
    const sp = new URLSearchParams();
    if (from) sp.set("from", from);
    if (to) sp.set("to", to);
    if (actor !== "all") sp.set("actor", actor);
    if (entityType !== "all") sp.set("entityType", entityType);
    if (action !== "all") sp.set("action", action);
    if (q.trim()) sp.set("q", q.trim());
    sp.set("limit", "50");
    if (cursor) sp.set("cursor", cursor);
    return sp;
  }, [preset, actor, entityType, action, q]);

  const fetchPage = useCallback(async (cursor: string | null, append: boolean) => {
    const reqId = ++requestIdRef.current;
    try {
      const res = await fetch(`/api/accounting/audit?${buildQuery(cursor).toString()}`);
      const data = await res.json().catch(() => null);
      if (requestIdRef.current !== reqId) return;
      if (res.status === 403) { setForbidden(true); return; }
      if (!res.ok || !data?.success) throw new Error(data?.error || "Failed to load audit trail");
      const incoming: AuditRow[] = data.rows ?? [];
      setRows((prev) => (append ? [...prev, ...incoming] : incoming));
      setNextCursor(data.nextCursor ?? null);
    } catch (e) {
      if (requestIdRef.current === reqId) {
        setError(e instanceof Error ? e.message : "Failed to load audit trail");
      }
    } finally {
      if (requestIdRef.current === reqId) { setLoading(false); setLoadingMore(false); }
    }
  }, [buildQuery]);

  const load = useCallback((cursor: string | null, append: boolean) => {
    if (append) setLoadingMore(true); else setLoading(true);
    setError(null);
    return fetchPage(cursor, append);
  }, [fetchPage]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await fetchPage(null, false);
      if (cancelled) return;
    })();
    return () => { cancelled = true; };
  }, [fetchPage]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/accounting/audit/filters");
        if (res.status === 403) { if (!cancelled) setForbidden(true); return; }
        const data = await res.json().catch(() => null);
        if (!cancelled && res.ok && data?.success) setFilters(data);
      } catch { /* filters are optional chrome */ }
    })();
    return () => { cancelled = true; };
  }, []);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const sp = buildQuery(null);
      sp.delete("limit"); sp.delete("cursor");
      const res = await fetch(`/api/accounting/audit/export?${sp.toString()}`);
      if (res.status === 403) { setForbidden(true); return; }
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audit-export-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed");
    } finally {
      setExporting(false);
    }
  };


  if (forbidden) {
    return (
      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
        <h2 className="text-sm font-bold text-[var(--text-main)]">Audit trail is owner-only</h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">Only the account owner can view the audit trail.</p>
      </div>
    );
  }

  const labelCls = "mb-1 block text-[11px] font-medium text-[var(--text-muted)]";
  const inputCls = "w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-main)] outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[150px]">
          <label className={labelCls}>Period</label>
          <AccountingSelect value={preset} options={[...PRESETS]} onChange={(v) => setPreset(v as Preset)} ariaLabel="Period" />
        </div>
        <div className="min-w-[170px]">
          <label className={labelCls}>Actor</label>
          <AccountingSelect value={actor} options={[{ value: "all", label: "All actors" }, ...filters.actors.map((a) => ({ value: a.actor_user_id, label: `${a.actor_label || a.actor_user_id}${a.actor_role ? ` (${a.actor_role})` : ""}` }))]} onChange={setActor} ariaLabel="Actor" />
        </div>
        <div className="min-w-[160px]">
          <label className={labelCls}>Entity type</label>
          <AccountingSelect value={entityType} options={[{ value: "all", label: "All types" }, ...filters.entityTypes.map((t) => ({ value: t, label: t.replace(/_/g, " ") }))]} onChange={setEntityType} ariaLabel="Entity type" />
        </div>
        <div className="min-w-[190px]">
          <label className={labelCls}>Action</label>
          <AccountingSelect value={action} options={[{ value: "all", label: "All actions" }, ...filters.actions.map((a) => ({ value: a, label: a }))]} onChange={setAction} ariaLabel="Action" />
        </div>
        <div className="min-w-[180px] flex-1">
          <label className={labelCls}>Search</label>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search label, summary or action…" className={inputCls} />
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => void load(null, false)} disabled={loading} className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#28282E] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#3D3D47] disabled:opacity-60">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
          <button type="button" onClick={exportCsv} disabled={exporting} className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#F2C14E] px-3 py-2 text-xs font-medium text-[#28282E] transition-colors hover:bg-[#DFAC37] active:scale-[0.98] disabled:opacity-60">
            {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} Export CSV
          </button>
        </div>
      </div>

      {error && <div className="rounded-[2px] border border-rose-600/30 bg-rose-600/10 px-3 py-2 text-xs text-rose-700">{error}</div>}


      <div className="overflow-hidden rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <th className="px-3 py-2 font-medium">When</th>
                <th className="px-3 py-2 font-medium">Actor</th>
                <th className="px-3 py-2 font-medium">Source</th>
                <th className="px-3 py-2 font-medium">Action</th>
                <th className="px-3 py-2 font-medium">What changed</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 && (
                <tr><td colSpan={6} className="px-3 py-8 text-center text-[var(--text-muted)]"><Loader2 className="mx-auto h-4 w-4 animate-spin" /></td></tr>
              )}
              {!loading && rows.length === 0 && (
                <tr><td colSpan={6} className="px-3 py-8 text-center text-[var(--text-muted)]">No audit entries for this selection.</td></tr>
              )}
              {rows.map((r) => (
                <tr key={String(r.id)} className="border-b border-[var(--border-subtle)]/60 hover:bg-[var(--bg-elevated)]/50">
                  <td className="whitespace-nowrap px-3 py-2 text-[var(--text-muted)]">{fmtAuditDateTime(r.created_at)}</td>
                  <td className="px-3 py-2 text-[var(--text-main)]">
                    <span className="block">{r.actor_label || "System"}</span>
                    {r.actor_role && <span className="text-[10px] uppercase tracking-wide text-[var(--text-faint)]">{r.actor_role}</span>}
                  </td>
                  <td className="px-3 py-2"><span className={`inline-flex rounded-[2px] px-2 py-0.5 text-[10px] font-medium ${sourceBadge(r.source)}`}>{r.source}</span></td>
                  <td className="px-3 py-2 font-mono text-[11px] text-[var(--text-main)]">{r.action}</td>
                  <td className="max-w-[420px] px-3 py-2 text-[var(--text-main)]">
                    <span className="block truncate">{r.summary}</span>
                    {r.entity_label && <span className="block truncate text-[10px] text-[var(--text-faint)]">{r.entity_label} · {r.entity_type}</span>}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button type="button" onClick={() => setSelected(r)} className="rounded-[2px] border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--text-main)] transition-colors hover:border-[#6B5B7B] hover:text-[#6B5B7B]">Details</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {nextCursor && (
          <div className="border-t border-[var(--border-subtle)] px-3 py-2 text-center">
            <button type="button" onClick={() => void load(nextCursor, true)} disabled={loadingMore} className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-main)] transition-colors hover:border-[#6B5B7B] hover:text-[#6B5B7B] disabled:opacity-60">
              {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Load more
            </button>
          </div>
        )}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60" role="dialog" aria-modal="true" aria-label="Audit entry details">
          <div className="h-full w-full max-w-xl bg-[var(--bg-surface)] shadow-2xl">
            <AuditDetailPanel row={selected} onClose={() => setSelected(null)} />
          </div>
        </div>
      )}
    </div>
  );
}
