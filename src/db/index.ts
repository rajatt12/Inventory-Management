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
  `CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    part_number TEXT NOT NULL DEFAULT '',
    brand TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'General',
    rack TEXT NOT NULL DEFAULT '',
    unit TEXT NOT NULL DEFAULT 'pcs',
    price REAL NOT NULL DEFAULT 0 CHECK (price >= 0),
    quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    low_stock_at INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_at >= 0),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS stock_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER,
    item_name TEXT NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('SOLD', 'ADDED', 'NEW', 'EDITED')),
    quantity INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE SET NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_stock_log_created_at ON stock_log(created_at)`,
];

const SAMPLE_ITEMS: [string, string, string, string, string, string, number, number, number][] = [
  ["Front Brake Pad Set (Swift / Dzire)", "BOS-F002-024", "Bosch", "Brakes", "Rack 1", "set", 1250, 28, 6],
  ["Rear Brake Shoe Set (Creta / i20)", "BOS-F002-091", "Bosch", "Brakes", "Rack 1", "set", 960, 14, 5],
  ["Brake Disc Rotor Front (Nexon)", "BOS-RTR-402", "Bosch", "Brakes", "Rack 1", "pair", 3650, 5, 3],
  ["Oil Filter (Hyundai i20 / Venue)", "MAH-OX-414D", "Mahle", "Filters", "Rack 2", "pcs", 270, 42, 10],
  ["Engine Air Filter (Tata Nexon)", "PUR-LX-2841", "Purolator", "Filters", "Rack 2", "pcs", 340, 19, 6],
  ["Cabin AC Filter Carbon (Honda City)", "MAH-CF-229", "Mahle", "Filters", "Rack 2", "pcs", 550, 4, 5],
  ["Diesel Fuel Filter (Bolero / Scorpio)", "PUR-DF-710", "Purolator", "Filters", "Rack 2", "pcs", 495, 3, 6],
  ["Magnatec 5W-30 Engine Oil (3.5L)", "CAS-5W30-3.5", "Castrol", "Oils & Fluids", "Rack 3", "can", 1799, 22, 6],
  ["DOT 4 Brake Fluid (500ml)", "BOS-DOT4-500", "Bosch", "Oils & Fluids", "Rack 3", "bottle", 295, 30, 8],
  ["Clutch Plate Kit (Swift Diesel)", "VAL-826991", "Valeo", "Engine", "Rack 4", "kit", 4250, 8, 3],
  ["Drive Belt Serpentine (Swift / Baleno)", "SKF-6PK1180", "SKF", "Engine", "Rack 4", "pcs", 720, 4, 5],
  ["Front Wheel Bearing Kit (WagonR)", "SKF-VKBA-3651", "SKF", "Engine", "Rack 4", "kit", 1080, 12, 4],
  ["Spark Plug Nickel (Honda City)", "NGK-BKR6E-11", "NGK", "Electrical", "Rack 5", "pcs", 185, 56, 15],
  ["Car Battery 35Ah (Alto / WagonR)", "EXD-M40-35", "Exide", "Electrical", "Rack 5", "pcs", 4100, 6, 3],
  ["Headlamp Relay 4-Pin (12V 40A)", "MND-RLY-40A", "Uno Minda", "Electrical", "Rack 5", "pcs", 170, 0, 10],
  ["Aero Eco Wiper Blade 20\"", "BOS-ECO-20", "Bosch", "Body & Lights", "Rack 6", "pcs", 320, 24, 6],
  ["Dual Tone Electric Horn (12V)", "MND-HRN-12V", "Uno Minda", "Body & Lights", "Rack 6", "set", 680, 16, 5],
  ["Rear Gas Shock Absorber (Scorpio)", "GAB-19221", "Gabriel", "Suspension", "Rack 6", "pcs", 1890, 9, 4],
];

async function initSchemaAndSeed(client: Client): Promise<void> {
  // Enable foreign keys for this connection (best-effort for local file DBs)
  await client.execute("PRAGMA foreign_keys = ON").catch(() => undefined);

  for (const sql of SCHEMA_STATEMENTS) {
    await client.execute(sql);
  }

  if (process.env.DISABLE_AUTO_SEED === "true") return;

  const countRes = await client.execute("SELECT COUNT(*) AS count FROM items");
  const count = Number(countRes.rows[0]?.count ?? 0);
  if (count > 0) return;

  const tx = await client.transaction("write");
  try {
    const check = await tx.execute("SELECT COUNT(*) AS count FROM items");
    if (Number(check.rows[0]?.count ?? 0) > 0) {
      await tx.rollback();
      return;
    }

    const inserted: { id: number; name: string }[] = [];
    for (const row of SAMPLE_ITEMS) {
      const r = await tx.execute({
        sql: `INSERT INTO items (name, part_number, brand, category, rack, unit, price, quantity, low_stock_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: row,
      });
      inserted.push({ id: Number(r.lastInsertRowid), name: row[0] });
    }

    const now = Date.now();
    const recentLogs: {
      idx: number;
      action: "SOLD" | "ADDED";
      qty: number;
      bal: number;
      note: string;
      hrsAgo: number;
    }[] = [
      { idx: 0, action: "ADDED", qty: 10, bal: 28, note: "Bosch distributor delivery", hrsAgo: 26 },
      { idx: 3, action: "SOLD", qty: 4, bal: 42, note: "Service workshop order", hrsAgo: 18 },
      { idx: 7, action: "SOLD", qty: 2, bal: 22, note: "Counter sale", hrsAgo: 9 },
      { idx: 14, action: "SOLD", qty: 5, bal: 0, note: "Last stock sold out", hrsAgo: 5 },
      { idx: 15, action: "SOLD", qty: 3, bal: 24, note: "Walk-in customer", hrsAgo: 2 },
      { idx: 13, action: "ADDED", qty: 3, bal: 6, note: "Exide batch received", hrsAgo: 1 },
    ];

    for (const l of recentLogs) {
      const item = inserted[l.idx];
      await tx.execute({
        sql: `INSERT INTO stock_log (item_id, item_name, action, quantity, balance_after, note, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [
          item.id,
          item.name,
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
