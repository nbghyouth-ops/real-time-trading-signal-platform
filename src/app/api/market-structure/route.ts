import { NextResponse } from "next/server";
import { getMarketStructureAnalysis } from "@/lib/market-structure";
import { getLivePrices } from "@/lib/prices";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const prices = await getLivePrices();
    const result = await getMarketStructureAnalysis(prices.xauusd?.price ?? null, prices.btcusd?.price ?? null);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("[api/market-structure] failed:", error);
    return NextResponse.json({ ok: false, error: "market_structure_failed" }, { status: 200 });
  }
}
