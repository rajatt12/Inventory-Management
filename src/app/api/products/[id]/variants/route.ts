import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/db";
import { formatProductLabel } from "@/lib/catalog";
import { getProductById } from "@/lib/queries";

const addVariantSchema = z.object({
  color: z.string().trim().min(1, "Color name is required.").max(40),
  partNumber: z.string().trim().max(60).optional().default(""),
  rack: z.string().trim().min(1, "Rack number is required.").max(40),
  price: z.coerce.number().min(0).default(0),
  quantity: z.coerce.number().int().min(0).default(0),
  lowStockAt: z.coerce.number().int().min(0).default(3),
});

export async function POST(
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
    const parsed = addVariantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid color variant data." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    await withTransaction(async (tx) => {
      const pRes = await tx.execute({
        sql: "SELECT floor, brand, model, engine_type, name FROM products WHERE id = ?",
        args: [productId],
      });
      const prod = pRes.rows[0];
      if (!prod) throw new Error("NOT_FOUND");

      const dup = await tx.execute({
        sql: "SELECT id FROM product_variants WHERE product_id = ? AND lower(color) = lower(?)",
        args: [productId, d.color],
      });
      if (dup.rows[0]) throw new Error("DUPLICATE_COLOR");

      const vRes = await tx.execute({
        sql: `INSERT INTO product_variants (product_id, color, part_number, rack, price, quantity, low_stock_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [productId, d.color, d.partNumber, d.rack, d.price, d.quantity, d.lowStockAt],
      });
      const vid = Number(vRes.lastInsertRowid);

      const label = formatProductLabel({
        brand: String(prod.brand),
        model: String(prod.model),
        engineType: String(prod.engine_type),
        name: String(prod.name),
      });

      await tx.execute({
        sql: `INSERT INTO stock_log (variant_id, item_name, action, quantity, balance_after, note)
              VALUES (?, ?, 'NEW', ?, ?, ?)`,
        args: [vid, `${label} · ${d.color}`, d.quantity, d.quantity, `${String(prod.floor)} · ${d.rack}`],
      });
    });

    return NextResponse.json({ product: await getProductById(productId) }, { status: 201 });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "NOT_FOUND") {
        return NextResponse.json({ error: "Product not found." }, { status: 404 });
      }
      if (err.message === "DUPLICATE_COLOR") {
        return NextResponse.json(
          { error: "This color already exists for this product." },
          { status: 409 }
        );
      }
    }
    console.error("Add variant error:", err);
    return NextResponse.json({ error: "Failed to add color variant." }, { status: 500 });
  }
}
