import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/db";
import { getProductById } from "@/lib/queries";

const updateProductSchema = z.object({
  floor: z.enum(["1st Floor", "2nd Floor", "3rd Floor"]).optional(),
  brand: z.string().trim().min(1).max(50).optional(),
  model: z.string().trim().max(60).optional(),
  engineType: z.string().trim().max(20).optional(),
  name: z.string().trim().min(2).max(100).optional(),
  unit: z.string().trim().min(1).max(20).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const productId = Number(id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return NextResponse.json({ error: "Invalid product ID." }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = updateProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid product update." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const ok = await withTransaction(async (tx) => {
      const existing = await tx.execute({
        sql: "SELECT id FROM products WHERE id = ?",
        args: [productId],
      });
      if (!existing.rows[0]) return false;

      const fields: Record<string, string> = {};
      if (d.floor !== undefined) fields.floor = d.floor;
      if (d.brand !== undefined) fields.brand = d.brand;
      if (d.model !== undefined) fields.model = d.model;
      if (d.engineType !== undefined) fields.engine_type = d.engineType;
      if (d.name !== undefined) fields.name = d.name;
      if (d.unit !== undefined) fields.unit = d.unit;

      const keys = Object.keys(fields);
      if (keys.length > 0) {
        const sets = keys.map((k) => `${k} = ?`).join(", ");
        await tx.execute({
          sql: `UPDATE products SET ${sets}, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
          args: [...keys.map((k) => fields[k]), productId],
        });
      }
      return true;
    });

    if (!ok) return NextResponse.json({ error: "Product not found." }, { status: 404 });
    return NextResponse.json({ product: await getProductById(productId) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      return NextResponse.json(
        { error: "Another product with this brand, model, BS type, and name already exists." },
        { status: 409 }
      );
    }
    console.error("Update product error:", err);
    return NextResponse.json({ error: "Failed to update product." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const productId = Number(id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return NextResponse.json({ error: "Invalid product ID." }, { status: 400 });
  }

  const deleted = await withTransaction(async (tx) => {
    const res = await tx.execute({
      sql: "DELETE FROM products WHERE id = ?",
      args: [productId],
    });
    return res.rowsAffected > 0;
  });

  if (!deleted) return NextResponse.json({ error: "Product not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
