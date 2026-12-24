import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/db";
import { formatProductLabel } from "@/lib/catalog";
import { getProductById, getProductsWithVariants, getSummary } from "@/lib/queries";

const variantInputSchema = z.object({
  color: z.string().trim().min(1, "Color name is required.").max(40),
  partNumber: z.string().trim().max(60).optional().default(""),
  rack: z.string().trim().min(1, "Rack number is required.").max(40),
  price: z.coerce.number().min(0).default(0),
  quantity: z.coerce.number().int().min(0).default(0),
  lowStockAt: z.coerce.number().int().min(0).default(3),
});

const createProductSchema = z.object({
  floor: z.enum(["1st Floor", "2nd Floor", "3rd Floor"]).default("1st Floor"),
  brand: z.string().trim().min(1, "Brand is required.").max(50),
  model: z.string().trim().max(60).optional().default(""),
  engineType: z.string().trim().max(20).optional().default(""),
  name: z.string().trim().min(2, "Part name is required.").max(100),
  unit: z.string().trim().min(1).max(20).optional().default("pcs"),
  variants: z.array(variantInputSchema).min(1, "Add at least one color variant."),
});

export async function GET() {
  const products = await getProductsWithVariants();
  const summary = getSummary(products);
  return NextResponse.json({ products, summary });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid product data." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const uniqueColors = new Set(d.variants.map((v) => v.color.toLowerCase()));
    if (uniqueColors.size !== d.variants.length) {
      return NextResponse.json(
        { error: "Each color variant must have a unique color name." },
        { status: 400 }
      );
    }

    const productId = await withTransaction(async (tx) => {
      const existingRes = await tx.execute({
        sql: `SELECT id FROM products
              WHERE brand = ? AND model = ? AND engine_type = ? AND name = ?`,
        args: [d.brand, d.model, d.engineType, d.name],
      });
      if (existingRes.rows[0]) {
        throw new Error("DUPLICATE_PRODUCT");
      }

      const pRes = await tx.execute({
        sql: `INSERT INTO products (floor, brand, model, engine_type, name, unit)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [d.floor, d.brand, d.model, d.engineType, d.name, d.unit],
      });
      const pid = Number(pRes.lastInsertRowid);
      const baseLabel = formatProductLabel(d);

      for (const v of d.variants) {
        const vRes = await tx.execute({
          sql: `INSERT INTO product_variants (product_id, color, part_number, rack, price, quantity, low_stock_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
          args: [pid, v.color, v.partNumber, v.rack, v.price, v.quantity, v.lowStockAt],
        });
        const vid = Number(vRes.lastInsertRowid);
        await tx.execute({
          sql: `INSERT INTO stock_log (variant_id, item_name, action, quantity, balance_after, note)
                VALUES (?, ?, 'NEW', ?, ?, ?)`,
          args: [vid, `${baseLabel} · ${v.color}`, v.quantity, v.quantity, `${d.floor} · ${v.rack}`],
        });
      }

      return pid;
    });

    const product = await getProductById(productId);
    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "DUPLICATE_PRODUCT") {
      return NextResponse.json(
        { error: "This product (brand + model + BS + part) already exists. Use + Color on that card instead." },
        { status: 409 }
      );
    }
    console.error("Create product error:", err);
    return NextResponse.json({ error: "Failed to add product." }, { status: 500 });
  }
}
