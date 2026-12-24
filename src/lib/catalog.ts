export type FloorId = "1st Floor" | "2nd Floor" | "3rd Floor";

export interface FloorConfig {
  id: FloorId;
  shortLabel: string;
  label: string;
  brands: string[];
  badgeClass: string;
  activeTabClass: string;
  headerClass: string;
  dotColor: string;
}

export const FLOORS: FloorConfig[] = [
  {
    id: "1st Floor",
    shortLabel: "1st · Honda",
    label: "1st Floor — Honda",
    brands: ["Honda"],
    badgeClass: "bg-red-50 text-red-700 ring-red-200",
    activeTabClass: "bg-red-600 text-white border-red-600 shadow-sm",
    headerClass: "bg-red-50/80 border-red-200 text-red-900",
    dotColor: "#dc2626",
  },
  {
    id: "2nd Floor",
    shortLabel: "2nd · Hero",
    label: "2nd Floor — Hero",
    brands: ["Hero"],
    badgeClass: "bg-amber-50 text-amber-800 ring-amber-200",
    activeTabClass: "bg-amber-500 text-slate-950 border-amber-500 shadow-sm",
    headerClass: "bg-amber-50/80 border-amber-200 text-amber-950",
    dotColor: "#d97706",
  },
  {
    id: "3rd Floor",
    shortLabel: "3rd · Suzuki & TVS",
    label: "3rd Floor — Suzuki & TVS",
    brands: ["Suzuki", "TVS"],
    badgeClass: "bg-blue-50 text-blue-800 ring-blue-200",
    activeTabClass: "bg-blue-600 text-white border-blue-600 shadow-sm",
    headerClass: "bg-blue-50/80 border-blue-200 text-blue-900",
    dotColor: "#2563eb",
  },
];

export const FLOOR_MAP = new Map<string, FloorConfig>(FLOORS.map((f) => [f.id, f]));

export const BRANDS = ["Honda", "Hero", "Suzuki", "TVS", "Other"] as const;

export const ENGINE_TYPES = ["BS-4", "BS-6", "BS-7"] as const;

export function getFloorForBrand(brand: string): FloorId {
  const b = brand.trim().toLowerCase();
  if (b.includes("honda")) return "1st Floor";
  if (b.includes("hero")) return "2nd Floor";
  if (b.includes("suzuki") || b.includes("tvs")) return "3rd Floor";
  return "1st Floor";
}

export function getEngineBadgeClass(engineType: string): string {
  switch (engineType.toUpperCase()) {
    case "BS-4":
      return "bg-slate-100 text-slate-700 ring-slate-300";
    case "BS-6":
      return "bg-emerald-50 text-emerald-800 ring-emerald-200";
    case "BS-7":
      return "bg-violet-50 text-violet-800 ring-violet-200";
    default:
      return "bg-slate-100 text-slate-600 ring-slate-200";
  }
}

export interface ProductColorOption {
  name: string;
  hex: string;
  ring?: boolean;
}

export const PRODUCT_COLORS: ProductColorOption[] = [
  { name: "Black", hex: "#111827" },
  { name: "Matt Black", hex: "#334155" },
  { name: "White", hex: "#ffffff", ring: true },
  { name: "Pearl White", hex: "#f1f5f9", ring: true },
  { name: "Red", hex: "#dc2626" },
  { name: "Maroon", hex: "#7f1d1d" },
  { name: "Blue", hex: "#2563eb" },
  { name: "Matt Blue", hex: "#1e40af" },
  { name: "Silver", hex: "#cbd5e1", ring: true },
  { name: "Matt Silver", hex: "#94a3b8", ring: true },
  { name: "Grey", hex: "#64748b" },
  { name: "Matt Grey", hex: "#475569" },
  { name: "Green", hex: "#16a34a" },
  { name: "Beige", hex: "#d6c3a5", ring: true },
  { name: "Yellow", hex: "#eab308" },
  { name: "Orange", hex: "#f97316" },
  { name: "Brown", hex: "#78350f" },
  { name: "Chrome", hex: "#e2e8f0", ring: true },
];

export function getColorSwatch(colorName: string): { hex: string; ring: boolean } | null {
  const raw = colorName.trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();

  const exact = PRODUCT_COLORS.find((c) => c.name.toLowerCase() === lower);
  if (exact) return { hex: exact.hex, ring: Boolean(exact.ring) };

  if ((lower.includes("matt") || lower.includes("matte")) && lower.includes("black"))
    return { hex: "#334155", ring: false };
  if (lower.includes("black")) return { hex: "#111827", ring: false };
  if (lower.includes("pearl") || lower.includes("white")) return { hex: "#f1f5f9", ring: true };
  if (lower.includes("beige") || lower.includes("cream") || lower.includes("sand"))
    return { hex: "#d6c3a5", ring: true };
  if (lower.includes("maroon") || lower.includes("burgundy") || lower.includes("wine"))
    return { hex: "#7f1d1d", ring: false };
  if (lower.includes("red") || lower.includes("crimson")) return { hex: "#dc2626", ring: false };
  if ((lower.includes("matt") || lower.includes("matte")) && lower.includes("blue"))
    return { hex: "#1e40af", ring: false };
  if (lower.includes("navy") || lower.includes("dark blue")) return { hex: "#1e3a8a", ring: false };
  if (lower.includes("blue") || lower.includes("cyan")) return { hex: "#2563eb", ring: false };
  if ((lower.includes("matt") || lower.includes("matte")) && lower.includes("silver"))
    return { hex: "#94a3b8", ring: true };
  if (lower.includes("silver") || lower.includes("chrome")) return { hex: "#cbd5e1", ring: true };
  if ((lower.includes("matt") || lower.includes("matte")) && (lower.includes("grey") || lower.includes("gray")))
    return { hex: "#475569", ring: false };
  if (lower.includes("grey") || lower.includes("gray") || lower.includes("graphite"))
    return { hex: "#64748b", ring: false };
  if (lower.includes("yellow") || lower.includes("gold")) return { hex: "#eab308", ring: false };
  if (lower.includes("green")) return { hex: "#16a34a", ring: false };
  if (lower.includes("orange")) return { hex: "#f97316", ring: false };
  if (lower.includes("brown") || lower.includes("bronze")) return { hex: "#78350f", ring: false };

  return { hex: "#94a3b8", ring: true };
}

export function formatProductLabel(p: {
  brand: string;
  model: string;
  engineType: string;
  name: string;
}): string {
  return [p.brand, p.model, p.engineType, p.name].filter(Boolean).join(" ");
}
