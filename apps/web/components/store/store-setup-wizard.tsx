"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Globe,
  Layers,
  LayoutTemplate,
  Loader2,
  Maximize2,
  Minimize2,
  MousePointer2,
  Sparkles,
} from "lucide-react";
import { ClassicStoreTemplate } from "@/components/store/classic-store-template";
import {
  STORE_TEMPLATES,
  type StoreTemplateId,
} from "@/lib/store/store-templates";

export type StoreBuilderMode = "prebuilt" | "custom";

interface StoreSetupWizardProps {
  initialStoreName?: string;
  initialSlug?: string;
  initialTemplate?: StoreTemplateId;
  canEdit: boolean;
  onComplete: (result: {
    store_name: string;
    slug: string;
    mode: StoreBuilderMode;
    templateId: StoreTemplateId;
  }) => Promise<void> | void;
  onSkipToAdvanced?: () => void;
}

function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/**
 * Beginner-friendly 2-stage storefront setup wizard:
 * Stage 1: Store name + website link (slug) + live URL preview.
 * Stage 2: Side-by-side animated sketch choice (Prebuilt Template vs Custom Components).
 */
export function StoreSetupWizard({
  initialStoreName = "",
  initialSlug = "",
  initialTemplate = "atelier",
  canEdit,
  onComplete,
  onSkipToAdvanced,
}: StoreSetupWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [storeName, setStoreName] = useState(initialStoreName);
  const [slug, setSlug] = useState(initialSlug);
  const [slugTouched, setSlugTouched] = useState(Boolean(initialSlug));
  const [selectedMode, setSelectedMode] = useState<StoreBuilderMode>("prebuilt");
  const [carouselIdx, setCarouselIdx] = useState(() => {
    const idx = STORE_TEMPLATES.findIndex((t) => t.id === initialTemplate);
    return idx >= 0 ? idx : 0;
  });
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isFullscreen]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slugStatus, setSlugStatus] = useState<{
    checking: boolean;
    valid: boolean;
    available: boolean;
    error?: string;
  } | null>(null);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://app.gluuu.com";

  useEffect(() => {
    const trimmed = slug.trim();
    if (!trimmed) {
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setSlugStatus({ checking: true, valid: true, available: true });
      try {
        const res = await fetch(
          `/api/store/slug-check?slug=${encodeURIComponent(trimmed)}`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as {
          valid?: boolean;
          available?: boolean;
          error?: string;
        };
        if (!active) return;
        setSlugStatus({
          checking: false,
          valid: Boolean(data.valid),
          available: Boolean(data.available),
          error: data.error,
        });
      } catch {
        if (active) setSlugStatus(null);
      }
    }, 280);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [slug]);

  const handleNameChange = (value: string) => {
    setStoreName(value);
    if (!slugTouched) {
      setSlug(slugifyName(value));
    }
    if (error) setError(null);
  };

  const handleSlugChange = (value: string) => {
    setSlugTouched(true);
    const cleaned = value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
    setSlug(cleaned);
    if (error) setError(null);
  };

  const handleNextStep = () => {
    const cleanName = storeName.trim();
    const cleanSlug = slug.trim();
    if (!cleanName) {
      setError("Please enter your store name.");
      return;
    }
    if (cleanSlug.length < 3) {
      setError("Your website link must be at least 3 characters.");
      return;
    }
    if (activeSlugStatus && (!activeSlugStatus.valid || !activeSlugStatus.available)) {
      setError(activeSlugStatus.error || "That website link is already taken.");
      return;
    }
    setError(null);
    setStep(2);
  };

  const handleLaunch = async (
    mode: StoreBuilderMode,
    templateId: StoreTemplateId = STORE_TEMPLATES[carouselIdx]?.id ?? "atelier"
  ) => {
    if (!canEdit || submitting) return;
    setSelectedMode(mode);
    setSubmitting(true);
    setError(null);
    try {
      await onComplete({
        store_name: storeName.trim(),
        slug: slug.trim(),
        mode,
        templateId,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create storefront.");
      setSubmitting(false);
    }
  };

  const activeSlugStatus = slug.trim() ? slugStatus : null;
  const previewSlug = slug.trim() || "your-store";

  return (
    <div
      className={`min-h-[calc(100vh-80px)] w-full flex ${
        step === 3 ? "items-start p-3 sm:p-5" : "items-center justify-center p-4 sm:p-8"
      }`}
    >
      <div
        className={`w-full mx-auto ${
          step === 3 ? "max-w-[1400px] space-y-3" : "max-w-4xl space-y-6"
        }`}
      >
        {/* Body */}
        <div>
          {step === 1 && (
            <div className="max-w-xl mx-auto space-y-6">
              <div>
                <p className="text-xs uppercase tracking-wider font-semibold text-[#6B5B7B] dark:text-[#B9ABC7] mb-1">
                  Your Online Store
                </p>
                <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-main)]">
                  Let&apos;s name your website
                </h1>
                <p className="text-sm text-[var(--text-muted)] mt-1">
                  Enter your shop name and pick a simple web link customers can remember.
                </p>
              </div>

              <div className="space-y-4">
                {/* Input 1: Store Name */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    1. Store Name <span className="text-[#6B5B7B]">*</span>
                  </label>
                  <input
                    type="text"
                    autoFocus
                    disabled={!canEdit}
                    value={storeName}
                    onChange={(e) => handleNameChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleNextStep();
                    }}
                    placeholder="e.g. Sunrise Fresh Mart"
                    className="w-full px-3.5 py-2.5 text-sm rounded-[2px] border border-[#E3E0E8] dark:border-[#373440] bg-[var(--bg-page)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>

                {/* Input 2: Website Link / Slug */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-[var(--text-main)]">
                      2. Website Link Name <span className="text-[#6B5B7B]">*</span>
                    </label>
                    {slug.trim().length > 0 && activeSlugStatus && (
                      <span
                        className={`text-[11px] font-medium ${
                          activeSlugStatus.checking
                            ? "text-[var(--text-muted)]"
                            : activeSlugStatus.valid && activeSlugStatus.available
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-red-500"
                        }`}
                      >
                        {activeSlugStatus.checking
                          ? "Checking availability..."
                          : activeSlugStatus.valid && activeSlugStatus.available
                            ? "✓ Link is available!"
                            : activeSlugStatus.error || "Link unavailable"}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center border border-[#E3E0E8] dark:border-[#373440] rounded-[2px] bg-[var(--bg-page)] focus-within:border-[#6B5B7B] focus-within:ring-1 focus-within:ring-[#6B5B7B] overflow-hidden">
                    <span className="px-3 py-2.5 text-xs text-[var(--text-muted)] bg-[var(--bg-elevated)] border-r border-[#E3E0E8] dark:border-[#373440] select-none">
                      https://
                    </span>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={slug}
                      onChange={(e) => handleSlugChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleNextStep();
                      }}
                      placeholder="sunrise-fresh"
                      className="flex-1 min-w-0 px-3 py-2.5 text-sm font-mono bg-transparent text-[var(--text-main)] outline-none"
                    />
                    <span className="px-3 py-2.5 text-xs text-[var(--text-muted)] bg-[var(--bg-elevated)] border-l border-[#E3E0E8] dark:border-[#373440] select-none">
                      .gluuu.com
                    </span>
                  </div>
                </div>

                {/* Live Link Preview */}
                <div className="border border-[#6B5B7B]/35 bg-[#F4F0F7] dark:bg-[#2C2535] rounded-[2px] p-4 space-y-2">
                  <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#6B5B7B] dark:text-[#B9ABC7]">
                    <Globe className="w-3.5 h-3.5" />
                    <span>Live Website Link Preview</span>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-2 rounded-[2px] bg-[var(--bg-surface)] border border-[#E3E0E8] dark:border-[#373440]">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    <span className="font-mono text-xs sm:text-sm text-[var(--text-main)] truncate">
                      https://<strong className="text-[#6B5B7B] dark:text-[#F2C14E]">{previewSlug}</strong>.gluuu.com
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Local preview path:{" "}
                    <span className="font-mono text-[var(--text-main)]">
                      {origin}/{previewSlug}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="text-center max-w-xl mx-auto">
                <p className="text-xs uppercase tracking-wider font-semibold text-[#6B5B7B] dark:text-[#B9ABC7] mb-1">
                  Build Mode
                </p>
                <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-main)]">
                  How do you want to build <span className="text-[#6B5B7B] dark:text-[#F2C14E]">{storeName.trim() || "your store"}</span>?
                </h1>
                <p className="text-sm text-[var(--text-muted)] mt-1">
                  Pick a ready-made business template or drag &amp; drop your own custom sections.
                </p>
              </div>

              {/* Two Side-by-Side Animated Sketch Option Boxes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* LEFT BOX: Prebuilt Template */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedMode("prebuilt")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") setSelectedMode("prebuilt");
                  }}
                  className={`group text-left rounded-[2px] border p-5 transition-all duration-150 cursor-pointer flex flex-col justify-between gap-4 ${
                    selectedMode === "prebuilt"
                      ? "border-[#6B5B7B] ring-1 ring-[#6B5B7B] bg-[#F4F0F7]/50 dark:bg-[#2C2535]/60"
                      : "border-[#E3E0E8] dark:border-[#373440] bg-[var(--bg-page)] hover:border-[#6B5B7B]/60"
                  }`}
                >
                  <div className="space-y-4">
                    {/* Sketch Animation Canvas: Prebuilt Template */}
                    <div
                      className="relative h-48 rounded-[2px] border border-dashed border-[#6B5B7B]/40 bg-[var(--bg-surface)] overflow-hidden flex items-center justify-center"
                      style={{
                        backgroundImage:
                          "radial-gradient(rgba(107, 91, 123, 0.16) 1px, transparent 1px)",
                        backgroundSize: "12px 12px",
                      }}
                    >
                      <span className="absolute top-2 left-2.5 text-[10px] font-mono uppercase tracking-wider text-[#6B5B7B] dark:text-[#B9ABC7]">
                        1-Click Business Kit
                      </span>

                      {/* Centered Mini Website Wireframe */}
                      <div className="relative w-44 h-34 rounded-[2px] border border-[#28282E]/30 dark:border-[#E3E0E8]/30 bg-[var(--bg-page)] shadow-sm overflow-hidden flex flex-col">
                        {/* Mini Browser Top Bar */}
                        <div className="h-4 px-2 border-b border-[#E3E0E8] dark:border-[#373440] bg-[var(--bg-elevated)] flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#6B5B7B]/60" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#F2C14E]/80" />
                          <span className="ml-1 h-1.5 w-16 rounded-[1px] bg-[var(--border-subtle)]" />
                        </div>

                        {/* Animated Snapped Prebuilt Content */}
                        <div className="p-2 space-y-1.5 flex-1">
                          {/* Hero block snapping into center */}
                          <div className="wizard-anim wizard-prebuilt-kit h-10 rounded-[2px] bg-[#6B5B7B]/20 border border-[#6B5B7B]/50 px-2 flex flex-col justify-center gap-1">
                            <div className="h-1.5 w-16 rounded-[1px] bg-[#6B5B7B]" />
                            <div className="h-1 w-24 rounded-[1px] bg-[#6B5B7B]/50" />
                          </div>

                          {/* Product cards snapping in */}
                          <div className="wizard-anim wizard-prebuilt-grid grid grid-cols-3 gap-1">
                            <div className="h-8 rounded-[2px] border border-dashed border-[#6B5B7B]/40 bg-[var(--bg-surface)] p-1 flex flex-col justify-between">
                              <div className="h-3.5 rounded-[1px] bg-[#6B5B7B]/15" />
                              <div className="h-1 w-6 rounded-[1px] bg-[#28282E]/40 dark:bg-white/40" />
                            </div>
                            <div className="h-8 rounded-[2px] border border-dashed border-[#6B5B7B]/40 bg-[var(--bg-surface)] p-1 flex flex-col justify-between">
                              <div className="h-3.5 rounded-[1px] bg-[#6B5B7B]/15" />
                              <div className="h-1 w-6 rounded-[1px] bg-[#28282E]/40 dark:bg-white/40" />
                            </div>
                            <div className="h-8 rounded-[2px] border border-dashed border-[#6B5B7B]/40 bg-[var(--bg-surface)] p-1 flex flex-col justify-between">
                              <div className="h-3.5 rounded-[1px] bg-[#6B5B7B]/15" />
                              <div className="h-1 w-6 rounded-[1px] bg-[#28282E]/40 dark:bg-white/40" />
                            </div>
                          </div>

                          {/* Gold CTA snapping in */}
                          <div className="wizard-anim wizard-prebuilt-cta flex justify-center pt-0.5">
                            <div className="h-3.5 w-20 rounded-[2px] bg-[#F2C14E] border border-[#DFAC37]" />
                          </div>
                        </div>
                      </div>

                      {/* Animated Sketch Mouse Pointer */}
                      <div className="wizard-anim wizard-prebuilt-cursor absolute pointer-events-none drop-shadow">
                        <MousePointer2 className="w-5 h-5 text-[#28282E] dark:text-[#F2C14E] fill-[#F2C14E]" />
                      </div>
                    </div>

                    {/* Text & Description */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <LayoutTemplate className="w-4 h-4 text-[#6B5B7B] dark:text-[#F2C14E]" />
                          <h2 className="text-base font-semibold text-[var(--text-main)]">
                            Prebuilt Business Template
                          </h2>
                        </div>
                        {selectedMode === "prebuilt" && (
                          <Check className="w-4 h-4 text-[#6B5B7B] dark:text-[#F2C14E] shrink-0" />
                        )}
                      </div>
                      <span className="inline-block text-[10px] font-medium px-2 py-0.5 rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B] dark:text-[#D5C9E2]">
                        Recommended for beginners
                      </span>
                      <p className="text-xs text-[var(--text-muted)] leading-relaxed pt-0.5">
                        Start with a complete, high-converting storefront tailored for your business — hero banner, product catalog, cart &amp; WhatsApp ordering built in.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={submitting || !canEdit}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedMode("prebuilt");
                      setError(null);
                      setStep(3);
                    }}
                    className={`w-full py-2.5 px-4 rounded-[2px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 ${
                      selectedMode === "prebuilt"
                        ? "bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E]"
                        : "bg-[#28282E] hover:bg-[#3D3D47] text-white"
                    }`}
                  >
                    <span>Use Prebuilt Template</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* RIGHT BOX: Custom Components */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedMode("custom")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") setSelectedMode("custom");
                  }}
                  className={`group text-left rounded-[2px] border p-5 transition-all duration-150 cursor-pointer flex flex-col justify-between gap-4 ${
                    selectedMode === "custom"
                      ? "border-[#6B5B7B] ring-1 ring-[#6B5B7B] bg-[#F4F0F7]/50 dark:bg-[#2C2535]/60"
                      : "border-[#E3E0E8] dark:border-[#373440] bg-[var(--bg-page)] hover:border-[#6B5B7B]/60"
                  }`}
                >
                  <div className="space-y-4">
                    {/* Sketch Animation Canvas: Custom Drag & Drop Components */}
                    <div
                      className="relative h-48 rounded-[2px] border border-dashed border-[#6B5B7B]/40 bg-[var(--bg-surface)] overflow-hidden flex items-center justify-center"
                      style={{
                        backgroundImage:
                          "radial-gradient(rgba(107, 91, 123, 0.16) 1px, transparent 1px)",
                        backgroundSize: "12px 12px",
                      }}
                    >
                      <span className="absolute top-2 left-2.5 text-[10px] font-mono uppercase tracking-wider text-[#6B5B7B] dark:text-[#B9ABC7]">
                        Drag &amp; Drop Blocks
                      </span>

                      {/* Side Mini Sketch Component Chips */}
                      <div className="absolute left-2.5 top-12 space-y-1.5 pointer-events-none">
                        <div className="px-1.5 py-0.5 rounded-[2px] border border-dashed border-[#6B5B7B]/50 bg-[var(--bg-page)] text-[9px] font-mono text-[var(--text-muted)]">
                          + Hero
                        </div>
                        <div className="px-1.5 py-0.5 rounded-[2px] border border-dashed border-[#6B5B7B]/50 bg-[var(--bg-page)] text-[9px] font-mono text-[var(--text-muted)]">
                          + Offer
                        </div>
                      </div>
                      <div className="absolute right-2.5 top-12 space-y-1.5 pointer-events-none">
                        <div className="px-1.5 py-0.5 rounded-[2px] border border-dashed border-[#6B5B7B]/50 bg-[var(--bg-page)] text-[9px] font-mono text-[var(--text-muted)]">
                          + Grid
                        </div>
                        <div className="px-1.5 py-0.5 rounded-[2px] border border-dashed border-[#6B5B7B]/50 bg-[var(--bg-page)] text-[9px] font-mono text-[var(--text-muted)]">
                          + Form
                        </div>
                      </div>

                      {/* Centered Mini Website Dropzone Wireframe */}
                      <div className="relative w-40 h-34 rounded-[2px] border border-[#28282E]/30 dark:border-[#E3E0E8]/30 bg-[var(--bg-page)] shadow-sm overflow-hidden flex flex-col">
                        <div className="h-4 px-2 border-b border-[#E3E0E8] dark:border-[#373440] bg-[var(--bg-elevated)] flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#6B5B7B]/60" />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#F2C14E]/80" />
                          <span className="ml-1 h-1.5 w-14 rounded-[1px] bg-[var(--border-subtle)]" />
                        </div>

                        <div className="wizard-anim wizard-drop-pulse m-1.5 p-1.5 flex-1 rounded-[2px] border border-dashed border-[#6B5B7B]/40 flex flex-col gap-1.5">
                          {/* Block 1 dragged from left */}
                          <div className="wizard-anim wizard-drag-hero h-9 rounded-[2px] bg-[#F2C14E]/25 border border-[#F2C14E] px-1.5 flex items-center justify-between">
                            <div className="space-y-1">
                              <div className="h-1.5 w-12 rounded-[1px] bg-[#28282E] dark:bg-[#F2C14E]" />
                              <div className="h-1 w-16 rounded-[1px] bg-[#28282E]/45 dark:bg-white/45" />
                            </div>
                            <span className="text-[8px] font-mono text-[#28282E] dark:text-[#F2C14E]">
                              HERO
                            </span>
                          </div>

                          {/* Block 2 dragged from right */}
                          <div className="wizard-anim wizard-drag-grid flex-1 rounded-[2px] bg-[#6B5B7B]/15 border border-[#6B5B7B] p-1 grid grid-cols-2 gap-1">
                            <div className="rounded-[1px] bg-[var(--bg-surface)] border border-[#6B5B7B]/30" />
                            <div className="rounded-[1px] bg-[var(--bg-surface)] border border-[#6B5B7B]/30" />
                          </div>
                        </div>
                      </div>

                      {/* Animated Dragging Mouse Pointer */}
                      <div className="wizard-anim wizard-custom-cursor absolute pointer-events-none drop-shadow">
                        <MousePointer2 className="w-5 h-5 text-[#28282E] dark:text-[#F2C14E] fill-[#F2C14E]" />
                      </div>
                    </div>

                    {/* Text & Description */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Layers className="w-4 h-4 text-[#6B5B7B] dark:text-[#F2C14E]" />
                          <h2 className="text-base font-semibold text-[var(--text-main)]">
                            Create with Custom Components
                          </h2>
                        </div>
                        {selectedMode === "custom" && (
                          <Check className="w-4 h-4 text-[#6B5B7B] dark:text-[#F2C14E] shrink-0" />
                        )}
                      </div>
                      <span className="inline-block text-[10px] font-medium px-2 py-0.5 rounded-[2px] bg-[#F2C14E]/20 text-[#28282E] dark:text-[#F2C14E]">
                        Mix &amp; match sections
                      </span>
                      <p className="text-xs text-[var(--text-muted)] leading-relaxed pt-0.5">
                        Build your website block by block — toggle and customize your announcement bar, hero banner, product grid, and customer lead form.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={submitting || !canEdit}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleLaunch("custom");
                    }}
                    className={`w-full py-2.5 px-4 rounded-[2px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 ${
                      selectedMode === "custom"
                        ? "bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E]"
                        : "bg-[#28282E] hover:bg-[#3D3D47] text-white"
                    }`}
                  >
                    {submitting && selectedMode === "custom" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : null}
                    <span>Build with Custom Components</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (() => {
            const activeTemplate = STORE_TEMPLATES[carouselIdx] ?? STORE_TEMPLATES[0];
            return (
              <div
                className={
                  isFullscreen
                    ? "fixed inset-0 z-50 bg-[var(--bg-page)] flex flex-col"
                    : "relative space-y-3"
                }
              >
                {/* Floating Option Bar Above Big Template View */}
                <div
                  className={
                    isFullscreen
                      ? "shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#E3E0E8] dark:border-[#373440] bg-[var(--bg-surface)]/95 backdrop-blur"
                      : "sticky top-3 z-30 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[2px] border border-[#E3E0E8] dark:border-[#373440] bg-[var(--bg-surface)]/95 backdrop-blur shadow-md"
                  }
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setError(null);
                        setIsFullscreen(false);
                        setStep(2);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#E3E0E8] dark:border-[#373440] rounded-[2px] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back</span>
                    </button>
                    <span className="hidden lg:inline text-[11px] text-[var(--text-muted)]">
                      {activeTemplate.bestFor}
                    </span>
                  </div>

                  {/* Template Options + Prev/Next */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Previous template"
                      onClick={() =>
                        setCarouselIdx((i) => (i - 1 + STORE_TEMPLATES.length) % STORE_TEMPLATES.length)
                      }
                      className="w-7 h-7 rounded-[2px] border border-[#E3E0E8] dark:border-[#373440] bg-[var(--bg-page)] hover:border-[#6B5B7B] flex items-center justify-center text-[var(--text-main)] cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>

                    {STORE_TEMPLATES.map((tpl, i) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setCarouselIdx(i)}
                        className={`px-3 py-1.5 rounded-[2px] text-xs font-medium border transition-all cursor-pointer ${
                          i === carouselIdx
                            ? "border-[#6B5B7B] bg-[#6B5B7B] text-white"
                            : "border-[#E3E0E8] dark:border-[#373440] bg-[var(--bg-page)] text-[var(--text-muted)] hover:border-[#6B5B7B]/60"
                        }`}
                      >
                        {tpl.name}
                      </button>
                    ))}

                    <button
                      type="button"
                      aria-label="Next template"
                      onClick={() => setCarouselIdx((i) => (i + 1) % STORE_TEMPLATES.length)}
                      className="w-7 h-7 rounded-[2px] border border-[#E3E0E8] dark:border-[#373440] bg-[var(--bg-page)] hover:border-[#6B5B7B] flex items-center justify-center text-[var(--text-main)] cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsFullscreen((f) => !f)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#E3E0E8] dark:border-[#373440] rounded-[2px] bg-[var(--bg-page)] hover:border-[#6B5B7B] text-[var(--text-main)] transition-colors cursor-pointer"
                      title={isFullscreen ? "Exit Full Screen (Esc)" : "Full Screen View"}
                    >
                      {isFullscreen ? (
                        <>
                          <Minimize2 className="w-3.5 h-3.5" />
                          <span>Exit Full Screen</span>
                        </>
                      ) : (
                        <>
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>Full Screen</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={submitting || !canEdit}
                      onClick={() =>
                        void handleLaunch("prebuilt", activeTemplate.id)
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] rounded-[2px] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
                    >
                      {submitting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>Use This Template &amp; Edit</span>
                    </button>
                  </div>
                </div>

                {/* Full-Size Interactive Template Preview */}
                <div
                  className={
                    isFullscreen
                      ? "flex-1 w-full overflow-y-auto"
                      : "w-full border border-[#E3E0E8] dark:border-[#373440] rounded-[2px] bg-[var(--bg-surface)] overflow-hidden shadow-sm"
                  }
                >
                  <div className={isFullscreen ? "" : "h-[calc(100vh-145px)] min-h-[600px] overflow-y-auto"}>
                    <ClassicStoreTemplate
                      isPreview
                      templateStyle={activeTemplate.id}
                      announcementEnabled
                      announcementText={activeTemplate.defaultAnnouncement}
                      storeName={storeName.trim() || "Your Store"}
                      heroImageUrl={null}
                      heroTitle={activeTemplate.defaultHeroTitle}
                      heroSubtitle={activeTemplate.defaultHeroSubtitle}
                      primaryButtonLabel={activeTemplate.defaultPrimaryBtn}
                      secondaryButtonLabel={activeTemplate.defaultSecondaryBtn}
                      whatsappNumber="+919999999999"
                      productsHeading={activeTemplate.defaultProductsHeading}
                      products={[]}
                    />
                  </div>
                </div>
              </div>
            );
          })()}

          {error && (
            <div className="mt-5 px-3.5 py-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-[2px]">
              {error}
            </div>
          )}

          {/* Footer Navigation (Steps 1 & 2 only — Step 3 uses the floating bar above the template) */}
          {step !== 3 && (
          <div
            className={`mt-8 pt-5 border-t border-[#E3E0E8] dark:border-[#373440] flex items-center justify-between gap-3 ${
              step === 1 ? "max-w-xl mx-auto" : ""
            }`}
          >
            <div className="flex items-center gap-3">
              {step === 2 ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setError(null);
                    setStep(1);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-[#E3E0E8] dark:border-[#373440] rounded-[2px] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Name &amp; Link
                </button>
              ) : null}
              {onSkipToAdvanced && (
                <button
                  type="button"
                  onClick={onSkipToAdvanced}
                  className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-main)] underline cursor-pointer"
                >
                  Advanced editor
                </button>
              )}
            </div>

            {step === 1 ? (
              <button
                type="button"
                onClick={handleNextStep}
                disabled={!canEdit}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] rounded-[2px] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
              >
                Continue to Style
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>
          )}
        </div>
      </div>
    </div>
  );
}
