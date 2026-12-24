"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Download,
  History,
  Layers,
  MapPin,
  Minus,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  Warehouse,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  BRANDS,
  FLOORS,
  FLOOR_MAP,
  PRODUCT_COLORS,
  getColorSwatch,
  getFloorForBrand,
  type FloorId,
} from "@/lib/catalog";
import type { InventorySummary, ItemRecord, StockAction, StockLogRecord } from "@/types";

interface GodownAppProps {
  initialItems: ItemRecord[];
  initialSummary: InventorySummary;
  initialLogs: StockLogRecord[];
}

const DEFAULT_CATEGORIES = [
  "Body & Panels",
  "Brakes",
  "Exhaust & Chrome",
  "Filters",
  "Oils & Fluids",
  "Engine",
  "Electrical",
  "Suspension",
  "General",
];

const UNITS = ["pcs", "set", "kit", "pair", "box", "can", "bottle", "litre"];

function formatRupees(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

function escapeCsv(val: unknown): string {
  const s = String(val ?? "").replace(/"/g, '""');
  return /[",\n\r]/.test(s) ? `"${s}"` : s;
}

export function GodownApp({ initialItems, initialSummary, initialLogs }: GodownAppProps) {
  const [items, setItems] = useState<ItemRecord[]>(initialItems);
  const [summary, setSummary] = useState<InventorySummary>(initialSummary);
  const [logs, setLogs] = useState<StockLogRecord[]>(initialLogs);

  const [floorFilter, setFloorFilter] = useState<"ALL" | FloorId>("ALL");
  const [search, setSearch] = useState("");
  const [colorFilter, setColorFilter] = useState("ALL");
  const [stockFilter, setStockFilter] = useState<"ALL" | "LOW" | "OUT">("ALL");

  // Toast notification
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" } | null>(null);

  // Quick Stock Update modal (Sold / Add Stock)
  const [stockModal, setStockModal] = useState<{
    item: ItemRecord;
    action: "SOLD" | "ADDED";
  } | null>(null);
  const [stockQty, setStockQty] = useState("1");
  const [stockNote, setStockNote] = useState("");
  const [stockError, setStockError] = useState<string | null>(null);
  const [stockSaving, setStockSaving] = useState(false);

  // Add / Edit Item modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ItemRecord | null>(null);
  const [formName, setFormName] = useState("");
  const [formPartNo, setFormPartNo] = useState("");
  const [formBrand, setFormBrand] = useState("Honda");
  const [formFloor, setFormFloor] = useState<FloorId>("1st Floor");
  const [formCategory, setFormCategory] = useState("Body & Panels");
  const [formRack, setFormRack] = useState("Rack 1");
  const [formColor, setFormColor] = useState("Black");
  const [formUnit, setFormUnit] = useState("pcs");
  const [formPrice, setFormPrice] = useState("");
  const [formQty, setFormQty] = useState("0");
  const [formLowAt, setFormLowAt] = useState("4");
  const [formError, setFormError] = useState<string | null>(null);
  const [formSaving, setFormSaving] = useState(false);

  // Activity Log modal
  const [logOpen, setLogOpen] = useState(false);

  function showToast(text: string, tone: "ok" | "err" = "ok") {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3200);
  }

  async function refreshData() {
    const [itemsRes, logsRes] = await Promise.all([fetch("/api/items"), fetch("/api/logs")]);
    if (itemsRes.ok) {
      const data = await itemsRes.json();
      setItems(data.items);
      setSummary(data.summary);
    }
    if (logsRes.ok) {
      const data = await logsRes.json();
      setLogs(data.logs);
    }
  }

  const availableColors = useMemo(() => {
    const set = new Set<string>(items.map((i) => i.color).filter(Boolean));
    return Array.from(set).sort();
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (floorFilter !== "ALL" && item.floor !== floorFilter) return false;
      if (colorFilter !== "ALL" && item.color.toLowerCase() !== colorFilter.toLowerCase()) {
        return false;
      }
      if (stockFilter === "OUT" && item.quantity !== 0) return false;
      if (stockFilter === "LOW" && !(item.quantity > 0 && item.quantity <= item.lowStockAt)) {
        return false;
      }
      if (q) {
        const hay =
          `${item.name} ${item.partNumber} ${item.brand} ${item.floor} ${item.rack} ${item.color} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, floorFilter, colorFilter, stockFilter, search]);

  // Group filtered items by floor so the 1st / 2nd / 3rd floor split is unmistakably clear
  const groupedSections = useMemo(() => {
    const targetFloors =
      floorFilter === "ALL" ? FLOORS : FLOORS.filter((f) => f.id === floorFilter);
    return targetFloors
      .map((floor) => ({
        floor,
        items: filteredItems.filter((item) => item.floor === floor.id),
      }))
      .filter((section) => floorFilter !== "ALL" || section.items.length > 0);
  }, [filteredItems, floorFilter]);

  function openStockModal(item: ItemRecord, action: "SOLD" | "ADDED") {
    setStockModal({ item, action });
    setStockQty("1");
    setStockNote("");
    setStockError(null);
  }

  async function handleStockSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!stockModal) return;
    setStockError(null);

    const qty = Number(stockQty);
    if (!Number.isInteger(qty) || qty <= 0) {
      setStockError("Please enter a valid number greater than 0.");
      return;
    }

    setStockSaving(true);
    try {
      const res = await fetch(`/api/items/${stockModal.item.id}/stock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: stockModal.action,
          quantity: qty,
          note: stockNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStockError(data.error ?? "Could not update stock.");
        return;
      }
      await refreshData();
      const updated = data.item as ItemRecord;
      showToast(
        stockModal.action === "SOLD"
          ? `Sold ${qty} × ${updated.name} (${updated.quantity} left)`
          : `Added ${qty} × ${updated.name} (${updated.quantity} total)`
      );
      setStockModal(null);
    } catch {
      setStockError("Network error. Please try again.");
    } finally {
      setStockSaving(false);
    }
  }

  function openAddItemModal() {
    setEditingItem(null);
    const defaultFloor: FloorId = floorFilter === "ALL" ? "1st Floor" : floorFilter;
    const defaultBrand =
      defaultFloor === "2nd Floor" ? "Hero" : defaultFloor === "3rd Floor" ? "Suzuki" : "Honda";
    setFormName("");
    setFormPartNo("");
    setFormBrand(defaultBrand);
    setFormFloor(defaultFloor);
    setFormCategory("Body & Panels");
    setFormRack("Rack 1");
    setFormColor("Black");
    setFormUnit("pcs");
    setFormPrice("");
    setFormQty("0");
    setFormLowAt("4");
    setFormError(null);
    setItemModalOpen(true);
  }

  function openEditItemModal(item: ItemRecord) {
    setEditingItem(item);
    setFormName(item.name);
    setFormPartNo(item.partNumber);
    setFormBrand(item.brand || "Honda");
    setFormFloor(
      item.floor === "2nd Floor" || item.floor === "3rd Floor" ? item.floor : "1st Floor"
    );
    setFormCategory(item.category);
    setFormRack(item.rack || "Rack 1");
    setFormColor(item.color);
    setFormUnit(item.unit);
    setFormPrice(String(item.price));
    setFormQty(String(item.quantity));
    setFormLowAt(String(item.lowStockAt));
    setFormError(null);
    setItemModalOpen(true);
  }

  function handleBrandChange(nextBrand: string) {
    setFormBrand(nextBrand);
    if (nextBrand !== "Other") {
      setFormFloor(getFloorForBrand(nextBrand));
    }
  }

  async function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSaving(true);
    try {
      const payload = {
        name: formName.trim(),
        partNumber: formPartNo.trim(),
        brand: formBrand.trim(),
        floor: formFloor,
        category: formCategory,
        rack: formRack.trim(),
        color: formColor.trim(),
        unit: formUnit,
        price: Number(formPrice || 0),
        quantity: Number(formQty || 0),
        lowStockAt: Number(formLowAt || 0),
      };

      const res = await fetch(editingItem ? `/api/items/${editingItem.id}` : "/api/items", {
        method: editingItem ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Failed to save item.");
        return;
      }
      await refreshData();
      setItemModalOpen(false);
      showToast(
        editingItem
          ? `Updated "${payload.name}"`
          : `Added "${payload.name}" to ${payload.floor} · ${payload.rack}`
      );
    } catch {
      setFormError("Network error. Please try again.");
    } finally {
      setFormSaving(false);
    }
  }

  async function handleDeleteItem(item: ItemRecord) {
    if (!confirm(`Delete "${item.name}" from ${item.floor} (${item.rack})?`)) return;
    const res = await fetch(`/api/items/${item.id}`, { method: "DELETE" });
    if (!res.ok) {
      showToast("Could not delete item.", "err");
      return;
    }
    await refreshData();
    showToast(`Deleted "${item.name}"`);
  }

  function handleExportCsv() {
    const headers = [
      "Floor",
      "Rack No.",
      "Brand",
      "Item Name",
      "Color",
      "Part Number",
      "Category",
      "Quantity",
      "Unit",
      "Price (INR)",
      "Status",
    ];
    const rows = filteredItems.map((i) => {
      const status =
        i.quantity === 0 ? "Out of Stock" : i.quantity <= i.lowStockAt ? "Low Stock" : "In Stock";
      return [
        i.floor,
        i.rack,
        i.brand,
        i.name,
        i.color,
        i.partNumber,
        i.category,
        i.quantity,
        i.unit,
        i.price,
        status,
      ];
    });
    const csv = [headers, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `godown-stock-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const previewNextQty = stockModal
    ? stockModal.action === "SOLD"
      ? stockModal.item.quantity - (Number(stockQty) || 0)
      : stockModal.item.quantity + (Number(stockQty) || 0)
    : 0;

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* Top Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-slate-950 shadow-sm">
              <Warehouse className="h-5 w-5" strokeWidth={2.4} />
            </div>
            <div>
              <h1 className="text-lg font-extrabold leading-tight tracking-tight text-slate-900">
                Godown Stock
              </h1>
              <p className="text-xs text-slate-500">1st Honda · 2nd Hero · 3rd Suzuki &amp; TVS</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLogOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:text-sm"
            >
              <History className="h-4 w-4" />
              <span className="hidden sm:inline">History</span>
            </button>
            <button
              type="button"
              onClick={openAddItemModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800 sm:px-4 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              Add Item
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6 sm:py-6">
        {/* Toast Message */}
        {toast && (
          <div
            className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold shadow-xl ${
              toast.tone === "ok" ? "bg-slate-900 text-white" : "bg-red-600 text-white"
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            {toast.text}
          </div>
        )}

        {/* 3 Summary Cards */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setStockFilter("ALL")}
            className={`rounded-xl border bg-white p-3.5 text-left shadow-sm transition sm:p-5 ${
              stockFilter === "ALL"
                ? "border-slate-900 ring-1 ring-slate-900"
                : "border-slate-200 hover:border-slate-300"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 sm:text-xs">
                Total Items
              </span>
              <Package className="hidden h-4 w-4 text-slate-400 sm:block" />
            </div>
            <div className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums sm:text-3xl">
              {summary.totalItems}
            </div>
          </button>

          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 shadow-sm sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-800 sm:text-xs">
                Total Stock
              </span>
              <Warehouse className="hidden h-4 w-4 text-amber-600 sm:block" />
            </div>
            <div className="mt-1.5 text-2xl font-extrabold text-amber-950 tabular-nums sm:text-3xl">
              {summary.totalUnits}
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              setStockFilter(stockFilter === "LOW" ? "OUT" : stockFilter === "OUT" ? "ALL" : "LOW")
            }
            className={`rounded-xl border p-3.5 text-left shadow-sm transition sm:p-5 ${
              stockFilter === "LOW" || stockFilter === "OUT"
                ? "border-red-500 bg-red-50 ring-1 ring-red-500"
                : "border-red-200 bg-red-50/40 hover:border-red-300"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-red-700 sm:text-xs">
                Low / Out
              </span>
              <AlertTriangle className="hidden h-4 w-4 text-red-500 sm:block" />
            </div>
            <div className="mt-1.5 text-2xl font-extrabold text-red-900 tabular-nums sm:text-3xl">
              {summary.lowStockCount + summary.outOfStockCount}
            </div>
          </button>
        </div>

        {/* Floor Bifurcation Tabs */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => setFloorFilter("ALL")}
            className={`flex items-center justify-between rounded-xl border px-3.5 py-3 text-left transition ${
              floorFilter === "ALL"
                ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
            }`}
          >
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold sm:text-sm">
                <Layers className="h-4 w-4 opacity-80" />
                All Floors
              </div>
              <div
                className={`mt-0.5 text-[11px] tabular-nums ${
                  floorFilter === "ALL" ? "text-slate-300" : "text-slate-500"
                }`}
              >
                {summary.totalItems} items · {summary.totalUnits} qty
              </div>
            </div>
          </button>

          {FLOORS.map((floor) => {
            const counts = summary.floorCounts.find((c) => c.floor === floor.id);
            const active = floorFilter === floor.id;
            return (
              <button
                key={floor.id}
                type="button"
                onClick={() => setFloorFilter(floor.id)}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-3 text-left transition ${
                  active
                    ? floor.activeTabClass
                    : "border-slate-200 bg-white text-slate-800 hover:border-slate-300"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold sm:text-sm">
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: active ? "#ffffff" : floor.dotColor,
                        opacity: active ? 0.9 : 1,
                      }}
                    />
                    <span className="truncate">{floor.shortLabel}</span>
                  </div>
                  <div
                    className={`mt-0.5 text-[11px] tabular-nums ${
                      active ? "opacity-90" : "text-slate-500"
                    }`}
                  >
                    {counts?.items ?? 0} items · {counts?.units ?? 0} qty
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Search & Filters */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search part name, rack no., color, brand, or part number…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-8 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={colorFilter}
              onChange={(e) => setColorFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            >
              <option value="ALL">All Colors</option>
              {availableColors.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>

            <div className="inline-flex overflow-hidden rounded-lg border border-slate-300 text-xs font-semibold">
              {(["ALL", "LOW", "OUT"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStockFilter(tab)}
                  className={`px-3 py-2 transition ${
                    stockFilter === tab
                      ? "bg-slate-900 text-white"
                      : "bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {tab === "ALL" ? "All" : tab === "LOW" ? "Low" : "Out"}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              title="Export stock list to CSV / Excel"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">CSV</span>
            </button>
          </div>
        </div>

        {/* Grouped Floor Sections */}
        {groupedSections.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-5 py-12 text-center text-sm text-slate-500 shadow-sm">
            No matching items found. Try clearing filters or click <strong>Add Item</strong>.
          </div>
        ) : (
          <div className="space-y-6">
            {groupedSections.map(({ floor, items: floorItems }) => {
              const floorUnits = floorItems.reduce((s, i) => s + i.quantity, 0);
              return (
                <section key={floor.id} className="space-y-3">
                  {/* Floor Section Header */}
                  <div
                    className={`flex items-center justify-between rounded-xl border px-4 py-2.5 ${floor.headerClass}`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-3 w-3 rounded-full"
                        style={{ backgroundColor: floor.dotColor }}
                      />
                      <h2 className="text-sm font-extrabold tracking-tight">{floor.label}</h2>
                    </div>
                    <div className="text-xs font-bold tabular-nums opacity-85">
                      {floorItems.length} item{floorItems.length === 1 ? "" : "s"} · {floorUnits}{" "}
                      units
                    </div>
                  </div>

                  {floorItems.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white px-5 py-10 text-center text-sm text-slate-500">
                      No matching items on {floor.label}.
                    </div>
                  ) : (
                    <>
                      {/* Desktop Table */}
                      <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:block">
                        <table className="w-full text-left text-sm">
                          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                            <tr>
                              <th className="px-4 py-2.5 font-semibold">Rack No.</th>
                              <th className="px-4 py-2.5 font-semibold">Item / Brand / Part #</th>
                              <th className="px-3 py-2.5 font-semibold">Color</th>
                              <th className="px-3 py-2.5 text-right font-semibold">Price</th>
                              <th className="px-4 py-2.5 text-center font-semibold">Stock Left</th>
                              <th className="px-4 py-2.5 text-right font-semibold">Update Stock</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {floorItems.map((item) => {
                              const isOut = item.quantity === 0;
                              const isLow = item.quantity > 0 && item.quantity <= item.lowStockAt;
                              const swatch = getColorSwatch(item.color);
                              return (
                                <tr
                                  key={item.id}
                                  className="hover:bg-slate-50/80"
                                  style={{
                                    borderLeft: swatch
                                      ? `4px solid ${swatch.hex}`
                                      : "4px solid #e2e8f0",
                                  }}
                                >
                                  <td className="px-4 py-3.5 align-middle">
                                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white shadow-sm">
                                      <MapPin className="h-3 w-3 text-amber-400" />
                                      {item.rack || "—"}
                                    </span>
                                  </td>

                                  <td className="px-4 py-3.5">
                                    <div className="font-semibold text-slate-900">{item.name}</div>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                      {item.brand && (
                                        <span className="font-semibold text-slate-700">
                                          {item.brand}
                                        </span>
                                      )}
                                      {item.partNumber && (
                                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                                          {item.partNumber}
                                        </span>
                                      )}
                                      <span className="text-slate-400">{item.category}</span>
                                    </div>
                                  </td>

                                  <td className="px-3 py-3.5">
                                    <ColorBadge color={item.color} />
                                  </td>

                                  <td className="px-3 py-3.5 text-right text-sm font-medium text-slate-800 tabular-nums">
                                    {formatRupees(item.price)}
                                  </td>

                                  <td className="px-4 py-3.5 text-center">
                                    <div
                                      className={`inline-flex min-w-[74px] flex-col items-center rounded-lg px-2.5 py-1 ${
                                        isOut
                                          ? "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200"
                                          : isLow
                                          ? "bg-amber-50 text-amber-900 ring-1 ring-inset ring-amber-200"
                                          : "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200"
                                      }`}
                                    >
                                      <span className="text-base font-extrabold leading-tight tabular-nums">
                                        {item.quantity}
                                      </span>
                                      <span className="text-[10px] font-semibold uppercase leading-tight opacity-80">
                                        {isOut ? "Out" : isLow ? `Low · ${item.unit}` : item.unit}
                                      </span>
                                    </div>
                                  </td>

                                  <td className="px-4 py-3.5">
                                    <div className="flex items-center justify-end gap-2">
                                      <button
                                        type="button"
                                        disabled={item.quantity === 0}
                                        onClick={() => openStockModal(item, "SOLD")}
                                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-rose-500 disabled:bg-slate-200 disabled:text-slate-400"
                                      >
                                        <Minus className="h-3.5 w-3.5" />
                                        Sold
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openStockModal(item, "ADDED")}
                                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-500"
                                      >
                                        <Plus className="h-3.5 w-3.5" />
                                        Add
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => openEditItemModal(item)}
                                        title="Edit item"
                                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                                      >
                                        <Pencil className="h-4 w-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteItem(item)}
                                        title="Delete item"
                                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile Cards */}
                      <div className="space-y-3 md:hidden">
                        {floorItems.map((item) => {
                          const isOut = item.quantity === 0;
                          const isLow = item.quantity > 0 && item.quantity <= item.lowStockAt;
                          const swatch = getColorSwatch(item.color);
                          const fCfg = FLOOR_MAP.get(item.floor);
                          return (
                            <div
                              key={item.id}
                              className="overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                              style={{
                                borderLeft: swatch
                                  ? `5px solid ${swatch.hex}`
                                  : "5px solid #cbd5e1",
                              }}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                                      <MapPin className="h-3 w-3 text-amber-400" />
                                      {item.rack || "No Rack"}
                                    </span>
                                    {fCfg && (
                                      <span
                                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ring-1 ring-inset ${fCfg.badgeClass}`}
                                      >
                                        {fCfg.shortLabel}
                                      </span>
                                    )}
                                    <ColorBadge color={item.color} compact />
                                  </div>

                                  <div className="font-bold text-slate-900">{item.name}</div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                    {item.brand && <span>{item.brand}</span>}
                                    {item.partNumber && (
                                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px]">
                                        {item.partNumber}
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-1 text-xs font-semibold text-slate-700 tabular-nums">
                                    {formatRupees(item.price)} / {item.unit}
                                  </div>
                                </div>

                                <div
                                  className={`shrink-0 rounded-lg px-3 py-1.5 text-center ${
                                    isOut
                                      ? "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200"
                                      : isLow
                                      ? "bg-amber-50 text-amber-900 ring-1 ring-inset ring-amber-200"
                                      : "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200"
                                  }`}
                                >
                                  <div className="text-xl font-extrabold leading-none tabular-nums">
                                    {item.quantity}
                                  </div>
                                  <div className="mt-0.5 text-[10px] font-semibold uppercase">
                                    {isOut ? "Out" : isLow ? "Low" : item.unit}
                                  </div>
                                </div>
                              </div>

                              <div className="mt-3.5 grid grid-cols-[1fr_1fr_auto_auto] gap-2 border-t border-slate-100 pt-3">
                                <button
                                  type="button"
                                  disabled={item.quantity === 0}
                                  onClick={() => openStockModal(item, "SOLD")}
                                  className="flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 py-2.5 text-xs font-bold text-white disabled:bg-slate-200 disabled:text-slate-400"
                                >
                                  <Minus className="h-4 w-4" />
                                  Sold
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openStockModal(item, "ADDED")}
                                  className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2.5 text-xs font-bold text-white"
                                >
                                  <Plus className="h-4 w-4" />
                                  Add Stock
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditItemModal(item)}
                                  className="rounded-lg border border-slate-200 px-2.5 text-slate-500"
                                  aria-label="Edit item"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteItem(item)}
                                  className="rounded-lg border border-slate-200 px-2.5 text-slate-500"
                                  aria-label="Delete item"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </main>

      {/* Quick Sold / Add Stock Modal */}
      {stockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {stockModal.action === "SOLD" ? "Mark Item Sold" : "Add Stock"}
                </h2>
                <p className="text-xs text-slate-500">
                  {stockModal.item.name} · {stockModal.item.floor} ({stockModal.item.rack})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStockModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleStockSubmit} className="space-y-4 p-5">
              {stockError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {stockError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  How many {stockModal.item.unit}{" "}
                  {stockModal.action === "SOLD" ? "sold?" : "to add?"}
                </label>
                <input
                  type="number"
                  min={1}
                  max={stockModal.action === "SOLD" ? stockModal.item.quantity : undefined}
                  step={1}
                  autoFocus
                  required
                  value={stockQty}
                  onChange={(e) => setStockQty(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-center text-2xl font-extrabold tabular-nums focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
                <div className="mt-2.5 grid grid-cols-4 gap-2">
                  {(stockModal.action === "SOLD" ? [1, 2, 3, 5] : [1, 5, 10, 20]).map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={stockModal.action === "SOLD" && n > stockModal.item.quantity}
                      onClick={() => setStockQty(String(n))}
                      className="rounded-lg border border-slate-200 bg-slate-50 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5 text-xs">
                <span className="text-slate-500">Updated stock:</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {stockModal.item.quantity} →{" "}
                  <span
                    className={
                      previewNextQty < 0
                        ? "text-red-600"
                        : stockModal.action === "SOLD"
                        ? "text-rose-700"
                        : "text-emerald-700"
                    }
                  >
                    {previewNextQty} {stockModal.item.unit}
                  </span>
                </span>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Note <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  type="text"
                  placeholder={
                    stockModal.action === "SOLD" ? "e.g. Bill #104 / Customer" : "e.g. New shipment"
                  }
                  value={stockNote}
                  onChange={(e) => setStockNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setStockModal(null)}
                  className="flex-1 rounded-lg border border-slate-300 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={stockSaving}
                  className={`flex-1 rounded-lg py-2.5 text-sm font-bold text-white shadow-sm disabled:opacity-50 ${
                    stockModal.action === "SOLD"
                      ? "bg-rose-600 hover:bg-rose-500"
                      : "bg-emerald-600 hover:bg-emerald-500"
                  }`}
                >
                  {stockSaving
                    ? "Saving…"
                    : stockModal.action === "SOLD"
                    ? "Confirm Sold"
                    : "Confirm Add"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Item Modal */}
      {itemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
          <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="text-base font-bold text-slate-900">
                {editingItem ? "Edit Item" : "Add New Item to Godown"}
              </h2>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="space-y-4 overflow-y-auto p-5">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Item Name *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="e.g. Activa 6G Front Mudguard"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              {/* Brand + Floor (auto-mapped!) */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Brand *</label>
                  <select
                    value={formBrand}
                    onChange={(e) => handleBrandChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-amber-500 focus:outline-none"
                  >
                    {BRANDS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Floor *</label>
                  <select
                    value={formFloor}
                    onChange={(e) => setFormFloor(e.target.value as FloorId)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-amber-500 focus:outline-none"
                  >
                    {FLOORS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Rack Number + Quantity */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Rack Number *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rack 1, R-12"
                    value={formRack}
                    onChange={(e) => setFormRack(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Quantity *
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={formQty}
                    onChange={(e) => setFormQty(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold tabular-nums focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Visual Color Picker */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">Product Color</label>
                  <ColorBadge color={formColor} compact />
                </div>
                <div className="mb-2.5 flex flex-wrap gap-1.5">
                  {PRODUCT_COLORS.map((c) => {
                    const selected = formColor.toLowerCase() === c.name.toLowerCase();
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => setFormColor(c.name)}
                        title={c.name}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-medium transition ${
                          selected
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
                        }`}
                      >
                        <span
                          className={`inline-block h-2.5 w-2.5 rounded-full ${
                            c.ring ? "ring-1 ring-slate-300" : ""
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                        {c.name}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  placeholder="Or type custom shade (e.g. Candy Red, Heavy Grey) — leave blank if N/A"
                  value={formColor}
                  onChange={(e) => setFormColor(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="0"
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Part Number
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. HND-MG-01"
                    value={formPartNo}
                    onChange={(e) => setFormPartNo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Category
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-amber-500 focus:outline-none"
                  >
                    {DEFAULT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Unit</label>
                  <select
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-amber-500 focus:outline-none"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Low Alert
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formLowAt}
                    onChange={(e) => setFormLowAt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSaving}
                  className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {formSaving ? "Saving…" : editingItem ? "Save Changes" : "Add Item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Recent Activity History Modal */}
      {logOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Recent Stock History</h2>
                <p className="text-xs text-slate-500">Latest sold &amp; added updates</p>
              </div>
              <button
                type="button"
                onClick={() => setLogOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 overflow-y-auto">
              {logs.length === 0 ? (
                <div className="px-5 py-12 text-center text-sm text-slate-500">
                  No stock updates recorded yet.
                </div>
              ) : (
                logs.map((log) => (
                  <div key={log.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <ActionBadge action={log.action} />
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {log.itemName}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {formatTime(log.createdAt)}
                        {log.note ? ` • ${log.note}` : ""}
                      </div>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <div
                        className={`text-sm font-extrabold ${
                          log.action === "SOLD" ? "text-rose-600" : "text-emerald-600"
                        }`}
                      >
                        {log.action === "SOLD"
                          ? `−${log.quantity}`
                          : log.action === "EDITED"
                          ? `= ${log.balanceAfter}`
                          : `+${log.quantity}`}
                      </div>
                      <div className="text-[10px] text-slate-400">Left: {log.balanceAfter}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ColorBadge({ color, compact = false }: { color: string; compact?: boolean }) {
  const swatch = getColorSwatch(color);
  if (!color.trim() || !swatch) {
    return compact ? null : <span className="text-xs text-slate-400">—</span>;
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white font-semibold text-slate-700 ${
        compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-xs"
      }`}
    >
      <span
        className={`inline-block shrink-0 rounded-full ${
          compact ? "h-2.5 w-2.5" : "h-3 w-3"
        } ${swatch.ring ? "ring-1 ring-slate-300" : ""}`}
        style={{ backgroundColor: swatch.hex }}
      />
      {color}
    </span>
  );
}

function ActionBadge({ action }: { action: StockAction }) {
  if (action === "SOLD") {
    return (
      <span className="shrink-0 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-700 ring-1 ring-inset ring-rose-200">
        Sold
      </span>
    );
  }
  if (action === "ADDED") {
    return (
      <span className="shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700 ring-1 ring-inset ring-emerald-200">
        Added
      </span>
    );
  }
  if (action === "NEW") {
    return (
      <span className="shrink-0 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-blue-700 ring-1 ring-inset ring-blue-200">
        New
      </span>
    );
  }
  return (
    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
      Edited
    </span>
  );
}
