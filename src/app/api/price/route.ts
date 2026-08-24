import { NextResponse } from "next/server";
import { getLivePrices } from "@/lib/prices";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const prices = await getLivePrices();
    return NextResponse.json({ ok: true, ...prices, serverTime: new Date().toISOString() });
  } catch (error) {
    console.error("[api/price] failed:", error);
    return NextResponse.json({ ok: false, xauusd: null, btcusd: null, error: "price_fetch_failed" }, { status: 200 });
  }
}
