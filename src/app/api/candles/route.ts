import { NextResponse } from "next/server";
import { getCandles } from "@/lib/candles";
import type { Pair } from "@/lib/prices";

export const dynamic = "force-dynamic";

const GRANULARITY_MAP: Record<string, number> = {
  "1m": 60,
  "5m": 300,
  "15m": 900,
  "1h": 3600,
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const pair = (searchParams.get("pair") ?? "XAUUSD").toUpperCase() as Pair;
  const interval = searchParams.get("interval") ?? "5m";
  const granularity = GRANULARITY_MAP[interval] ?? 300;

  if (pair !== "XAUUSD" && pair !== "BTCUSD") {
    return NextResponse.json({ ok: false, error: "invalid_pair" }, { status: 400 });
  }

  try {
    const candles = await getCandles(pair, granularity, 150);
    return NextResponse.json({ ok: true, pair, interval, candles });
  } catch (error) {
    console.error("[api/candles] failed:", error);
    return NextResponse.json({ ok: false, candles: [], error: "candles_failed" }, { status: 200 });
  }
}
