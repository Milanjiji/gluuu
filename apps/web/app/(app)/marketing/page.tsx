"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Circle,
  Megaphone,
  Plus,
  Sparkles,
} from "lucide-react";

interface StoreSummary {
  slug: string;
  store_name: string;
  is_published: boolean;
  meta_pixel_id: string | null;
  ga_measurement_id: string | null;
  instagram_url: string | null;
  facebook_url: string | null;
  announcement_enabled: boolean;
  lead_capture_enabled: boolean;
}

interface Lead {
  id: string;
  store_slug: string;
  name: string;
  phone: string | null;
  email: string | null;
  message: string | null;
  utm_source: string | null;
  utm_campaign: string | null;
  status: "new" | "contacted" | "quoted" | "won" | "lost";
  created_at: string;
}

export default function MarketingHubPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [store, setStore] = useState<StoreSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Manual lead form
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [source, setSource] = useState("instagram");
  const [campaign, setCampaign] = useState("");
  const [message, setMessage] = useState("");

  async function refreshAll() {
    setError(null);
    const res = await fetch("/api/marketing/leads");
    const json = await res.json();
    if (json.success) {
      setLeads(json.leads || []);
      setStore(json.store || null);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/marketing/leads");
        const json = await res.json();
        if (active && json.success) {
          setLeads(json.leads || []);
          setStore(json.store || null);
        }
      } catch {
        if (active) setError("Failed to load marketing hub");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const kpis = useMemo(() => {
    const newLeads = leads.filter((l) => l.status === "new").length;
    const wonLeads = leads.filter((l) => l.status === "won").length;
    return { total: leads.length, newLeads, wonLeads };
  }, [leads]);

  async function handleAddLead(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/marketing/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        phone: phone.trim() || null,
        utm_source: source,
        utm_campaign: campaign.trim() || null,
        message: message.trim() || null,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.error || "Could not add lead");
      return;
    }
    setName("");
    setPhone("");
    setCampaign("");
    setMessage("");
    await refreshAll();
  }

  async function handleStatus(id: string, status: Lead["status"]) {
    const res = await fetch("/api/marketing/leads", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) await refreshAll();
  }

  const checklist = useMemo(() => {
    const hasWebsite = Boolean(store?.slug && store.is_published);
    const hasInstagram = Boolean(store?.instagram_url || store?.meta_pixel_id);
    const hasFacebook = Boolean(store?.facebook_url || store?.meta_pixel_id);
    const hasAnalytics = Boolean(store?.ga_measurement_id);
    const hasLeadForm = Boolean(store?.lead_capture_enabled);
    const items = [
      {
        label: "Website & Storefront Published",
        done: hasWebsite,
        href: "/marketing/website",
        hint: hasWebsite ? `${store?.slug}.gluuu.com` : "Publish store",
      },
      {
        label: "Website Lead Capture Form",
        done: hasLeadForm,
        href: "/store/design",
        hint: hasLeadForm ? "Active" : "Enable form",
      },
      {
        label: "Instagram Connected / Pixel",
        done: hasInstagram,
        href: "/marketing/instagram",
        hint: hasInstagram ? "Connected" : "Add IG / Pixel",
      },
      {
        label: "Facebook Connected / Pixel",
        done: hasFacebook,
        href: "/marketing/facebook",
        hint: hasFacebook ? "Connected" : "Add FB / Pixel",
      },
      {
        label: "Google Analytics (GA4)",
        done: hasAnalytics,
        href: "/store/design",
        hint: hasAnalytics ? store?.ga_measurement_id || "Set" : "Add GA4 ID",
      },
      {
        label: "WhatsApp Channel",
        done: false,
        href: "/marketing/whatsapp",
        hint: "Under maintenance",
      },
      {
        label: "Gmail Promo Launcher",
        done: true,
        href: "/marketing/gmail",
        hint: "Ready",
      },
    ];
    const doneCount = items.filter((i) => i.done).length;
    return { items, doneCount, total: items.length };
  }, [store]);

  return (
    <div className="w-full p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[2px] bg-[#F2C14E] text-[#28282E] flex items-center justify-center">
            <Megaphone className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-main)]">
              Marketing Overview
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Channel connection checklist &amp; CRM lead pipeline
            </p>
          </div>
        </div>

        <Link
          href="/store/design"
          className="px-3 py-1.5 text-xs rounded-[2px] bg-[#6B5B7B] text-white font-medium inline-flex items-center gap-1.5"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Storefront &amp; SEO Settings
        </Link>
      </div>

      {/* Marketing Setup Checklist */}
      <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-main)]">
              Channel Connection Checklist
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {checklist.doneCount} of {checklist.total} channels ready
            </p>
          </div>
          <div className="w-40 h-2 bg-[var(--surface-main)] border border-[var(--border-subtle)] rounded-[2px] overflow-hidden">
            <div
              className="h-full bg-[#F2C14E] transition-all duration-300"
              style={{ width: `${Math.round((checklist.doneCount / checklist.total) * 100)}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          {checklist.items.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="border border-[var(--border-subtle)] bg-[var(--surface-main)] hover:border-[#6B5B7B] rounded-[2px] p-2.5 flex items-center justify-between gap-2 transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                {item.done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                )}
                <span className="truncate font-medium text-[var(--text-main)]">{item.label}</span>
              </span>
              <span className="text-[10px] text-[var(--text-muted)] shrink-0">{item.hint}</span>
            </Link>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Total Leads", val: String(kpis.total) },
          { label: "New / Uncontacted", val: String(kpis.newLeads), tone: "text-[#DFAC37]" },
          { label: "Won / Converted", val: String(kpis.wonLeads), tone: "text-emerald-600 dark:text-emerald-400" },
        ].map((k) => (
          <div
            key={k.label}
            className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-3"
          >
            <div className="text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
              {k.label}
            </div>
            <div className={`text-lg font-semibold mt-0.5 ${k.tone || "text-[var(--text-main)]"}`}>
              {k.val}
            </div>
          </div>
        ))}
      </div>

      {error && (
        <div className="border border-rose-500/40 bg-rose-500/10 text-rose-600 text-xs px-3 py-2 rounded-[2px]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleAddLead}
          className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 h-fit text-xs"
        >
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#F2C14E]" />
            Log Walk-in / Social Lead
          </h2>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Lead Name *"
            className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone / WhatsApp"
            className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            >
              <option value="instagram">Instagram</option>
              <option value="facebook">Facebook</option>
              <option value="google_ads">Google Ads</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="walk_in">Walk-In</option>
            </select>
            <input
              value={campaign}
              onChange={(e) => setCampaign(e.target.value)}
              placeholder="Campaign (e.g. Diwali)"
              className="px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
            />
          </div>
          <input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Inquiry notes..."
            className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
          />
          <button
            type="submit"
            className="w-full py-2 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium cursor-pointer"
          >
            Add Lead
          </button>
        </form>

        <div className="lg:col-span-2 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
          <h2 className="text-sm font-semibold">Website &amp; Social Leads ({leads.length})</h2>
          {loading ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">Loading leads...</p>
          ) : leads.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">
              No leads yet. Share your store link or log inquiries on the left.
            </p>
          ) : (
            <div className="space-y-2">
              {leads.map((l) => (
                <div
                  key={l.id}
                  className="border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <strong className="text-sm">{l.name}</strong>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-[2px] border border-[var(--border-subtle)] uppercase">
                        {l.utm_source || "website"}
                      </span>
                      {l.utm_campaign && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B]">
                          {l.utm_campaign}
                        </span>
                      )}
                    </div>
                    <div className="text-[var(--text-muted)] mt-0.5">
                      {l.phone || "—"} {l.email ? `• ${l.email}` : ""}{" "}
                      {l.message ? `• "${l.message}"` : ""}
                    </div>
                  </div>
                  <select
                    value={l.status}
                    onChange={(e) => void handleStatus(l.id, e.target.value as Lead["status"])}
                    className="px-2 py-1 border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] text-xs capitalize"
                  >
                    <option value="new">New</option>
                    <option value="contacted">Contacted</option>
                    <option value="quoted">Quoted</option>
                    <option value="won">Won</option>
                    <option value="lost">Lost</option>
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
