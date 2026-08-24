"use client";

import { useState } from "react";
import Header from "./Header";
import PriceBar from "./PriceBar";
import TradingViewWidget from "./TradingViewWidget";
import SignalPanel from "./SignalPanel";
import SignalHistory from "./SignalHistory";
import MarketStructurePanel from "./MarketStructurePanel";
import AstrodoxPanel from "./AstrodoxPanel";
import AlignmentPanel from "./AlignmentPanel";
import type { PriceResponse, AstrodoxSnapshotDto } from "@/lib/client-types";

const TABS = [
  { key: "signal", label: "Chart & Sinyal" },
  { key: "structure", label: "Market Structure" },
  { key: "astrodox", label: "Astrodox AI" },
  { key: "alignment", label: "Keselarasan" },
  { key: "history", label: "Riwayat Sinyal" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const SYMBOL_MAP: Record<"XAUUSD" | "BTCUSD", string> = {
  XAUUSD: "OANDA:XAUUSD",
  BTCUSD: "COINBASE:BTCUSD",
};

const INTERVALS = [
  { value: "1", label: "1m" },
  { value: "5", label: "5m" },
  { value: "15", label: "15m" },
  { value: "30", label: "30m" },
  { value: "60", label: "1h" },
];

export default function Dashboard() {
  const [tab, setTab] = useState<TabKey>("signal");
  const [pair, setPair] = useState<"XAUUSD" | "BTCUSD">("XAUUSD");
  const [interval, setInterval_] = useState("30");
  const [connected, setConnected] = useState(false);
  const [astroBias, setAstroBias] = useState<string>("Scanning...");
  const [refreshKey, setRefreshKey] = useState(0);
  const [isDark] = useState(true);

  function handlePriceUpdate(data: PriceResponse) {
    setConnected(Boolean(data.xauusd || data.btcusd));
  }

  function handleAstroLoaded(snap: AstrodoxSnapshotDto) {
    setAstroBias(`${snap.overallBias} (${snap.overallConfidence}%)`);
  }

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-[#0b1220]">
      <Header connected={connected} />
      <PriceBar onPriceUpdate={handlePriceUpdate} astroBias={astroBias} />

      <nav className="mx-auto max-w-[1600px] overflow-x-auto px-4 pt-3">
        <div className="flex gap-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                tab === t.key
                  ? "bg-amber-500 text-slate-900"
                  : "bg-white text-slate-500 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      <main className="mx-auto max-w-[1600px] space-y-4 px-4 py-4">
        {tab === "signal" && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
            <div className="flex min-h-[560px] flex-col rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Chart {pair}</h2>
                  <p className="text-[11px] text-slate-400">TradingView &middot; {SYMBOL_MAP[pair]} &middot; Live</p>
                </div>
                <div className="flex gap-1">
                  {INTERVALS.map((iv) => (
                    <button
                      key={iv.value}
                      onClick={() => setInterval_(iv.value)}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                        interval === iv.value ? "bg-amber-500 text-slate-900" : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {iv.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="min-h-[500px] flex-1 overflow-hidden rounded-xl">
                <TradingViewWidget symbol={SYMBOL_MAP[pair]} interval={interval} theme={isDark ? "dark" : "light"} />
              </div>
            </div>

            <SignalPanel pair={pair} onPairChange={setPair} onSignalGenerated={() => setRefreshKey((k) => k + 1)} />
          </div>
        )}

        {tab === "structure" && <MarketStructurePanel />}
        {tab === "astrodox" && <AstrodoxPanel onLoaded={handleAstroLoaded} />}
        {tab === "alignment" && <AlignmentPanel />}
        {tab === "history" && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SignalHistory pair="XAUUSD" refreshKey={refreshKey} />
            <SignalHistory pair="BTCUSD" refreshKey={refreshKey} />
          </div>
        )}

        <footer className="pb-6 pt-2 text-center text-[11px] text-slate-400">
          nbghtrade&apos;s ICT/SMC Signal Desk &middot; Data harga live dari gold-api.com &amp; Coinbase Exchange API &middot; Ephemeris lokal via
          astronomy-engine &middot; AI narrative oleh Claude Sonnet (fallback local engine bila API key tidak tersedia).
        </footer>
      </main>
    </div>
  );
}
