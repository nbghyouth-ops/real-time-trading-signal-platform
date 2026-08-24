import { db } from "@/db";
import { priceTicks } from "@/db/schema";
import { and, eq, gte, asc } from "drizzle-orm";
import type { Pair } from "./prices";

export interface Candle {
  time: number; // unix seconds (bucket start)
  open: number;
  high: number;
  low: number;
  close: number;
}

/**
 * BTCUSD candles: fetched directly from Coinbase Exchange's public candles
 * endpoint (real historical OHLC, server-side to avoid CORS).
 */
async function fetchCoinbaseCandles(granularitySeconds: number, limit: number): Promise<Candle[]> {
  try {
    const url = `https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=${granularitySeconds}`;
    const res = await fetch(url, {
      cache: "no-store",
      headers: { accept: "application/json", "User-Agent": "nbghtrades-dashboard" },
    });
    if (!res.ok) return [];
    const raw = (await res.json()) as number[][];
    // Coinbase returns [time, low, high, open, close, volume], newest first.
    const candles: Candle[] = raw
      .map((row) => ({
        time: row[0],
        low: row[1],
        high: row[2],
        open: row[3],
        close: row[4],
      }))
      .sort((a, b) => a.time - b.time);
    return candles.slice(-limit);
  } catch (error) {
    console.error("[candles] coinbase candles fetch failed:", error);
    return [];
  }
}

/**
 * XAUUSD candles: gold-api.com only exposes a spot price (no OHLC), so we
 * build real local candles from the rolling tick history we capture every
 * time /api/price is polled server-side. This is 100% live data (never
 * random/simulated) — it is simply our own aggregation of real fetched ticks.
 */
async function buildTickCandles(pair: Pair, granularitySeconds: number, limit: number): Promise<Candle[]> {
  try {
    const windowMinutes = Math.min(60 * 24, (granularitySeconds / 60) * limit + 30);
    const since = new Date(Date.now() - windowMinutes * 60 * 1000);
    const rows = await db
      .select()
      .from(priceTicks)
      .where(and(eq(priceTicks.pair, pair), gte(priceTicks.createdAt, since)))
      .orderBy(asc(priceTicks.createdAt));

    if (rows.length === 0) return [];

    const buckets = new Map<number, Candle>();
    for (const row of rows) {
      const t = Math.floor(new Date(row.createdAt).getTime() / 1000);
      const bucketTime = t - (t % granularitySeconds);
      const price = parseFloat(row.price);
      const existing = buckets.get(bucketTime);
      if (!existing) {
        buckets.set(bucketTime, { time: bucketTime, open: price, high: price, low: price, close: price });
      } else {
        existing.high = Math.max(existing.high, price);
        existing.low = Math.min(existing.low, price);
        existing.close = price;
      }
    }

    return Array.from(buckets.values())
      .sort((a, b) => a.time - b.time)
      .slice(-limit);
  } catch (error) {
    console.error("[candles] failed building tick candles:", error);
    return [];
  }
}

export async function getCandles(pair: Pair, granularitySeconds: number, limit = 150): Promise<Candle[]> {
  if (pair === "BTCUSD") {
    const live = await fetchCoinbaseCandles(granularitySeconds, limit);
    if (live.length >= 10) return live;
    // Fallback to our own tick aggregation if Coinbase candles are unavailable.
    return buildTickCandles(pair, granularitySeconds, limit);
  }
  return buildTickCandles(pair, granularitySeconds, limit);
}
