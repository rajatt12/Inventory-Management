# Godown Stock — Simple AutoParts Inventory

A clean, single-page inventory app for an autoparts showroom owner to see **every item in the godown**, **mark items sold**, and **add new stock** in seconds.

Works **both locally** (single SQLite file `data/godown.db`) **and in the cloud** on **Vercel / Netlify** using **Turso** (hosted SQLite via `@libsql/client`).

---

## Features

- **Single-Page Godown View** — Total items, total stock units, and low/out-of-stock count at a glance.
- **Instant `− Sold` Button** — Quick tap buttons (`1, 2, 3, 5`) or custom quantity, live stock preview (`28 → 26`), blocks overselling.
- **Instant `+ Add` Button** — Quick tap buttons (`1, 5, 10, 20`) or custom quantity to restock.
- **Add / Edit / Delete Items** — Name, quantity, price (₹), brand, part number, category, unit, rack note, and low-stock alert level.
- **Search, Filter & CSV Export** — Search name/part #/brand/rack, filter by category or `Low`/`Out`, export to Excel/CSV.
- **Recent History** — Popup showing recent Sold / Added / New stock updates with timestamps and remaining balance.
- **PC & Phone Ready** — Clean table on desktop, touch-friendly cards on mobile.

---

## Run Locally (No Cloud Account Needed)

```powershell
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without any `.env` file, the app automatically creates `data/godown.db` with 18 sample autoparts.

---

## Deploy Live Demo Link (Vercel / Netlify + Turso — Free Tier)

1. **Create a free database on [Turso](https://turso.tech):**
   - Sign in → **Create Database** (e.g., `godown-stock`)
   - Copy the **Database URL** (`libsql://...`)
   - Click **Create Token** and copy the **Auth Token**

2. **Push this project to GitHub.**

3. **Import the repo on [Vercel](https://vercel.com) or [Netlify](https://netlify.com)** and add these two environment variables (see `.env.example`):
   ```env
   TURSO_DATABASE_URL=libsql://your-db-name-your-org.turso.io
   TURSO_AUTH_TOKEN=your-turso-auth-token
   ```
   *(Optional: add `DISABLE_AUTO_SEED=true` when you want to deliver a blank database to the client.)*

4. **Deploy!** Tables and sample autoparts are created automatically on the first visit, and all changes persist permanently in Turso.
