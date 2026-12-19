"use client";

import React, { useState } from "react";
import { Edit2, MapPin, Plus, X } from "lucide-react";

export interface StoreLocationItem {
  id: string;
  name: string;
  city: string;
  state: string;
  address?: string | null;
  phone?: string | null;
  isDefault?: boolean;
}

interface StoreCitySelectorProps {
  stores: StoreLocationItem[];
  selectedStoreId: string;
  onChangeStoreId: (id: string) => void;
  onStoreAdded: (store: StoreLocationItem) => void;
  onStoreUpdated?: (store: StoreLocationItem) => void;
  label?: string;
}

export function StoreCitySelector({
  stores,
  selectedStoreId,
  onChangeStoreId,
  onStoreAdded,
  onStoreUpdated,
  label = "Offline Store City / Location",
}: StoreCitySelectorProps) {
  const [panelMode, setPanelMode] = useState<"closed" | "add" | "edit">("closed");
  const [city, setCity] = useState("");
  const [name, setName] = useState("");
  const [stateName, setStateName] = useState("Tamil Nadu");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const selectedStore = stores.find((s) => s.id === selectedStoreId);

  const openAdd = () => {
    setErrMsg(null);
    setCity("");
    setName("");
    setStateName("Tamil Nadu");
    setAddress("");
    setPhone("");
    setPanelMode((m) => (m === "add" ? "closed" : "add"));
  };

  const openEdit = () => {
    if (!selectedStore) return;
    setErrMsg(null);
    setCity(selectedStore.city);
    setName(selectedStore.name);
    setStateName(selectedStore.state || "Tamil Nadu");
    setAddress(selectedStore.address || "");
    setPhone(selectedStore.phone || "");
    setPanelMode((m) => (m === "edit" ? "closed" : "edit"));
  };

  const handleSave = async () => {
    const cleanCity = city.trim();
    if (cleanCity.length < 2) {
      setErrMsg("Enter a valid city name.");
      return;
    }
    setSaving(true);
    setErrMsg(null);
    try {
      if (panelMode === "edit" && selectedStore) {
        const res = await fetch("/api/admin/stores", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: selectedStore.id,
            city: cleanCity,
            name: name.trim() || `${cleanCity} Store`,
            state: stateName.trim() || "Tamil Nadu",
            address: address.trim() || null,
            phone: phone.trim() || null,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not update store");
        onStoreUpdated?.(data.store);
        onStoreAdded(data.store);
        setPanelMode("closed");
      } else {
        const res = await fetch("/api/admin/stores", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            city: cleanCity,
            name: name.trim() || `${cleanCity} Store`,
            state: stateName.trim() || "Tamil Nadu",
            address: address.trim() || undefined,
            phone: phone.trim() || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not add city");
        onStoreAdded(data.store);
        onChangeStoreId(data.store.id);
        setPanelMode("closed");
      }
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "Could not save store details.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-stone-700">
          <MapPin className="h-3.5 w-3.5 text-amber-800" />
          {label}
        </label>
        <div className="flex items-center gap-3">
          {selectedStore && (
            <button
              type="button"
              onClick={openEdit}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-700 hover:underline"
            >
              {panelMode === "edit" ? <X className="h-3 w-3" /> : <Edit2 className="h-3 w-3" />}
              {panelMode === "edit" ? "Close Edit" : "Edit Store Details"}
            </button>
          )}
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 hover:underline"
          >
            {panelMode === "add" ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
            {panelMode === "add" ? "Cancel" : "Add City / Store"}
          </button>
        </div>
      </div>

      <select
        value={selectedStoreId}
        onChange={(e) => {
          onChangeStoreId(e.target.value);
          setPanelMode("closed");
        }}
        className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-900 focus:border-stone-900 focus:outline-none"
      >
        {stores.map((s) => (
          <option key={s.id} value={s.id}>
            {s.city} — {s.name}
          </option>
        ))}
      </select>

      {selectedStore && (selectedStore.address || selectedStore.phone) && panelMode === "closed" && (
        <p className="text-[11px] text-stone-500">
          {selectedStore.address ? `${selectedStore.address} · ` : ""}
          {selectedStore.phone || ""}
        </p>
      )}

      {panelMode !== "closed" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-900">
            {panelMode === "edit" ? `Edit ${selectedStore?.city} Store Details` : "Add New City / Store Branch"}
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City (e.g. Coimbatore)"
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Branch Name"
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              placeholder="State (e.g. Tamil Nadu)"
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Store Street Address (optional)"
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Store Phone (optional)"
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
          {errMsg && <p className="text-[11px] font-medium text-red-700">{errMsg}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPanelMode("closed")}
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-[11px] font-medium text-stone-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="rounded-lg bg-stone-900 px-3.5 py-1.5 text-[11px] font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
            >
              {saving
                ? "Saving..."
                : panelMode === "edit"
                ? "Save Store Changes"
                : "Save City & Select"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
