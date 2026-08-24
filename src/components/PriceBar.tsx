"use client";

import { useEffect, useState } from "react";
import type { PriceResponse } from "@/lib/client-types";

function getKillzoneLabel(): string {
  const h = new Date().getUTCHours();
  if (h >= 0 && h < 6) return "Asia Killzone";
  if (h >= 7 && h < 10) return "London Killzone";
  if (h >= 12 && h < 15) return "New York Killzone";
  if (h >= 15 && h < 16) return "London Close";
  if (h >= 6 && h < 7) return "Asia-London Gap";
  if (h >= 10 && h < 12) return "London Lunch";
  return "Off-Session";
}

function fmt(n: number, decimals = 2) {
  return n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export default function PriceBar({
  onPriceUpdate,
  astroBias,
}: {
  onPriceUpdate?: (data: PriceResponse) => void;
  astroBias?: string;
}) {
  const [data, setData] = useState<PriceResponse | null>(null);
  const [killzone, setKillzone] = useState("Scanning...");

  useEffect(() => {
    let mounted = true;

    async function poll() {
      try {
        const res = await fetch("/api/price", { cache: "no-store" });
        const json = (await res.json()) as PriceResponse;
        if (mounted) {
          setData(json);
          onPriceUpdate?.(json);
        }
      } catch {
        // network hiccup — keep last known value, no crash
      }
    }

    poll();
    setKillzone(getKillzoneLabel());
    const priceInterval = setInterval(poll, 9000);
    const kzInterval = setInterval(() => setKillzone(getKillzoneLabel()), 30000);
    return () => {
      mounted = false;
      clearInterval(priceInterval);
      clearInterval(kzInterval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const xau = data?.xauusd;
  const btc = data?.btcusd;

  return (
    <div className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2 text-xs sm:text-sm">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-500 dark:text-slate-400">XAUUSD</span>
          <span className="font-mono font-bold text-slate-900 dark:text-white">{xau ? `$${fmt(xau.price)}` : "..."}</span>
          {xau && (
            <span className={xau.changePct >= 0 ? "text-emerald-500" : "text-red-500"}>
              {xau.changePct >= 0 ? "\u25B2" : "\u25BC"} {Math.abs(xau.changePct).toFixed(3)}%
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-500 dark:text-slate-400">BTCUSD</span>
          <span className="font-mono font-bold text-slate-900 dark:text-white">{btc ? `$${fmt(btc.price)}` : "..."}</span>
          {btc && (
            <span className={btc.changePct >= 0 ? "text-emerald-500" : "text-red-500"}>
              {btc.changePct >= 0 ? "\u25B2" : "\u25BC"} {Math.abs(btc.changePct).toFixed(3)}%
            </span>
          )}
        </div>
        <div className="ml-auto flex items-center gap-4 text-slate-500 dark:text-slate-400">
          <span>
            Sesi: <span className="font-semibold text-amber-500">{killzone}</span>
          </span>
          <span>
            Astro: <span className="font-semibold text-fuchsia-500">{astroBias ?? "..."}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
