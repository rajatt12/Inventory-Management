export type StockAction = "SOLD" | "ADDED" | "NEW" | "EDITED";

export interface ItemRecord {
  id: number;
  name: string;
  partNumber: string;
  brand: string;
  floor: string;
  category: string;
  rack: string;
  color: string;
  unit: string;
  price: number;
  quantity: number;
  lowStockAt: number;
  updatedAt: string;
}

export interface StockLogRecord {
  id: number;
  itemId: number | null;
  itemName: string;
  action: StockAction;
  quantity: number;
  balanceAfter: number;
  note: string | null;
  createdAt: string;
}

export interface InventorySummary {
  totalItems: number;
  totalUnits: number;
  lowStockCount: number;
  outOfStockCount: number;
  floorCounts: {
    floor: string;
    items: number;
    units: number;
  }[];
}
