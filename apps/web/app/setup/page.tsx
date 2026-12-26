"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  Check,
  Gem,
  Hammer,
  HeartPulse,
  Lock,
  Package,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Store,
  UtensilsCrossed,
  Wrench,
} from "lucide-react";
import { AccountingSelect, type SelectOption } from "@/components/accounting/accounting-ui";
import { invalidateActiveBusinessCache } from "@/components/accounting/use-active-business-role";
import { INDIAN_STATES } from "@/lib/accounting/indian-states";

type BusinessSector = "general" | "apparel" | "grocery" | "electronics" | "hardware" | "jewellery" | "bookstore" | "restaurant" | "pharmacy" | "retail" | "wholesale" | "services" | "food" | "healthcare" | "other";

const COUNTRY_CODES: SelectOption<string>[] = [
  { value: "+91", label: "🇮🇳 +91" },
  { value: "+1", label: "🇺🇸 +1" },
  { value: "+44", label: "🇬🇧 +44" },
  { value: "+971", label: "🇦🇪 +971" },
  { value: "+65", label: "🇸🇬 +65" },
];

const STATE_OPTIONS: SelectOption<string>[] = [
  { value: "", label: "Select state (optional)" },
  ...INDIAN_STATES.map((s) => ({
    value: s.name,
    label: `${s.name} (${s.code})`,
  })),
];

const SECTORS: {
  id: BusinessSector;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "general",
    title: "General Store",
    subtitle: "Standard retail, grocery, hardware, mixed shop",
    icon: Store,
  },
  {
    id: "apparel",
    title: "Apparel & Footwear",
    subtitle: "Clothing, shoes, fashion variants & sizing",
    icon: Shirt,
  },
  {
    id: "grocery",
    title: "Grocery & Kirana",
    subtitle: "Supermarket, loose weights, expiry & khata",
    icon: ShoppingBasket,
  },
  {
    id: "electronics",
    title: "Electronics & Mobile",
    subtitle: "IMEI/Serial tracking, warranty & repairs",
    icon: Smartphone,
  },
  {
    id: "hardware",
    title: "Hardware & Building",
    subtitle: "Box/sq.ft, contractors & site dispatch",
    icon: Hammer,
  },
  {
    id: "jewellery",
    title: "Jewellery & Gold",
    subtitle: "Gold rates, making charges & old gold",
    icon: Gem,
  },
  {
    id: "bookstore",
    title: "Bookstore & Gifts",
    subtitle: "ISBN/Author, gift wrap & gift vouchers",
    icon: BookOpen,
  },
  {
    id: "wholesale",
    title: "Wholesale / Distributor",
    subtitle: "B2B supply, bulk stock, dealer billing",
    icon: Package,
  },
  {
    id: "services",
    title: "Services / Agency / Repair",
    subtitle: "Consulting, typing center, salon, repair",
    icon: Wrench,
  },
  {
    id: "restaurant",
    title: "Cafe / Restaurant / Bakery",
    subtitle: "Tables, KOT kitchen tickets, takeaway",
    icon: UtensilsCrossed,
  },
  {
    id: "pharmacy",
    title: "Pharmacy / Clinic",
    subtitle: "Batch/expiry, Schedule H Rx log & doctor bills",
    icon: HeartPulse,
  },
  {
    id: "other",
    title: "Other Business",
    subtitle: "Custom trade or mixed operations",
    icon: Briefcase,
  },
];

const TOTAL_STEPS = 4;
const SETUP_DRAFT_KEY = "gluuu_setup_draft_v1";

interface SetupDraft {
  email?: string;
  step?: number;
  ownerName?: string;
  businessName?: string;
  countryCode?: string;
  phoneNumber?: string;
  businessState?: string;
  businessSector?: BusinessSector;
}

