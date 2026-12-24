import fs from "node:fs";
import path from "node:path";
import { createClient, type Client, type Transaction } from "@libsql/client";

const globalForDb = globalThis as unknown as {
  __godownLibsql?: Client;
  __godownInitPromise?: Promise<void>;
};

export function getDatabaseUrl(): string {
  if (process.env.TURSO_DATABASE_URL?.trim()) {
    return process.env.TURSO_DATABASE_URL.trim();
  }
  const localPath = process.env.DATABASE_PATH
    ? path.resolve(process.env.DATABASE_PATH)
    : path.join(process.cwd(), "data", "godown.db");
  fs.mkdirSync(path.dirname(localPath), { recursive: true });
  return `file:${localPath}`;
}

function getClient(): Client {
  if (!globalForDb.__godownLibsql) {
    const url = getDatabaseUrl();
    const authToken = process.env.TURSO_AUTH_TOKEN?.trim() || undefined;
    globalForDb.__godownLibsql = createClient({
      url,
      ...(authToken && !url.startsWith("file:") ? { authToken } : {}),
    });
  }
  return globalForDb.__godownLibsql;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    floor TEXT NOT NULL DEFAULT '1st Floor',
    brand TEXT NOT NULL,
    model TEXT NOT NULL DEFAULT '',
    engine_type TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT 'pcs',
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    UNIQUE(brand, model, engine_type, name)
  )`,
  `CREATE TABLE IF NOT EXISTS product_variants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    color TEXT NOT NULL,
    part_number TEXT NOT NULL DEFAULT '',
    rack TEXT NOT NULL DEFAULT '',
    price REAL NOT NULL DEFAULT 0 CHECK (price >= 0),
    quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    low_stock_at INTEGER NOT NULL DEFAULT 3 CHECK (low_stock_at >= 0),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    UNIQUE(product_id, color)
  )`,
  `CREATE TABLE IF NOT EXISTS stock_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    variant_id INTEGER,
    item_id INTEGER,
    item_name TEXT NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('SOLD', 'ADDED', 'NEW', 'EDITED')),
    quantity INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE SET NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_products_floor_engine ON products(floor, engine_type)`,
  `CREATE INDEX IF NOT EXISTS idx_variants_product_id ON product_variants(product_id)`,
  `CREATE INDEX IF NOT EXISTS idx_stock_log_created_at ON stock_log(created_at)`,
];

type SeedProduct = {
  floor: string;
  brand: string;
  model: string;
  engineType: string;
  name: string;
  unit: string;
  variants: { color: string; rack: string; price: number; qty: number; lowAt?: number }[];
};

const SAMPLE_PRODUCTS: SeedProduct[] = [
  // 3rd Floor — Suzuki Access (BS-4 / BS-6 / BS-7 Nose & Visor — exact client variants!)
  {
    floor: "3rd Floor", brand: "Suzuki", model: "Access", engineType: "BS-4", name: "Nose", unit: "pcs",
    variants: [
      { color: "Matt Black", rack: "Rack 1A", price: 1150, qty: 6 },
      { color: "Matt Grey", rack: "Rack 1A", price: 1150, qty: 4 },
      { color: "White", rack: "Rack 1A", price: 1150, qty: 5 },
      { color: "Red", rack: "Rack 1A", price: 1150, qty: 2 },
    ],
  },
  {
    floor: "3rd Floor", brand: "Suzuki", model: "Access", engineType: "BS-4", name: "Visor", unit: "pcs",
    variants: [
      { color: "Matt Black", rack: "Rack 1B", price: 680, qty: 8 },
      { color: "Matt Grey", rack: "Rack 1B", price: 680, qty: 5 },
      { color: "White", rack: "Rack 1B", price: 680, qty: 6 },
      { color: "Red", rack: "Rack 1B", price: 680, qty: 3 },
    ],
  },
  {
    floor: "3rd Floor", brand: "Suzuki", model: "Access", engineType: "BS-6", name: "Nose", unit: "pcs",
    variants: [
      { color: "Blue", rack: "Rack 2A", price: 1290, qty: 7 },
      { color: "Matt Silver", rack: "Rack 2A", price: 1290, qty: 4 },
      { color: "Black", rack: "Rack 2A", price: 1290, qty: 9 },
      { color: "White", rack: "Rack 2B", price: 1290, qty: 5 },
      { color: "Green", rack: "Rack 2B", price: 1290, qty: 2 },
      { color: "Matt Grey", rack: "Rack 2B", price: 1290, qty: 6 },
    ],
  },
  {
    floor: "3rd Floor", brand: "Suzuki", model: "Access", engineType: "BS-6", name: "Visor", unit: "pcs",
    variants: [
      { color: "Blue", rack: "Rack 2C", price: 740, qty: 6 },
      { color: "Matt Silver", rack: "Rack 2C", price: 740, qty: 3 },
      { color: "Black", rack: "Rack 2C", price: 740, qty: 10 },
      { color: "White", rack: "Rack 2C", price: 740, qty: 5 },
      { color: "Green", rack: "Rack 2D", price: 740, qty: 0 },
      { color: "Matt Grey", rack: "Rack 2D", price: 740, qty: 4 },
    ],
  },
  {
    floor: "3rd Floor", brand: "Suzuki", model: "Access", engineType: "BS-7", name: "Nose", unit: "pcs",
    variants: [
      { color: "Black", rack: "Rack 3A", price: 1380, qty: 8 },
      { color: "White", rack: "Rack 3A", price: 1380, qty: 6 },
      { color: "Matt Blue", rack: "Rack 3A", price: 1380, qty: 5 },
      { color: "Green", rack: "Rack 3B", price: 1380, qty: 3 },
      { color: "Beige", rack: "Rack 3B", price: 1380, qty: 4 },
    ],
  },
  {
    floor: "3rd Floor", brand: "Suzuki", model: "Access", engineType: "BS-7", name: "Visor", unit: "pcs",
    variants: [
      { color: "Black", rack: "Rack 3C", price: 790, qty: 7 },
      { color: "White", rack: "Rack 3C", price: 790, qty: 5 },
      { color: "Matt Blue", rack: "Rack 3C", price: 790, qty: 4 },
      { color: "Green", rack: "Rack 3D", price: 790, qty: 2 },
      { color: "Beige", rack: "Rack 3D", price: 790, qty: 6 },
    ],
  },
  // 3rd Floor — TVS
  {
    floor: "3rd Floor", brand: "TVS", model: "Jupiter", engineType: "BS-6", name: "Nose", unit: "pcs",
    variants: [
      { color: "Matt Blue", rack: "Rack 4A", price: 1180, qty: 6 },
      { color: "Grey", rack: "Rack 4A", price: 1180, qty: 4 },
      { color: "White", rack: "Rack 4A", price: 1180, qty: 5 },
    ],
  },
  {
    floor: "3rd Floor", brand: "TVS", model: "Ntorq", engineType: "BS-6", name: "Visor", unit: "pcs",
    variants: [
      { color: "Yellow", rack: "Rack 4B", price: 690, qty: 5 },
      { color: "Red", rack: "Rack 4B", price: 690, qty: 2 },
      { color: "Matt Black", rack: "Rack 4B", price: 690, qty: 8 },
    ],
  },

  // 1st Floor — Honda
  {
    floor: "1st Floor", brand: "Honda", model: "Activa", engineType: "BS-6", name: "Nose", unit: "pcs",
    variants: [
      { color: "Pearl White", rack: "Rack 1A", price: 1220, qty: 9 },
      { color: "Matt Grey", rack: "Rack 1A", price: 1220, qty: 6 },
      { color: "Blue", rack: "Rack 1B", price: 1220, qty: 4 },
      { color: "Black", rack: "Rack 1B", price: 1220, qty: 11 },
    ],
  },
  {
    floor: "1st Floor", brand: "Honda", model: "Activa", engineType: "BS-6", name: "Front Mudguard", unit: "pcs",
    variants: [
      { color: "Matt Black", rack: "Rack 2A", price: 820, qty: 7 },
      { color: "Pearl White", rack: "Rack 2A", price: 820, qty: 5 },
      { color: "Red", rack: "Rack 2B", price: 820, qty: 3 },
    ],
  },
  {
    floor: "1st Floor", brand: "Honda", model: "Shine", engineType: "BS-4", name: "Visor", unit: "pcs",
    variants: [
      { color: "Black", rack: "Rack 3A", price: 650, qty: 8 },
      { color: "Red", rack: "Rack 3A", price: 650, qty: 1 },
    ],
  },

  // 2nd Floor — Hero
  {
    floor: "2nd Floor", brand: "Hero", model: "Splendor+", engineType: "BS-4", name: "Visor", unit: "pcs",
    variants: [
      { color: "Black", rack: "Rack 1A", price: 540, qty: 14 },
      { color: "Silver", rack: "Rack 1A", price: 540, qty: 6 },
    ],
  },
  {
    floor: "2nd Floor", brand: "Hero", model: "Splendor+", engineType: "BS-6", name: "Visor", unit: "pcs",
    variants: [
      { color: "Black", rack: "Rack 1B", price: 590, qty: 12 },
      { color: "Maroon", rack: "Rack 1B", price: 590, qty: 4 },
      { color: "Blue", rack: "Rack 1B", price: 590, qty: 0 },
    ],
  },
  {
    floor: "2nd Floor", brand: "Hero", model: "HF Deluxe", engineType: "BS-6", name: "Side Panel", unit: "pair",
    variants: [
      { color: "Black", rack: "Rack 2A", price: 620, qty: 9 },
      { color: "Red", rack: "Rack 2A", price: 620, qty: 5 },
    ],
  },
];

async function migrateStockLogIfNeeded(client: Client): Promise<void> {
  const info = await client.execute("PRAGMA table_info(stock_log)");
  const cols = new Set(info.rows.map((r) => String(r.name)));
  if (!cols.has("variant_id")) {
    await client.execute("ALTER TABLE stock_log ADD COLUMN variant_id INTEGER");
  }
}

async function migrateLegacyItemsIfPresent(client: Client): Promise<void> {
  const tableCheck = await client.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'items'"
  );
  if (tableCheck.rows.length === 0) return;

  const prodCountRes = await client.execute("SELECT COUNT(*) AS count FROM products");
  if (Number(prodCountRes.rows[0]?.count ?? 0) > 0) return;

  const legacyRes = await client.execute("SELECT * FROM items");
  if (legacyRes.rows.length === 0) return;

  const tx = await client.transaction("write");
  try {
    for (const r of legacyRes.rows) {
      const floor = String(r.floor ?? "1st Floor") || "1st Floor";
      const brand = String(r.brand ?? "Other") || "Other";
      const name = String(r.name ?? "Part");
      const unit = String(r.unit ?? "pcs") || "pcs";
      const color = String(r.color ?? "").trim() || "Standard";
      const rack = String(r.rack ?? "");
      const partNumber = String(r.part_number ?? "");
      const price = Number(r.price ?? 0);
      const quantity = Number(r.quantity ?? 0);
      const lowStockAt = Number(r.low_stock_at ?? 3);

      const pRes = await tx.execute({
        sql: `INSERT INTO products (floor, brand, model, engine_type, name, unit)
              VALUES (?, ?, '', '', ?, ?)
              ON CONFLICT(brand, model, engine_type, name) DO UPDATE SET floor = excluded.floor
              RETURNING id`,
        args: [floor, brand, name, unit],
      });
      const productId = Number(pRes.rows[0].id);

      await tx.execute({
        sql: `INSERT OR IGNORE INTO product_variants (product_id, color, part_number, rack, price, quantity, low_stock_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [productId, color, partNumber, rack, price, quantity, lowStockAt],
      });
    }
    await tx.commit();
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

