import { getDb } from "@/db";
import { ENGINE_TYPES, FLOORS } from "@/lib/catalog";
import type {
  InventorySummary,
  ProductWithVariants,
  StockAction,
  StockLogRecord,
  VariantRecord,
} from "@/types";

export async function getProductsWithVariants(): Promise<ProductWithVariants[]> {
  const db = await getDb();

  const [prodRes, varRes] = await Promise.all([
    db.execute(
      `SELECT id, floor, brand, model, engine_type, name, unit, updated_at
       FROM products
       ORDER BY floor ASC, brand ASC, model ASC, engine_type ASC, name ASC`
    ),
    db.execute(
      `SELECT id, product_id, color, part_number, rack, price, quantity, low_stock_at, updated_at
       FROM product_variants
       ORDER BY rack ASC, color ASC`
    ),
  ]);

  const variantsByProduct = new Map<number, VariantRecord[]>();
  for (const r of varRes.rows) {
    const v: VariantRecord = {
      id: Number(r.id),
      productId: Number(r.product_id),
      color: String(r.color ?? ""),
      partNumber: String(r.part_number ?? ""),
      rack: String(r.rack ?? ""),
      price: Number(r.price ?? 0),
      quantity: Number(r.quantity ?? 0),
      lowStockAt: Number(r.low_stock_at ?? 3),
      updatedAt: String(r.updated_at ?? ""),
    };
    const list = variantsByProduct.get(v.productId) ?? [];
    list.push(v);
    variantsByProduct.set(v.productId, list);
  }

  return prodRes.rows.map((r) => {
    const id = Number(r.id);
    const variants = variantsByProduct.get(id) ?? [];
    const totalQty = variants.reduce((s, v) => s + v.quantity, 0);
    const outOfStockCount = variants.filter((v) => v.quantity === 0).length;
    const lowStockCount = variants.filter((v) => v.quantity > 0 && v.quantity <= v.lowStockAt).length;

    return {
      id,
      floor: String(r.floor ?? "1st Floor"),
      brand: String(r.brand ?? ""),
      model: String(r.model ?? ""),
      engineType: String(r.engine_type ?? ""),
      name: String(r.name ?? ""),
      unit: String(r.unit ?? "pcs"),
      totalQty,
      lowStockCount,
      outOfStockCount,
      variants,
      updatedAt: String(r.updated_at ?? ""),
    };
  });
}

export async function getProductById(id: number): Promise<ProductWithVariants | null> {
  const all = await getProductsWithVariants();
  return all.find((p) => p.id === id) ?? null;
}

export function getSummary(products: ProductWithVariants[]): InventorySummary {
  let totalVariants = 0;
  let totalUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  const floorMap = new Map<string, { products: number; variants: number; units: number }>();
  for (const f of FLOORS) {
    floorMap.set(f.id, { products: 0, variants: 0, units: 0 });
  }

  const engineMap = new Map<string, { products: number; units: number }>();
  for (const e of ENGINE_TYPES) {
    engineMap.set(e, { products: 0, units: 0 });
  }

  for (const p of products) {
    totalVariants += p.variants.length;
    totalUnits += p.totalQty;
    lowStockCount += p.lowStockCount;
    outOfStockCount += p.outOfStockCount;

    const fb = floorMap.get(p.floor) ?? { products: 0, variants: 0, units: 0 };
    fb.products += 1;
    fb.variants += p.variants.length;
    fb.units += p.totalQty;
    floorMap.set(p.floor, fb);

    if (p.engineType) {
      const eb = engineMap.get(p.engineType) ?? { products: 0, units: 0 };
      eb.products += 1;
      eb.units += p.totalQty;
      engineMap.set(p.engineType, eb);
    }
  }

  return {
    totalProducts: products.length,
    totalVariants,
    totalUnits,
    lowStockCount,
    outOfStockCount,
    floorCounts: FLOORS.map((f) => ({
      floor: f.id,
      products: floorMap.get(f.id)?.products ?? 0,
      variants: floorMap.get(f.id)?.variants ?? 0,
      units: floorMap.get(f.id)?.units ?? 0,
    })),
    engineCounts: ENGINE_TYPES.map((e) => ({
      engineType: e,
      products: engineMap.get(e)?.products ?? 0,
      units: engineMap.get(e)?.units ?? 0,
    })),
  };
}

export async function getLogs(limit = 60): Promise<StockLogRecord[]> {
  const db = await getDb();
  const safeLimit = Math.min(Math.max(limit, 1), 200);
  const res = await db.execute({
    sql: `SELECT id, variant_id, item_name, action, quantity, balance_after, note, created_at
          FROM stock_log
          ORDER BY created_at DESC, id DESC
          LIMIT ?`,
    args: [safeLimit],
  });

  return res.rows.map((r) => ({
    id: Number(r.id),
    variantId: r.variant_id === null ? null : Number(r.variant_id),
    label: String(r.item_name),
    action: String(r.action) as StockAction,
    quantity: Number(r.quantity),
    balanceAfter: Number(r.balance_after),
    note: r.note === null ? null : String(r.note),
    createdAt: String(r.created_at),
  }));
}
