"use client";

import { useState } from "react";
import type { GenerateSignalResponse } from "@/lib/client-types";

const MODES: Array<{ value: string; label: string }> = [
  { value: "scalping", label: "Scalping" },
  { value: "intraday", label: "Intraday" },
  { value: "swing", label: "Swing" },
  { value: "aplus", label: "A+ Setup" },
];

function fmtPrice(n: number | null) {
  if (n === null) return "-";
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

export default function SignalPanel({
  pair,
  onPairChange,
  onSignalGenerated,
}: {
  pair: "XAUUSD" | "BTCUSD";
  onPairChange: (p: "XAUUSD" | "BTCUSD") => void;
  onSignalGenerated?: () => void;
}) {
  const [mode, setMode] = useState("scalping");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<GenerateSignalResponse | null>(null);

  async function generate() {
    setLoading(true);
    try {
      const res = await fetch("/api/signals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pair, mode }),
      });
      const json = (await res.json()) as GenerateSignalResponse;
      setResponse(json);
      onSignalGenerated?.();
    } catch {
      setResponse(null);
    } finally {
      setLoading(false);
    }
  }

  const result = response?.result;
  const valid = response?.valid ?? false;

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Signal engine</h2>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          5 menit
        </span>
      </div>

      <div className="mb-3 grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">Pair</label>
          <select
            value={pair}
            onChange={(e) => onPairChange(e.target.value as "XAUUSD" | "BTCUSD")}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="XAUUSD">XAUUSD</option>
            <option value="BTCUSD">BTCUSD</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">Mode setup</label>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            {MODES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label} ICT/SMC
              </option>
            ))}
          </select>
        </div>
      </div>

      <button
        onClick={generate}
        disabled={loading}
        className="mb-3 w-full rounded-lg bg-amber-500 py-2 text-sm font-semibold text-slate-900 transition hover:bg-amber-400 disabled:opacity-60"
      >
        {loading ? "Menganalisis..." : "Generate Sinyal"}
      </button>

      <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wide text-amber-500">nbghtrade&apos;s AI Engine</span>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${valid ? "bg-emerald-500/20 text-emerald-500" : "bg-slate-500/20 text-slate-500"}`}>
            {response ? (valid ? "LIVE" : "OFFLINE") : "OFFLINE"}
          </span>
        </div>
        <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">
          {!response ? "Menunggu setup" : valid ? `Setup ${result?.direction === "buy" ? "BUY" : "SELL"} valid` : "Menunggu setup"}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {response ? response.result.reason : "Pilih pair & mode lalu klik Generate Sinyal"}
        </p>

        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div>
            <div className="text-[10px] uppercase text-slate-400">Entry</div>
            <div className="font-mono text-sm font-semibold text-slate-800 dark:text-slate-100">{fmtPrice(result?.entry ?? null)}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Stop Loss</div>
            <div className="font-mono text-sm font-semibold text-red-500">{fmtPrice(result?.stopLoss ?? null)}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Take Profit</div>
            <div className="font-mono text-sm font-semibold text-emerald-500">{fmtPrice(result?.takeProfit ?? null)}</div>
          </div>
        </div>

        {result && (
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Skor ALCHEMIST</span>
              <span>
                {result.score}/100 <span className="text-slate-400">(min {result.minScore})</span>
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <div
                className={`h-full rounded-full ${valid ? "bg-emerald-500" : "bg-amber-500"}`}
                style={{ width: `${Math.min(100, result.score)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {result && (
        <div className="flex-1 overflow-y-auto">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Konfirmasi setup</span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">ICT / SMC</span>
          </div>
          <ul className="space-y-1.5">
            {result.confirmations.map((c) => (
              <li key={c.key} className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs dark:bg-slate-800/50">
                <span className="text-slate-600 dark:text-slate-300">{c.label}</span>
                <span className={`shrink-0 font-semibold ${c.passed ? "text-emerald-500" : "text-slate-400"}`}>
                  {c.passed ? "\u2713" : "\u2014"}
                </span>
              </li>
            ))}
          </ul>

          {response?.narrative && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-slate-700 dark:border-amber-900/40 dark:bg-amber-900/10 dark:text-slate-300">
              <div className="mb-1 font-semibold text-amber-600 dark:text-amber-400">
                AI Narrative &middot; {response.aiEngine === "claude" ? "Claude Sonnet" : "Local Engine"}
              </div>
              <p className="whitespace-pre-line">{response.narrative}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
