"use client";

import { useEffect, useRef } from "react";

interface Props {
  symbol: string; // e.g. "OANDA:XAUUSD" or "COINBASE:BTCUSD"
  interval: string; // e.g. "5", "15", "60"
  theme: "light" | "dark";
}

/**
 * Official TradingView embed widget (script-tag based), per TradingView's
 * documented embedding method. We never fetch TradingView's JSON APIs
 * directly — this uses their public embeddable widget only.
 */
export default function TradingViewWidget({ symbol, interval, theme }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.innerHTML = "";

    const widgetDiv = document.createElement("div");
    widgetDiv.className = "tradingview-widget-container__widget";
    widgetDiv.style.height = "100%";
    widgetDiv.style.width = "100%";
    container.appendChild(widgetDiv);

    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol,
      interval,
      timezone: "Asia/Jakarta",
      theme,
      style: "1",
      locale: "id_ID",
      enable_publishing: false,
      allow_symbol_change: false,
      hide_top_toolbar: false,
      hide_legend: false,
      save_image: false,
      support_host: "https://www.tradingview.com",
    });
    container.appendChild(script);
  }, [symbol, interval, theme]);

  return (
    <div className="tradingview-widget-container h-full w-full" ref={containerRef}>
      <div className="tradingview-widget-container__widget h-full w-full" />
    </div>
  );
}
