"use client";

import { useEffect, useState } from "react";
import type { AstrodoxResponse, AstrodoxSnapshotDto } from "@/lib/client-types";

function BiasBadge({ bias, confidence }: { bias: string; confidence?: number }) {
  const isBull = bias.toLowerCase().includes("bull");
  const isBear = bias.toLowerCase().includes("bear");
  const cls = isBull ? "bg-emerald-500/15 text-emerald-500" : isBear ? "bg-red-500/15 text-red-500" : "bg-amber-500/15 text-amber-500";
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${cls}`}>
      {bias}
      {confidence !== undefined ? ` (${confidence}%)` : ""}
    </span>
  );
}

function trendArrow(trend: string) {
  if (trend === "bull") return <span className="text-emerald-500">{"\u2191"} Bull</span>;
  if (trend === "bear") return <span className="text-red-500">{"\u2193"} Bear</span>;
  return <span className="text-slate-400">{"\u2192"} Netral</span>;
}

export default function AstrodoxPanel({ onLoaded }: { onLoaded?: (snap: AstrodoxSnapshotDto) => void }) {
  const [snapshot, setSnapshot] = useState<AstrodoxSnapshotDto | null>(null);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const res = await fetch("/api/astrodox", { cache: "no-store" });
        const json = (await res.json()) as AstrodoxResponse;
        if (mounted && json.snapshot) {
          setSnapshot(json.snapshot);
          onLoaded?.(json.snapshot);
        }
      } catch {
        // no crash, keep last snapshot
      }
    }
    load();
    const id = setInterval(load, 5 * 60 * 1000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!snapshot) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-400 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        Menghitung ephemeris planet hari ini...
      </div>
    );
  }

  const sessionOrder: Array<{ key: string; label: string; icon: string }> = [
    { key: "asia", label: "Asia", icon: "\u{1F30F}" },
    { key: "london", label: "London", icon: "\u{1F3DB}\uFE0F" },
    { key: "newyork", label: "New York", icon: "\u{1F5FD}" },
  ];

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-fuchsia-500">
            <span>{"\u{1F680}"}</span> Astrodox AI &middot; Planetary Analysis
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Market Astrology Engine &middot;{" "}
            {new Date(snapshot.snapshotDate).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          </p>
        </div>
        <span className="rounded-full bg-fuchsia-500/15 px-2 py-0.5 text-[10px] font-semibold text-fuchsia-500">
          {snapshot.aiEngine === "claude" ? "Claude" : "Local Engine"}
        </span>
      </div>

      <div className="rounded-xl border border-fuchsia-200 bg-fuchsia-50 p-3 text-sm text-slate-700 dark:border-fuchsia-900/40 dark:bg-fuchsia-900/10 dark:text-slate-300">
        <p className="mb-1 font-semibold text-fuchsia-600 dark:text-fuchsia-400">{snapshot.headline}</p>
        <p className="whitespace-pre-line text-xs">{snapshot.narrative}</p>
      </div>

      <div className="flex items-center justify-between rounded-xl border border-slate-100 p-3 dark:border-slate-800">
        <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">
          Overall Astro Bias &mdash; {snapshot.overallConfidence}% {snapshot.overallBias.toLowerCase()}
        </span>
        <BiasBadge bias={snapshot.overallBias} />
      </div>

      <div className="grid grid-cols-3 gap-2">
        {sessionOrder.map((s) => {
          const sb = snapshot.sessionBias[s.key];
          return (
            <div key={s.key} className="rounded-xl border border-slate-100 p-3 text-center dark:border-slate-800">
              <div className="text-[10px] uppercase tracking-wide text-slate-400">
                {s.icon} {s.label}
              </div>
              <div className="mt-1">
                <BiasBadge bias={sb?.bias ?? "NEUTRAL"} confidence={sb?.confidence} />
              </div>
            </div>
          );
        })}
      </div>

      <div>
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Posisi Planet</h3>
        <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {snapshot.planets.map((p) => (
            <li key={p.key} className="flex items-center justify-between py-1.5">
              <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <span>{p.glyph}</span> {p.name}
                {p.retrograde && <span className="text-[10px] text-red-400">R</span>}
              </span>
              <span className="font-mono text-slate-500 dark:text-slate-400">
                {p.degree}&deg; {p.sign}
              </span>
              <span className="w-16 text-right text-xs">{trendArrow(p.trend)}</span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <div className="mb-1 flex justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
          <span>Total Astrodox Score</span>
          <span className="text-amber-500">{snapshot.totalScore}/80</span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
          <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-300" style={{ width: `${(snapshot.totalScore / 80) * 100}%` }} />
        </div>
        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
          Bias XAUUSD {snapshot.biasXauusd} &middot; Confidence {snapshot.biasXauusdConfidence}% &nbsp;|&nbsp; Bias BTCUSD {snapshot.biasBtcusd} &middot;
          Confidence {snapshot.biasBtcusdConfidence}%
        </p>
      </div>

      <div>
        <h3 className="mb-2 flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {"\u{1F551}"} Time Windows &mdash; Entry &amp; Alert Zones
        </h3>
        <ul className="space-y-1.5">
          {snapshot.timeWindows.map((w, i) => (
            <li
              key={i}
              className={`rounded-lg border p-2 text-xs ${
                w.priority === "high" ? "border-amber-300 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-900/10" : "border-slate-100 dark:border-slate-800"
              }`}
            >
              <span className="mr-1">{w.priority === "high" ? "\u{1F525}" : w.priority === "medium" ? "\u26A1" : "\u2022"}</span>
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                {w.start} WIB &ndash; {w.end} WIB
              </span>
              <div className="text-slate-500 dark:text-slate-400">{w.label}</div>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Kalender Astrologi Hari Ini</h3>
        <ul className="space-y-1.5 text-xs">
          {snapshot.calendarEvents.map((e, i) => (
            <li key={i} className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-slate-800/40">
              <span className="text-slate-600 dark:text-slate-300">
                <span className="font-mono font-semibold">{e.window}</span> &nbsp;{e.label}
              </span>
              <span className={e.status === "Valid" ? "font-semibold text-emerald-500" : "text-slate-400"}>{e.status}</span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Jam Terpenting Hari Ini</h3>
        <ul className="space-y-1.5 text-xs">
          {snapshot.importantHours.map((h, i) => (
            <li key={i} className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-slate-800/40">
              <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <span>{h.type === "ENTRY" ? "\u2705" : "\u26D4"}</span>
                <span className="font-mono font-semibold">{h.range}</span> {h.label}
              </span>
              <span className={h.type === "ENTRY" ? "font-semibold text-emerald-500" : "font-semibold text-red-500"}>{h.type}</span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Prediksi Intraday</h3>
        <div className="grid grid-cols-3 gap-2 text-xs">
          {sessionOrder.map((s) => {
            const pr = snapshot.intradayPrediction[s.key];
            return (
              <div key={s.key} className="rounded-lg bg-slate-50 p-2 text-center dark:bg-slate-800/40">
                <div className="text-[10px] uppercase text-slate-400">{s.label}</div>
                <div className={`font-bold ${pr?.bias?.toLowerCase().includes("bull") ? "text-emerald-500" : pr?.bias?.toLowerCase().includes("bear") ? "text-red-500" : "text-amber-500"}`}>
                  {pr?.bias} ({pr?.confidence}%)
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
