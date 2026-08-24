import { db } from "@/db";
import { priceTicks } from "@/db/schema";
import { and, eq, gte, asc } from "drizzle-orm";

export type Pair = "XAUUSD" | "BTCUSD";

export interface LivePrice {
  pair: Pair;
  price: number;
  changePct: number;
  changeAbs: number;
  source: string;
  updatedAt: string;
}

// ---- XAUUSD via gold-api.com (server-side only, avoids browser CORS) ----
async function fetchGoldSpot(): Promise<{ price: number; updatedAt: string } | null> {
  try {
    const res = await fetch("https://api.gold-api.com/price/XAU", {
      cache: "no-store",
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { price?: number; updatedAt?: string };
    if (typeof data.price !== "number") return null;
    return { price: data.price, updatedAt: data.updatedAt ?? new Date().toISOString() };
  } catch (error) {
    console.error("[prices] gold-api fetch failed:", error);
    return null;
  }
}

// ---- BTCUSD via Coinbase Exchange API (server-side only) ----
async function fetchCoinbaseSpot(): Promise<{ price: number; changePct: number; changeAbs: number } | null> {
  try {
    const res = await fetch("https://api.exchange.coinbase.com/products/BTC-USD/ticker", {
      cache: "no-store",
      headers: { accept: "application/json", "User-Agent": "nbghtrades-dashboard" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { price?: string };
    if (!data.price) return null;
    const price = parseFloat(data.price);

    let changePct = 0;
    let changeAbs = 0;
    try {
      const statsRes = await fetch("https://api.exchange.coinbase.com/products/BTC-USD/stats", {
        cache: "no-store",
        headers: { accept: "application/json", "User-Agent": "nbghtrades-dashboard" },
      });
      if (statsRes.ok) {
        const stats = (await statsRes.json()) as { open?: string };
        if (stats.open) {
          const open = parseFloat(stats.open);
          changeAbs = price - open;
          changePct = open !== 0 ? (changeAbs / open) * 100 : 0;
        }
      }
    } catch {
      // stats optional, ignore failure
    }

    return { price, changePct, changeAbs };
  } catch (error) {
    console.error("[prices] coinbase fetch failed:", error);
    return null;
  }
}

async function storeTick(pair: Pair, price: number) {
  try {
    await db.insert(priceTicks).values({ pair, price: price.toString() });
  } catch (error) {
    console.error("[prices] failed to store tick:", error);
  }
}

async function getChangeVsTicksAgo(pair: Pair, minutesAgo: number, currentPrice: number) {
  try {
    const since = new Date(Date.now() - minutesAgo * 60 * 1000);
    const rows = await db
      .select()
      .from(priceTicks)
      .where(and(eq(priceTicks.pair, pair), gte(priceTicks.createdAt, since)))
      .orderBy(asc(priceTicks.createdAt))
      .limit(1);
    if (rows.length === 0) return { changePct: 0, changeAbs: 0 };
    const base = parseFloat(rows[0].price);
    const changeAbs = currentPrice - base;
    const changePct = base !== 0 ? (changeAbs / base) * 100 : 0;
    return { changePct, changeAbs };
  } catch {
    return { changePct: 0, changeAbs: 0 };
  }
}

export async function getLivePrices(): Promise<{ xauusd: LivePrice | null; btcusd: LivePrice | null }> {
  const [gold, btc] = await Promise.all([fetchGoldSpot(), fetchCoinbaseSpot()]);

  let xauusd: LivePrice | null = null;
  if (gold) {
    const { changePct, changeAbs } = await getChangeVsTicksAgo("XAUUSD", 1440, gold.price);
    xauusd = {
      pair: "XAUUSD",
      price: gold.price,
      changePct,
      changeAbs,
      source: "gold-api.com",
      updatedAt: gold.updatedAt,
    };
    await storeTick("XAUUSD", gold.price);
  }

  let btcusd: LivePrice | null = null;
  if (btc) {
    btcusd = {
      pair: "BTCUSD",
      price: btc.price,
      changePct: btc.changePct,
      changeAbs: btc.changeAbs,
      source: "coinbase exchange",
      updatedAt: new Date().toISOString(),
    };
    await storeTick("BTCUSD", btc.price);
  }

  return { xauusd, btcusd };
}
