import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/db";
import { getItemById, getItems, getSummary } from "@/lib/queries";

const createItemSchema = z.object({
  name: z.string().trim().min(2, "Item name is required.").max(140),
  partNumber: z.string().trim().max(60).optional().default(""),
  brand: z.string().trim().max(60).optional().default(""),
  floor: z.enum(["1st Floor", "2nd Floor", "3rd Floor"]).default("1st Floor"),
  category: z.string().trim().min(1).max(50).optional().default("Body & Panels"),
  rack: z.string().trim().min(1, "Rack number is required.").max(50),
  color: z.string().trim().max(40).optional().default(""),
  unit: z.string().trim().min(1).max(20).optional().default("pcs"),
  price: z.coerce.number().min(0, "Price cannot be negative.").default(0),
  quantity: z.coerce.number().int().min(0, "Quantity cannot be negative.").default(0),
  lowStockAt: z.coerce.number().int().min(0).default(5),
});

export async function GET() {
  const items = await getItems();
  const summary = getSummary(items);
  return NextResponse.json({ items, summary });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid item details." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const newId = await withTransaction(async (tx) => {
      const res = await tx.execute({
        sql: `INSERT INTO items (name, part_number, brand, floor, category, rack, color, unit, price, quantity, low_stock_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          d.name,
          d.partNumber,
          d.brand,
          d.floor,
          d.category,
          d.rack,
          d.color,
          d.unit,
          d.price,
          d.quantity,
          d.lowStockAt,
        ],
      });
      const id = Number(res.lastInsertRowid);

      await tx.execute({
        sql: `INSERT INTO stock_log (item_id, item_name, action, quantity, balance_after, note)
              VALUES (?, ?, 'NEW', ?, ?, ?)`,
        args: [
          id,
          d.name,
          d.quantity,
          d.quantity,
          `Added to ${d.floor} · ${d.rack}${d.color ? ` (${d.color})` : ""}`,
        ],
      });

      return id;
    });

    const item = await getItemById(newId);
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    console.error("Create item error:", err);
    return NextResponse.json({ error: "Failed to add item." }, { status: 500 });
  }
}
