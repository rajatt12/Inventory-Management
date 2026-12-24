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
  ENGINE_TYPES,
  FLOORS,
  PRODUCT_COLORS,
  formatProductLabel,
  getColorSwatch,
  getEngineBadgeClass,
  getFloorForBrand,
  type FloorId,
} from "@/lib/catalog";
import type {
  InventorySummary,
  ProductWithVariants,
  StockAction,
  StockLogRecord,
  VariantRecord,
} from "@/types";

interface GodownAppProps {
  initialProducts: ProductWithVariants[];
  initialSummary: InventorySummary;
  initialLogs: StockLogRecord[];
}

interface DraftVariantRow {
  key: string;
  color: string;
  rack: string;
  price: string;
  quantity: string;
  lowStockAt: string;
  partNumber: string;
}

const UNITS = ["pcs", "set", "pair", "kit", "box"];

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

let draftSeq = 1;
function makeDraft(color = "", rack = "Rack 1", price = "", quantity = "0"): DraftVariantRow {
  draftSeq += 1;
  return {
    key: `v-${draftSeq}`,
    color,
    rack,
    price,
    quantity,
    lowStockAt: "3",
    partNumber: "",
  };
}

export function GodownApp({ initialProducts, initialSummary, initialLogs }: GodownAppProps) {
  const [products, setProducts] = useState<ProductWithVariants[]>(initialProducts);
  const [summary, setSummary] = useState<InventorySummary>(initialSummary);
  const [logs, setLogs] = useState<StockLogRecord[]>(initialLogs);

  const [floorFilter, setFloorFilter] = useState<"ALL" | FloorId>("ALL");
  const [engineFilter, setEngineFilter] = useState<string>("ALL");
  const [colorFilter, setColorFilter] = useState<string>("ALL");
  const [stockFilter, setStockFilter] = useState<"ALL" | "LOW" | "OUT">("ALL");
  const [search, setSearch] = useState("");

  // Toast
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" } | null>(null);

  // Stock Update Modal (Sold / Add)
  const [stockModal, setStockModal] = useState<{
    product: ProductWithVariants;
    variant: VariantRecord;
    action: "SOLD" | "ADDED";
  } | null>(null);
  const [stockQty, setStockQty] = useState("1");
  const [stockNote, setStockNote] = useState("");
  const [stockError, setStockError] = useState<string | null>(null);
  const [stockSaving, setStockSaving] = useState(false);

  // Add / Edit Product Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductWithVariants | null>(null);
  const [pBrand, setPBrand] = useState("Suzuki");
  const [pFloor, setPFloor] = useState<FloorId>("3rd Floor");
  const [pModel, setPModel] = useState("");
  const [pEngine, setPEngine] = useState("BS-6");
  const [pName, setPName] = useState("");
  const [pUnit, setPUnit] = useState("pcs");
  const [pDrafts, setPDrafts] = useState<DraftVariantRow[]>([]);
  const [pError, setPError] = useState<string | null>(null);
  const [pSaving, setPSaving] = useState(false);

  // Add / Edit Single Color Variant Modal
  const [variantModal, setVariantModal] = useState<{
    product: ProductWithVariants;
    variant: VariantRecord | null;
  } | null>(null);
  const [vColor, setVColor] = useState("Black");
  const [vRack, setVRack] = useState("Rack 1A");
  const [vPrice, setVPrice] = useState("");
  const [vQty, setVQty] = useState("0");
  const [vLowAt, setVLowAt] = useState("3");
  const [vPartNo, setVPartNo] = useState("");
  const [vError, setVError] = useState<string | null>(null);
  const [vSaving, setVSaving] = useState(false);

  // History Modal
  const [logOpen, setLogOpen] = useState(false);

  function showToast(text: string, tone: "ok" | "err" = "ok") {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3200);
  }

  async function refreshData() {
    const [prodRes, logsRes] = await Promise.all([fetch("/api/products"), fetch("/api/logs")]);
    if (prodRes.ok) {
      const data = await prodRes.json();
      setProducts(data.products);
      setSummary(data.summary);
    }
    if (logsRes.ok) {
      const data = await logsRes.json();
      setLogs(data.logs);
    }
  }

  const allColors = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      for (const v of p.variants) {
        if (v.color) set.add(v.color);
      }
    }
    return Array.from(set).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        if (floorFilter !== "ALL" && p.floor !== floorFilter) return false;
        if (engineFilter !== "ALL" && p.engineType !== engineFilter) return false;
        return true;
      })
      .map((p) => {
        const matchingVariants = p.variants.filter((v) => {
          if (colorFilter !== "ALL" && v.color.toLowerCase() !== colorFilter.toLowerCase()) {
            return false;
          }
          if (stockFilter === "OUT" && v.quantity !== 0) return false;
          if (stockFilter === "LOW" && !(v.quantity > 0 && v.quantity <= v.lowStockAt)) {
            return false;
          }
          if (q) {
            const hay =
              `${p.floor} ${p.brand} ${p.model} ${p.engineType} ${p.name} ${v.color} ${v.rack} ${v.partNumber}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        return { ...p, variants: matchingVariants };
      })
      .filter((p) => {
        if (p.variants.length > 0) return true;
        // Keep empty product visible if no variant-level filter is active
        const noVariantFilter =
          !q && colorFilter === "ALL" && stockFilter === "ALL";
        return noVariantFilter;
      });
  }, [products, floorFilter, engineFilter, colorFilter, stockFilter, search]);

  const groupedByFloor = useMemo(() => {
    const targetFloors =
      floorFilter === "ALL" ? FLOORS : FLOORS.filter((f) => f.id === floorFilter);
    return targetFloors
      .map((floor) => ({
        floor,
        products: filteredProducts.filter((p) => p.floor === floor.id),
      }))
      .filter((section) => floorFilter !== "ALL" || section.products.length > 0);
  }, [filteredProducts, floorFilter]);

  function openStockModal(
    product: ProductWithVariants,
    variant: VariantRecord,
    action: "SOLD" | "ADDED"
  ) {
    setStockModal({ product, variant, action });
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
      setStockError("Enter a valid quantity greater than 0.");
      return;
    }

    setStockSaving(true);
    try {
      const res = await fetch(`/api/variants/${stockModal.variant.id}/stock`, {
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
      showToast(
        stockModal.action === "SOLD"
          ? `Sold ${qty} × ${data.label} (${data.quantity} left)`
          : `Added ${qty} × ${data.label} (${data.quantity} total)`
      );
      setStockModal(null);
    } catch {
      setStockError("Network error. Please try again.");
    } finally {
      setStockSaving(false);
    }
  }

  function openAddProductModal() {
    setEditingProduct(null);
    const defaultFloor: FloorId = floorFilter === "ALL" ? "3rd Floor" : floorFilter;
    const defaultBrand =
      defaultFloor === "1st Floor" ? "Honda" : defaultFloor === "2nd Floor" ? "Hero" : "Suzuki";
    setPBrand(defaultBrand);
    setPFloor(defaultFloor);
    setPModel("");
    setPEngine(engineFilter === "ALL" ? "BS-6" : engineFilter);
    setPName("");
    setPUnit("pcs");
    setPDrafts([makeDraft("Black", "Rack 1A", "", "0")]);
    setPError(null);
    setProductModalOpen(true);
  }

  function openEditProductModal(p: ProductWithVariants) {
    setEditingProduct(p);
    setPBrand(p.brand);
    setPFloor(
      p.floor === "2nd Floor" || p.floor === "3rd Floor" ? p.floor : "1st Floor"
    );
    setPModel(p.model);
    setPEngine(p.engineType);
    setPName(p.name);
    setPUnit(p.unit);
    setPDrafts([]);
    setPError(null);
    setProductModalOpen(true);
  }

  function toggleQuickColorDraft(colorName: string) {
    setPDrafts((prev) => {
      const idx = prev.findIndex((d) => d.color.toLowerCase() === colorName.toLowerCase());
      if (idx >= 0) {
        return prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev;
      }
      const last = prev[prev.length - 1];
      return [...prev, makeDraft(colorName, last?.rack || "Rack 1A", last?.price || "", "0")];
    });
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setPError(null);
    setPSaving(true);
    try {
      if (editingProduct) {
        const res = await fetch(`/api/products/${editingProduct.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            floor: pFloor,
            brand: pBrand,
            model: pModel.trim(),
            engineType: pEngine.trim(),
            name: pName.trim(),
            unit: pUnit,
          }),
        });
        const data = await res.json();
        if (!res.ok) return setPError(data.error ?? "Failed to update product.");
        await refreshData();
        setProductModalOpen(false);
        showToast(`Updated ${formatProductLabel({ brand: pBrand, model: pModel, engineType: pEngine, name: pName })}`);
      } else {
        const variants = pDrafts.map((d) => ({
          color: d.color.trim(),
          rack: d.rack.trim(),
          price: Number(d.price || 0),
          quantity: Number(d.quantity || 0),
          lowStockAt: Number(d.lowStockAt || 3),
          partNumber: d.partNumber.trim(),
        }));
        const res = await fetch("/api/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            floor: pFloor,
            brand: pBrand,
            model: pModel.trim(),
            engineType: pEngine.trim(),
            name: pName.trim(),
            unit: pUnit,
            variants,
          }),
        });
        const data = await res.json();
        if (!res.ok) return setPError(data.error ?? "Failed to add product.");
        await refreshData();
        setProductModalOpen(false);
        showToast(`Added ${variants.length} color(s) for ${pBrand} ${pModel} ${pEngine} ${pName}`);
      }
    } catch {
      setPError("Network error. Please try again.");
    } finally {
      setPSaving(false);
    }
  }

  async function handleDeleteProduct(p: ProductWithVariants) {
    const label = formatProductLabel(p);
    if (!confirm(`Delete "${label}" and all ${p.variants.length} color variant(s)?`)) return;
    const res = await fetch(`/api/products/${p.id}`, { method: "DELETE" });
    if (!res.ok) return showToast("Could not delete product.", "err");
    await refreshData();
    showToast(`Deleted "${label}"`);
  }

  function openAddVariantModal(product: ProductWithVariants) {
    const last = product.variants[product.variants.length - 1];
    setVariantModal({ product, variant: null });
    setVColor("");
    setVRack(last?.rack || "Rack 1A");
    setVPrice(last ? String(last.price) : "");
    setVQty("0");
    setVLowAt(last ? String(last.lowStockAt) : "3");
    setVPartNo("");
    setVError(null);
  }

  function openEditVariantModal(product: ProductWithVariants, variant: VariantRecord) {
    setVariantModal({ product, variant });
    setVColor(variant.color);
    setVRack(variant.rack);
    setVPrice(String(variant.price));
    setVQty(String(variant.quantity));
    setVLowAt(String(variant.lowStockAt));
    setVPartNo(variant.partNumber);
    setVError(null);
  }

  async function handleSaveVariant(e: React.FormEvent) {
    e.preventDefault();
    if (!variantModal) return;
    setVError(null);
    setVSaving(true);
    try {
      const payload = {
        color: vColor.trim(),
        rack: vRack.trim(),
        price: Number(vPrice || 0),
        quantity: Number(vQty || 0),
        lowStockAt: Number(vLowAt || 3),
        partNumber: vPartNo.trim(),
      };
      const isEdit = Boolean(variantModal.variant);
      const res = await fetch(
        isEdit
          ? `/api/variants/${variantModal.variant!.id}`
          : `/api/products/${variantModal.product.id}/variants`,
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) return setVError(data.error ?? "Failed to save color variant.");
      await refreshData();
      setVariantModal(null);
      showToast(
        isEdit
          ? `Updated ${payload.color}`
          : `Added ${payload.color} to ${formatProductLabel(variantModal.product)}`
      );
    } catch {
      setVError("Network error. Please try again.");
    } finally {
      setVSaving(false);
    }
  }

  async function handleDeleteVariant(product: ProductWithVariants, v: VariantRecord) {
    if (!confirm(`Delete "${v.color}" from ${formatProductLabel(product)}?`)) return;
    const res = await fetch(`/api/variants/${v.id}`, { method: "DELETE" });
    if (!res.ok) return showToast("Could not delete color.", "err");
    await refreshData();
    showToast(`Removed ${v.color}`);
  }

  function handleExportCsv() {
    const headers = [
      "Floor",
      "Brand",
      "Model",
      "Engine Type",
      "Part Name",
      "Color",
      "Rack No.",
      "Part Number",
      "Quantity",
      "Unit",
      "Price (INR)",
      "Status",
    ];
    const rows: unknown[][] = [];
    for (const p of filteredProducts) {
      for (const v of p.variants) {
        const status =
          v.quantity === 0 ? "Out of Stock" : v.quantity <= v.lowStockAt ? "Low Stock" : "In Stock";
        rows.push([
          p.floor,
          p.brand,
          p.model,
          p.engineType,
          p.name,
          v.color,
          v.rack,
          v.partNumber,
          v.quantity,
          p.unit,
          v.price,
          status,
        ]);
      }
    }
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
      ? stockModal.variant.quantity - (Number(stockQty) || 0)
      : stockModal.variant.quantity + (Number(stockQty) || 0)
    : 0;

  return (
    <div className="min-h-screen bg-slate-50 pb-14">
      {/* Header */}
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
              onClick={openAddProductModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800 sm:px-4 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              Add Product
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6 sm:py-6">
        {/* Toast */}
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
            onClick={() => {
              setStockFilter("ALL");
              setEngineFilter("ALL");
            }}
            className={`rounded-xl border bg-white p-3.5 text-left shadow-sm transition sm:p-5 ${
              stockFilter === "ALL"
                ? "border-slate-900 ring-1 ring-slate-900"
                : "border-slate-200 hover:border-slate-300"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 sm:text-xs">
                Products
              </span>
              <Package className="hidden h-4 w-4 text-slate-400 sm:block" />
            </div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums sm:text-3xl">
              {summary.totalProducts}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              {summary.totalVariants} colors
            </div>
          </button>

          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 shadow-sm sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-800 sm:text-xs">
                Total Stock
              </span>
              <Warehouse className="hidden h-4 w-4 text-amber-600 sm:block" />
            </div>
            <div className="mt-1 text-2xl font-extrabold text-amber-950 tabular-nums sm:text-3xl">
              {summary.totalUnits}
            </div>
            <div className="text-[11px] text-amber-800">All floors</div>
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
            <div className="mt-1 text-2xl font-extrabold text-red-900 tabular-nums sm:text-3xl">
              {summary.lowStockCount + summary.outOfStockCount}
            </div>
            <div className="text-[11px] text-red-700 tabular-nums">
              {summary.outOfStockCount} out of stock
            </div>
          </button>
        </div>

        {/* Floor Tabs */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => setFloorFilter("ALL")}
            className={`rounded-xl border px-3.5 py-3 text-left transition ${
              floorFilter === "ALL"
                ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold sm:text-sm">
              <Layers className="h-4 w-4 opacity-80" />
              All Floors
            </div>
            <div
              className={`mt-0.5 text-[11px] tabular-nums ${
                floorFilter === "ALL" ? "text-slate-300" : "text-slate-500"
              }`}
            >
              {summary.totalProducts} parts · {summary.totalUnits} qty
            </div>
          </button>

          {FLOORS.map((floor) => {
            const c = summary.floorCounts.find((fc) => fc.floor === floor.id);
            const active = floorFilter === floor.id;
            return (
              <button
                key={floor.id}
                type="button"
                onClick={() => setFloorFilter(floor.id)}
                className={`rounded-xl border px-3.5 py-3 text-left transition ${
                  active
                    ? floor.activeTabClass
                    : "border-slate-200 bg-white text-slate-800 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold sm:text-sm">
                  <span
                    className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: active ? "#ffffff" : floor.dotColor }}
                  />
                  <span className="truncate">{floor.shortLabel}</span>
                </div>
                <div
                  className={`mt-0.5 text-[11px] tabular-nums ${
                    active ? "opacity-90" : "text-slate-500"
                  }`}
                >
                  {c?.products ?? 0} parts · {c?.units ?? 0} qty
                </div>
              </button>
            );
          })}
        </div>

        {/* Search + Engine (BS) Pills + Color + Status */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search model (Access, Activa), part (Nose, Visor), BS-6, rack, or color…"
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
                {allColors.map((col) => (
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

          {/* BS Engine Type Filter Pills */}
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Engine Type:
            </span>
            <button
              type="button"
              onClick={() => setEngineFilter("ALL")}
              className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                engineFilter === "ALL"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              All BS
            </button>
            {ENGINE_TYPES.map((et) => {
              const ec = summary.engineCounts.find((x) => x.engineType === et);
              const active = engineFilter === et;
              return (
                <button
                  key={et}
                  type="button"
                  onClick={() => setEngineFilter(et)}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition tabular-nums ${
                    active
                      ? "bg-violet-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {et} <span className="opacity-70">({ec?.units ?? 0})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Grouped by Floor → Product Cards → Color Variant Rows */}
        {groupedByFloor.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-5 py-12 text-center text-sm text-slate-500 shadow-sm">
            No matching products found. Try clearing filters or click <strong>Add Product</strong>.
          </div>
        ) : (
          <div className="space-y-6">
            {groupedByFloor.map(({ floor, products: floorProducts }) => {
              const floorUnits = floorProducts.reduce(
                (s, p) => s + p.variants.reduce((vs, v) => vs + v.quantity, 0),
                0
              );
              return (
                <section key={floor.id} className="space-y-3">
                  {/* Floor Header */}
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
                      {floorProducts.length} product{floorProducts.length === 1 ? "" : "s"} ·{" "}
                      {floorUnits} units
                    </div>
                  </div>

                  {floorProducts.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white px-5 py-10 text-center text-sm text-slate-500">
                      No matching products on {floor.label}.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      {floorProducts.map((product) => {
                        const shownTotal = product.variants.reduce((s, v) => s + v.quantity, 0);
                        return (
                          <div
                            key={product.id}
                            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
                          >
                            {/* Product Card Header */}
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-sm font-extrabold text-slate-900">
                                    {product.brand} {product.model}
                                  </span>
                                  {product.engineType && (
                                    <span
                                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ring-1 ring-inset ${getEngineBadgeClass(
                                        product.engineType
                                      )}`}
                                    >
                                      {product.engineType}
                                    </span>
                                  )}
                                  <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-950">
                                    {product.name}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[11px] font-medium text-slate-500 tabular-nums">
                                  {product.variants.length} color
                                  {product.variants.length === 1 ? "" : "s"} · Total:{" "}
                                  <strong className="text-slate-800">
                                    {shownTotal} {product.unit}
                                  </strong>
                                </div>
                              </div>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openAddVariantModal(product)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                                >
                                  <Plus className="h-3 w-3" />
                                  Color
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditProductModal(product)}
                                  title="Edit product details"
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-800"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProduct(product)}
                                  title="Delete product"
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Color Variant Rows */}
                            <div className="divide-y divide-slate-100">
                              {product.variants.length === 0 ? (
                                <div className="px-4 py-5 text-center text-xs text-slate-400">
                                  No colors added yet. Click <strong>+ Color</strong> above.
                                </div>
                              ) : (
                                product.variants.map((v) => {
                                  const swatch = getColorSwatch(v.color);
                                  const isOut = v.quantity === 0;
                                  const isLow = v.quantity > 0 && v.quantity <= v.lowStockAt;
                                  return (
                                    <div
                                      key={v.id}
                                      className="flex flex-col gap-2 px-3.5 py-2.5 hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                                      style={{
                                        borderLeft: swatch
                                          ? `4px solid ${swatch.hex}`
                                          : "4px solid #cbd5e1",
                                      }}
                                    >
                                      {/* Left: Color + Rack + Price */}
                                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                                        <ColorBadge color={v.color} />
                                        <span className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                                          <MapPin className="h-2.5 w-2.5 text-amber-400" />
                                          {v.rack || "—"}
                                        </span>
                                        <span className="text-xs font-medium text-slate-500 tabular-nums">
                                          {formatRupees(v.price)}
                                        </span>
                                      </div>

                                      {/* Right: Qty + Sold / Add + Edit/Delete */}
                                      <div className="flex items-center justify-between gap-2 sm:justify-end">
                                        <span
                                          className={`inline-flex min-w-[54px] items-center justify-center rounded-md px-2 py-1 text-xs font-extrabold tabular-nums ${
                                            isOut
                                              ? "bg-red-50 text-red-700 ring-1 ring-inset ring-red-200"
                                              : isLow
                                              ? "bg-amber-50 text-amber-900 ring-1 ring-inset ring-amber-200"
                                              : "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200"
                                          }`}
                                        >
                                          {isOut ? "0 · Out" : v.quantity}
                                        </span>

                                        <div className="flex items-center gap-1">
                                          <button
                                            type="button"
                                            disabled={v.quantity === 0}
                                            onClick={() => openStockModal(product, v, "SOLD")}
                                            className="inline-flex items-center gap-0.5 rounded-md bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-rose-500 disabled:bg-slate-200 disabled:text-slate-400"
                                          >
                                            <Minus className="h-3 w-3" />
                                            Sold
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => openStockModal(product, v, "ADDED")}
                                            className="inline-flex items-center gap-0.5 rounded-md bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500"
                                          >
                                            <Plus className="h-3 w-3" />
                                            Add
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => openEditVariantModal(product, v)}
                                            title="Edit color/rack"
                                            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                                          >
                                            <Pencil className="h-3.5 w-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteVariant(product, v)}
                                            title="Delete color"
                                            className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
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
                  {stockModal.action === "SOLD" ? "Mark Sold" : "Add Stock"}
                </h2>
                <p className="text-xs text-slate-500">
                  {formatProductLabel(stockModal.product)} · <strong>{stockModal.variant.color}</strong>{" "}
                  ({stockModal.variant.rack})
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
                  Quantity ({stockModal.product.unit})
                </label>
                <input
                  type="number"
                  min={1}
                  max={stockModal.action === "SOLD" ? stockModal.variant.quantity : undefined}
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
                      disabled={stockModal.action === "SOLD" && n > stockModal.variant.quantity}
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
                  {stockModal.variant.quantity} →{" "}
                  <span
                    className={
                      previewNextQty < 0
                        ? "text-red-600"
                        : stockModal.action === "SOLD"
                        ? "text-rose-700"
                        : "text-emerald-700"
                    }
                  >
                    {previewNextQty} {stockModal.product.unit}
                  </span>
                </span>
              </div>

              <input
                type="text"
                placeholder={
                  stockModal.action === "SOLD" ? "Note (optional, e.g. Bill #104)" : "Note (optional, e.g. Delivery)"
                }
                value={stockNote}
                onChange={(e) => setStockNote(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
              />

              <div className="flex gap-2">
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
                  className={`flex-1 rounded-lg py-2.5 text-sm font-bold text-white disabled:opacity-50 ${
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

      {/* Add / Edit Product Modal (supports adding multiple colors at once!) */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="text-base font-bold text-slate-900">
                {editingProduct ? "Edit Product Info" : "Add Product with Colors"}
              </h2>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4 overflow-y-auto p-5">
              {pError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {pError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Brand *</label>
                  <select
                    value={pBrand}
                    onChange={(e) => {
                      setPBrand(e.target.value);
                      if (e.target.value !== "Other") {
                        setPFloor(getFloorForBrand(e.target.value));
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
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
                    value={pFloor}
                    onChange={(e) => setPFloor(e.target.value as FloorId)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
                  >
                    {FLOORS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Engine Type
                  </label>
                  <select
                    value={pEngine}
                    onChange={(e) => setPEngine(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
                  >
                    {ENGINE_TYPES.map((et) => (
                      <option key={et} value={et}>
                        {et}
                      </option>
                    ))}
                    <option value="">None / Universal</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Model</label>
                  <input
                    type="text"
                    placeholder="e.g. Access, Activa, Splendor+"
                    value={pModel}
                    onChange={(e) => setPModel(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Part Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Nose, Visor, Mudguard"
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Unit</label>
                  <select
                    value={pUnit}
                    onChange={(e) => setPUnit(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Multi-color variant picker (only when creating a new product) */}
              {!editingProduct && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">
                      Color Variants ({pDrafts.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const last = pDrafts[pDrafts.length - 1];
                        setPDrafts((prev) => [
                          ...prev,
                          makeDraft("", last?.rack || "Rack 1A", last?.price || "", "0"),
                        ]);
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100"
                    >
                      <Plus className="h-3 w-3" /> Add Row
                    </button>
                  </div>

                  {/* Quick swatch toggles */}
                  <div className="flex flex-wrap gap-1.5">
                    {PRODUCT_COLORS.map((c) => {
                      const active = pDrafts.some(
                        (d) => d.color.toLowerCase() === c.name.toLowerCase()
                      );
                      return (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => toggleQuickColorDraft(c.name)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${
                            active
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
                          }`}
                        >
                          <span
                            className={`h-2.5 w-2.5 rounded-full ${c.ring ? "ring-1 ring-slate-300" : ""}`}
                            style={{ backgroundColor: c.hex }}
                          />
                          {c.name}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2">
                    {pDrafts.map((d, idx) => (
                      <div
                        key={d.key}
                        className="grid grid-cols-[1.3fr_1fr_0.8fr_0.7fr_auto] items-center gap-2 rounded-lg bg-white p-2 ring-1 ring-slate-200"
                      >
                        <input
                          type="text"
                          required
                          placeholder="Color"
                          value={d.color}
                          onChange={(e) =>
                            setPDrafts((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x))
                            )
                          }
                          className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs font-semibold"
                        />
                        <input
                          type="text"
                          required
                          placeholder="Rack No."
                          value={d.rack}
                          onChange={(e) =>
                            setPDrafts((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, rack: e.target.value } : x))
                            )
                          }
                          className="w-full rounded border border-slate-300 px-2 py-1.5 font-mono text-xs font-bold"
                        />
                        <input
                          type="number"
                          min={0}
                          placeholder="Price ₹"
                          value={d.price}
                          onChange={(e) =>
                            setPDrafts((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, price: e.target.value } : x))
                            )
                          }
                          className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs tabular-nums"
                        />
                        <input
                          type="number"
                          min={0}
                          required
                          placeholder="Qty"
                          value={d.quantity}
                          onChange={(e) =>
                            setPDrafts((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, quantity: e.target.value } : x
                              )
                            )
                          }
                          className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs font-bold tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={pDrafts.length === 1}
                          onClick={() => setPDrafts((prev) => prev.filter((_, i) => i !== idx))}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pSaving}
                  className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {pSaving ? "Saving…" : editingProduct ? "Save Product" : "Save Product & Colors"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Single Color Variant Modal */}
      {variantModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {variantModal.variant ? "Edit Color Variant" : "Add Color Variant"}
                </h2>
                <p className="text-xs text-slate-500">
                  {formatProductLabel(variantModal.product)} ({variantModal.product.floor})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVariantModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveVariant} className="space-y-4 p-5">
              {vError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {vError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">Color *</label>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {PRODUCT_COLORS.map((c) => {
                    const selected = vColor.toLowerCase() === c.name.toLowerCase();
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => setVColor(c.name)}
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                          selected
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${c.ring ? "ring-1 ring-slate-300" : ""}`}
                          style={{ backgroundColor: c.hex }}
                        />
                        {c.name}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  required
                  placeholder="Color name (e.g. Matt Blue, Beige)"
                  value={vColor}
                  onChange={(e) => setVColor(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Rack Number *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rack 2A"
                    value={vRack}
                    onChange={(e) => setVRack(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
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
                    value={vQty}
                    onChange={(e) => setVQty(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={vPrice}
                    onChange={(e) => setVPrice(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Low Alert
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={vLowAt}
                    onChange={(e) => setVLowAt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Part #
                  </label>
                  <input
                    type="text"
                    placeholder="Optional"
                    value={vPartNo}
                    onChange={(e) => setVPartNo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVariantModal(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={vSaving}
                  className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
                >
                  {vSaving ? "Saving…" : variantModal.variant ? "Save Changes" : "Add Color"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* History Modal */}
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
                          {log.label}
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

function ColorBadge({ color }: { color: string }) {
  const swatch = getColorSwatch(color);
  if (!color.trim() || !swatch) {
    return <span className="text-xs text-slate-400">—</span>;
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-xs font-semibold text-slate-800">
      <span
        className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
          swatch.ring ? "ring-1 ring-slate-300" : ""
        }`}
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