export default function SetupPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState(1);

  const [ownerName, setOwnerName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [countryCode, setCountryCode] = useState("+91");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [businessState, setBusinessState] = useState("");
  const [businessSector, setBusinessSector] = useState<BusinessSector>("general");
  const [mpin, setMpin] = useState("");

  const [userEmail, setUserEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [savingStep, setSavingStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch("/api/accounting/setup", { cache: "no-store" });
          if (!active) return;
          if (res.status === 401) {
            router.replace("/login");
            return;
          }
          const data = await res.json();
          if (!active) return;
          if (!res.ok || !data?.success) {
            setError(data?.error || "Failed to load setup");
            setLoading(false);
            return;
          }
          if (!data.isOwner || data.onboardingCompleted) {
            router.replace("/dashboard");
            return;
          }
          const serverEmail = String(data.email || "");
          setUserEmail(serverEmail);

          let draft: SetupDraft | null = null;
          try {
            const rawDraft = localStorage.getItem(SETUP_DRAFT_KEY);
            if (rawDraft) {
              const parsedDraft = JSON.parse(rawDraft) as SetupDraft;
              if (!parsedDraft.email || parsedDraft.email === serverEmail) {
                draft = parsedDraft;
              }
            }
          } catch {
            draft = null;
          }

          const resolvedOwnerName = draft?.ownerName || data.ownerName || "";
          const resolvedBusinessName = draft?.businessName || data.businessName || "";
          setOwnerName(resolvedOwnerName);
          setBusinessName(resolvedBusinessName);

          const rawPhone = String(data.phone || "").trim();
          let serverCode = "+91";
          let serverPhone = "";
          if (rawPhone) {
            const matched = COUNTRY_CODES.find((c) => rawPhone.startsWith(c.value));
            if (matched) {
              serverCode = matched.value;
              serverPhone = rawPhone.slice(matched.value.length).trim();
            } else {
              serverPhone = rawPhone;
            }
          }
          const resolvedCode = draft?.countryCode || serverCode;
          const resolvedPhone = draft?.phoneNumber ?? serverPhone;
          setCountryCode(resolvedCode);
          setPhoneNumber(resolvedPhone);

          setBusinessState(draft?.businessState ?? data.businessState ?? "");
          const candidateSector = draft?.businessSector || data.businessSector;
          if (
            candidateSector &&
            SECTORS.some((s) => s.id === candidateSector)
          ) {
            setBusinessSector(candidateSector as BusinessSector);
          }

          if (draft?.step && draft.step >= 1 && draft.step <= TOTAL_STEPS) {
            setStep(draft.step);
          } else if (resolvedOwnerName && resolvedBusinessName) {
            if (resolvedPhone.replace(/\D/g, "").length >= 7) {
              setStep(3);
            } else {
              setStep(2);
            }
          }
          setLoading(false);
        } catch {
          if (active) {
            setError("Unable to reach server");
            setLoading(false);
          }
        }
      })();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [router]);

  useEffect(() => {
    if (loading) return;
    try {
      const draft: SetupDraft = {
        email: userEmail,
        step,
        ownerName,
        businessName,
        countryCode,
        phoneNumber,
        businessState,
        businessSector,
      };
      localStorage.setItem(SETUP_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [
    loading,
    userEmail,
    step,
    ownerName,
    businessName,
    countryCode,
    phoneNumber,
    businessState,
    businessSector,
  ]);

  async function saveDraftToServer() {
    setSavingStep(true);
    try {
      const formattedPhone = phoneNumber.trim()
        ? `${countryCode} ${phoneNumber.trim()}`.trim()
        : "";
      await fetch("/api/accounting/setup", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerName: ownerName.trim() || undefined,
          businessName: businessName.trim() || undefined,
          phone: formattedPhone || undefined,
          businessState: businessState || null,
          businessSector,
        }),
      });
    } catch {
      // LocalStorage draft still preserves progress even if offline
    } finally {
      setSavingStep(false);
    }
  }

  async function handleNext() {
    setError(null);
    if (step === 1) {
      if (!ownerName.trim()) {
        setError("Please enter your name.");
        return;
      }
      if (!businessName.trim()) {
        setError("Please enter your business or shop name.");
        return;
      }
      await saveDraftToServer();
      setStep(2);
      return;
    }
    if (step === 2) {
      const digits = phoneNumber.replace(/\D/g, "");
      if (digits.length < 7) {
        setError("Please enter a valid phone number.");
        return;
      }
      await saveDraftToServer();
      setStep(3);
      return;
    }
    if (step === 3) {
      await saveDraftToServer();
      setStep(4);
    }
  }

  async function handleFinish(skipMpin = false) {
    setError(null);
    const trimmedPin = skipMpin ? "" : mpin.trim();
    if (!skipMpin && trimmedPin.length > 0 && !/^\d{4}$/.test(trimmedPin)) {
      setError("Manager PIN must be exactly 4 digits (or skip for now).");
      return;
    }
    setSubmitting(true);
    try {
      const formattedPhone = `${countryCode} ${phoneNumber.trim()}`.trim();
      const res = await fetch("/api/accounting/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerName: ownerName.trim(),
          businessName: businessName.trim(),
          phone: formattedPhone,
          businessState: businessState || null,
          businessSector,
          mpin: trimmedPin || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setError(data?.error || "Could not save setup");
        setSubmitting(false);
        return;
      }
      try {
        localStorage.removeItem(SETUP_DRAFT_KEY);
      } catch {
        // Ignore
      }
      invalidateActiveBusinessCache();
      router.replace("/dashboard");
    } catch {
      setError("Network error while saving setup");
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F7F9] dark:bg-[#19181D] flex items-center justify-center p-6">
        <div className="text-sm text-[#6B5B7B] dark:text-[#A393B3]">Preparing your workspace…</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F7F9] dark:bg-[#19181D] text-[#28282E] dark:text-[#F8F7F9] flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-xl">
        {/* Brand header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <Image
              src="/logo.png"
              alt="gluuu"
              width={28}
              height={28}
              className="rounded-[2px]"
            />
            <span className="font-semibold text-base tracking-tight">gluuu</span>
          </div>
          <span className="text-xs font-medium text-[#6B5B7B] dark:text-[#B9ABC7] bg-[#F4F0F7] dark:bg-[#2C2535] border border-[#E3E0E8] dark:border-[#373440] px-2.5 py-1 rounded-[2px]">
            Step {step} of {TOTAL_STEPS}
          </span>
        </div>

        {/* Progress bar */}
        <div className="grid grid-cols-4 gap-1.5 mb-6">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-[2px] transition-colors duration-200 ${
                idx <= step
                  ? "bg-[#F2C14E]"
                  : "bg-[#E3E0E8] dark:bg-[#373440]"
              }`}
            />
          ))}
        </div>

        {/* Main centered card */}
        <div className="bg-white dark:bg-[#222127] border border-[#E3E0E8] dark:border-[#373440] rounded-[2px] p-6 sm:p-8 shadow-sm">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <p className="text-xs uppercase tracking-wider font-semibold text-[#6B5B7B] dark:text-[#B9ABC7] mb-1">
                  Welcome
                </p>
                <h1 className="text-2xl font-semibold tracking-tight">
                  What is your name and shop name?
                </h1>
                <p className="text-sm text-[#28282E]/70 dark:text-[#F8F7F9]/70 mt-1">
                  This appears on your invoices, receipts, and store header.
                </p>
              </div>

              <div className="space-y-4 pt-1">
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    Your Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleNext();
                    }}
                    placeholder="e.g. Milan Joseph"
                    autoFocus
                    className="w-full px-3 py-2.5 text-sm bg-white dark:bg-[#19181D] border border-[#E3E0E8] dark:border-[#373440] rounded-[2px] outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    Business / Shop Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleNext();
                    }}
                    placeholder="e.g. Gluuu Textiles"
                    className="w-full px-3 py-2.5 text-sm bg-white dark:bg-[#19181D] border border-[#E3E0E8] dark:border-[#373440] rounded-[2px] outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <p className="text-xs uppercase tracking-wider font-semibold text-[#6B5B7B] dark:text-[#B9ABC7] mb-1">
                  Contact & Location
                </p>
                <h1 className="text-2xl font-semibold tracking-tight">
                  What is your business phone and state?
                </h1>
                <p className="text-sm text-[#28282E]/70 dark:text-[#F8F7F9]/70 mt-1">
                  Used for customer bills, WhatsApp updates, and GST state rules.
                </p>
              </div>

              <div className="space-y-4 pt-1">
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    Phone Number <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <div className="w-28 shrink-0">
                      <AccountingSelect
                        value={countryCode}
                        options={COUNTRY_CODES}
                        onChange={setCountryCode}
                        ariaLabel="Country code"
                      />
                    </div>
                    <input
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleNext();
                      }}
                      placeholder="98765 43210"
                      autoFocus
                      className="flex-1 px-3 py-2 text-sm bg-white dark:bg-[#19181D] border border-[#E3E0E8] dark:border-[#373440] rounded-[2px] outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    Business State
                  </label>
                  <AccountingSelect
                    value={businessState}
                    options={STATE_OPTIONS}
                    onChange={setBusinessState}
                    ariaLabel="Business state"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <p className="text-xs uppercase tracking-wider font-semibold text-[#6B5B7B] dark:text-[#B9ABC7] mb-1">
                  Business Type
                </p>
                <h1 className="text-2xl font-semibold tracking-tight">
                  Which business do you have?
                </h1>
                <p className="text-sm text-[#28282E]/70 dark:text-[#F8F7F9]/70 mt-1">
                  Pick the closest match so we can tailor your workspace.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {SECTORS.map((sector) => {
                  const Icon = sector.icon;
                  const selected = businessSector === sector.id;
                  return (
                    <button
                      key={sector.id}
                      type="button"
                      onClick={() => setBusinessSector(sector.id)}
                      className={`text-left p-3.5 rounded-[2px] border transition-all duration-150 flex items-start gap-3 ${
                        selected
                          ? "border-[#6B5B7B] bg-[#F4F0F7] dark:bg-[#2C2535] ring-1 ring-[#6B5B7B]"
                          : "border-[#E3E0E8] dark:border-[#373440] bg-white dark:bg-[#19181D] hover:border-[#6B5B7B]/60"
                      }`}
                    >
                      <div
                        className={`p-2 rounded-[2px] shrink-0 ${
                          selected
                            ? "bg-[#6B5B7B] text-white"
                            : "bg-[#F8F7F9] dark:bg-[#222127] text-[#6B5B7B] dark:text-[#B9ABC7]"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-sm font-medium">{sector.title}</span>
                          {selected && <Check className="w-4 h-4 text-[#6B5B7B] dark:text-[#F2C14E] shrink-0" />}
                        </div>
                        <p className="text-xs text-[#28282E]/65 dark:text-[#F8F7F9]/65 mt-0.5 leading-snug">
                          {sector.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <p className="text-xs uppercase tracking-wider font-semibold text-[#6B5B7B] dark:text-[#B9ABC7] mb-1">
                  Counter Security
                </p>
                <h1 className="text-2xl font-semibold tracking-tight">
                  Set your 4-digit Manager PIN
                </h1>
                <p className="text-sm text-[#28282E]/70 dark:text-[#F8F7F9]/70 mt-1">
                  Protects price overrides and sensitive actions in Counter Billing. You can skip now and keep the default <span className="font-mono font-medium">0000</span>.
                </p>
              </div>

              <div className="pt-1">
                <label className="block text-xs font-medium mb-1.5">
                  4-Digit Manager PIN (Optional)
                </label>
                <div className="relative max-w-[220px]">
                  <Lock className="w-4 h-4 text-[#6B5B7B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={mpin}
                    onChange={(e) => setMpin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void handleFinish(false);
                    }}
                    placeholder="••••"
                    autoFocus
                    className="w-full pl-9 pr-3 py-2.5 text-base tracking-[0.4em] font-mono bg-white dark:bg-[#19181D] border border-[#E3E0E8] dark:border-[#373440] rounded-[2px] outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="mt-4 px-3 py-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-[2px]">
              {error}
            </div>
          )}

          {/* Footer actions */}
          <div className="mt-8 pt-5 border-t border-[#E3E0E8] dark:border-[#373440] flex items-center justify-between gap-3">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep((s) => Math.max(1, s - 1));
                }}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-[#E3E0E8] dark:border-[#373440] rounded-[2px] hover:bg-[#F8F7F9] dark:hover:bg-[#19181D] transition-colors disabled:opacity-50"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            ) : (
              <div />
            )}

            {step < TOTAL_STEPS ? (
              <button
                type="button"
                onClick={() => void handleNext()}
                disabled={savingStep}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-medium bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] rounded-[2px] active:scale-[0.98] transition-all disabled:opacity-60"
              >
                {savingStep ? "Saving…" : "Continue"}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleFinish(true)}
                  disabled={submitting}
                  className="px-4 py-2.5 text-xs font-medium border border-[#E3E0E8] dark:border-[#373440] rounded-[2px] hover:bg-[#F8F7F9] dark:hover:bg-[#19181D] transition-colors disabled:opacity-50"
                >
                  Skip (use 0000)
                </button>
                <button
                  type="button"
                  onClick={() => void handleFinish(false)}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-medium bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] rounded-[2px] active:scale-[0.98] transition-all disabled:opacity-50"
                >
                  {submitting ? "Saving…" : "Finish Setup"}
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
