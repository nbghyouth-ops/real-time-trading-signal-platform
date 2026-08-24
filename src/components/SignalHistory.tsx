"use client";

import { useEffect, useState } from "react";
import type { SignalsListResponse, SignalRowDto } from "@/lib/client-types";

export default function SignalHistory({ pair, refreshKey }: { pair: "XAUUSD" | "BTCUSD"; refreshKey: number }) {
  const [rows, setRows] = useState<SignalRowDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/signals?pair=${pair}&limit=20`, { cache: "no-store" });
        const json = (await res.json()) as SignalsListResponse;
        if (mounted) setRows(json.signals ?? []);
      } catch {
        if (mounted) setRows([]);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    const id = setInterval(load, 15000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, [pair, refreshKey]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Riwayat Sinyal &mdash; {pair}</h2>
        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-500">Live</span>
      </div>
      {loading && rows.length === 0 ? (
        <p className="text-xs text-slate-400">Memuat riwayat...</p>
      ) : rows.length === 0 ? (
        <p className="text-xs text-slate-400">Belum ada sinyal tersimpan untuk {pair}.</p>
      ) : (
        <ul className="max-h-80 space-y-2 overflow-y-auto">
          {rows.map((s) => (
            <li key={s.id} className="rounded-lg border border-slate-100 p-2.5 text-xs dark:border-slate-800">
              <div className="mb-1 flex items-center gap-2">
                <span
                  className={`rounded px-1.5 py-0.5 font-bold ${
                    s.direction === "buy" ? "bg-emerald-500/15 text-emerald-500" : "bg-red-500/15 text-red-500"
                  }`}
                >
                  {s.direction === "buy" ? "\u25B2 BUY" : "\u25BC SELL"}
                </span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  {s.mode.toUpperCase()}
                </span>
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-500">Skor {s.score}</span>
                <span className="ml-auto text-slate-400">{new Date(s.createdAt).toLocaleTimeString("id-ID", { hour12: false })} UTC</span>
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                Entry:{Number(s.entryPrice).toFixed(2)} &nbsp;SL:{Number(s.stopLoss).toFixed(2)} &nbsp;TP:{Number(s.takeProfit).toFixed(2)} &nbsp;RR 1:
                {Number(s.riskReward).toFixed(1)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
