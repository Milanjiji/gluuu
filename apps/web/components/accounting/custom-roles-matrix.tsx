"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Shield, Plus, Save, Trash2 } from "lucide-react";
import {
  PERMISSION_FEATURES,
  buildEmptyPermissions,
  type CustomRoleRecord,
  type PermissionMap,
} from "@/lib/accounting/custom-roles-schema";

function PermissionToggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-[2px] border transition-colors duration-150 ${
        checked
          ? "bg-[#6B5B7B] border-[#6B5B7B]"
          : "bg-transparent border-[#E3E0E8] dark:border-[#373440]"
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 rounded-[2px] transition-transform duration-150 ${
          checked
            ? "translate-x-4 bg-[#F2C14E]"
            : "translate-x-0.5 bg-[#6B5B7B]/40"
        }`}
      />
    </button>
  );
}

export function CustomRolesMatrix({
  embedded = false,
  onSelectRole,
}: {
  embedded?: boolean;
  onSelectRole?: (role: CustomRoleRecord | null) => void;
} = {}) {
  const [roles, setRoles] = useState<CustomRoleRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>("new");
  const [name, setName] = useState("");
  const [permissions, setPermissions] = useState<PermissionMap>(() => buildEmptyPermissions());
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const loadRoles = useCallback(async () => {
    const res = await fetch("/api/team/roles", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { roles?: CustomRoleRecord[] };
      setRoles(data.roles ?? []);
    }
  }, []);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  const selectRole = (id: string) => {
    setSelectedId(id);
    setStatus(null);
    if (id === "new") {
      setName("");
      setPermissions(buildEmptyPermissions());
      onSelectRole?.(null);
      return;
    }
    const found = roles.find((r) => r.id === id);
    if (found) {
      setName(found.name);
      setPermissions(found.permissions);
      onSelectRole?.(found);
    }
  };

  const togglePerm = (featureKey: string, action: "read" | "write" | "delete", val: boolean) => {
    setPermissions((prev) => ({
      ...prev,
      [featureKey]: {
        ...(prev[featureKey] ?? { read: false, write: false, delete: false }),
        [action]: val,
      },
    }));
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setStatus("Please enter a role name.");
      return;
    }
    setSaving(true);
    setStatus(null);
    try {
      const isNew = selectedId === "new";
      const res = await fetch(isNew ? "/api/team/roles" : `/api/team/roles/${selectedId}`, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), permissions }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        role?: CustomRoleRecord;
        error?: string;
      };
      if (!res.ok) {
        setStatus(data.error || "Failed to save role");
        return;
      }
      await loadRoles();
      if (data.role) {
        setSelectedId(data.role.id);
        onSelectRole?.(data.role);
      }
      setStatus("Role saved.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (selectedId === "new") return;
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch(`/api/team/roles/${selectedId}`, { method: "DELETE" });
      if (res.ok) {
        await loadRoles();
        selectRole("new");
        setStatus("Role deleted.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className={
        embedded
          ? "rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-page)]/40 p-3"
          : "mt-6 rounded-[2px] border border-[#E3E0E8] dark:border-[#373440] bg-[var(--bg-surface)] p-4"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#6B5B7B]" />
          <h2 className="text-base font-semibold">Custom Role Permissions</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {roles.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => selectRole(r.id)}
              className={`rounded-[2px] px-2.5 py-1 text-xs font-medium border transition-colors ${
                selectedId === r.id
                  ? "bg-[#6B5B7B] text-white border-[#6B5B7B]"
                  : "border-[#E3E0E8] dark:border-[#373440] hover:bg-[#6B5B7B]/10"
              }`}
            >
              {r.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => selectRole("new")}
            className={`inline-flex items-center gap-1 rounded-[2px] px-2.5 py-1 text-xs font-medium border transition-colors ${
              selectedId === "new"
                ? "bg-[#28282E] text-white border-[#28282E]"
                : "border-[#E3E0E8] dark:border-[#373440] hover:bg-[#6B5B7B]/10"
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            New Role
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Custom role name (e.g. Sales Manager)"
          className="flex-1 min-w-[220px] rounded-[2px] border border-[#E3E0E8] dark:border-[#373440] bg-transparent px-3 py-1.5 text-sm outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
        />
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] px-3.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? "Saving..." : "Save Role"}
        </button>
        {selectedId !== "new" && (
          <button
            type="button"
            disabled={saving}
            onClick={handleDelete}
            className="inline-flex items-center gap-1 rounded-[2px] border border-[#E3E0E8] dark:border-[#373440] hover:bg-red-500/10 text-red-600 px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        )}
      </div>

      {status && <p className="mb-3 text-xs font-medium text-[#6B5B7B]">{status}</p>}

      <div className={`overflow-x-auto rounded-[2px] border border-[#E3E0E8] dark:border-[#373440] ${embedded ? "max-h-60 overflow-y-auto" : ""}`}>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E3E0E8] dark:border-[#373440] bg-[#F4F0F7] dark:bg-[#2C2535]">
            <tr>
              <th className="px-3 py-2 font-semibold">Feature</th>
              <th className="px-3 py-2 font-semibold text-center w-24">Read</th>
              <th className="px-3 py-2 font-semibold text-center w-24">Write</th>
              <th className="px-3 py-2 font-semibold text-center w-24">Delete</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E3E0E8] dark:divide-[#373440]">
            {PERMISSION_FEATURES.map((f) => {
              const p = permissions[f.key] ?? { read: false, write: false, delete: false };
              return (
                <tr key={f.key} className="hover:bg-[#6B5B7B]/5">
                  <td className="px-3 py-2 font-medium">{f.label}</td>
                  <td className="px-3 py-2 text-center">
                    <PermissionToggle
                      checked={p.read}
                      onChange={(v) => togglePerm(f.key, "read", v)}
                      label={`${f.label} Read`}
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <PermissionToggle
                      checked={p.write}
                      onChange={(v) => togglePerm(f.key, "write", v)}
                      label={`${f.label} Write`}
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <PermissionToggle
                      checked={p.delete}
                      onChange={(v) => togglePerm(f.key, "delete", v)}
                      label={`${f.label} Delete`}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
