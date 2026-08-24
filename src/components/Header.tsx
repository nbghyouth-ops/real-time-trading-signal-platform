"use client";

import { useEffect, useState } from "react";
import ThemeToggle from "./ThemeToggle";

export default function Header({ connected }: { connected: boolean }) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const utc = now ? now.toLocaleTimeString("en-GB", { timeZone: "UTC", hour12: false }) : "--:--:--";
  const wib = now ? now.toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta", hour12: false }) : "--:--:--";

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-[#0b1220]/90">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className={`h-2 w-2 rounded-full ${connected ? "bg-emerald-500" : "bg-red-500"} animate-pulse`} />
          <span>{connected ? "Feed live tersambung" : "Menghubungkan..."}</span>
        </div>

        <div className="flex flex-col items-center">
          <h1 className="bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 bg-clip-text text-2xl font-extrabold tracking-tight text-transparent sm:text-3xl">
            nbghtrade&apos;s
          </h1>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            ICT / SMC Signal Desk &middot; Claude Sonnet AI Engine
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div className="text-right">
            <div className="font-mono text-sm text-slate-700 dark:text-slate-200">{utc} UTC</div>
            <div className="font-mono text-sm text-amber-500">{wib} WIB</div>
          </div>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
