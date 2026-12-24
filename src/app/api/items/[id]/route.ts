import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/db";
import { getItemById } from "@/lib/queries";

const updateItemSchema = z.object({
  name: z.string().trim().min(2, "Item name is required.").max(140).optional(),
  partNumber: z.string().trim().max(60).optional(),
  brand: z.string().trim().max(60).optional(),
  floor: z.enum(["1st Floor", "2nd Floor", "3rd Floor"]).optional(),
  category: z.string().trim().min(1).max(50).optional(),
  rack: z.string().trim().min(1, "Rack number is required.").max(50).optional(),
  color: z.string().trim().max(40).optional(),
  unit: z.string().trim().min(1).max(20).optional(),
  price: z.coerce.number().min(0).optional(),
  quantity: z.coerce.number().int().min(0).optional(),
  lowStockAt: z.coerce.number().int().min(0).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const itemId = Number(id);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    return NextResponse.json({ error: "Invalid item ID." }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = updateItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid item update." },
        { status: 400 }
      );
    }

    const d = parsed.data;

    const updated = await withTransaction(async (tx) => {
      const existingRes = await tx.execute({
        sql: `SELECT id, name, quantity FROM items WHERE id = ?`,
        args: [itemId],
      });
      const existing = existingRes.rows[0];
      if (!existing) return null;

      const prevName = String(existing.name);
      const prevQty = Number(existing.quantity);

      const fields: Record<string, string | number> = {};
      if (d.name !== undefined) fields.name = d.name;
      if (d.partNumber !== undefined) fields.part_number = d.partNumber;
      if (d.brand !== undefined) fields.brand = d.brand;
      if (d.floor !== undefined) fields.floor = d.floor;
      if (d.category !== undefined) fields.category = d.category;
      if (d.rack !== undefined) fields.rack = d.rack;
      if (d.color !== undefined) fields.color = d.color;
      if (d.unit !== undefined) fields.unit = d.unit;
      if (d.price !== undefined) fields.price = d.price;
      if (d.quantity !== undefined) fields.quantity = d.quantity;
      if (d.lowStockAt !== undefined) fields.low_stock_at = d.lowStockAt;

      const keys = Object.keys(fields);
      if (keys.length > 0) {
        const sets = keys.map((k) => `${k} = ?`).join(", ");
        await tx.execute({
          sql: `UPDATE items SET ${sets}, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
          args: [...keys.map((k) => fields[k]), itemId],
        });
      }

      if (d.quantity !== undefined && d.quantity !== prevQty) {
        await tx.execute({
          sql: `INSERT INTO stock_log (item_id, item_name, action, quantity, balance_after, note)
                VALUES (?, ?, 'EDITED', ?, ?, ?)`,
          args: [
            itemId,
            d.name ?? prevName,
            Math.abs(d.quantity - prevQty),
            d.quantity,
            `Stock changed from ${prevQty} to ${d.quantity}`,
          ],
        });
      }

      return true;
    });

    if (!updated) {
      return NextResponse.json({ error: "Item not found." }, { status: 404 });
    }

    return NextResponse.json({ item: await getItemById(itemId) });
  } catch (err) {
    console.error("Update item error:", err);
    return NextResponse.json({ error: "Failed to update item." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const itemId = Number(id);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    return NextResponse.json({ error: "Invalid item ID." }, { status: 400 });
  }

  const deleted = await withTransaction(async (tx) => {
    const res = await tx.execute({
      sql: `DELETE FROM items WHERE id = ?`,
      args: [itemId],
    });
    return res.rowsAffected > 0;
  });

  if (!deleted) {
    return NextResponse.json({ error: "Item not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
