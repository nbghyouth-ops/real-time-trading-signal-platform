import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "nbghtrade's — ICT/SMC Signal Desk",
  description: "Real-time XAUUSD & BTCUSD ICT/SMC + MSNR ALCHEMIST signal engine with Astrodox AI market astrology dashboard.",
};

const themeInitScript = `
(function () {
  try {
    var stored = localStorage.getItem("nbghtrades-theme");
    var theme = stored || "dark";
    if (theme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased bg-slate-100 text-slate-900 dark:bg-[#0b1220] dark:text-slate-100">
        {children}
      </body>
    </html>
  );
}
