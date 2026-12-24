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
    floor TEXT NOT NULL DEFAULT '1st Floor',
    category TEXT NOT NULL DEFAULT 'General',
    rack TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT '',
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

// [name, part_number, brand, floor, category, rack, color, unit, price, quantity, low_stock_at]
const SAMPLE_ITEMS: [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  number,
  number,
  number
][] = [
  // 1st Floor — Honda
  ["Activa 6G Front Mudguard", "HND-MG-A6G-BLK", "Honda", "1st Floor", "Body & Panels", "Rack 1", "Matte Black", "pcs", 820, 14, 4],
  ["Activa 6G Side Panel Set", "HND-SP-A6G-WHT", "Honda", "1st Floor", "Body & Panels", "Rack 1", "Pearl White", "set", 1450, 8, 3],
  ["Honda Shine Headlight Visor", "HND-VIS-SHN-RED", "Honda", "1st Floor", "Body & Panels", "Rack 2", "Red", "pcs", 690, 4, 5],
  ["Activa 125 Nose Fairing", "HND-NF-A125-GRY", "Honda", "1st Floor", "Body & Panels", "Rack 2", "Grey", "pcs", 780, 11, 4],
  ["Honda Dio Front Panel", "HND-FP-DIO-BLU", "Honda", "1st Floor", "Body & Panels", "Rack 3", "Blue", "pcs", 1120, 6, 3],
  ["Honda Unicorn Rear Brake Shoe", "HND-BS-UNI-01", "Honda", "1st Floor", "Brakes", "Rack 4", "Silver", "set", 380, 22, 6],

  // 2nd Floor — Hero
  ["Splendor+ Headlight Visor", "HRO-VIS-SPL-BLK", "Hero", "2nd Floor", "Body & Panels", "Rack 1", "Black", "pcs", 540, 18, 5],
  ["Splendor+ Fuel Tank Cover", "HRO-TK-SPL-MRN", "Hero", "2nd Floor", "Body & Panels", "Rack 1", "Maroon", "pcs", 2450, 5, 3],
  ["HF Deluxe Side Cover Pair", "HRO-SC-HFD-RED", "Hero", "2nd Floor", "Body & Panels", "Rack 2", "Red", "pair", 620, 12, 4],
  ["Passion Pro Front Mudguard", "HRO-MG-PAS-BLU", "Hero", "2nd Floor", "Body & Panels", "Rack 2", "Blue", "pcs", 650, 3, 4],
  ["Glamour Tail Panel Set", "HRO-TP-GLM-SLV", "Hero", "2nd Floor", "Body & Panels", "Rack 3", "Silver", "set", 980, 9, 3],
  ["Splendor+ Silencer Guard", "HRO-SG-SPL-CHR", "Hero", "2nd Floor", "Exhaust & Chrome", "Rack 4", "Chrome", "pcs", 410, 0, 5],

  // 3rd Floor — Suzuki & TVS
  ["Access 125 Front Apron", "SUZ-AP-ACC-WHT", "Suzuki", "3rd Floor", "Body & Panels", "Rack 1", "Pearl White", "pcs", 1380, 9, 3],
  ["Access 125 Rear Side Panel", "SUZ-SP-ACC-MBL", "Suzuki", "3rd Floor", "Body & Panels", "Rack 1", "Matte Black", "set", 1590, 4, 4],
  ["Burgman Street Visor Set", "SUZ-VIS-BRG-GRY", "Suzuki", "3rd Floor", "Body & Panels", "Rack 2", "Grey", "set", 1250, 7, 3],
  ["TVS Jupiter Front Mudguard", "TVS-MG-JUP-BLU", "TVS", "3rd Floor", "Body & Panels", "Rack 3", "Navy Blue", "pcs", 740, 13, 4],
  ["TVS Ntorq Front Shield", "TVS-FS-NTQ-YLW", "TVS", "3rd Floor", "Body & Panels", "Rack 3", "Yellow", "pcs", 1180, 6, 3],
  ["Apache RTR 160 Tank Cowl", "TVS-TC-RTR-RED", "TVS", "3rd Floor", "Body & Panels", "Rack 4", "Red", "pair", 1420, 2, 4],
];

async function runMigrations(client: Client): Promise<void> {
  const info = await client.execute("PRAGMA table_info(items)");
  const existingCols = new Set(info.rows.map((r) => String(r.name)));

  if (!existingCols.has("floor")) {
    await client.execute("ALTER TABLE items ADD COLUMN floor TEXT NOT NULL DEFAULT '1st Floor'");
  }
  if (!existingCols.has("color")) {
    await client.execute("ALTER TABLE items ADD COLUMN color TEXT NOT NULL DEFAULT ''");
  }
}

async function initSchemaAndSeed(client: Client): Promise<void> {
  await client.execute("PRAGMA foreign_keys = ON").catch(() => undefined);

  for (const sql of SCHEMA_STATEMENTS) {
    await client.execute(sql);
  }

  // Safely upgrade existing databases (Turso or local) without losing data
  await runMigrations(client);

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
        sql: `INSERT INTO items (name, part_number, brand, floor, category, rack, color, unit, price, quantity, low_stock_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      { idx: 0, action: "ADDED", qty: 5, bal: 14, note: "Honda shipment received", hrsAgo: 22 },
      { idx: 6, action: "SOLD", qty: 3, bal: 18, note: "Walk-in workshop", hrsAgo: 14 },
      { idx: 11, action: "SOLD", qty: 4, bal: 0, note: "Last chrome guard sold", hrsAgo: 7 },
      { idx: 12, action: "ADDED", qty: 4, bal: 9, note: "Suzuki stock delivery", hrsAgo: 4 },
      { idx: 17, action: "SOLD", qty: 2, bal: 2, note: "Counter sale", hrsAgo: 1 },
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
