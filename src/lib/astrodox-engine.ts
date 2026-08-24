import {
  PLANETS,
  PlanetKey,
  PlanetPosition,
  getPlanetPositions,
  computeAspects,
  AspectHit,
  findExactAspectsForDay,
  getPlanetaryHourRuler,
  wibDateString,
} from "./astronomy";
import { askClaude, hasClaude, CLAUDE_MODEL } from "./anthropic";
import { db } from "@/db";
import { astrodoxSnapshots } from "@/db/schema";
import { eq } from "drizzle-orm";

const PLANET_NAME: Record<PlanetKey, string> = Object.fromEntries(PLANETS.map((p) => [p.key, p.name])) as Record<PlanetKey, string>;
const BENEFIC: PlanetKey[] = ["venus", "jupiter"];
const MALEFIC: PlanetKey[] = ["mars", "saturn", "uranus", "neptune", "pluto"];

const XAU_WEIGHTS: Record<PlanetKey, number> = {
  sun: 1.5,
  moon: 0.9,
  mercury: 0.5,
  venus: 1.3,
  mars: 0.6,
  jupiter: 1.1,
  saturn: 1.1,
  uranus: 0.5,
  neptune: 0.5,
  pluto: 0.5,
};

const BTC_WEIGHTS: Record<PlanetKey, number> = {
  sun: 0.6,
  moon: 0.9,
  mercury: 1.2,
  venus: 0.5,
  mars: 1.3,
  jupiter: 1.1,
  saturn: 0.6,
  uranus: 1.5,
  neptune: 0.6,
  pluto: 0.7,
};

interface PlanetScored extends PlanetPosition {
  score: number;
  trend: "bull" | "bear" | "neutral";
}

function scorePlanets(positions: PlanetPosition[], aspects: AspectHit[]): PlanetScored[] {
  const deltas = new Map<PlanetKey, number>(positions.map((p) => [p.key, 0]));

  for (const asp of aspects) {
    const partnerOf = (self: PlanetKey, other: PlanetKey): number => {
      if (asp.type === "trine" || asp.type === "sextile") return 2;
      if (asp.type === "square" || asp.type === "opposition") return -2;
      if (asp.type === "conjunction") {
        if (BENEFIC.includes(other)) return 1;
        if (MALEFIC.includes(other)) return -1;
        return 0;
      }
      return 0;
    };
    deltas.set(asp.a, (deltas.get(asp.a) ?? 0) + partnerOf(asp.a, asp.b));
    deltas.set(asp.b, (deltas.get(asp.b) ?? 0) + partnerOf(asp.b, asp.a));
  }

  return positions.map((p) => {
    const raw = 4 + (deltas.get(p.key) ?? 0);
    const score = Math.max(0, Math.min(8, raw));
    const trend = score > 4 ? "bull" : score < 4 ? "bear" : "neutral";
    return { ...p, score, trend };
  });
}

function weightedBias(scored: PlanetScored[], weights: Record<PlanetKey, number>) {
  let deviation = 0;
  let maxDeviation = 0;
  for (const p of scored) {
    const w = weights[p.key] ?? 0.5;
    deviation += (p.score - 4) * w;
    maxDeviation += 4 * w;
  }
  const normalized = maxDeviation !== 0 ? deviation / maxDeviation : 0;
  const bullishPercent = Math.round(Math.max(0, Math.min(100, 50 + normalized * 50)));
  let bias: "BULLISH" | "BEARISH" | "NEUTRAL" = "NEUTRAL";
  let confidence = 50;
  if (bullishPercent >= 54) {
    bias = "BULLISH";
    confidence = bullishPercent;
  } else if (bullishPercent <= 46) {
    bias = "BEARISH";
    confidence = 100 - bullishPercent;
  }
  return { bias, confidence, normalized, bullishPercent };
}

const SESSION_HOURS_WIB: Record<"asia" | "london" | "newyork", number> = {
  asia: 9,
  london: 15,
  newyork: 20,
};

