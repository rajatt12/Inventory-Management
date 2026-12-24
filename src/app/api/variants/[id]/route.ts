import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/db";
import { formatProductLabel } from "@/lib/catalog";

const updateVariantSchema = z.object({
  color: z.string().trim().min(1).max(40).optional(),
  partNumber: z.string().trim().max(60).optional(),
  rack: z.string().trim().min(1).max(40).optional(),
  price: z.coerce.number().min(0).optional(),
  quantity: z.coerce.number().int().min(0).optional(),
  lowStockAt: z.coerce.number().int().min(0).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const variantId = Number(id);
  if (!Number.isInteger(variantId) || variantId <= 0) {
    return NextResponse.json({ error: "Invalid variant ID." }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = updateVariantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid variant update." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const found = await withTransaction(async (tx) => {
      const res = await tx.execute({
        sql: `SELECT v.id, v.product_id, v.color, v.quantity,
                     p.brand, p.model, p.engine_type, p.name
              FROM product_variants v
              JOIN products p ON p.id = v.product_id
              WHERE v.id = ?`,
        args: [variantId],
      });
      const existing = res.rows[0];
      if (!existing) return false;

      const prevColor = String(existing.color);
      const prevQty = Number(existing.quantity);

      const fields: Record<string, string | number> = {};
      if (d.color !== undefined) fields.color = d.color;
      if (d.partNumber !== undefined) fields.part_number = d.partNumber;
      if (d.rack !== undefined) fields.rack = d.rack;
      if (d.price !== undefined) fields.price = d.price;
      if (d.quantity !== undefined) fields.quantity = d.quantity;
      if (d.lowStockAt !== undefined) fields.low_stock_at = d.lowStockAt;

      const keys = Object.keys(fields);
      if (keys.length > 0) {
        const sets = keys.map((k) => `${k} = ?`).join(", ");
        await tx.execute({
          sql: `UPDATE product_variants SET ${sets}, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
          args: [...keys.map((k) => fields[k]), variantId],
        });
      }

      if (d.quantity !== undefined && d.quantity !== prevQty) {
        const label = formatProductLabel({
          brand: String(existing.brand),
          model: String(existing.model),
          engineType: String(existing.engine_type),
          name: String(existing.name),
        });
        await tx.execute({
          sql: `INSERT INTO stock_log (variant_id, item_name, action, quantity, balance_after, note)
                VALUES (?, ?, 'EDITED', ?, ?, ?)`,
          args: [
            variantId,
            `${label} · ${d.color ?? prevColor}`,
            Math.abs(d.quantity - prevQty),
            d.quantity,
            `Stock changed from ${prevQty} to ${d.quantity}`,
          ],
        });
      }
      return true;
    });

    if (!found) return NextResponse.json({ error: "Color variant not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      return NextResponse.json(
        { error: "This color already exists for this product." },
        { status: 409 }
      );
    }
    console.error("Update variant error:", err);
    return NextResponse.json({ error: "Failed to update color variant." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const variantId = Number(id);
  if (!Number.isInteger(variantId) || variantId <= 0) {
    return NextResponse.json({ error: "Invalid variant ID." }, { status: 400 });
  }

  const deleted = await withTransaction(async (tx) => {
    const res = await tx.execute({
      sql: "DELETE FROM product_variants WHERE id = ?",
      args: [variantId],
    });
    return res.rowsAffected > 0;
  });

  if (!deleted) return NextResponse.json({ error: "Color variant not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
