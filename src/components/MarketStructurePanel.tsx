"use client";

import { useEffect, useState } from "react";
import type { MarketStructureResponse } from "@/lib/client-types";

function BiasBadge({ bias }: { bias: string }) {
  const isBull = bias.toLowerCase().includes("bull");
  const isBear = bias.toLowerCase().includes("bear");
  const cls = isBull ? "bg-emerald-500/15 text-emerald-500" : isBear ? "bg-red-500/15 text-red-500" : "bg-slate-500/15 text-slate-500";
  return <span className={`rounded-full px-2.5 py-1 text-xs font-bold uppercase ${cls}`}>{bias}</span>;
}

export default function MarketStructurePanel() {
  const [data, setData] = useState<MarketStructureResponse | null>(null);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const res = await fetch("/api/market-structure", { cache: "no-store" });
        const json = (await res.json()) as MarketStructureResponse;
        if (mounted) setData(json);
      } catch {
        // keep last state, no crash
      }
    }
    load();
    const id = setInterval(load, 60000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  if (!data) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-400 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        Memuat analisis market structure...
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">Dashboard Market Structure</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Smart Money Concept &middot; {data.aiEngine === "claude" ? "Claude Sonnet AI" : "Local Engine"}</p>
        </div>
        <span className="rounded-full bg-fuchsia-500/15 px-2 py-0.5 text-[10px] font-semibold text-fuchsia-500">Live</span>
      </div>

      <p className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
        {data.narrative}
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        {[
          { key: "xauusd" as const, label: "XAUUSD" },
          { key: "btcusd" as const, label: "BTCUSD" },
        ].map(({ key, label }) => {
          const p = data[key];
          return (
            <div key={key} className="rounded-xl border border-slate-100 p-4 dark:border-slate-800">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{label}</span>
                <BiasBadge bias={p.htfBias} />
              </div>
              <dl className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex justify-between">
                  <dt>Distribusi (Smart Money)</dt>
                  <dd className="font-mono">{p.distributionZone ? `${p.distributionZone.low.toFixed(2)}-${p.distributionZone.high.toFixed(2)}` : "-"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Akumulasi (Smart Money)</dt>
                  <dd className="font-mono">{p.accumulationZone ? `${p.accumulationZone.low.toFixed(2)}-${p.accumulationZone.high.toFixed(2)}` : "-"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Buy-side Liquidity</dt>
                  <dd className="font-mono">{p.buySideLiquidity?.toFixed(2) ?? "-"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Sell-side Liquidity</dt>
                  <dd className="font-mono">{p.sellSideLiquidity?.toFixed(2) ?? "-"}</dd>
                </div>
              </dl>
              <p className="mt-2 rounded-lg bg-amber-500/10 p-2 text-[11px] text-amber-600 dark:text-amber-400">{p.nextSmartMoneyZone}</p>
            </div>
          );
        })}
      </div>

      <div className={`rounded-xl border p-3 text-xs ${data.smtDivergence.present ? "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-900/50 dark:bg-amber-900/10 dark:text-amber-300" : "border-slate-100 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400"}`}>
        <span className="font-semibold">SMT Divergence XAUUSD vs BTCUSD: </span>
        {data.smtDivergence.detail}
      </div>
    </div>
  );
}
