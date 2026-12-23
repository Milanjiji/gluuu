"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Trash2, X } from "lucide-react";
import { isInvoiceOverdue } from "@/components/accounting/format";

export type InvoiceStatus =
  | "draft"
  | "sent"
  | "partially_paid"
  | "paid"
  | "cancelled";

export function InvoiceStatusBadge({
  status,
  dueDate,
}: {
  status: string;
  dueDate?: string | null;
}) {
  const overdue = isInvoiceOverdue(status, dueDate);
  const displayKey = overdue ? "overdue" : status;

  const clsMap: Record<string, string> = {
    draft: "bg-[var(--bg-elevated)] text-[var(--text-muted)]",
    sent: "bg-[#6B5B7B]/10 text-[#6B5B7B]",
    partially_paid: "bg-[#F2C14E]/20 text-[#B8891B]",
    paid: "bg-emerald-500/10 text-emerald-600",
    overdue: "bg-rose-500/10 text-rose-600",
    cancelled: "bg-rose-600/10 text-rose-600 line-through",
  };

  const labelMap: Record<string, string> = {
    draft: "Draft",
    sent: "Sent",
    partially_paid: "Partially Paid",
    paid: "Paid",
    overdue: "Overdue",
    cancelled: "Cancelled",
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-[2px] text-[10px] uppercase font-mono font-medium tracking-wider ${
        clsMap[displayKey] || clsMap.draft
      }`}
    >
      {labelMap[displayKey] || displayKey}
    </span>
  );
}

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

export function AccountingSelect<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  disabled,
}: {
  value: T;
  options: SelectOption<T>[];
  onChange: (val: T) => void;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDocMouseDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const current = options.find((o) => o.value === value);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B] transition-colors text-left ${
          disabled
            ? "opacity-60 cursor-not-allowed"
            : "hover:border-[#6B5B7B] cursor-pointer"
        }`}
      >
        <span className="truncate">{current?.label || "Select..."}</span>
        <ChevronDown
          className={`w-4 h-4 text-[var(--text-muted)] transition-transform duration-150 shrink-0 ${
            open ? "rotate-180 text-[#6B5B7B]" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          onWheel={(e) => {
            const el = e.currentTarget;
            const atTop = el.scrollTop <= 0 && e.deltaY < 0;
            const atBottom =
              el.scrollTop + el.clientHeight >= el.scrollHeight - 1 && e.deltaY > 0;
            if (atTop || atBottom || el.scrollHeight <= el.clientHeight) {
              e.preventDefault();
            }
          }}
          className="absolute left-0 right-0 top-full mt-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-lg p-1 z-50 animate-pop-in space-y-0.5 max-h-52 overflow-y-auto overscroll-contain"
        >
          {options.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-2.5 py-1.5 text-xs rounded-[2px] cursor-pointer flex items-center justify-between transition-colors duration-100 text-left ${
                  selected
                    ? "bg-[#6B5B7B]/15 text-[#6B5B7B] font-semibold"
                    : "hover:bg-[#6B5B7B]/10 hover:text-[#6B5B7B] text-[var(--text-main)]"
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {selected && <Check className="w-3.5 h-3.5 text-[#6B5B7B] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DeleteConfirmModal({
  open,
  title,
  description,
  deleting,
  confirmLabel = "Delete",
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  deleting: boolean;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !deleting) onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, deleting, onCancel]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-pop-in">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md bg-[var(--bg-surface)] rounded-[2px] border border-[var(--border-subtle)] shadow-2xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <h3 className="text-sm font-bold text-[var(--text-main)]">{title}</h3>
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="p-1 rounded-[2px] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)]/40 transition-colors cursor-pointer disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--text-muted)] leading-relaxed">{description}</p>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={onConfirm}
            className="px-4 py-2 text-xs font-medium rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            {deleting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Deleting...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" />
                <span>{confirmLabel}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
