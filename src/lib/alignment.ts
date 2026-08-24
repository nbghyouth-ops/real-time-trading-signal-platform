import type { MarketStructureResult } from "./market-structure";
import type { AstrodoxSnapshotRow } from "@/db/schema";

export interface AlignmentResult {
  score: number; // 0-100 how aligned technical vs astrology are
  finalDirectionScore: number; // -100..100 combined bullishness
  recommendation: "Strong Buy" | "Buy" | "Neutral" | "Sell" | "Strong Sell";
  perPair: Record<string, { technicalBias: string; astroBias: string; agreement: "selaras" | "berlawanan" | "netral" }>;
  narrative: string;
}

function biasSign(bias: string): number {
  const b = bias.toLowerCase();
  if (b.includes("bull")) return 1;
  if (b.includes("bear")) return -1;
  return 0;
}

export function computeAlignment(marketStructure: MarketStructureResult, astro: AstrodoxSnapshotRow): AlignmentResult {
  const pairs: Array<{ key: "XAUUSD" | "BTCUSD"; tech: string; astro: string; astroConfidence: number }> = [
    { key: "XAUUSD", tech: marketStructure.xauusd.htfBias, astro: astro.biasXauusd, astroConfidence: astro.biasXauusdConfidence },
    { key: "BTCUSD", tech: marketStructure.btcusd.htfBias, astro: astro.biasBtcusd, astroConfidence: astro.biasBtcusdConfidence },
  ];

  let agreementSum = 0;
  let directionSum = 0;
  const perPair: AlignmentResult["perPair"] = {};

  for (const p of pairs) {
    const techSign = biasSign(p.tech);
    const astroSign = biasSign(p.astro);
    const agreementValue = techSign === 0 || astroSign === 0 ? 0 : techSign === astroSign ? 1 : -1;
    agreementSum += agreementValue;
    directionSum += (techSign + astroSign * (p.astroConfidence / 100)) / 2;

    perPair[p.key] = {
      technicalBias: p.tech,
      astroBias: p.astro,
      agreement: agreementValue > 0 ? "selaras" : agreementValue < 0 ? "berlawanan" : "netral",
    };
  }

  const avgAgreement = agreementSum / pairs.length; // -1..1
  const score = Math.round(50 + avgAgreement * 50);
  const finalDirectionScore = Math.round(Math.max(-100, Math.min(100, (directionSum / pairs.length) * 100)));

  let recommendation: AlignmentResult["recommendation"] = "Neutral";
  if (score >= 70 && finalDirectionScore > 20) recommendation = "Strong Buy";
  else if (score >= 50 && finalDirectionScore > 10) recommendation = "Buy";
  else if (score >= 70 && finalDirectionScore < -20) recommendation = "Strong Sell";
  else if (score >= 50 && finalDirectionScore < -10) recommendation = "Sell";
  else recommendation = "Neutral";

  const narrative = `Skor keselarasan teknikal vs astrologi: ${score}/100. ${
    Object.entries(perPair)
      .map(([k, v]) => `${k}: teknikal ${v.technicalBias} vs astro ${v.astroBias} (${v.agreement})`)
      .join(". ")
  }. Rekomendasi final: ${recommendation}.`;

  return { score, finalDirectionScore, recommendation, perPair, narrative };
}
