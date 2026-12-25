"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";
import { AlertTriangle, ImagePlus, KeyRound, Loader2, RotateCcw, Save, Shield, X } from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import { AccountingSelect } from "@/components/accounting/accounting-ui";
import { GSTIN_REGEX } from "@/components/accounting/format";
import { INDIAN_STATES } from "@/lib/accounting/indian-states";
import {
  DEFAULT_REMINDER_LINE_TEMPLATE,
  DEFAULT_REMINDER_TEMPLATE,
  REMINDER_LINE_PLACEHOLDERS,
  REMINDER_PLACEHOLDERS,
} from "@/lib/accounting/reminders-config";
import { renderReminderText } from "@/lib/accounting/reminders-math";
import { uploadImageWithProgress } from "@/lib/store/upload-client";

interface SettingsPayload {
  business_name: string;
  business_address: string;
  business_gstin: string;
  fssai_number: string;
  business_logo_url: string;
  business_phone: string;
  business_email: string;
  invoice_prefix: string;
  invoice_next_number: string;
  default_payment_terms_days: string;
  financial_year_start_month: "4" | "1" | "7";
  currency: "INR";
  lock_date: string;
  opening_balance_date: string;
  business_state: string;
  estimate_prefix: string;
  estimate_next_number: string;
  estimate_validity_days: string;
  estimate_default_terms: string;
  reminder_template: string;
  reminder_line_template: string;
  reminder_min_days_overdue: string;
  reminder_cooldown_days: string;
  reminder_daily_cap: string;
  reminder_quiet_start: string;
  reminder_quiet_end: string;
}

const DEFAULT_FORM: SettingsPayload = {
  business_name: "",
  business_address: "",
  business_gstin: "",
  fssai_number: "",
  business_logo_url: "",
  business_phone: "",
  business_email: "",
  invoice_prefix: "INV-",
  invoice_next_number: "1",
  default_payment_terms_days: "15",
  financial_year_start_month: "4",
  currency: "INR",
  lock_date: "",
  opening_balance_date: "",
  business_state: "",
  estimate_prefix: "EST-",
  estimate_next_number: "1",
  estimate_validity_days: "15",
  estimate_default_terms: "",
  reminder_template: DEFAULT_REMINDER_TEMPLATE,
  reminder_line_template: DEFAULT_REMINDER_LINE_TEMPLATE,
  reminder_min_days_overdue: "1",
  reminder_cooldown_days: "3",
  reminder_daily_cap: "20",
  reminder_quiet_start: "21:00",
  reminder_quiet_end: "08:00",
};

const STATE_OPTIONS = [
  { value: "", label: "Select state..." },
  ...INDIAN_STATES.map((s) => ({ value: s.code, label: `${s.code} — ${s.name}` })),
];

const FY_OPTIONS: { value: "4" | "1" | "7"; label: string }[] = [
  { value: "4", label: "April–March" },
  { value: "1", label: "January–December" },
  { value: "7", label: "July–June" },
];

const COUNTRY_CODE_OPTIONS = [
  { value: "+91", label: "IN +91" },
  { value: "+1", label: "US +1" },
  { value: "+44", label: "UK +44" },
  { value: "+971", label: "AE +971" },
  { value: "+65", label: "SG +65" },
  { value: "+61", label: "AU +61" },
  { value: "+49", label: "DE +49" },
  { value: "+33", label: "FR +33" },
  { value: "+81", label: "JP +81" },
  { value: "+966", label: "SA +966" },
];

