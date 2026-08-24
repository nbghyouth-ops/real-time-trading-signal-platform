"use client";

import { useEffect, useState } from "react";
import type { AlignmentResponse } from "@/lib/client-types";

const RECOMMENDATION_STYLE: Record<string, string> = {
  "Strong Buy": "bg-emerald-500 text-white",
  Buy: "bg-emerald-500/20 text-emerald-500",
  Neutral: "bg-amber-500/20 text-amber-500",
  Sell: "bg-red-500/20 text-red-500",
  "Strong Sell": "bg-red-500 text-white",
};

export default function AlignmentPanel() {
  const [data, setData] = useState<AlignmentResponse | null>(null);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const res = await fetch("/api/alignment", { cache: "no-store" });
        const json = (await res.json()) as AlignmentResponse;
        if (mounted && json.ok) setData(json);
      } catch {
        // ignore, keep last state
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
        Menghitung skor keselarasan teknikal &amp; astrologi...
      </div>
    );
  }

  const { alignment } = data;

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">Dashboard Keselarasan</h2>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${RECOMMENDATION_STYLE[alignment.recommendation] ?? ""}`}>
          {alignment.recommendation}
        </span>
      </div>

      <div>
        <div className="mb-1 flex justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
          <span>Skor Keselarasan Teknikal vs Astrologi</span>
          <span>{alignment.score}/100</span>
        </div>
        <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
          <div
            className={`h-full rounded-full ${alignment.score >= 60 ? "bg-emerald-500" : alignment.score <= 40 ? "bg-red-500" : "bg-amber-500"}`}
            style={{ width: `${alignment.score}%` }}
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {Object.entries(alignment.perPair).map(([pair, info]) => (
          <div key={pair} className="rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800">
            <div className="mb-1 text-sm font-bold text-slate-700 dark:text-slate-200">{pair}</div>
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>Teknikal (ICT/SMC)</span>
              <span className="font-semibold">{info.technicalBias}</span>
            </div>
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>Astrodox AI</span>
              <span className="font-semibold">{info.astroBias}</span>
            </div>
            <div
              className={`mt-2 rounded px-2 py-1 text-center font-semibold ${
                info.agreement === "selaras" ? "bg-emerald-500/15 text-emerald-500" : info.agreement === "berlawanan" ? "bg-red-500/15 text-red-500" : "bg-slate-500/15 text-slate-500"
              }`}
            >
              {info.agreement.toUpperCase()}
            </div>
          </div>
        ))}
      </div>

      <p className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
        {alignment.narrative}
      </p>
    </div>
  );
}
