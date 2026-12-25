"use client";

import { useEffect, useState } from "react";
import type { UserRole } from "@/auth";
import type { StoreType } from "@/lib/accounting/store-types";

export interface ActiveBusinessSummary {
  id: string;
  ownerLabel: string | null;
  role: UserRole;
  isOwnBusiness: boolean;
}

export interface AccessibleBusinessOption {
  businessId: string;
  role: UserRole;
  ownerLabel: string;
  isOwnBusiness: boolean;
}

interface MePayload {
  activeBusiness?: ActiveBusinessSummary;
  businesses?: AccessibleBusinessOption[];
  storeType?: StoreType;
  fssaiNumber?: string | null;
}

let cachedMe: MePayload | null = null;
let inflightMe: Promise<MePayload | null> | null = null;

async function fetchMeOnce(): Promise<MePayload | null> {
  if (cachedMe) return cachedMe;
  if (!inflightMe) {
    inflightMe = fetch("/api/me", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<MePayload>) : null))
      .then((data) => {
        if (data) cachedMe = data;
        inflightMe = null;
        return data;
      })
      .catch(() => {
        inflightMe = null;
        return null;
      });
  }
  return inflightMe;
}

export function invalidateActiveBusinessCache() {
  cachedMe = null;
  inflightMe = null;
}

export function useActiveBusinessRole(): {
  role: UserRole;
  activeBusiness: ActiveBusinessSummary | null;
  businesses: AccessibleBusinessOption[];
  storeType: StoreType;
  fssaiNumber: string | null;
  loaded: boolean;
} {
  const [me, setMe] = useState<MePayload | null>(cachedMe);
  const [loaded, setLoaded] = useState<boolean>(Boolean(cachedMe));

  useEffect(() => {
    let active = true;
    fetchMeOnce().then((data) => {
      if (!active) return;
      setMe(data);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  return {
    role: me?.activeBusiness?.role ?? "staff",
    activeBusiness: me?.activeBusiness ?? null,
    businesses: me?.businesses ?? [],
    storeType: me?.storeType ?? "general",
    fssaiNumber: me?.fssaiNumber ?? null,
    loaded,
  };
}
