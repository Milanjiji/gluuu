"use client";

import React, { useState } from "react";
import { CheckCircle2, Send } from "lucide-react";

interface StoreLeadFooterProps {
  slug: string;
  storeName: string;
  leadCaptureEnabled: boolean;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
}

export function StoreLeadFooter({
  slug,
  storeName,
  leadCaptureEnabled,
  instagramUrl,
  facebookUrl,
}: StoreLeadFooterProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!leadCaptureEnabled && !instagramUrl && !facebookUrl) {
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const sp =
        typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
      const res = await fetch(`/api/public/store/${encodeURIComponent(slug)}/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim() || null,
          email: email.trim() || null,
          message: message.trim() || null,
          utm_source: sp?.get("utm_source") || "website",
          utm_campaign: sp?.get("utm_campaign") || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.error || "Could not submit inquiry");
        return;
      }
      setSubmitted(true);
      setName("");
      setPhone("");
      setEmail("");
      setMessage("");
    } catch {
      setError("Network error while sending inquiry");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="border-t border-[#E3E0E8] bg-[#F8F7F9] text-[#28282E] py-10 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {leadCaptureEnabled && (
          <div className="border border-[#E3E0E8] bg-white rounded-[2px] p-5 space-y-4">
            <div>
              <h3 className="text-base font-semibold">Request a Callback / Get Exclusive Offers</h3>
              <p className="text-xs text-[#6B5B7B]">
                Leave your details and {storeName} will get back to you shortly.
              </p>
            </div>

            {submitted ? (
              <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-[2px] p-3">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Thank you! Your inquiry has been received.</span>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                {error && (
                  <div className="text-rose-600 bg-rose-50 border border-rose-200 rounded-[2px] px-3 py-2">
                    {error}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your Name *"
                    className="px-3 py-2 border border-[#E3E0E8] rounded-[2px] outline-none focus:border-[#6B5B7B]"
                  />
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Phone / WhatsApp"
                    className="px-3 py-2 border border-[#E3E0E8] rounded-[2px] outline-none focus:border-[#6B5B7B]"
                  />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email (optional)"
                    className="px-3 py-2 border border-[#E3E0E8] rounded-[2px] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="What are you looking for? (optional)"
                    className="flex-1 px-3 py-2 border border-[#E3E0E8] rounded-[2px] outline-none focus:border-[#6B5B7B]"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submitting ? "Sending..." : "Send Inquiry"}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {(instagramUrl || facebookUrl) && (
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#6B5B7B]">
            <span>Follow {storeName}:</span>
            <div className="flex items-center gap-4">
              {instagramUrl && (
                <a
                  href={instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline font-medium"
                >
                  Instagram
                </a>
              )}
              {facebookUrl && (
                <a
                  href={facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline font-medium"
                >
                  Facebook
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
