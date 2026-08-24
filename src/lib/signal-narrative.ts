import { askClaude, hasClaude } from "./anthropic";
import type { EngineResult, SignalMode } from "./ict-engine";
import type { Pair } from "./prices";

const MODE_LABEL: Record<SignalMode, string> = {
  scalping: "Scalping",
  intraday: "Intraday",
  swing: "Swing",
  aplus: "A+ Setup",
};

function localNarrative(pair: Pair, mode: SignalMode, result: EngineResult): string {
  const passed = result.confirmations.filter((c) => c.passed);
  const bullets = passed.map((c) => `- ${c.label}: ${c.detail}`).join("\n");
  const dirText = result.direction === "buy" ? "BUY" : result.direction === "sell" ? "SELL" : "tidak ada arah dominan";

  if (!result.valid) {
    return `Engine ICT/SMC + MSNR ALCHEMIST belum menemukan setup ${MODE_LABEL[mode]} yang valid untuk ${pair} saat ini (skor ${result.score}/100, minimum ${result.minScore}/100). ${result.reason} Tunggu konfirmasi tambahan sebelum entry.`;
  }

  return `Setup ${MODE_LABEL[mode]} ${dirText} pada ${pair} tervalidasi dengan skor komposit ALCHEMIST ${result.score}/100. Konfluensi yang terpenuhi:\n${bullets}\nEntry di area harga saat ini dengan stop loss mengacu pada struktur swing terdekat dan target take profit pada level likuiditas/imbalance berikutnya. Risk/Reward: ${result.riskReward ?? "-"}.`;
}

export async function buildSignalNarrative(pair: Pair, mode: SignalMode, result: EngineResult): Promise<{ text: string; engine: "claude" | "local" }> {
  if (!hasClaude()) {
    return { text: localNarrative(pair, mode, result), engine: "local" };
  }

  const passed = result.confirmations.filter((c) => c.passed).map((c) => `${c.label}: ${c.detail}`).join(" | ");
  const failed = result.confirmations.filter((c) => !c.passed).map((c) => c.label).join(", ");

  const prompt = `Kamu adalah trader ICT/SMC profesional. Berikut hasil analisis mesin sinyal ALCHEMIST untuk pair ${pair}, mode ${MODE_LABEL[mode]}:

Status: ${result.valid ? "SETUP VALID" : "BELUM VALID"}
Arah: ${result.direction ?? "netral"}
Skor komposit: ${result.score}/100 (minimum ${result.minScore})
Entry: ${result.entry ?? "-"}
Stop Loss: ${result.stopLoss ?? "-"}
Take Profit: ${result.takeProfit ?? "-"}
Risk/Reward: ${result.riskReward ?? "-"}
Konfirmasi terpenuhi: ${passed || "tidak ada"}
Konfirmasi belum terpenuhi: ${failed || "tidak ada"}

Tulis narasi analisis trading singkat (maksimal 5 kalimat, Bahasa Indonesia) yang menjelaskan mengapa sinyal ini ${result.valid ? "valid dan layak dieksekusi" : "belum layak dieksekusi"}, dengan gaya profesional ICT/SMC. JANGAN mengubah angka entry/SL/TP yang sudah diberikan.`;

  const text = await askClaude({
    system: "Kamu adalah AI engine ICT/SMC & MSNR ALCHEMIST untuk trading XAUUSD dan BTCUSD. Jawab ringkas, presisi, berbasis data yang diberikan, dalam Bahasa Indonesia.",
    prompt,
    maxTokens: 350,
  });

  if (!text) {
    return { text: localNarrative(pair, mode, result), engine: "local" };
  }
  return { text, engine: "claude" };
}