function splitPhoneCountryCode(raw: string): { code: string; number: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { code: "+91", number: "" };
  const sorted = [...COUNTRY_CODE_OPTIONS].sort((a, b) => b.value.length - a.value.length);
  for (const opt of sorted) {
    if (trimmed.startsWith(opt.value)) {
      return {
        code: opt.value,
        number: trimmed.slice(opt.value.length).trim(),
      };
    }
  }
  return { code: "+91", number: trimmed };
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AccountingSettingsManager() {
  const router = useRouter();
  const toast = useToast();
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);
  const { role, storeType, loaded: roleLoaded } = useActiveBusinessRole();
  const [forbiddenLocked, setForbiddenLocked] = useState(false);

  const [loading, setLoading] = useState(true);
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoUploadProgress, setLogoUploadProgress] = useState(0);
  const [logoLoadError, setLogoLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mpinStep, setMpinStep] = useState<"idle" | "otp_sent">("idle");
  const [mpinMaskedEmail, setMpinMaskedEmail] = useState("");
  const [mpinOtp, setMpinOtp] = useState("");
  const [newMpin, setNewMpin] = useState("");
  const [confirmMpin, setConfirmMpin] = useState("");
  const [mpinBusy, setMpinBusy] = useState(false);
  const [shake, setShake] = useState(false);

  const [savedSnapshot, setSavedSnapshot] =
    useState<SettingsPayload>(DEFAULT_FORM);
  const [form, setForm] = useState<SettingsPayload>(DEFAULT_FORM);

  const [nameError, setNameError] = useState<string | null>(null);
  const [gstinError, setGstinError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/accounting/settings", { signal: controller.signal })
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login?callbackUrl=/accounting/settings");
          return;
        }
        const data = (await res.json()) as {
          success?: boolean;
          settings?: {
            business_name: string | null;
            business_address: string | null;
            business_gstin: string | null;
            fssai_number?: string | null;
            business_logo_url?: string | null;
            business_phone: string | null;
            business_email: string | null;
            invoice_prefix: string;
            invoice_next_number: number;
            default_payment_terms_days: number;
            financial_year_start_month: number;
            currency: string;
            lock_date?: string | null;
            opening_balance_date?: string | null;
            business_state?: string | null;
            estimate_prefix?: string;
            estimate_next_number?: number;
            estimate_validity_days?: number;
            estimate_default_terms?: string | null;
            reminder_template?: string | null;
            reminder_line_template?: string | null;
            reminder_min_days_overdue?: number | null;
            reminder_cooldown_days?: number | null;
            reminder_daily_cap?: number | null;
            reminder_quiet_start?: string | null;
            reminder_quiet_end?: string | null;
          };
          error?: string;
        };
        if (!res.ok || !data.success) {
          toastRef.current.show({
            title: data.error || "Failed to load settings",
            variant: "error",
          });
          return;
        }
        if (data.settings) {
          const s = data.settings;
          const fyStr = String(s.financial_year_start_month);
          const safeFy = (
            ["4", "1", "7"].includes(fyStr) ? fyStr : "4"
          ) as "4" | "1" | "7";

          const loaded: SettingsPayload = {
            business_name: s.business_name || "",
            business_address: s.business_address || "",
            business_gstin: s.business_gstin || "",
            fssai_number: s.fssai_number || "",
            business_logo_url: s.business_logo_url || "",
            business_phone: s.business_phone || "",
            business_email: s.business_email || "",
            invoice_prefix: s.invoice_prefix || "INV-",
            invoice_next_number: String(s.invoice_next_number ?? 1),
            default_payment_terms_days: String(
              s.default_payment_terms_days ?? 15
            ),
            financial_year_start_month: safeFy,
            currency: "INR",
            lock_date: s.lock_date ? String(s.lock_date).slice(0, 10) : "",
            opening_balance_date: s.opening_balance_date
              ? String(s.opening_balance_date).slice(0, 10)
              : "",
            business_state: s.business_state ? String(s.business_state) : "",
            estimate_prefix: s.estimate_prefix || "EST-",
            estimate_next_number: String(s.estimate_next_number ?? 1),
            estimate_validity_days: String(s.estimate_validity_days ?? 15),
            estimate_default_terms: s.estimate_default_terms || "",
            reminder_template: s.reminder_template || DEFAULT_REMINDER_TEMPLATE,
            reminder_line_template:
              s.reminder_line_template || DEFAULT_REMINDER_LINE_TEMPLATE,
            reminder_min_days_overdue: String(s.reminder_min_days_overdue ?? 1),
            reminder_cooldown_days: String(s.reminder_cooldown_days ?? 3),
            reminder_daily_cap: String(s.reminder_daily_cap ?? 20),
            reminder_quiet_start: s.reminder_quiet_start
              ? String(s.reminder_quiet_start).slice(0, 5)
              : "21:00",
            reminder_quiet_end: s.reminder_quiet_end
              ? String(s.reminder_quiet_end).slice(0, 5)
              : "08:00",
          };
          setForm(loaded);
          setSavedSnapshot(loaded);
        }
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        toastRef.current.show({ title: "Unable to reach server", variant: "error" });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [router]);

  const validateGstin = (val: string) => {
    const trimmed = val.trim().toUpperCase();
    if (!trimmed) return null;
    if (!GSTIN_REGEX.test(trimmed)) {
      return "Invalid GSTIN (expected 15 chars, e.g. 29ABCDE1234F1Z5)";
    }
    return null;
  };

  const handleReset = () => {
    setForm(savedSnapshot);
    setNameError(null);
    setGstinError(null);
    setEmailError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || forbiddenLocked) return;

    const trimmedName = form.business_name.trim();
    const nErr = trimmedName ? null : "Business name is required";
    const gErr = validateGstin(form.business_gstin);
    const trimmedEmail = form.business_email.trim();
    const eErr =
      trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)
        ? "Invalid email address"
        : null;

    setNameError(nErr);
    setGstinError(gErr);
    setEmailError(eErr);

    const nextNum = Number(form.invoice_next_number);
    const termsDays = Number(form.default_payment_terms_days);
    const estNextNum = Number(form.estimate_next_number);
    const estValidityDays = Number(form.estimate_validity_days);

    if (
      nErr ||
      gErr ||
      eErr ||
      !Number.isInteger(nextNum) ||
      nextNum < 1 ||
      !Number.isInteger(termsDays) ||
      termsDays < 0 ||
      !Number.isInteger(estNextNum) ||
      estNextNum < 1 ||
      !Number.isInteger(estValidityDays) ||
      estValidityDays < 1 ||
      estValidityDays > 365
    ) {
      setShake(true);
      setTimeout(() => setShake(false), 300);
      const firstErr =
        nErr ||
        gErr ||
        eErr ||
        (!Number.isInteger(nextNum) || nextNum < 1
          ? "Next invoice number must be an integer ≥ 1"
          : "Please check highlighted settings fields");
      toast.show({
        title: firstErr,
        variant: "error",
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        business_name: trimmedName,
        business_address: form.business_address.trim() || null,
        business_gstin: form.business_gstin.trim()
          ? form.business_gstin.trim().toUpperCase()
          : null,
        ...(storeType === "grocery"
          ? { fssai_number: form.fssai_number.trim() || null }
          : {}),
        business_logo_url: form.business_logo_url.trim() || null,
        business_phone: form.business_phone.trim() || null,
        business_email: trimmedEmail || null,
        invoice_prefix: form.invoice_prefix.trim() || "INV-",
        invoice_next_number: nextNum,
        default_payment_terms_days: termsDays,
        financial_year_start_month: Number(form.financial_year_start_month),
        currency: "INR",
        lock_date: form.lock_date.trim() || null,
        opening_balance_date: form.opening_balance_date.trim() || null,
        business_state: form.business_state.trim() || null,
        estimate_prefix: form.estimate_prefix.trim() || "EST-",
        estimate_next_number: estNextNum,
        estimate_validity_days: estValidityDays,
        estimate_default_terms: form.estimate_default_terms.trim() || null,
        reminder_template: form.reminder_template,
        reminder_line_template: form.reminder_line_template,
        reminder_min_days_overdue: Math.max(
          0,
          Math.min(365, parseInt(form.reminder_min_days_overdue || "1", 10) || 0)
        ),
        reminder_cooldown_days: Math.max(
          0,
          Math.min(60, parseInt(form.reminder_cooldown_days || "3", 10) || 0)
        ),
        reminder_daily_cap: Math.max(
          1,
          Math.min(100, parseInt(form.reminder_daily_cap || "20", 10) || 20)
        ),
        reminder_quiet_start: form.reminder_quiet_start || "21:00",
        reminder_quiet_end: form.reminder_quiet_end || "08:00",
      };

      const res = await fetch("/api/accounting/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/settings");
        return;
      }

      const data = (await res.json()) as { success?: boolean; error?: string };

      if (res.status === 403) {
        setForbiddenLocked(true);
        toast.show({
          title: "Only account owners can update accounting settings",
          variant: "error",
        });
        setSaving(false);
        return;
      }

      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to save settings",
          variant: "error",
        });
        setSaving(false);
        return;
      }

      setSavedSnapshot(form);
      toast.show({ title: "Settings saved", variant: "success" });
      setSaving(false);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setSaving(false);
    }
  };

  const roleBadgeCls =
    role === "owner"
      ? "border-2 border-[#F2C14E] bg-[#F2C14E]/10 text-[#28282E] dark:text-[#F2C14E]"
      : role === "accountant"
      ? "bg-[#6B5B7B]/15 text-[#6B5B7B] border border-[#6B5B7B]/30"
      : "bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)]";

  const previewInvoiceNum = `${form.invoice_prefix || "INV-"}${
    form.invoice_next_number || "1"
  }`;

  const saveDisabled = saving || forbiddenLocked || role !== "owner";

  return (
    <main className="max-w-3xl w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-main)]">
          Accounting Settings
        </h1>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">
          Configure your business profile, invoice numbering, and financial year.
        </p>
      </div>

      {((roleLoaded && role !== "owner") || forbiddenLocked) && (
        <div className="p-3.5 rounded-[2px] border border-[#F2C14E] bg-[#FEF9EC] text-[#28282E] flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[#B8891B] shrink-0 mt-0.5" />
          <div className="text-xs space-y-0.5">
            <p className="font-semibold">
              Read-only: Only the business owner can edit settings
            </p>
            <p className="text-[#555562]">
              You are currently signed in with the <span className="font-mono font-semibold uppercase">{role}</span> role. Switch to the owner account to change business details, logo, or accounting settings.
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="h-56 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
          <div className="h-56 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse" />
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className={`space-y-6 ${shake ? "animate-shake" : ""}`}
        >
          {/* Business Profile Card */}
          <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Business Profile
            </h2>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Company Logo
              </label>
              <div className="flex items-center gap-3">
                {form.business_logo_url && !logoLoadError ? (
                  <div className="relative w-16 h-16 rounded-[2px] border border-[var(--border-subtle)] bg-white overflow-hidden shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={form.business_logo_url}
                      alt="Business logo"
                      onError={() => setLogoLoadError(true)}
                      className="w-full h-full object-contain p-1"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setForm((prev) => ({ ...prev, business_logo_url: "" }));
                        setLogoLoadError(false);
                      }}
                      className="absolute top-0.5 right-0.5 w-4 h-4 rounded-[2px] bg-[#28282E]/85 text-white flex items-center justify-center cursor-pointer"
                      title="Remove logo"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div className="w-16 h-16 rounded-[2px] border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-center text-[10px] text-[var(--text-muted)] text-center px-1 shrink-0">
                    {logoLoadError ? "Blocked / Private" : "No logo"}
                  </div>
                )}
                <div className="space-y-1.5 flex-1 max-w-md">
                  <div className="flex items-center gap-2">
                    <label className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>
                        {logoUploading
                          ? `Uploading ${logoUploadProgress}%...`
                          : form.business_logo_url
                            ? "Change logo"
                            : "Upload logo"}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={logoUploading}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          setLogoUploading(true);
                          setLogoUploadProgress(0);
                          setLogoLoadError(false);
                          const data = await uploadImageWithProgress(file, setLogoUploadProgress);
                          setLogoUploading(false);
                          if (!data.url) {
                            toast.show({
                              title: data.error || "Could not upload logo.",
                              variant: "error",
                            });
                            return;
                          }
                          setForm((prev) => ({ ...prev, business_logo_url: data.url! }));
                          toast.show({ title: "Logo uploaded. Click Save Settings to apply." });
                        }}
                      />
                    </label>
                    {form.business_logo_url && (
                      <button
                        type="button"
                        onClick={() => {
                          setForm((prev) => ({ ...prev, business_logo_url: "" }));
                          setLogoLoadError(false);
                        }}
                        className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  {logoUploading && (
                    <div className="w-full h-1.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] overflow-hidden">
                      <div
                        className="h-full bg-[#6B5B7B] transition-all duration-150"
                        style={{ width: `${logoUploadProgress}%` }}
                      />
                    </div>
                  )}
                  {logoLoadError && (
                    <p className="text-[11px] text-amber-600">
                      Logo uploaded, but preview could not load. Make sure your Supabase{" "}
                      <span className="font-mono">store-images</span> bucket is set to Public.
                    </p>
                  )}
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Shown at the top of Purchase Orders and printed documents (JPG, PNG, WebP up to 3 MB).
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Business Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={form.business_name}
                onChange={(e) => {
                  setForm({ ...form, business_name: e.target.value });
                  if (nameError) setNameError(null);
                }}
                placeholder="e.g. Gluuu Technologies Pvt. Ltd."
                className={`w-full px-3 py-2 text-sm rounded-[2px] border text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none ${
                  nameError
                    ? "border-rose-500 bg-rose-500/5 focus:ring-1 focus:ring-rose-500"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                }`}
              />
              {nameError ? (
                <p className="text-[11px] text-rose-500 font-medium">
                  {nameError}
                </p>
              ) : (
                !form.business_name.trim() && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Shown as your business header on printed invoices.
                  </p>
                )
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Business Address
              </label>
              <textarea
                rows={3}
                value={form.business_address}
                onChange={(e) =>
                  setForm({ ...form, business_address: e.target.value })
                }
                placeholder="Registered office address"
                className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
              />
              {!form.business_address.trim() && (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Shown under business name on printed invoices.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Business GSTIN
                </label>
                <input
                  type="text"
                  maxLength={15}
                  value={form.business_gstin}
                  onChange={(e) => {
                    const next = e.target.value.toUpperCase();
                    setForm({ ...form, business_gstin: next });
                    setGstinError(validateGstin(next));
                  }}
                  placeholder="29ABCDE1234F1Z5"
                  className={`w-full px-3 py-2 text-sm font-mono rounded-[2px] border text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none ${
                    gstinError
                      ? "border-rose-500 bg-rose-500/5 focus:ring-1 focus:ring-rose-500"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] focus:border-[#6B5B7B]"
                  }`}
                />
                {gstinError && (
                  <p className="text-[11px] text-rose-500 font-medium">
                    {gstinError}
                  </p>
                )}
              </div>
              {storeType === "grocery" && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    FSSAI License No. (Grocery Receipts)
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={form.fssai_number}
                    onChange={(e) => setForm({ ...form, fssai_number: e.target.value })}
                    placeholder="e.g. 11223344556677"
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B]"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Phone
                </label>
                {(() => {
                  const { code, number } = splitPhoneCountryCode(form.business_phone);
                  return (
                    <div className="flex items-stretch gap-1.5">
                      <div className="w-28 shrink-0">
                        <AccountingSelect
                          ariaLabel="Country code"
                          value={code}
                          options={COUNTRY_CODE_OPTIONS}
                          onChange={(nextCode) =>
                            setForm({
                              ...form,
                              business_phone: number ? `${nextCode} ${number}` : nextCode,
                            })
                          }
                        />
                      </div>
                      <input
                        type="tel"
                        value={number}
                        onChange={(e) => {
                          const digits = e.target.value;
                          setForm({
                            ...form,
                            business_phone: digits.trim() ? `${code} ${digits}` : "",
                          });
                        }}
                        placeholder="98765 43210"
                        className="flex-1 min-w-0 px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B]"
                      />
                    </div>
                  );
                })()}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Email
                </label>
                <input
                  type="email"
                  value={form.business_email}
                  onChange={(e) => {
                    setForm({ ...form, business_email: e.target.value });
                    if (emailError) setEmailError(null);
                  }}
                  placeholder="accounts@company.in"
                  className={`w-full px-3 py-2 text-sm rounded-[2px] border text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none ${
                    emailError
                      ? "border-rose-500 bg-rose-500/5 focus:ring-1 focus:ring-rose-500"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] focus:border-[#6B5B7B]"
                  }`}
                />
                {emailError && (
                  <p className="text-[11px] text-rose-500 font-medium">
                    {emailError}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Invoice Settings Card */}
          <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Invoice Settings
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Invoice Prefix
                  </label>
                  <span className="px-2 py-0.5 text-[10px] font-mono font-semibold rounded-[2px] bg-[#6B5B7B]/10 text-[#6B5B7B] border border-[#6B5B7B]/20">
                    {previewInvoiceNum}
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={20}
                  value={form.invoice_prefix}
                  onChange={(e) =>
                    setForm({ ...form, invoice_prefix: e.target.value })
                  }
                  placeholder="INV-"
                  className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Next Invoice Number
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={form.invoice_next_number}
                  onChange={(e) =>
                    setForm({ ...form, invoice_next_number: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                />
                <p className="text-[11px] text-[#B8891B] dark:text-[#F2C14E] inline-flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>Changing this can cause duplicate invoice numbers</span>
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-4">
              <div className="text-xs font-semibold text-[var(--text-main)]">
                Estimate Settings
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Estimate Prefix
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={form.estimate_prefix}
                    onChange={(e) =>
                      setForm({ ...form, estimate_prefix: e.target.value })
                    }
                    placeholder="EST-"
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Next Estimate Number
                  </label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={form.estimate_next_number}
                    onChange={(e) =>
                      setForm({ ...form, estimate_next_number: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Default Validity (days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    step={1}
                    value={form.estimate_validity_days}
                    onChange={(e) =>
                      setForm({ ...form, estimate_validity_days: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Default Estimate Terms
                </label>
                <textarea
                  rows={2}
                  value={form.estimate_default_terms}
                  onChange={(e) =>
                    setForm({ ...form, estimate_default_terms: e.target.value })
                  }
                  placeholder="Default terms & conditions for new estimates"
                  className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Default Payment Terms (days)
                </label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  step={1}
                  value={form.default_payment_terms_days}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      default_payment_terms_days: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                />
                <p className="text-[11px] text-[var(--text-muted)]">
                  Due date defaults to issue date + N days
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Financial Year
                </label>
                <AccountingSelect
                  ariaLabel="Financial year start month"
                  value={form.financial_year_start_month}
                  options={FY_OPTIONS}
                  onChange={(val) =>
                    setForm({ ...form, financial_year_start_month: val })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Currency
                </label>
                <div className="opacity-60 pointer-events-none">
                  <AccountingSelect
                    ariaLabel="Currency"
                    value="INR"
                    options={[{ value: "INR", label: "INR (₹)" }]}
                    onChange={() => {}}
                  />
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  More currencies coming soon
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Business State (for GST)
                </label>
                <AccountingSelect
                  ariaLabel="Business state"
                  value={form.business_state}
                  options={STATE_OPTIONS}
                  onChange={(val) => setForm({ ...form, business_state: val })}
                />
                <p className="text-[11px] text-[var(--text-muted)]">
                  Used as default Place of Supply and auto IGST detection
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Books locked up to
                </label>
                <input
                  type="date"
                  value={form.lock_date}
                  disabled={role !== "owner"}
                  onChange={(e) =>
                    setForm({ ...form, lock_date: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] disabled:opacity-60"
                />
                <p className="text-[11px] text-[var(--text-muted)]">
                  Owner only: entries on or before this date cannot be posted or reversed
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Opening balances as of
                </label>
                <input
                  type="date"
                  value={form.opening_balance_date}
                  disabled={role !== "owner"}
                  onChange={(e) =>
                    setForm({ ...form, opening_balance_date: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] disabled:opacity-60"
                />
                <p className="text-[11px] text-[var(--text-muted)]">
                  Owner only: changing this reposts all opening balances to this date.{" "}
                  <Link
                    href="/accounting/accounts/opening-balances"
                    className="text-[#6B5B7B] hover:underline font-medium"
                  >
                    Edit own-account opening balances →
                  </Link>
                </p>
              </div>
            </div>
          </section>

          {/* Payment Reminders (WhatsApp) */}
          <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
            <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Payment Reminders (WhatsApp)
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Min days overdue
                </label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  disabled={role !== "owner"}
                  value={form.reminder_min_days_overdue}
                  onChange={(e) =>
                    setForm({ ...form, reminder_min_days_overdue: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] disabled:opacity-60"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Cooldown (days)
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  disabled={role !== "owner"}
                  value={form.reminder_cooldown_days}
                  onChange={(e) =>
                    setForm({ ...form, reminder_cooldown_days: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] disabled:opacity-60"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Daily cap (1–100)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  disabled={role !== "owner"}
                  value={form.reminder_daily_cap}
                  onChange={(e) =>
                    setForm({ ...form, reminder_daily_cap: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] disabled:opacity-60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Quiet hours start
                </label>
                <input
                  type="time"
                  disabled={role !== "owner"}
                  value={form.reminder_quiet_start}
                  onChange={(e) =>
                    setForm({ ...form, reminder_quiet_start: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] disabled:opacity-60"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Quiet hours end
                </label>
                <input
                  type="time"
                  disabled={role !== "owner"}
                  value={form.reminder_quiet_end}
                  onChange={(e) =>
                    setForm({ ...form, reminder_quiet_end: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] disabled:opacity-60"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Message template
              </label>
              <textarea
                rows={5}
                disabled={role !== "owner"}
                value={form.reminder_template}
                onChange={(e) =>
                  setForm({ ...form, reminder_template: e.target.value })
                }
                className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] disabled:opacity-60"
              />
              <p className="text-[11px] text-[var(--text-muted)]">
                Placeholders:{" "}
                {REMINDER_PLACEHOLDERS.map((p) => `{${p}}`).join(", ")}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Per-invoice line template
              </label>
              <input
                type="text"
                disabled={role !== "owner"}
                value={form.reminder_line_template}
                onChange={(e) =>
                  setForm({ ...form, reminder_line_template: e.target.value })
                }
                className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] disabled:opacity-60"
              />
              <p className="text-[11px] text-[var(--text-muted)]">
                Line placeholders:{" "}
                {REMINDER_LINE_PLACEHOLDERS.map((p) => `{${p}}`).join(", ")}
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Live Preview (sample)
              </div>
              <pre className="p-3 text-xs whitespace-pre-wrap rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-main)]">
                {
                  renderReminderText({
                    template: form.reminder_template,
                    lineTemplate: form.reminder_line_template,
                    customerName: "Acme Traders",
                    businessName: form.business_name || "Our Business",
                    asOfDate: "2026-08-20",
                    invoices: [
                      {
                        id: "1",
                        invoiceNumber: `${form.invoice_prefix || "INV-"}101`,
                        issueDate: "2026-07-01",
                        dueDate: "2026-07-16",
                        duePaise: 12500050,
                        daysOverdue: 35,
                      },
                    ],
                  }).text
                }
              </pre>
            </div>
          </section>

          {/* My Role Card */}
          <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#6B5B7B]" />
                <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  My Role
                </h2>
              </div>
              <span
                className={`px-2.5 py-0.5 text-[11px] font-mono font-bold uppercase tracking-wider rounded-[2px] ${roleBadgeCls}`}
              >
                {role}
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              owner: everything · accountant: create &amp; edit, no deletes or
              settings · staff: view only
            </p>
          </section>

          {/* Counter Billing Manager MPIN */}
          <section className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-main)] flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#6B5B7B]" />
                  <span>Counter Billing Manager MPIN</span>
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Required in Counter Billing whenever someone changes an item&apos;s price at checkout.
                  Default MPIN is <code className="font-mono font-semibold text-[var(--text-main)]">0000</code> until changed.
                </p>
              </div>
              {role === "owner" && mpinStep === "idle" && (
                <button
                  type="button"
                  disabled={mpinBusy}
                  onClick={async () => {
                    setMpinBusy(true);
                    try {
                      const res = await fetch("/api/accounting/settings/mpin/otp", {
                        method: "POST",
                      });
                      const d = (await res.json().catch(() => ({}))) as {
                        success?: boolean;
                        maskedEmail?: string;
                        error?: string;
                      };
                      if (!res.ok || !d.success) {
                        toast.show({
                          title: d.error || "Failed to send OTP",
                          variant: "error",
                        });
                        return;
                      }
                      setMpinMaskedEmail(d.maskedEmail || "your email");
                      setMpinStep("otp_sent");
                      toast.show({
                        title: `Verification code sent to ${d.maskedEmail || "your email"}`,
                      });
                    } finally {
                      setMpinBusy(false);
                    }
                  }}
                  className="px-3.5 py-2 rounded-[2px] border border-[#6B5B7B] bg-[#F4F0F7] dark:bg-[#2C2535] text-[#6B5B7B] dark:text-[#C5B3D9] hover:bg-[#6B5B7B] hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {mpinBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Change MPIN via Email OTP</span>
                </button>
              )}
            </div>

            {role !== "owner" && (
              <p className="text-[11px] text-[var(--text-muted)]">
                Only the business owner can change the Manager MPIN.
              </p>
            )}

            {role === "owner" && mpinStep === "otp_sent" && (
              <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-3">
                <p className="text-xs text-[var(--text-main)]">
                  Enter the 6-digit OTP sent to <strong>{mpinMaskedEmail}</strong> and choose your new 4-digit MPIN.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-[var(--text-muted)]">
                      Email OTP (6 digits)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={mpinOtp}
                      onChange={(e) => setMpinOtp(e.target.value.replace(/\D/g, ""))}
                      placeholder="123456"
                      className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-[var(--text-muted)]">
                      New MPIN (4 digits)
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={newMpin}
                      onChange={(e) => setNewMpin(e.target.value.replace(/\D/g, ""))}
                      placeholder="••••"
                      className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-[var(--text-muted)]">
                      Confirm MPIN
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={confirmMpin}
                      onChange={(e) => setConfirmMpin(e.target.value.replace(/\D/g, ""))}
                      placeholder="••••"
                      className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={mpinBusy}
                    onClick={async () => {
                      if (!/^\d{6}$/.test(mpinOtp)) {
                        toast.show({ title: "Enter the 6-digit email OTP", variant: "error" });
                        return;
                      }
                      if (!/^\d{4}$/.test(newMpin)) {
                        toast.show({ title: "MPIN must be 4 digits", variant: "error" });
                        return;
                      }
                      if (newMpin !== confirmMpin) {
                        toast.show({ title: "MPINs do not match", variant: "error" });
                        return;
                      }
                      setMpinBusy(true);
                      try {
                        const res = await fetch("/api/accounting/settings/mpin", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ otp: mpinOtp, newMpin }),
                        });
                        const d = (await res.json().catch(() => ({}))) as {
                          success?: boolean;
                          error?: string;
                        };
                        if (!res.ok || !d.success) {
                          toast.show({
                            title: d.error || "Could not update MPIN",
                            variant: "error",
                          });
                          return;
                        }
                        toast.show({ title: "Manager MPIN updated successfully." });
                        setMpinStep("idle");
                        setMpinOtp("");
                        setNewMpin("");
                        setConfirmMpin("");
                      } finally {
                        setMpinBusy(false);
                      }
                    }}
                    className="px-3.5 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {mpinBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Verify &amp; Save MPIN</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMpinStep("idle");
                      setMpinOtp("");
                      setNewMpin("");
                      setConfirmMpin("");
                    }}
                    className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Sticky Bottom Action Row */}
          <div className="sticky bottom-0 z-10 p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-xs flex items-center justify-between gap-3">
            <span className="text-[11px] text-[var(--text-muted)]">
              {role !== "owner" || forbiddenLocked
                ? "Read-only: only owners can modify accounting settings."
                : "Changes apply to new invoices and reports."}
            </span>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={handleReset}
                className="px-4 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 min-h-[40px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="submit"
                disabled={saveDisabled}
                className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed min-h-[40px]"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>Save Settings</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </main>
  );
}
