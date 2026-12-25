"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function OnboardingGate() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch("/api/me", { cache: "no-store" });
          if (!active || !res.ok) return;
          const data = await res.json();
          if (active && data?.needsSetup === true) {
            router.replace("/setup");
          }
        } catch {
          // Ignore network errors; layout will continue normally.
        }
      })();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [router]);

  return null;
}
