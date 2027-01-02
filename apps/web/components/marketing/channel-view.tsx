"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Camera,
  Copy,
  ExternalLink,
  Globe,
  Mail,
  MessageSquare,
  Share2,
  Sparkles,
} from "lucide-react";
import { stageToMediator } from "@/lib/outbox/client";

type ChannelKind = "website" | "whatsapp" | "instagram" | "facebook" | "gmail";

interface StoreInfo {
  slug: string;
  store_name: string;
  is_published: boolean;
  meta_pixel_id: string | null;
  ga_measurement_id: string | null;
  announcement_enabled: boolean;
  lead_capture_enabled: boolean;
}

interface Lead {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  message: string | null;
  utm_source: string | null;
  utm_campaign: string | null;
  status: string;
  created_at: string;
}

const META: Record<
  ChannelKind,
  {
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    utmSource: string;
  }
> = {
  website: {
    title: "Website & Storefront",
    subtitle: "Launch a Gluuu storefront or connect your own website and domain",
    icon: Globe,
    utmSource: "website",
  },
  whatsapp: {
    title: "WhatsApp Marketing",
    subtitle: "Connected WhatsApp accounts, tracked catalog sharing & Mediator dispatch",
    icon: MessageSquare,
    utmSource: "whatsapp",
  },
  instagram: {
    title: "Instagram Marketing",
    subtitle: "Bio & Reel UTM link builder, Meta Pixel status & Instagram DM/Ad leads",
    icon: Camera,
    utmSource: "instagram",
  },
  facebook: {
    title: "Facebook Marketing",
    subtitle: "Facebook Page & Ad UTM link builder, Meta Pixel & Facebook leads",
    icon: Share2,
    utmSource: "facebook",
  },
  gmail: {
    title: "Gmail & Email Campaigns",
    subtitle: "Compose promotional emails with tracked store links & email leads",
    icon: Mail,
    utmSource: "email",
  },
};

