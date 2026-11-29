"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  fetchAvatarWithQueue,
  getCachedAvatarUrl,
  subscribeAvatarInvalidation,
} from "@/lib/whatsapp/avatar-cache";

function getInitials(name: string): string {
  const parts = (name || "?").trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (name || "?").slice(0, 2).toUpperCase();
}

interface WhatsAppAvatarProps {
  accountId: string;
  jid: string;
  name: string;
  size?: "preview" | "image";
  className?: string;
}

export default function WhatsAppAvatar({
  accountId,
  jid,
  name,
  size = "preview",
  className = "w-10 h-10 text-xs",
}: WhatsAppAvatarProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [isVisible, setIsVisible] = useState<boolean>(size === "image");
  const [refreshTick, setRefreshTick] = useState(0);

  // Observe visibility so we only load avatars for items currently in view
  useEffect(() => {
    if (size === "image") {
      return;
    }
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      const t = setTimeout(() => setIsVisible(true), 0);
      return () => clearTimeout(t);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "100px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [size, accountId, jid]);

  // Listen for avatar invalidation events (contacts.update / picture change)
  useEffect(() => {
    return subscribeAvatarInvalidation((invAccId, invJid) => {
      if (invAccId === accountId && invJid === jid) {
        setRefreshTick((t) => t + 1);
      }
    });
  }, [accountId, jid]);

  useEffect(() => {
    if (!isVisible || !accountId || !jid) return;
    let active = true;

    (async () => {
      const cached = await getCachedAvatarUrl(accountId, jid, size);
      if (!active) return;

      let hasFallbackUrl = Boolean(cached.url);
      if (cached.url) {
        setAvatarUrl(cached.url);
      } else if (size === "image") {
        const previewCached = await getCachedAvatarUrl(accountId, jid, "preview");
        if (!active) return;
        if (previewCached.url) {
          setAvatarUrl(previewCached.url);
          hasFallbackUrl = true;
        }
      }

      if (cached.needsFetch) {
        const fetched = await fetchAvatarWithQueue(accountId, jid, size);
        if (active && fetched) {
          setAvatarUrl(fetched);
        } else if (active && !hasFallbackUrl) {
          setAvatarUrl(null);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [isVisible, accountId, jid, size, refreshTick]);

  return (
    <div
      ref={containerRef}
      className={`${className} rounded-[2px] bg-[#6B5B7B] text-white flex items-center justify-center font-bold shrink-0 shadow-xs ring-1 ring-black/10 overflow-hidden`}
    >
      {avatarUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={avatarUrl}
          alt={name || "Avatar"}
          className="w-full h-full object-cover"
          onError={() => setAvatarUrl(null)}
        />
      ) : (
        <span>{getInitials(name)}</span>
      )}
    </div>
  );
}
