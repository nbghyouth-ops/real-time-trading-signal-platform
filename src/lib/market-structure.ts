import { getCandles } from "./candles";
import { analyzeStructure, type StructureAnalysis } from "./ict-engine";
import { askClaude, hasClaude } from "./anthropic";

export interface MarketStructureResult {
  generatedAt: string;
  xauusd: {
    htfBias: string;
    accumulationZone: { low: number; high: number } | null;
    distributionZone: { low: number; high: number } | null;
    buySideLiquidity: number | null;
    sellSideLiquidity: number | null;
    nextSmartMoneyZone: string;
  };
  btcusd: {
    htfBias: string;
    accumulationZone: { low: number; high: number } | null;
    distributionZone: { low: number; high: number } | null;
    buySideLiquidity: number | null;
    sellSideLiquidity: number | null;
    nextSmartMoneyZone: string;
  };
  smtDivergence: { present: boolean; detail: string };
  narrative: string;
  aiEngine: "claude" | "local";
}

function summarizePair(structure: StructureAnalysis | null) {
  if (!structure) {
    return {
      htfBias: "insufficient-data",
      accumulationZone: null,
      distributionZone: null,
      buySideLiquidity: null,
      sellSideLiquidity: null,
      nextSmartMoneyZone: "Menunggu histori candle live yang cukup.",
    };
  }
  const buySide = structure.swingLows.at(-1)?.price ?? null;
  const sellSide = structure.swingHighs.at(-1)?.price ?? null;
  const freshZone = structure.bullishOB?.fresh
    ? `Bullish OB fresh @ ${structure.bullishOB.low.toFixed(2)}-${structure.bullishOB.high.toFixed(2)}`
    : structure.bearishOB?.fresh
      ? `Bearish OB fresh @ ${structure.bearishOB.low.toFixed(2)}-${structure.bearishOB.high.toFixed(2)}`
      : "Belum ada POI fresh yang jelas.";

  return {
    htfBias: structure.bias,
    accumulationZone: structure.bullishOB ? { low: structure.bullishOB.low, high: structure.bullishOB.high } : null,
    distributionZone: structure.bearishOB ? { low: structure.bearishOB.low, high: structure.bearishOB.high } : null,
    buySideLiquidity: buySide,
    sellSideLiquidity: sellSide,
    nextSmartMoneyZone: freshZone,
  };
}

let cache: { data: MarketStructureResult; expiresAt: number } | null = null;

export async function getMarketStructureAnalysis(currentXau: number | null, currentBtc: number | null): Promise<MarketStructureResult> {
  if (cache && cache.expiresAt > Date.now()) {
    return cache.data;
  }

  const [xauCandles, btcCandles] = await Promise.all([getCandles("XAUUSD", 3600, 120), getCandles("BTCUSD", 3600, 120)]);

  const xauStructure = xauCandles.length >= 15 && currentXau ? analyzeStructure(xauCandles, currentXau) : null;
  const btcStructure = btcCandles.length >= 15 && currentBtc ? analyzeStructure(btcCandles, currentBtc) : null;

  let smt = { present: false, detail: "Data HTF belum cukup untuk analisis SMT divergence XAUUSD-BTCUSD." };
  if (xauStructure && btcStructure) {
    const xauUp = xauStructure.bias === "bullish";
    const btcUp = btcStructure.bias === "bullish";
    if (xauUp !== btcUp && xauStructure.bias !== "ranging" && btcStructure.bias !== "ranging") {
      smt = {
        present: true,
        detail: `XAUUSD bias ${xauStructure.bias} sedangkan BTCUSD bias ${btcStructure.bias} \u2014 indikasi SMT divergence antar aset, waspadai potensi reversal pada salah satu aset.`,
      };
    } else {
      smt = { present: false, detail: "XAUUSD dan BTCUSD bergerak searah (korelasi normal), belum ada SMT divergence signifikan." };
    }
  }

  const xauSummary = summarizePair(xauStructure);
  const btcSummary = summarizePair(btcStructure);

  let narrative = `Bias HTF XAUUSD saat ini ${xauSummary.htfBias}, BTCUSD ${btcSummary.htfBias}. ${smt.detail} Area distribusi/akumulasi smart money mengacu pada order block terakhir yang masih fresh pada masing-masing aset.`;
  let aiEngine: "claude" | "local" = "local";

  if (hasClaude()) {
    const prompt = `Data struktur market real-time (dari candle live):
XAUUSD: bias HTF ${xauSummary.htfBias}, liquidity buy-side ${xauSummary.buySideLiquidity}, sell-side ${xauSummary.sellSideLiquidity}, next SM zone: ${xauSummary.nextSmartMoneyZone}
BTCUSD: bias HTF ${btcSummary.htfBias}, liquidity buy-side ${btcSummary.buySideLiquidity}, sell-side ${btcSummary.sellSideLiquidity}, next SM zone: ${btcSummary.nextSmartMoneyZone}
SMT Divergence: ${smt.detail}

Sebagai analis Smart Money Concept, tulis ringkasan market structure (maksimal 5 kalimat, Bahasa Indonesia) mencakup bias HTF, area distribusi/akumulasi, level likuiditas utama, dan prediksi zona entry smart money berikutnya. Jangan mengubah angka.`;

    const text = await askClaude({
      system: "Kamu adalah AI analis Smart Money Concept (SMC) untuk XAUUSD dan BTCUSD. Jawab berbasis data, ringkas, profesional, Bahasa Indonesia.",
      prompt,
      maxTokens: 350,
    });
    if (text) {
      narrative = text;
      aiEngine = "claude";
    }
  }

  const result: MarketStructureResult = {
    generatedAt: new Date().toISOString(),
    xauusd: xauSummary,
    btcusd: btcSummary,
    smtDivergence: smt,
    narrative,
    aiEngine,
  };

  cache = { data: result, expiresAt: Date.now() + 45_000 };
  return result;
}
