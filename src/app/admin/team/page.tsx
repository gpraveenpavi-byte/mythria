"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Edit, Eye, EyeOff, KeyRound, Plus, Shield, Trash2, Upload, UserPlus, X } from "lucide-react";
import { validateMediaFileClient } from "@/lib/clientMediaValidation";
import { MEDIA_CRITERIA } from "@/lib/mediaCriteria";
import {
  ADMIN_PERMISSION_META,
  AdminPermission,
  BUILTIN_ROLE_LABELS,
  RBAC_MATRIX,
} from "@/lib/rbac";

interface CustomRoleItem {
  id: string;
  name: string;
  description: string | null;
  baseRoles: string[];
  permissions: AdminPermission[];
  _count?: { users: number };
}

interface StaffMember {
  id: string;
  name: string | null;
  email: string | null;
  adminRole: string | null;
  customRoleId?: string | null;
  customRole?: { id: string; name: string; permissions: string[] } | null;
  isActive: boolean;
  lastLoginAt: string | null;
}

const COMBINABLE_BUILTIN_ROLES = [
  "CATALOG_EDITOR",
  "ORDER_OPERATOR",
  "MARKETING",
  "MANAGER",
] as const;

export default function AdminTeamPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [customRoles, setCustomRoles] = useState<CustomRoleItem[]>([]);
  const [newStaff, setNewStaff] = useState({
    name: "",
    email: "",
    password: "",
    roleSelection: "CATALOG_EDITOR", // either built-in enum or "custom:<id>"
  });

  // Custom role builder state
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [roleName, setRoleName] = useState("");
  const [roleDesc, setRoleDesc] = useState("");
  const [selectedBaseRoles, setSelectedBaseRoles] = useState<string[]>([]);
  const [selectedPermissions, setSelectedPermissions] = useState<AdminPermission[]>(["analytics:read"]);
  const [roleSaving, setRoleSaving] = useState(false);
  const [roleError, setRoleError] = useState<string | null>(null);

  // Change staff role modal
  const [roleTargetMember, setRoleTargetMember] = useState<StaffMember | null>(null);
  const [memberRoleSelection, setMemberRoleSelection] = useState("");
  const [memberRoleSaving, setMemberRoleSaving] = useState(false);

  const [settings, setSettings] = useState({
    storeName: "MYTHRIA",
    tagline: "",
    logoUrl: "",
    supportEmail: "",
    supportPhone: "",
    sellerState: "Tamil Nadu",
    sellerGstin: "",
    gstEnabled: false,
    sellerAddress: "",
    freeShippingEnabled: false,
    freeShippingThresholdRupees: "1999",
    flatShippingRupees: "99",
    codEnabled: true,
    codShippingEnabled: false,
    codExtraFeeRupees: "49",
    shippingMode: "MANUAL" as "MANUAL" | "SHIPROCKET",
    announcementText: "COMPLIMENTARY EXPRESS SHIPPING ABOVE ₹1,999 · USE CODE MYTHRIA15 FOR FESTIVE SAVINGS",
    allCatalogLabel: "Shop All",
    searchPlaceholder: "Search linen, Chanderi, kurtas...",
  });
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [pwModalTarget, setPwModalTarget] = useState<StaffMember | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [staffStatusMsg, setStaffStatusMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(
    null
  );

  const load = async () => {
    const [uRes, rRes, sRes, meRes] = await Promise.all([
      fetch("/api/admin/users", { cache: "no-store" }),
      fetch("/api/admin/roles", { cache: "no-store" }),
      fetch("/api/admin/settings", { cache: "no-store" }),
      fetch("/api/auth/me", { cache: "no-store" }),
    ]);
    if (meRes.ok) {
      const me = await meRes.json();
      setCurrentUserId(me.user?.id || null);
    }
    if (uRes.ok) setStaff((await uRes.json()).staff || []);
    if (rRes.ok) setCustomRoles((await rRes.json()).customRoles || []);
    if (sRes.ok) {
      const s = (await sRes.json()).settings;
      if (s) {
        const theme = (s.themeConfig as Record<string, unknown>) || {};
        setSettings({
          storeName: s.storeName || "MYTHRIA",
          tagline: s.tagline || "",
          logoUrl: s.logoUrl || "",
          supportEmail: s.supportEmail || "",
          supportPhone: s.supportPhone || "",
          sellerState: s.sellerState || "Tamil Nadu",
          sellerGstin: s.sellerGstin || "",
          gstEnabled: Boolean(theme.gstEnabled),
          sellerAddress: s.sellerAddress || "",
          freeShippingEnabled: Boolean(theme.freeShippingEnabled),
          freeShippingThresholdRupees: String((s.freeShippingThresholdPaise ?? 199900) / 100),
          flatShippingRupees: String((s.flatShippingPaise ?? 9900) / 100),
          codEnabled: Boolean(s.codEnabled),
          codShippingEnabled: Boolean(theme.codShippingEnabled),
          codExtraFeeRupees:
            typeof theme.codExtraFeeRupees === "number"
              ? String(theme.codExtraFeeRupees)
              : "49",
          shippingMode: theme.shippingMode === "SHIPROCKET" ? "SHIPROCKET" : "MANUAL",
          announcementText:
            typeof theme.announcementText === "string" && theme.announcementText
              ? theme.announcementText
              : "COMPLIMENTARY EXPRESS SHIPPING ABOVE ₹1,999 · USE CODE MYTHRIA15 FOR FESTIVE SAVINGS",
          allCatalogLabel:
            typeof theme.allCatalogLabel === "string" && theme.allCatalogLabel
              ? theme.allCatalogLabel
              : "Shop All",
          searchPlaceholder:
            typeof theme.searchPlaceholder === "string" && theme.searchPlaceholder
              ? theme.searchPlaceholder
              : "Search linen, Chanderi, kurtas...",
        });
      }
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const isCustom = newStaff.roleSelection.startsWith("custom:");
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newStaff.name,
        email: newStaff.email,
        password: newStaff.password,
        adminRole: isCustom ? null : newStaff.roleSelection,
        customRoleId: isCustom ? newStaff.roleSelection.replace("custom:", "") : null,
      }),
    });
    if (res.ok) {
      setNewStaff({ name: "", email: "", password: "", roleSelection: "CATALOG_EDITOR" });
      await load();
    } else {
      const err = await res.json();
      alert(err.error || "Could not add staff");
    }
  };

  const openRoleBuilder = (existing?: CustomRoleItem) => {
    setRoleError(null);
    if (existing) {
      setEditingRoleId(existing.id);
      setRoleName(existing.name);
      setRoleDesc(existing.description || "");
      setSelectedBaseRoles(existing.baseRoles || []);
      setSelectedPermissions(existing.permissions || ["analytics:read"]);
    } else {
      setEditingRoleId(null);
      setRoleName("");
      setRoleDesc("");
      setSelectedBaseRoles([]);
      setSelectedPermissions(["analytics:read"]);
    }
    setRoleModalOpen(true);
  };

  const toggleCombineBaseRole = (roleKey: (typeof COMBINABLE_BUILTIN_ROLES)[number]) => {
    const isAdding = !selectedBaseRoles.includes(roleKey);
    const nextBases = isAdding
      ? [...selectedBaseRoles, roleKey]
      : selectedBaseRoles.filter((r) => r !== roleKey);
    setSelectedBaseRoles(nextBases);

    if (isAdding) {
      const merged = new Set<AdminPermission>(selectedPermissions);
      for (const p of RBAC_MATRIX[roleKey]) merged.add(p);
      setSelectedPermissions(Array.from(merged));
    } else {
      const recomputed = new Set<AdminPermission>(["analytics:read"]);
      for (const b of nextBases) {
        for (const p of RBAC_MATRIX[b as keyof typeof RBAC_MATRIX] || []) recomputed.add(p);
      }
      setSelectedPermissions(Array.from(recomputed));
    }
  };

  const handleSaveCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoleError(null);
    setRoleSaving(true);
    try {
      const res = await fetch("/api/admin/roles", {
        method: editingRoleId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingRoleId ? { id: editingRoleId } : {}),
          name: roleName,
          description: roleDesc,
          baseRoles: selectedBaseRoles,
          permissions: selectedPermissions,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRoleError(data.error || "Could not save custom role.");
      } else {
        setRoleModalOpen(false);
        setStaffStatusMsg({
          kind: "ok",
          text: `Saved custom role "${data.role.name}".`,
        });
        await load();
      }
    } finally {
      setRoleSaving(false);
    }
  };

  const handleChangeMemberRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleTargetMember) return;
    setMemberRoleSaving(true);
    try {
      const isCustom = memberRoleSelection.startsWith("custom:");
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: roleTargetMember.id,
          adminRole: isCustom ? null : memberRoleSelection,
          customRoleId: isCustom ? memberRoleSelection.replace("custom:", "") : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStaffStatusMsg({ kind: "err", text: data.error || "Could not change role." });
      } else {
        setStaffStatusMsg({
          kind: "ok",
          text: `Updated role for ${roleTargetMember.name || roleTargetMember.email}.`,
        });
        setRoleTargetMember(null);
        await load();
      }
    } finally {
      setMemberRoleSaving(false);
    }
  };

  const generateTempPassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$";
    let pwd = "";
    for (let i = 0; i < 12; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewPassword(pwd);
    setConfirmPassword(pwd);
    setShowPassword(true);
  };

  const handleResetStaffPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwModalTarget) return;
    if (newPassword.length < 8) {
      setStaffStatusMsg({ kind: "err", text: "Password must be at least 8 characters." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStaffStatusMsg({ kind: "err", text: "Passwords do not match." });
      return;
    }

    setPwSaving(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: pwModalTarget.id,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStaffStatusMsg({ kind: "err", text: data.error || "Could not change password." });
      } else {
        setStaffStatusMsg({
          kind: "ok",
          text: `Password updated for ${pwModalTarget.name || pwModalTarget.email}. Active sessions were invalidated.`,
        });
        setPwModalTarget(null);
        setNewPassword("");
        setConfirmPassword("");
        setShowPassword(false);
      }
    } finally {
      setPwSaving(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storeName: settings.storeName,
        tagline: settings.tagline,
        logoUrl: settings.logoUrl || null,
        supportEmail: settings.supportEmail,
        supportPhone: settings.supportPhone,
        sellerState: settings.sellerState,
        sellerGstin: settings.sellerGstin,
        gstEnabled: settings.gstEnabled,
        sellerAddress: settings.sellerAddress,
        freeShippingEnabled: settings.freeShippingEnabled,
        freeShippingThresholdRupees: Number(settings.freeShippingThresholdRupees || 0),
        flatShippingRupees: Number(settings.flatShippingRupees || 0),
        codEnabled: settings.codEnabled,
        codShippingEnabled: settings.codShippingEnabled,
        codExtraFeeRupees: Number(settings.codExtraFeeRupees || 0),
        shippingMode: settings.shippingMode,
        announcementText: settings.announcementText,
        allCatalogLabel: settings.allCatalogLabel,
        searchPlaceholder: settings.searchPlaceholder,
      }),
    });
    if (res.ok) {
      setSavedMsg("Store settings updated successfully.");
      setTimeout(() => setSavedMsg(null), 3000);
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-mythria-stone pb-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-mythria-gold">
          RBAC & BRAND CONFIGURATION
        </p>
        <h1 className="font-editorial text-4xl font-medium">Team Roles & Store Settings</h1>
      </div>

      {/* RBAC Team Section */}
      <div className="grid gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleCreateStaff}
          className="lg:col-span-5 rounded-lg border border-mythria-stone bg-white p-6 space-y-3 text-xs h-fit"
        >
          <h2 className="flex items-center gap-1.5 font-bold uppercase tracking-wider">
            <UserPlus className="h-4 w-4" /> Invite Employee / Staff
          </h2>
          <input
            required
            placeholder="Full Name"
            value={newStaff.name}
            onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
            className="w-full rounded border border-mythria-stone px-3 py-2"
          />
          <input
            required
            type="email"
            placeholder="Work Email"
            value={newStaff.email}
            onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
            className="w-full rounded border border-mythria-stone px-3 py-2"
          />
          <input
            required
            type="password"
            minLength={8}
            placeholder="Initial Password (min 8 chars)"
            value={newStaff.password}
            onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
            className="w-full rounded border border-mythria-stone px-3 py-2"
          />
          <select
            value={newStaff.roleSelection}
            onChange={(e) => setNewStaff({ ...newStaff, roleSelection: e.target.value })}
            className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
          >
            <optgroup label="Built-In Roles">
              <option value="MANAGER">Manager (Catalog, Orders, Promos)</option>
              <option value="CATALOG_EDITOR">Catalog Editor (Products & Categories)</option>
              <option value="ORDER_OPERATOR">Order Operator (Fulfillment & Returns)</option>
              <option value="MARKETING">Marketing (Banners & Festival Offers)</option>
              <option value="SUPER_ADMIN">Super Admin (Full Control)</option>
            </optgroup>
            {customRoles.length > 0 && (
              <optgroup label="Custom Combined Roles">
                {customRoles.map((cr) => (
                  <option key={cr.id} value={`custom:${cr.id}`}>
                    {cr.name} ({cr.permissions.length} permissions)
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <button
            type="submit"
            className="w-full rounded bg-mythria-obsidian py-2.5 font-semibold uppercase tracking-widest text-white"
          >
            Create Staff Account
          </button>
        </form>

        <div className="lg:col-span-7 overflow-x-auto rounded-lg border border-mythria-stone bg-white">
          {staffStatusMsg && (
            <div
              className={`border-b px-4 py-2.5 text-xs font-medium flex items-center justify-between ${
                staffStatusMsg.kind === "ok"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-red-200 bg-red-50 text-red-900"
              }`}
            >
              <span>{staffStatusMsg.text}</span>
              <button
                type="button"
                onClick={() => setStaffStatusMsg(null)}
                className="text-[11px] opacity-70 hover:opacity-100"
              >
                Dismiss
              </button>
            </div>
          )}
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-mythria-stone bg-mythria-sand/60">
                <th className="p-3">Team Member</th>
                <th className="p-3">Role</th>
                <th className="p-3">Last Login</th>
                <th className="p-3 text-right">Access &amp; Security</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mythria-stone/50">
              {staff.map((m) => {
                const isSelf = currentUserId === m.id;
                return (
                  <tr key={m.id}>
                    <td className="p-3">
                      <p className="font-bold">
                        {m.name}{" "}
                        {isSelf && (
                          <span className="ml-1 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                            You
                          </span>
                        )}
                      </p>
                      <p className="text-mythria-muted">{m.email}</p>
                    </td>
                    <td className="p-3">
                      <span className="inline-flex items-center gap-1 rounded bg-mythria-sand px-2 py-0.5 text-[10px] font-bold">
                        <Shield className="h-3 w-3 text-mythria-gold" />
                        {m.customRole ? m.customRole.name : m.adminRole}
                      </span>
                      {m.customRole && (
                        <span className="mt-1 block text-[10px] text-mythria-muted">
                          Custom ({m.customRole.permissions.length} permissions)
                        </span>
                      )}
                    </td>
                    <td className="p-3">
                      {m.lastLoginAt ? new Date(m.lastLoginAt).toLocaleDateString("en-IN") : "Never"}
                    </td>
                    <td className="p-3 text-right">
                      {isSelf ? (
                        <span className="text-[11px] text-stone-400">Current Session</span>
                      ) : (
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setRoleTargetMember(m);
                              setMemberRoleSelection(
                                m.customRoleId
                                  ? `custom:${m.customRoleId}`
                                  : m.adminRole || "MANAGER"
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded border border-stone-300 bg-white px-2.5 py-1 text-[10px] font-semibold text-stone-800 hover:bg-stone-50"
                            title="Assign built-in or combined custom role"
                          >
                            <Shield className="h-3 w-3 text-mythria-gold" />
                            Change Role
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPwModalTarget(m);
                              setNewPassword("");
                              setConfirmPassword("");
                              setShowPassword(false);
                              setStaffStatusMsg(null);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-stone-300 bg-white px-2.5 py-1 text-[10px] font-semibold text-stone-800 hover:bg-stone-50"
                            title="Change password for this staff member"
                          >
                            <KeyRound className="h-3 w-3" />
                            Change Password
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await fetch("/api/admin/users", {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ id: m.id, isActive: !m.isActive }),
                              });
                              if (!res.ok) {
                                const err = await res.json();
                                setStaffStatusMsg({
                                  kind: "err",
                                  text: err.error || "Failed to update status",
                                });
                              } else {
                                load();
                              }
                            }}
                            className={`rounded px-2.5 py-1 text-[10px] font-bold ${
                              m.isActive
                                ? "bg-mythria-sage text-white"
                                : "bg-mythria-terracotta text-white"
                            }`}
                          >
                            {m.isActive ? "Active" : "Suspended"}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Custom Combined Roles Section */}
      <div className="rounded-lg border border-mythria-stone bg-white p-6 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mythria-stone pb-3">
          <div>
            <h2 className="font-editorial text-2xl font-medium">Custom Combined Roles</h2>
            <p className="text-[11px] text-mythria-muted">
              Super Admin can combine multiple built-in roles (e.g. Catalog Editor + Order Operator + Marketing) or pick exact permissions to create custom staff roles.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openRoleBuilder()}
            className="inline-flex items-center gap-1.5 rounded bg-mythria-obsidian px-4 py-2 font-semibold text-white hover:bg-mythria-charcoal"
          >
            <Plus className="h-3.5 w-3.5" /> Create Combined Role
          </button>
        </div>

        {customRoles.length === 0 ? (
          <p className="rounded border border-dashed border-mythria-stone bg-mythria-ivory/50 p-4 text-center text-mythria-muted">
            No custom combined roles created yet. Click <strong>Create Combined Role</strong> above to merge roles for your staff.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {customRoles.map((cr) => (
              <div
                key={cr.id}
                className="flex flex-col justify-between rounded-lg border border-mythria-stone bg-mythria-ivory/40 p-4 space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-sm text-mythria-obsidian">{cr.name}</p>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold border border-mythria-stone">
                      {cr._count?.users ?? 0} staff
                    </span>
                  </div>
                  {cr.description && (
                    <p className="text-[11px] text-mythria-muted">{cr.description}</p>
                  )}
                  <div className="flex flex-wrap gap-1 pt-1">
                    {cr.permissions.map((perm) => (
                      <span
                        key={perm}
                        className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium border border-mythria-stone/70"
                      >
                        {ADMIN_PERMISSION_META.find((m) => m.key === perm)?.label || perm}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 border-t border-mythria-stone/60 pt-2">
                  <button
                    type="button"
                    onClick={() => openRoleBuilder(cr)}
                    className="inline-flex items-center gap-1 rounded border border-mythria-stone bg-white px-2.5 py-1 text-[10px] font-semibold hover:bg-mythria-sand"
                  >
                    <Edit className="h-3 w-3" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch(`/api/admin/roles?id=${cr.id}`, { method: "DELETE" });
                      const d = await res.json();
                      if (!res.ok) {
                        setStaffStatusMsg({ kind: "err", text: d.error || "Cannot delete role." });
                      } else {
                        load();
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded border border-mythria-stone bg-white px-2.5 py-1 text-[10px] font-semibold text-mythria-terracotta hover:bg-red-50"
                  >
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create / Edit Combined Custom Role Modal */}
      {roleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveCustomRole}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="font-editorial text-2xl font-medium">
                  {editingRoleId ? "Edit Combined Role" : "Create Combined Staff Role"}
                </h3>
                <p className="text-[11px] text-stone-500">
                  Combine existing roles or select specific store modules below.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoleModalOpen(false)}
                className="rounded p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {roleError && (
              <div className="rounded border border-red-200 bg-red-50 p-2.5 font-medium text-red-900">
                {roleError}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold">Role Name *</label>
                <input
                  required
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  placeholder="e.g. Store Ops + Catalog Lead"
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Description (Optional)</label>
                <input
                  value={roleDesc}
                  onChange={(e) => setRoleDesc(e.target.value)}
                  placeholder="e.g. Handles products, inventory, billing & offers"
                  className="w-full rounded border border-mythria-stone px-3 py-2"
                />
              </div>
            </div>

            <div className="rounded-lg border border-mythria-stone bg-mythria-ivory/60 p-3.5 space-y-2">
              <p className="font-bold uppercase tracking-wider text-mythria-obsidian">
                Step 1 (Quick): Combine Existing Roles
              </p>
              <div className="flex flex-wrap gap-2">
                {COMBINABLE_BUILTIN_ROLES.map((rk) => {
                  const active = selectedBaseRoles.includes(rk);
                  return (
                    <button
                      key={rk}
                      type="button"
                      onClick={() => toggleCombineBaseRole(rk)}
                      className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${
                        active
                          ? "border-mythria-obsidian bg-mythria-obsidian text-white"
                          : "border-mythria-stone bg-white text-mythria-charcoal hover:bg-mythria-sand"
                      }`}
                    >
                      {active ? "✓ " : "+ "}
                      {BUILTIN_ROLE_LABELS[rk]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-bold uppercase tracking-wider text-mythria-obsidian">
                Step 2 (Fine-Tune): Permissions Included ({selectedPermissions.length})
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {ADMIN_PERMISSION_META.map((perm) => {
                  const checked = selectedPermissions.includes(perm.key);
                  return (
                    <label
                      key={perm.key}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition ${
                        checked
                          ? "border-mythria-obsidian bg-mythria-ivory/70"
                          : "border-mythria-stone bg-white"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedPermissions((prev) =>
                            checked ? prev.filter((k) => k !== perm.key) : [...prev, perm.key]
                          )
                        }
                        className="mt-0.5"
                      />
                      <div>
                        <p className="font-semibold text-mythria-obsidian">{perm.label}</p>
                        <p className="text-[10px] text-mythria-muted">{perm.description}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-stone-200 pt-3">
              <button
                type="button"
                onClick={() => setRoleModalOpen(false)}
                className="rounded border border-stone-300 px-4 py-2 font-medium text-stone-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={roleSaving}
                className="rounded bg-mythria-obsidian px-5 py-2 font-semibold uppercase tracking-wider text-white disabled:opacity-50"
              >
                {roleSaving ? "Saving..." : editingRoleId ? "Update Role" : "Create Role"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Assign / Change Staff Role Modal */}
      {roleTargetMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleChangeMemberRole}
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="font-editorial text-xl font-medium">Change Staff Role</h3>
                <p className="text-[11px] text-stone-500">
                  {roleTargetMember.name} ({roleTargetMember.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoleTargetMember(null)}
                className="rounded p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block font-semibold">Assign Role</label>
              <select
                value={memberRoleSelection}
                onChange={(e) => setMemberRoleSelection(e.target.value)}
                className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
              >
                <optgroup label="Built-In Roles">
                  <option value="MANAGER">Manager (Catalog, Orders, Promos)</option>
                  <option value="CATALOG_EDITOR">Catalog Editor (Products & Categories)</option>
                  <option value="ORDER_OPERATOR">Order Operator (Fulfillment & Returns)</option>
                  <option value="MARKETING">Marketing (Banners & Festival Offers)</option>
                  <option value="SUPER_ADMIN">Super Admin (Full Control)</option>
                </optgroup>
                {customRoles.length > 0 && (
                  <optgroup label="Custom Combined Roles">
                    {customRoles.map((cr) => (
                      <option key={cr.id} value={`custom:${cr.id}`}>
                        {cr.name} ({cr.permissions.length} permissions)
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div className="flex justify-end gap-2 border-t border-stone-200 pt-3">
              <button
                type="button"
                onClick={() => setRoleTargetMember(null)}
                className="rounded border border-stone-300 px-4 py-2 font-medium text-stone-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={memberRoleSaving}
                className="rounded bg-mythria-obsidian px-4 py-2 font-semibold uppercase tracking-wider text-white disabled:opacity-50"
              >
                {memberRoleSaving ? "Saving..." : "Save Role"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Super Admin Staff Password Reset Modal */}
      {pwModalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleResetStaffPassword}
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="font-editorial text-xl font-medium text-stone-900">
                  Change Staff Password
                </h3>
                <p className="text-[11px] text-stone-500">
                  {pwModalTarget.name} ({pwModalTarget.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPwModalTarget(null)}
                className="rounded p-1 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="font-semibold text-stone-700">New Password (min 8 chars)</label>
                  <button
                    type="button"
                    onClick={generateTempPassword}
                    className="text-[11px] font-semibold text-amber-800 hover:underline"
                  >
                    Generate Strong Password
                  </button>
                </div>
                <div className="relative">
                  <input
                    required
                    minLength={8}
                    type={showPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded border border-stone-300 py-2 pl-3 pr-9 font-mono text-xs"
                    placeholder="Enter new staff password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                  >
                    {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-stone-700">
                  Confirm New Password
                </label>
                <input
                  required
                  minLength={8}
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded border border-stone-300 px-3 py-2 font-mono text-xs"
                  placeholder="Re-enter password"
                />
              </div>

              <p className="rounded bg-amber-50 p-2.5 text-[11px] text-amber-900 border border-amber-200">
                Updating the password immediately signs out {pwModalTarget.name || "this user"} from
                any existing browser or mobile sessions.
              </p>
            </div>

            <div className="flex justify-end gap-2 border-t border-stone-200 pt-3">
              <button
                type="button"
                onClick={() => setPwModalTarget(null)}
                className="rounded border border-stone-300 px-4 py-2 font-medium text-stone-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={pwSaving}
                className="rounded bg-stone-900 px-4 py-2 font-semibold uppercase tracking-wider text-white disabled:opacity-50"
              >
                {pwSaving ? "Saving..." : "Update Password"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Store Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-lg border border-mythria-stone bg-white p-6 space-y-4 text-xs"
      >
        <h2 className="font-editorial text-2xl font-medium">Brand, GST & Shipping Settings</h2>
        {savedMsg && <p className="text-mythria-sage font-semibold">{savedMsg}</p>}
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block font-semibold">Brand Name</label>
            <input
              value={settings.storeName}
              onChange={(e) => setSettings({ ...settings, storeName: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="font-semibold">Logo Image</label>
              <label className="inline-flex cursor-pointer items-center gap-1 font-semibold text-mythria-gold hover:underline">
                <Upload className="h-3 w-3" /> Upload Logo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    setLogoError(null);
                    const check = await validateMediaFileClient(f, "branding-logo");
                    if (!check.valid) {
                      setLogoError(check.error);
                      return;
                    }
                    const fd = new FormData();
                    fd.append("file", f);
                    fd.append("folder", "branding");
                    fd.append("purpose", "branding-logo");
                    const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
                    const data = await res.json();
                    if (res.ok && data.url) setSettings({ ...settings, logoUrl: data.url });
                    else setLogoError(data.error || "Logo upload failed.");
                  }}
                />
              </label>
            </div>
            <div className="flex gap-2">
              <input
                placeholder="Empty = editorial wordmark"
                value={settings.logoUrl}
                onChange={(e) => setSettings({ ...settings, logoUrl: e.target.value })}
                className="flex-1 rounded border border-mythria-stone px-3 py-2"
              />
              {settings.logoUrl && (
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, logoUrl: "" })}
                  className="rounded border border-mythria-stone px-2.5 text-[11px] text-mythria-terracotta"
                >
                  Clear
                </button>
              )}
            </div>
            <p className="mt-1 text-[10px] text-mythria-muted">
              {MEDIA_CRITERIA["branding-logo"].hint}
            </p>
            {logoError && (
              <p className="mt-1 text-[11px] font-semibold text-mythria-terracotta">{logoError}</p>
            )}
            {settings.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={settings.logoUrl} alt="Logo preview" className="mt-2 h-8 object-contain" />
            )}
          </div>
          <div>
            <label className="mb-1 block font-semibold">Brand Tagline</label>
            <input
              value={settings.tagline}
              onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Support Email</label>
            <input
              type="email"
              value={settings.supportEmail}
              onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Support Phone / WhatsApp</label>
            <input
              value={settings.supportPhone}
              onChange={(e) => setSettings({ ...settings, supportPhone: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2 rounded border border-mythria-stone bg-mythria-ivory/60 p-3.5 space-y-2">
            <label className="flex items-center gap-2 font-semibold text-mythria-obsidian cursor-pointer">
              <input
                type="checkbox"
                checked={settings.gstEnabled}
                onChange={(e) => setSettings({ ...settings, gstEnabled: e.target.checked })}
              />
              GST Billing Enabled (Issue GST Tax Invoices)
            </label>
            <p className="text-[11px] text-mythria-muted">
              Keep this OFF before receiving your GSTIN so customer bills and packing slips print cleanly as <strong>Retail Invoices</strong> without GSTIN or CGST/SGST. Turn it ON and enter your GSTIN once registered.
            </p>
            {settings.gstEnabled && (
              <div className="pt-1">
                <label className="mb-1 block font-semibold">Seller GSTIN</label>
                <input
                  value={settings.sellerGstin}
                  placeholder="e.g. 33AABCM1234F1Z5"
                  onChange={(e) => setSettings({ ...settings, sellerGstin: e.target.value })}
                  className="w-full rounded border border-mythria-stone bg-white px-3 py-2"
                />
              </div>
            )}
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-semibold">Registered Store Address (Invoice)</label>
            <input
              value={settings.sellerAddress}
              onChange={(e) => setSettings({ ...settings, sellerAddress: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Origin State (for CGST/IGST)</label>
            <input
              value={settings.sellerState}
              onChange={(e) => setSettings({ ...settings, sellerState: e.target.value })}
              className="w-full rounded border border-mythria-stone px-3 py-2"
            />
          </div>
          <div className="sm:col-span-3 rounded-lg border border-mythria-stone bg-mythria-ivory/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold uppercase tracking-wider text-mythria-obsidian">
                  Shipping Charges &amp; Cash on Delivery (COD) Settings
                </p>
                <p className="text-[11px] text-mythria-muted">
                  Set standard shipping charges applied to both <strong>Prepaid</strong> &amp; <strong>COD</strong> orders, optionally waive shipping above an order value, and add an extra COD handling fee if needed.
                </p>
              </div>
              <span className="rounded-full bg-mythria-obsidian px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                {settings.freeShippingEnabled
                  ? `₹${settings.flatShippingRupees || 0} (Free ≥ ₹${settings.freeShippingThresholdRupees || 0})`
                  : `₹${settings.flatShippingRupees || 0} Flat Shipping`}
              </span>
            </div>

            <div className="grid gap-3 rounded border border-mythria-stone bg-white p-3.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-semibold">
                  Standard / Prepaid Shipping Charge (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.flatShippingRupees}
                  onChange={(e) =>
                    setSettings({ ...settings, flatShippingRupees: e.target.value })
                  }
                  className="w-full rounded border border-mythria-stone px-3 py-2 font-semibold"
                />
                <p className="mt-1 text-[10px] text-mythria-muted">
                  Set 0 for free shipping everywhere, or edit (e.g. 79 or 99).
                </p>
              </div>

              <div className="flex items-start pt-5">
                <label className="flex cursor-pointer items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={settings.freeShippingEnabled}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        freeShippingEnabled: e.target.checked,
                      })
                    }
                  />
                  Offer Free Shipping Above Minimum Order
                </label>
              </div>

              {settings.freeShippingEnabled && (
                <div>
                  <label className="mb-1 block font-semibold">Free Shipping Above (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={settings.freeShippingThresholdRupees}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        freeShippingThresholdRupees: e.target.value,
                      })
                    }
                    className="w-full rounded border border-mythria-stone px-3 py-2 font-semibold"
                  />
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex cursor-pointer items-center gap-2 rounded border border-mythria-stone bg-white px-3 py-2.5 font-semibold">
                <input
                  type="checkbox"
                  checked={settings.codEnabled}
                  onChange={(e) => setSettings({ ...settings, codEnabled: e.target.checked })}
                />
                Enable Cash on Delivery (COD) at Checkout
              </label>

              <label className="flex cursor-pointer items-center gap-2 rounded border border-mythria-stone bg-white px-3 py-2.5 font-semibold">
                <input
                  type="checkbox"
                  checked={settings.codShippingEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, codShippingEnabled: e.target.checked })
                  }
                />
                Add Extra COD Handling Charge
              </label>

              {settings.codShippingEnabled && (
                <div className="rounded border border-mythria-stone bg-white px-3 py-2">
                  <label className="mb-1 block text-[11px] font-semibold">
                    Extra COD Fee Added at Checkout (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={settings.codExtraFeeRupees}
                    onChange={(e) =>
                      setSettings({ ...settings, codExtraFeeRupees: e.target.value })
                    }
                    className="w-full rounded border border-mythria-stone px-2.5 py-1.5 font-semibold"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="border-t border-mythria-stone pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-mythria-obsidian">
              Storefront Header &amp; Navigation Labels
            </h3>
            <Link
              href="/admin/categories"
              className="text-xs font-semibold text-mythria-gold hover:underline"
            >
              Edit Main Categories (Men, Women, Ethnic Wear, Accessories) →
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <label className="mb-1 block font-semibold">Top Announcement Bar Text</label>
              <input
                value={settings.announcementText}
                onChange={(e) =>
                  setSettings({ ...settings, announcementText: e.target.value })
                }
                className="w-full rounded border border-mythria-stone px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">All Catalog Nav Label (&quot;Shop All&quot;)</label>
              <input
                value={settings.allCatalogLabel}
                onChange={(e) =>
                  setSettings({ ...settings, allCatalogLabel: e.target.value })
                }
                className="w-full rounded border border-mythria-stone px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold">Search Bar Placeholder Text</label>
              <input
                value={settings.searchPlaceholder}
                onChange={(e) =>
                  setSettings({ ...settings, searchPlaceholder: e.target.value })
                }
                className="w-full rounded border border-mythria-stone px-3 py-2"
              />
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-mythria-stone bg-mythria-ivory/60 p-4 space-y-2.5">
          <p className="font-bold uppercase tracking-wider text-mythria-obsidian">
            Shipping &amp; Courier Dispatch Mode
          </p>
          <p className="text-[11px] text-mythria-muted">
            Start with manual self-dispatch while order volume is low, and switch to Shiprocket 1-click pickup when you reach 50+ orders/day.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label
              className={`cursor-pointer rounded-lg border p-3 transition ${
                settings.shippingMode === "MANUAL"
                  ? "border-mythria-obsidian bg-white shadow-sm"
                  : "border-mythria-stone bg-white/50"
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                <input
                  type="radio"
                  name="shippingMode"
                  checked={settings.shippingMode === "MANUAL"}
                  onChange={() => setSettings({ ...settings, shippingMode: "MANUAL" })}
                />
                Manual Courier Dispatch (Current Store Stage)
              </div>
              <p className="mt-1 pl-5 text-[11px] text-mythria-muted">
                Print packing slip &amp; shipping label in Billing/Orders, hand over parcel at BlueDart/DTDC/India Post office, and save Tracking AWB manually.
              </p>
            </label>

            <label
              className={`cursor-pointer rounded-lg border p-3 transition ${
                settings.shippingMode === "SHIPROCKET"
                  ? "border-mythria-obsidian bg-white shadow-sm"
                  : "border-mythria-stone bg-white/50"
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                <input
                  type="radio"
                  name="shippingMode"
                  checked={settings.shippingMode === "SHIPROCKET"}
                  onChange={() => setSettings({ ...settings, shippingMode: "SHIPROCKET" })}
                />
                Shiprocket Automated API (50+ Orders/Day Scale)
              </div>
              <p className="mt-1 pl-5 text-[11px] text-mythria-muted">
                Enables live Shiprocket order creation &amp; instant pickup AWB generation via SHIPROCKET_EMAIL &amp; SHIPROCKET_PASSWORD env keys.
              </p>
            </label>
          </div>
        </div>

        <button
          type="submit"
          className="rounded bg-mythria-obsidian px-6 py-2.5 font-semibold uppercase tracking-widest text-white"
        >
          Save Store Settings
        </button>
      </form>
    </div>
  );
}
