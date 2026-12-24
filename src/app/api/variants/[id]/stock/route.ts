import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/db";
import { formatProductLabel } from "@/lib/catalog";

const stockUpdateSchema = z.object({
  action: z.enum(["SOLD", "ADDED"]),
  quantity: z.coerce.number().int().positive("Enter a quantity greater than 0."),
  note: z.string().trim().max(200).optional().default(""),
});

export async function POST(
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
    const parsed = stockUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid stock update." },
        { status: 400 }
      );
    }

    const { action, quantity, note } = parsed.data;

    const result = await withTransaction(async (tx) => {
      const res = await tx.execute({
        sql: `SELECT v.id, v.color, v.rack, v.quantity,
                     p.floor, p.brand, p.model, p.engine_type, p.name, p.unit
              FROM product_variants v
              JOIN products p ON p.id = v.product_id
              WHERE v.id = ?`,
        args: [variantId],
      });
      const existing = res.rows[0];
      if (!existing) throw new Error("NOT_FOUND");

      const currentQty = Number(existing.quantity);
      let nextQty = currentQty;
      if (action === "SOLD") {
        if (currentQty < quantity) throw new Error(`NOT_ENOUGH:${currentQty}`);
        nextQty = currentQty - quantity;
      } else {
        nextQty = currentQty + quantity;
      }

      await tx.execute({
        sql: `UPDATE product_variants SET quantity = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
        args: [nextQty, variantId],
      });

      const baseLabel = formatProductLabel({
        brand: String(existing.brand),
        model: String(existing.model),
        engineType: String(existing.engine_type),
        name: String(existing.name),
      });
      const fullLabel = `${baseLabel} · ${String(existing.color)}`;

      await tx.execute({
        sql: `INSERT INTO stock_log (variant_id, item_name, action, quantity, balance_after, note)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [variantId, fullLabel, action, quantity, nextQty, note || null],
      });

      return {
        label: fullLabel,
        quantity: nextQty,
        unit: String(existing.unit),
      };
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "NOT_FOUND") {
        return NextResponse.json({ error: "Color variant not found." }, { status: 404 });
      }
      if (err.message.startsWith("NOT_ENOUGH:")) {
        const available = err.message.split(":")[1];
        return NextResponse.json(
          { error: `Only ${available} left in stock. Cannot sell more than available.` },
          { status: 409 }
        );
      }
    }
    console.error("Stock update error:", err);
    return NextResponse.json({ error: "Failed to update stock." }, { status: 500 });
  }
}
