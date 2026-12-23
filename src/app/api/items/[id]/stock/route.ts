import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/db";
import { getItemById } from "@/lib/queries";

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
  const itemId = Number(id);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    return NextResponse.json({ error: "Invalid item ID." }, { status: 400 });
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

    await withTransaction(async (tx) => {
      const existingRes = await tx.execute({
        sql: `SELECT id, name, quantity FROM items WHERE id = ?`,
        args: [itemId],
      });
      const existing = existingRes.rows[0];
      if (!existing) throw new Error("NOT_FOUND");

      const currentQty = Number(existing.quantity);
      const itemName = String(existing.name);

      let nextQty = currentQty;
      if (action === "SOLD") {
        if (currentQty < quantity) {
          throw new Error(`NOT_ENOUGH:${currentQty}`);
        }
        nextQty = currentQty - quantity;
      } else {
        nextQty = currentQty + quantity;
      }

      await tx.execute({
        sql: `UPDATE items SET quantity = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
        args: [nextQty, itemId],
      });

      await tx.execute({
        sql: `INSERT INTO stock_log (item_id, item_name, action, quantity, balance_after, note)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [itemId, itemName, action, quantity, nextQty, note || null],
      });
    });

    return NextResponse.json({ item: await getItemById(itemId) });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "NOT_FOUND") {
        return NextResponse.json({ error: "Item not found." }, { status: 404 });
      }
      if (err.message.startsWith("NOT_ENOUGH:")) {
        const available = err.message.split(":")[1];
        return NextResponse.json(
          { error: `Only ${available} left in godown. Cannot sell more than available.` },
          { status: 409 }
        );
      }
    }
    console.error("Stock update error:", err);
    return NextResponse.json({ error: "Failed to update stock." }, { status: 500 });
  }
}