async function initSchemaAndSeed(client: Client): Promise<void> {
  await client.execute("PRAGMA foreign_keys = ON").catch(() => undefined);

  for (const sql of SCHEMA_STATEMENTS) {
    await client.execute(sql);
  }

  await migrateStockLogIfNeeded(client);
  await migrateLegacyItemsIfPresent(client);

  if (process.env.DISABLE_AUTO_SEED === "true") return;

  const countRes = await client.execute("SELECT COUNT(*) AS count FROM products");
  if (Number(countRes.rows[0]?.count ?? 0) > 0) return;

  const tx = await client.transaction("write");
  try {
    const check = await tx.execute("SELECT COUNT(*) AS count FROM products");
    if (Number(check.rows[0]?.count ?? 0) > 0) {
      await tx.rollback();
      return;
    }

    const sampleLogRefs: { label: string; variantId: number; action: "SOLD" | "ADDED"; qty: number; bal: number; note: string; hrsAgo: number }[] = [];

    for (const p of SAMPLE_PRODUCTS) {
      const pRes = await tx.execute({
        sql: `INSERT INTO products (floor, brand, model, engine_type, name, unit)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [p.floor, p.brand, p.model, p.engineType, p.name, p.unit],
      });
      const productId = Number(pRes.lastInsertRowid);

      for (const v of p.variants) {
        const vRes = await tx.execute({
          sql: `INSERT INTO product_variants (product_id, color, part_number, rack, price, quantity, low_stock_at)
                VALUES (?, ?, '', ?, ?, ?, ?)`,
          args: [productId, v.color, v.rack, v.price, v.qty, v.lowAt ?? 3],
        });
        const variantId = Number(vRes.lastInsertRowid);

        if (p.model === "Access" && p.engineType === "BS-6" && p.name === "Nose" && v.color === "Blue") {
          sampleLogRefs.push({
            label: `${p.brand} ${p.model} ${p.engineType} ${p.name} · ${v.color}`,
            variantId, action: "ADDED", qty: 5, bal: v.qty, note: "Suzuki delivery", hrsAgo: 18,
          });
        }
        if (p.model === "Access" && p.engineType === "BS-6" && p.name === "Visor" && v.color === "Green") {
          sampleLogRefs.push({
            label: `${p.brand} ${p.model} ${p.engineType} ${p.name} · ${v.color}`,
            variantId, action: "SOLD", qty: 2, bal: v.qty, note: "Last piece sold out", hrsAgo: 6,
          });
        }
        if (p.model === "Access" && p.engineType === "BS-7" && p.name === "Nose" && v.color === "Beige") {
          sampleLogRefs.push({
            label: `${p.brand} ${p.model} ${p.engineType} ${p.name} · ${v.color}`,
            variantId, action: "ADDED", qty: 4, bal: v.qty, note: "New BS-7 stock", hrsAgo: 2,
          });
        }
        if (p.model === "Activa" && p.name === "Nose" && v.color === "Pearl White") {
          sampleLogRefs.push({
            label: `${p.brand} ${p.model} ${p.engineType} ${p.name} · ${v.color}`,
            variantId, action: "SOLD", qty: 1, bal: v.qty, note: "Counter sale", hrsAgo: 1,
          });
        }
      }
    }

    const now = Date.now();
    for (const l of sampleLogRefs) {
      await tx.execute({
        sql: `INSERT INTO stock_log (variant_id, item_name, action, quantity, balance_after, note, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [
          l.variantId,
          l.label,
          l.action,
          l.qty,
          l.bal,
          l.note,
          new Date(now - l.hrsAgo * 3600 * 1000).toISOString(),
        ],
      });
    }

    await tx.commit();
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

export async function getDb(): Promise<Client> {
  const client = getClient();
  if (!globalForDb.__godownInitPromise) {
    globalForDb.__godownInitPromise = initSchemaAndSeed(client).catch((err) => {
      globalForDb.__godownInitPromise = undefined;
      throw err;
    });
  }
  await globalForDb.__godownInitPromise;
  return client;
}

export async function withTransaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const client = await getDb();
  const tx = await client.transaction("write");
  try {
    const result = await fn(tx);
    await tx.commit();
    return result;
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}
