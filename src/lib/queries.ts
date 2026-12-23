import type { Row } from "@libsql/client";
import { getDb } from "@/db";
import type { InventorySummary, ItemRecord, StockAction, StockLogRecord } from "@/types";

function mapItem(r: Row): ItemRecord {
  return {
    id: Number(r.id),
    name: String(r.name),
    partNumber: String(r.part_number ?? ""),
    brand: String(r.brand ?? ""),
    category: String(r.category ?? "General"),
    rack: String(r.rack ?? ""),
    unit: String(r.unit ?? "pcs"),
    price: Number(r.price ?? 0),
    quantity: Number(r.quantity ?? 0),
    lowStockAt: Number(r.low_stock_at ?? 5),
    updatedAt: String(r.updated_at ?? ""),
  };
}

export async function getItems(): Promise<ItemRecord[]> {
  const db = await getDb();
  const res = await db.execute("SELECT * FROM items ORDER BY name ASC");
  return res.rows.map(mapItem);
}

export async function getItemById(id: number): Promise<ItemRecord | null> {
  const db = await getDb();
  const res = await db.execute({
    sql: "SELECT * FROM items WHERE id = ?",
    args: [id],
  });
  return res.rows[0] ? mapItem(res.rows[0]) : null;
}

export function getSummary(items: ItemRecord[]): InventorySummary {
  let totalUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const item of items) {
    totalUnits += item.quantity;
    if (item.quantity === 0) outOfStockCount += 1;
    else if (item.quantity <= item.lowStockAt) lowStockCount += 1;
  }

  return {
    totalItems: items.length,
    totalUnits,
    lowStockCount,
    outOfStockCount,
  };
}

export async function getLogs(limit = 60): Promise<StockLogRecord[]> {
  const db = await getDb();
  const safeLimit = Math.min(Math.max(limit, 1), 200);
  const res = await db.execute({
    sql: `SELECT id, item_id, item_name, action, quantity, balance_after, note, created_at
          FROM stock_log
          ORDER BY created_at DESC, id DESC
          LIMIT ?`,
    args: [safeLimit],
  });

  return res.rows.map((r) => ({
    id: Number(r.id),
    itemId: r.item_id === null ? null : Number(r.item_id),
    itemName: String(r.item_name),
    action: String(r.action) as StockAction,
    quantity: Number(r.quantity),
    balanceAfter: Number(r.balance_after),
    note: r.note === null ? null : String(r.note),
    createdAt: String(r.created_at),
  }));
}
