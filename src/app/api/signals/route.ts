import { NextResponse } from "next/server";
import { db } from "@/db";
import { signals } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { getCandles } from "@/lib/candles";
import { getLivePrices } from "@/lib/prices";
import { runIctSmcEngine, MODE_TIMEFRAME_SECONDS, type SignalMode } from "@/lib/ict-engine";
import { buildSignalNarrative } from "@/lib/signal-narrative";
import type { Pair } from "@/lib/prices";

export const dynamic = "force-dynamic";

const VALID_PAIRS: Pair[] = ["XAUUSD", "BTCUSD"];
const VALID_MODES: SignalMode[] = ["scalping", "intraday", "swing", "aplus"];

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const pair = searchParams.get("pair") as Pair | null;
  const limit = Math.min(50, Number(searchParams.get("limit") ?? 20));

  try {
    const rows = await db
      .select()
      .from(signals)
      .where(pair && VALID_PAIRS.includes(pair) ? eq(signals.pair, pair) : undefined)
      .orderBy(desc(signals.createdAt))
      .limit(limit);
    return NextResponse.json({ ok: true, signals: rows });
  } catch (error) {
    console.error("[api/signals GET] failed:", error);
    return NextResponse.json({ ok: false, signals: [], error: "db_error" }, { status: 200 });
  }
}

export async function POST(request: Request) {
  let body: { pair?: string; mode?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const pair = (body.pair ?? "").toUpperCase() as Pair;
  const mode = (body.mode ?? "").toLowerCase() as SignalMode;

  if (!VALID_PAIRS.includes(pair) || !VALID_MODES.includes(mode)) {
    return NextResponse.json({ ok: false, error: "invalid_pair_or_mode" }, { status: 400 });
  }

  try {
    const otherPair: Pair = pair === "XAUUSD" ? "BTCUSD" : "XAUUSD";
    const primaryGranularity = MODE_TIMEFRAME_SECONDS[mode];

    const [prices, primaryCandles, htfCandles, otherCandles] = await Promise.all([
      getLivePrices(),
      getCandles(pair, primaryGranularity, 150),
      getCandles(pair, 3600, 120),
      getCandles(otherPair, primaryGranularity, 150),
    ]);

    const currentPrice = pair === "XAUUSD" ? prices.xauusd?.price : prices.btcusd?.price;

    if (!currentPrice) {
      return NextResponse.json({ ok: false, error: "price_unavailable", message: "Harga live sedang tidak tersedia, coba lagi sesaat lagi." }, { status: 200 });
    }

    const result = runIctSmcEngine({
      pair,
      mode,
      primary: primaryCandles,
      htf: htfCandles,
      other: otherCandles,
      currentPrice,
    });

    const { text: narrative, engine: aiEngine } = await buildSignalNarrative(pair, mode, result);

    if (!result.valid || !result.direction || result.entry === null || result.stopLoss === null || result.takeProfit === null) {
      return NextResponse.json({
        ok: true,
        valid: false,
        result,
        narrative,
        aiEngine,
      });
    }

    const [saved] = await db
      .insert(signals)
      .values({
        pair,
        mode,
        direction: result.direction,
        status: "active",
        entryPrice: result.entry.toString(),
        stopLoss: result.stopLoss.toString(),
        takeProfit: result.takeProfit.toString(),
        riskReward: (result.riskReward ?? 0).toString(),
        score: result.score,
        confirmations: result.confirmations,
        narrative,
        aiEngine,
      })
      .returning();

    return NextResponse.json({ ok: true, valid: true, signal: saved, result, narrative, aiEngine });
  } catch (error) {
    console.error("[api/signals POST] failed:", error);
    return NextResponse.json({ ok: false, error: "engine_failed" }, { status: 200 });
  }
}
