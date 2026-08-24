import { NextResponse } from "next/server";
import { getMarketStructureAnalysis } from "@/lib/market-structure";
import { getOrCreateAstrodoxSnapshot } from "@/lib/astrodox-engine";
import { computeAlignment } from "@/lib/alignment";
import { getLivePrices } from "@/lib/prices";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const prices = await getLivePrices();
    const [marketStructure, astro] = await Promise.all([
      getMarketStructureAnalysis(prices.xauusd?.price ?? null, prices.btcusd?.price ?? null),
      getOrCreateAstrodoxSnapshot(),
    ]);

    if (!astro) {
      return NextResponse.json({ ok: false, error: "astrodox_unavailable" }, { status: 200 });
    }

    const alignment = computeAlignment(marketStructure, astro);
    return NextResponse.json({ ok: true, alignment, marketStructure, astro });
  } catch (error) {
    console.error("[api/alignment] failed:", error);
    return NextResponse.json({ ok: false, error: "alignment_failed" }, { status: 200 });
  }
}