export function MarketingChannelView({ channel }: { channel: ChannelKind }) {
  const meta = META[channel];
  const Icon = meta.icon;

  const [store, setStore] = useState<StoreInfo | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [campaignTag, setCampaignTag] = useState("festive-offer");
  const [copied, setCopied] = useState(false);
  const [waInstances, setWaInstances] = useState<
    Array<{ id: string; name?: string; phone?: string | null; uiStatus?: string }>
  >([]);

  // Gmail compose state
  const [emailSubject, setEmailSubject] = useState("Special Offer from our store!");
  const [emailBody, setEmailBody] = useState("Hi! Check out our latest collection and exclusive deals:");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [leadsRes, waRes] = await Promise.all([
          fetch("/api/marketing/leads"),
          channel === "whatsapp" ? fetch("/api/whatsapp/instances", { cache: "no-store" }) : Promise.resolve(null),
        ]);
        const json = await leadsRes.json();
        if (active && json.success) {
          setStore(json.store || null);
          setLeads(json.leads || []);
        }
        if (waRes && waRes.ok) {
          const w = (await waRes.json()) as {
            instances?: Array<{ id: string; name?: string; phone?: string | null; uiStatus?: string }>;
          };
          if (active) setWaInstances(w.instances ?? []);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [channel]);

  const channelLeads = useMemo(
    () =>
      leads.filter((l) => {
        const src = (l.utm_source || "website").toLowerCase();
        if (channel === "gmail") return src === "email" || src === "gmail";
        return src === channel;
      }),
    [leads, channel]
  );

  const hasLiveWebsite = Boolean(store?.slug && store.is_published);

  const trackedUrl = store?.slug
    ? `https://${store.slug}.gluuu.com?utm_source=${meta.utmSource}&utm_campaign=${encodeURIComponent(
        campaignTag.trim() || "promo"
      )}`
    : "";

  return (
    <div className="w-full p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center">
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-main)]">{meta.title}</h1>
            <p className="text-xs text-[var(--text-muted)]">{meta.subtitle}</p>
          </div>
        </div>
        {channel === "website" && (
          <Link
            href="/store/design"
            className="px-3 py-1.5 text-xs rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Edit Storefront &amp; SEO
          </Link>
        )}
      </div>

      {channel === "whatsapp" && (() => {
        const connected = waInstances.filter((w) => w.uiStatus === "connected");
        return (
          <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-semibold text-sm text-[var(--text-main)]">
                {connected.length > 0
                  ? `${connected.length} Connected WhatsApp Account${connected.length > 1 ? "s" : ""} Ready`
                  : "Connect Your WhatsApp Account"}
              </div>
              <p className="text-[var(--text-muted)] mt-0.5">
                {connected.length > 0
                  ? `Active: ${connected.map((c) => c.name || c.phone || c.id).join(", ")} — stage links or promos to the Header Mediator to send directly.`
                  : "Scan a QR code in WhatsApp Manager to send campaigns & PDFs directly through the Mediator."}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/whatsapp"
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] font-medium"
              >
                Open WhatsApp Manager
              </Link>
              <Link
                href="/marketing/outbox"
                className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-semibold"
              >
                Open Mediator Outbox
              </Link>
            </div>
          </div>
        );
      })()}

      {channel === "website" && !hasLiveWebsite ? (
        <div className="space-y-4">
          <div className="border border-[#F2C14E]/60 bg-[#FEF9EC] dark:bg-[#F2C14E]/10 rounded-[2px] p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-[#28282E] dark:text-[#F2C14E]">
                {!store?.slug
                  ? "You don’t have a website connected yet"
                  : "Your website is saved as a draft (not published yet)"}
              </div>
              <p className="text-xs text-[#28282E]/80 dark:text-[var(--text-muted)] mt-0.5">
                Choose how you want to launch or connect your online store below.
              </p>
            </div>
            <Link
              href="/store/design?wizard=1"
              className="px-4 py-2 text-xs rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-semibold"
            >
              {!store?.slug ? "Create One Now" : "Publish Website"}
            </Link>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-[var(--text-main)]">Create a Website</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="border border-[#6B5B7B]/50 bg-[var(--surface-card)] rounded-[2px] p-4 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="text-sm font-semibold text-[var(--text-main)]">
                    1. Create One Now (Free)
                  </div>
                  <p className="text-[var(--text-muted)] leading-relaxed">
                    Launch an instant online store at{" "}
                    <span className="font-mono text-[var(--text-main)]">yourshop.gluuu.com</span>{" "}
                    with products, cart, and order tracking — no coding needed.
                  </p>
                </div>
                <Link
                  href="/store/design?wizard=1"
                  className="w-full py-2 px-3 text-center rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium"
                >
                  Create My Storefront
                </Link>
              </div>

              <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="text-sm font-semibold text-[var(--text-main)]">
                    2. Connect Your Own Domain
                  </div>
                  <p className="text-[var(--text-muted)] leading-relaxed">
                    Already bought a domain like{" "}
                    <span className="font-mono text-[var(--text-main)]">www.yourshop.com</span>?
                    Point it to your Gluuu storefront.
                  </p>
                </div>
                <span className="w-full py-2 px-3 text-center rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                  Custom Domain Connect (Coming Next)
                </span>
              </div>

              <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="text-sm font-semibold text-[var(--text-main)]">
                    3. Connect Existing Site (API / Embed)
                  </div>
                  <p className="text-[var(--text-muted)] leading-relaxed">
                    Already have a WordPress, Shopify, or custom website? Sync orders and leads into
                    Gluuu via embed widgets or webhooks.
                  </p>
                </div>
                <span className="w-full py-2 px-3 text-center rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                  API &amp; Webhooks (Coming Next)
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Tracked Link / Channel Config */}
      {(channel !== "website" || hasLiveWebsite) && (
      <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 text-xs">
        <div className="font-semibold text-sm">
          {channel === "website" ? "Live Storefront & Subdomain" : "Campaign Tracking Link Builder"}
        </div>
        {!store?.slug ? (
          <p className="text-[var(--text-muted)]">
            Publish your store in{" "}
            <Link href="/store/design" className="text-[#6B5B7B] underline font-medium">
              Storefront &amp; SEO Settings
            </Link>{" "}
            to generate your live link.
          </p>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={campaignTag}
                onChange={(e) => setCampaignTag(e.target.value)}
                placeholder="Campaign name (e.g. diwali-sale)"
                className="px-2.5 py-1.5 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] w-48"
              />
              <code className="flex-1 px-2.5 py-1.5 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px] font-mono text-[11px] truncate">
                {trackedUrl}
              </code>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(trackedUrl);
                  void stageToMediator({
                    source_module: "marketing",
                    title: `${meta.title} Link (${campaignTag || "promo"})`,
                    payload_type: "link",
                    message_text: `Check out ${store.store_name || "our store"}!`,
                    link_url: trackedUrl,
                  });
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="px-3 py-1.5 rounded-[2px] bg-[#6B5B7B] text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copied ? "Copied!" : "Copy Link"}
              </button>
              <Link
                href={`/${store.slug}`}
                target="_blank"
                className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open
              </Link>
            </div>
            {(channel === "instagram" || channel === "facebook") && (
              <div className="text-[var(--text-muted)]">
                Meta Pixel ID:{" "}
                <strong className="font-mono text-[var(--text-main)]">
                  {store.meta_pixel_id || "Not configured"}
                </strong>{" "}
                •{" "}
                <Link href="/store/design" className="text-[#6B5B7B] underline">
                  Configure Pixel
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* Gmail Quick Compose */}
      {channel === "gmail" && (
        <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3 text-xs">
          <div className="font-semibold text-sm">Launch Gmail Promo Draft</div>
          <input
            value={emailSubject}
            onChange={(e) => setEmailSubject(e.target.value)}
            placeholder="Email subject"
            className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
          />
          <textarea
            rows={3}
            value={emailBody}
            onChange={(e) => setEmailBody(e.target.value)}
            className="w-full px-2.5 py-2 border border-[var(--border-subtle)] bg-[var(--surface-main)] rounded-[2px]"
          />
          <a
            href={`https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(
              emailSubject
            )}&body=${encodeURIComponent(`${emailBody}\n\n${trackedUrl}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-medium"
          >
            <Mail className="w-3.5 h-3.5" />
            Open in Gmail Compose
          </a>
        </div>
      )}

      {/* Channel Leads */}
      {(channel !== "website" || hasLiveWebsite || channelLeads.length > 0) && (
      <div className="border border-[var(--border-subtle)] bg-[var(--surface-card)] rounded-[2px] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">
            {meta.title} Leads ({channelLeads.length})
          </h2>
          <Link href="/marketing" className="text-xs text-[#6B5B7B] hover:underline">
            View All Leads →
          </Link>
        </div>
        {loading ? (
          <p className="text-xs text-[var(--text-muted)] py-4 text-center">Loading...</p>
        ) : channelLeads.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-4 text-center">
            No leads from {meta.title} yet. Share your tracked link above to capture inquiries.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] text-xs">
            {channelLeads.map((l) => (
              <div key={l.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <strong>{l.name}</strong>
                  {l.utm_campaign && (
                    <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B]">
                      {l.utm_campaign}
                    </span>
                  )}
                  <div className="text-[var(--text-muted)]">
                    {l.phone || "—"} {l.email ? `• ${l.email}` : ""}{" "}
                    {l.message ? `• "${l.message}"` : ""}
                  </div>
                </div>
                <span className="uppercase text-[10px] px-2 py-0.5 rounded-[2px] border border-[var(--border-subtle)]">
                  {l.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      )}
    </div>
  );
}
