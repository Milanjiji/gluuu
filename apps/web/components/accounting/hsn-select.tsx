"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { searchHsnCodes, type HsnCodeEntry } from "@/lib/accounting/hsn-codes";

interface HsnSelectProps {
  value: string;
  onChange: (code: string) => void;
  onSelectEntry?: (entry: HsnCodeEntry) => void;
  placeholder?: string;
  disabled?: boolean;
}

export default function HsnSelect({
  value,
  onChange,
  onSelectEntry,
  placeholder = "Search HSN / SAC or type code...",
  disabled = false,
}: HsnSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const matches = useMemo(() => searchHsnCodes(query), [query]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const openDropdown = () => {
    if (disabled) return;
    setOpen(true);
    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);
  };

  return (
    <div ref={rootRef} className="relative">
      <div className="flex items-stretch">
        <input
          type="text"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          onFocus={openDropdown}
          placeholder={placeholder}
          className="w-full px-2.5 py-1.5 text-sm rounded-l-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B] font-mono disabled:opacity-60"
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => (open ? setOpen(false) : openDropdown())}
          className="px-2 border border-l-0 border-[var(--border-subtle)] rounded-r-[2px] bg-[var(--bg-elevated)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer disabled:opacity-60"
          aria-label="Browse HSN / SAC codes"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+2px)] z-50 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg p-1">
          <div className="relative mb-1">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search e.g. rice, milk, electronics, 8517..."
              className="w-full pl-7 pr-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
            />
          </div>

          <div className="max-h-56 overflow-y-auto space-y-0.5">
            {matches.length === 0 ? (
              <div className="px-2.5 py-2 text-xs text-[var(--text-muted)]">
                No preset matches. You can type any custom HSN/SAC code directly above.
              </div>
            ) : (
              matches.map((entry) => {
                const selected = value.trim() === entry.code;
                return (
                  <button
                    key={`${entry.kind}-${entry.code}`}
                    type="button"
                    onClick={() => {
                      onChange(entry.code);
                      onSelectEntry?.(entry);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[2px] text-left transition-colors cursor-pointer ${
                      selected
                        ? "bg-[#6B5B7B]/15 text-[#6B5B7B]"
                        : "text-[var(--text-main)] hover:bg-[#6B5B7B]/10 hover:text-[#6B5B7B]"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="font-mono text-xs font-semibold mr-2">{entry.code}</span>
                      <span className="text-xs text-[var(--text-muted)]">{entry.description}</span>
                    </span>
                    <span className="shrink-0 px-1.5 py-0.5 text-[10px] font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)]">
                      {entry.gstRate}% GST
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
