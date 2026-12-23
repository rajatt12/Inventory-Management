import { NextResponse } from "next/server";
import { getLogs } from "@/lib/queries";

export async function GET() {
  const logs = await getLogs(80);
  return NextResponse.json({ logs });
}
