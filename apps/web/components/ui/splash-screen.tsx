"use client";

import React, { useEffect, useState } from "react";

export function SplashScreen() {
  const [phase, setPhase] = useState<"visible" | "fading" | "hidden">("visible");

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => {
      setPhase("fading");
    }, 1000);

    const hideTimer = window.setTimeout(() => {
      setPhase("hidden");
    }, 1220);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  if (phase === "hidden") return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[var(--bg-page)] text-[var(--text-main)] transition-opacity duration-200 ease-out ${
        phase === "fading" ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div className="flex flex-col items-center gap-3 select-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo.png"
          alt="gluuu"
          className="w-24 h-24 sm:w-28 sm:h-28 object-contain"
        />
        <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--text-main)]">
          gluuu
        </span>
      </div>
    </div>
  );
}
