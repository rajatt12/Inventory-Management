# Godown Stock — Two-Wheeler AutoParts Inventory

Simple, fast inventory tracker for a 3-floor two-wheeler autoparts godown:

- **1st Floor:** Honda
- **2nd Floor:** Hero
- **3rd Floor:** Suzuki & TVS

Structured cleanly as **Products → Engine Type (`BS-4` / `BS-6` / `BS-7`) → Color Variants**, with each color tracking its own **Rack Number**, **Price (₹)**, and **Quantity**.

Works locally with SQLite (`data/godown.db`) and deploys directly to **Vercel / Netlify + Turso** (`@libsql/client`).

---

## Database Structure (3 Tables)

- **`products`** — `floor`, `brand`, `model`, `engine_type` (`BS-4` / `BS-6` / `BS-7`), `name` (e.g., `Nose`, `Visor`, `Front Mudguard`), `unit`
- **`product_variants`** — `product_id`, `color`, `rack`, `part_number`, `price`, `quantity`, `low_stock_at`
- **`stock_log`** — `variant_id`, `item_name`, `action` (`SOLD` / `ADDED` / `NEW` / `EDITED`), `quantity`, `balance_after`, `note`, `created_at`

*(Existing databases from the earlier single-table version migrate automatically into `products` + `product_variants` on first run.)*

---

## Run Locally

```powershell
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deploy Live (Vercel / Netlify + Turso)

Set these environment variables:

```env
TURSO_DATABASE_URL=libsql://your-db-name-your-org.turso.io
TURSO_AUTH_TOKEN=your-turso-auth-token
```

*(Optional: set `DISABLE_AUTO_SEED=true` to start with an empty database.)*
