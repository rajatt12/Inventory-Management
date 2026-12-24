export type StockAction = "SOLD" | "ADDED" | "NEW" | "EDITED";

export interface VariantRecord {
  id: number;
  productId: number;
  color: string;
  partNumber: string;
  rack: string;
  price: number;
  quantity: number;
  lowStockAt: number;
  updatedAt: string;
}

export interface ProductWithVariants {
  id: number;
  floor: string;
  brand: string;
  model: string;
  engineType: string;
  name: string;
  unit: string;
  totalQty: number;
  lowStockCount: number;
  outOfStockCount: number;
  variants: VariantRecord[];
  updatedAt: string;
}

export interface StockLogRecord {
  id: number;
  variantId: number | null;
  label: string;
  action: StockAction;
  quantity: number;
  balanceAfter: number;
  note: string | null;
  createdAt: string;
}

export interface InventorySummary {
  totalProducts: number;
  totalVariants: number;
  totalUnits: number;
  lowStockCount: number;
  outOfStockCount: number;
  floorCounts: {
    floor: string;
    products: number;
    variants: number;
    units: number;
  }[];
  engineCounts: {
    engineType: string;
    products: number;
    units: number;
  }[];
}