function sessionBiasFor(session: "asia" | "london" | "newyork", nowWib: Date, overallNormalized: number, avgWeights: Record<PlanetKey, number>, scored: PlanetScored[]) {
  const sample = new Date(nowWib);
  sample.setHours(SESSION_HOURS_WIB[session], 0, 0, 0);
  const ruler = getPlanetaryHourRuler(sample);
  const rulerMod = BENEFIC.includes(ruler) ? 1 : MALEFIC.includes(ruler) ? -1 : 0;
  const combined = overallNormalized * 0.65 + rulerMod * 0.35 * 0.5;
  const bullishPercent = Math.round(Math.max(0, Math.min(100, 50 + combined * 50)));
  let bias: "BULLISH" | "BEARISH" | "NEUTRAL" = "NEUTRAL";
  let confidence = 50;
  if (bullishPercent >= 54) {
    bias = "BULLISH";
    confidence = bullishPercent;
  } else if (bullishPercent <= 46) {
    bias = "BEARISH";
    confidence = 100 - bullishPercent;
  }
  return { bias, confidence, ruler: PLANET_NAME[ruler] };
}

function fmtWib(date: Date): string {
  return date.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta", hour12: false });
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

export interface AstrodoxComputed {
  snapshotDate: string;
  planets: Array<{ key: PlanetKey; name: string; glyph: string; sign: string; degree: number; retrograde: boolean; score: number; trend: string }>;
  aspects: Array<{ a: string; b: string; type: string; nature: string; orb: number }>;
  totalScore: number;
  biasXauusd: string;
  biasXauusdConfidence: number;
  biasBtcusd: string;
  biasBtcusdConfidence: number;
  overallBias: string;
  overallConfidence: number;
  sessionBias: Record<string, { bias: string; confidence: number; ruler: string }>;
  timeWindows: Array<{ start: string; end: string; label: string; priority: "high" | "medium" | "low" }>;
  calendarEvents: Array<{ window: string; label: string; status: "Valid" | "Lemah" }>;
  importantHours: Array<{ range: string; label: string; type: "ENTRY" | "HINDARI" }>;
  intradayPrediction: Record<string, { bias: string; confidence: number; reason: string }>;
  headline: string;
  narrative: string;
  aiEngine: "claude" | "local";
}

export function computeAstrodoxSnapshot(nowUtc: Date): AstrodoxComputed {
  const nowWib = new Date(nowUtc.toLocaleString("en-US", { timeZone: "Asia/Jakarta" }));
  const snapshotDate = wibDateString(nowUtc);
  const dayStartUtc = new Date(`${snapshotDate}T00:00:00+07:00`);

  const positions = getPlanetPositions(nowUtc);
  const aspects = computeAspects(positions);
  const scored = scorePlanets(positions, aspects);
  const totalScore = scored.reduce((sum, p) => sum + p.score, 0);

  const xau = weightedBias(scored, XAU_WEIGHTS);
  const btc = weightedBias(scored, BTC_WEIGHTS);
  const overallNormalized = (xau.normalized + btc.normalized) / 2;
  const overallBullishPercent = Math.round(Math.max(0, Math.min(100, 50 + overallNormalized * 50)));
  let overallBias: "BULLISH" | "BEARISH" | "NEUTRAL" = "NEUTRAL";
  let overallConfidence = 50;
  if (overallBullishPercent >= 54) {
    overallBias = "BULLISH";
    overallConfidence = overallBullishPercent;
  } else if (overallBullishPercent <= 46) {
    overallBias = "BEARISH";
    overallConfidence = 100 - overallBullishPercent;
  }

  const sessionKeys: Array<"asia" | "london" | "newyork"> = ["asia", "london", "newyork"];
  const sessionBias: Record<string, { bias: string; confidence: number; ruler: string }> = {};
  for (const s of sessionKeys) {
    sessionBias[s] = sessionBiasFor(s, nowWib, overallNormalized, XAU_WEIGHTS, scored);
  }

  const exactEvents = findExactAspectsForDay(dayStartUtc).filter((e) => {
    const dayEnd = addMinutes(dayStartUtc, 24 * 60);
    return e.exactUtc >= dayStartUtc && e.exactUtc <= dayEnd;
  });

  const seen = new Set<string>();
  const timeWindows: AstrodoxComputed["timeWindows"] = [];
  for (const evt of exactEvents) {
    const bucketKey = `${evt.a}-${evt.b}-${Math.round(evt.exactUtc.getTime() / (10 * 60 * 1000))}`;
    if (seen.has(bucketKey)) continue;
    seen.add(bucketKey);
    const start = addMinutes(evt.exactUtc, -15);
    const end = addMinutes(evt.exactUtc, 15);
    const priority: "high" | "medium" | "low" = evt.a === "moon" || evt.b === "moon" ? "medium" : evt.nature === "malefic" ? "high" : "medium";
    timeWindows.push({
      start: fmtWib(start),
      end: fmtWib(end),
      label: `Aspek ${evt.type} exact \u2014 ${PLANET_NAME[evt.a]}-${PLANET_NAME[evt.b]}`,
      priority,
    });
    if (timeWindows.length >= 6) break;
  }

  const calendarEvents: AstrodoxComputed["calendarEvents"] = exactEvents.slice(0, 8).map((evt, idx) => ({
    window: `${fmtWib(addMinutes(evt.exactUtc, -8))}-${fmtWib(addMinutes(evt.exactUtc, 16))} WIB`,
    label: `${PLANET_NAME[evt.a]} ${evt.type} ${PLANET_NAME[evt.b]}`,
    status: idx < 4 ? "Valid" : "Lemah",
  }));

  const topWindow = timeWindows[0];
  const importantHours: AstrodoxComputed["importantHours"] = [
    { range: "09:00-10:30 WIB", label: "Asia session momentum \u2014 likuiditas awal terbentuk", type: "ENTRY" },
    { range: "14:00-15:00 WIB", label: "London Open Killzone \u2014 likuiditas tinggi", type: "ENTRY" },
    { range: "19:30-21:00 WIB", label: "New York Overlap \u2014 volume puncak harian", type: "ENTRY" },
    { range: "00:00-02:00 WIB", label: "Dead zone \u2014 spread lebar, volume rendah", type: "HINDARI" },
    { range: "10:30-12:00 WIB", label: "London lunch \u2014 momentum melemah", type: "HINDARI" },
  ];
  if (topWindow) {
    importantHours.unshift({
      range: `${topWindow.start}-${topWindow.end} WIB`,
      label: topWindow.label,
      type: "ENTRY",
    });
  }

  const intradayPrediction: AstrodoxComputed["intradayPrediction"] = {
    asia: { bias: sessionBias.asia.bias, confidence: sessionBias.asia.confidence, reason: `Planetary hour ${sessionBias.asia.ruler} mendominasi sesi Asia.` },
    london: { bias: sessionBias.london.bias, confidence: sessionBias.london.confidence, reason: `Planetary hour ${sessionBias.london.ruler} pada London Killzone.` },
    newyork: { bias: sessionBias.newyork.bias, confidence: sessionBias.newyork.confidence, reason: `Planetary hour ${sessionBias.newyork.ruler} saat overlap New York.` },
  };

  const majorAspects = aspects.filter((a) => a.orb < 3 && a.nature !== "neutral");
  const headline = majorAspects.length > 0
    ? `${majorAspects[0].nature === "malefic" ? "\u26A0\uFE0F" : "\u2728"} ${PLANET_NAME[majorAspects[0].a]} ${majorAspects[0].type} ${PLANET_NAME[majorAspects[0].b]} \u2014 aspek mayor aktif hari ini`
    : "\u2728 Pasar dalam kondisi normal tanpa aspek mayor aktif";

  const moon = scored.find((p) => p.key === "moon")!;
  const localNarrative = `Aspek utama hari ini: ${majorAspects[0] ? `${PLANET_NAME[majorAspects[0].a]} ${majorAspects[0].type} ${PLANET_NAME[majorAspects[0].b]} (orb ${majorAspects[0].orb.toFixed(2)}\u00B0)` : "tidak ada aspek mayor ketat"}. Bulan berada di ${moon.sign} (${moon.degreeInSign.toFixed(0)}\u00B0)${moon.retrograde ? " retrograde" : ""}. Bias astrologi XAUUSD: ${xau.bias} (${xau.confidence}% confidence), BTCUSD: ${btc.bias} (${btc.confidence}% confidence). Sesi paling berpengaruh hari ini sebaiknya dipantau pada jam-jam entry di daftar Time Windows di bawah.`;

  return {
    snapshotDate,
    planets: scored.map((p) => ({
      key: p.key,
      name: p.name,
      glyph: p.glyph,
      sign: p.sign,
      degree: Math.round(p.degreeInSign),
      retrograde: p.retrograde,
      score: p.score,
      trend: p.trend,
    })),
    aspects: aspects.slice(0, 15).map((a) => ({ a: PLANET_NAME[a.a], b: PLANET_NAME[a.b], type: a.type, nature: a.nature, orb: Number(a.orb.toFixed(2)) })),
    totalScore,
    biasXauusd: xau.bias,
    biasXauusdConfidence: xau.confidence,
    biasBtcusd: btc.bias,
    biasBtcusdConfidence: btc.confidence,
    overallBias,
    overallConfidence,
    sessionBias,
    timeWindows,
    calendarEvents,
    importantHours,
    intradayPrediction,
    headline,
    narrative: localNarrative,
    aiEngine: "local",
  };
}

async function enrichWithClaude(base: AstrodoxComputed): Promise<AstrodoxComputed> {
  if (!hasClaude()) return base;

  const prompt = `Kamu adalah analis Astrodox AI untuk trading XAUUSD dan BTCUSD. Berikut data astrologi hari ini yang sudah dihitung secara matematis dari ephemeris real (JANGAN mengubah angka apa pun, hanya narasikan dengan gaya trader profesional Bahasa Indonesia, singkat, padat, maksimal 5 kalimat):

Total Astrodox Score: ${base.totalScore}/80
Bias XAUUSD: ${base.biasXauusd} (${base.biasXauusdConfidence}% confidence)
Bias BTCUSD: ${base.biasBtcusd} (${base.biasBtcusdConfidence}% confidence)
Overall bias: ${base.overallBias} (${base.overallConfidence}%)
Aspek aktif: ${base.aspects.slice(0, 5).map((a) => `${a.a} ${a.type} ${a.b} (orb ${a.orb}\u00B0)`).join(", ")}
Posisi planet kunci: ${base.planets.slice(0, 5).map((p) => `${p.name} di ${p.sign} ${p.degree}\u00B0`).join(", ")}
Sesi: Asia ${base.sessionBias.asia.bias}, London ${base.sessionBias.london.bias}, New York ${base.sessionBias.newyork.bias}

Tulis narasi analisis market astrology yang menjelaskan dampak konfigurasi planet ini terhadap XAUUSD dan BTCUSD hari ini.`;

  const text = await askClaude({
    system: "Kamu adalah mesin analisis Astrodox AI (market astrology) profesional untuk trading gold dan bitcoin. Jawab singkat, faktual berdasarkan data yang diberikan, dalam Bahasa Indonesia.",
    prompt,
    maxTokens: 400,
  });

  if (!text) return base;
  return { ...base, narrative: text, aiEngine: "claude" };
}

export async function getOrCreateAstrodoxSnapshot(now: Date = new Date()) {
  const dateKey = wibDateString(now);

  const existing = await db.select().from(astrodoxSnapshots).where(eq(astrodoxSnapshots.snapshotDate, dateKey)).limit(1);
  if (existing.length > 0) {
    return existing[0];
  }

  const computed = computeAstrodoxSnapshot(now);
  const enriched = await enrichWithClaude(computed);

  const [inserted] = await db
    .insert(astrodoxSnapshots)
    .values({
      snapshotDate: enriched.snapshotDate,
      planets: enriched.planets,
      aspects: enriched.aspects,
      totalScore: enriched.totalScore,
      biasXauusd: enriched.biasXauusd,
      biasXauusdConfidence: enriched.biasXauusdConfidence,
      biasBtcusd: enriched.biasBtcusd,
      biasBtcusdConfidence: enriched.biasBtcusdConfidence,
      overallBias: enriched.overallBias,
      overallConfidence: enriched.overallConfidence,
      sessionBias: enriched.sessionBias,
      intradayPrediction: enriched.intradayPrediction,
      timeWindows: enriched.timeWindows,
      calendarEvents: enriched.calendarEvents,
      importantHours: enriched.importantHours,
      narrative: enriched.narrative,
      headline: enriched.headline,
      aiEngine: enriched.aiEngine,
    })
    .onConflictDoNothing({ target: astrodoxSnapshots.snapshotDate })
    .returning();

  if (inserted) return inserted;

  const fallback = await db.select().from(astrodoxSnapshots).where(eq(astrodoxSnapshots.snapshotDate, dateKey)).limit(1);
  return fallback[0];
}

export { CLAUDE_MODEL };
