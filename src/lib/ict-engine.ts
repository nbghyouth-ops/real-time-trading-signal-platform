import type { Candle } from "./candles";
import type { Pair } from "./prices";

export type SignalMode = "scalping" | "intraday" | "swing" | "aplus";
export type Direction = "buy" | "sell";

export interface ConfirmationItem {
  key: string;
  label: string;
  passed: boolean;
  detail: string;
  direction?: Direction | "neutral";
}

export interface SwingPoint {
  index: number;
  time: number;
  price: number;
}

export interface Zone {
  high: number;
  low: number;
  formedAt: number;
  fresh: boolean;
}

export interface StructureAnalysis {
  swingHighs: SwingPoint[];
  swingLows: SwingPoint[];
  bias: "bullish" | "bearish" | "ranging";
  lastEvent: { type: "BOS" | "CHoCH" | "none"; direction: Direction | "neutral"; time: number | null };
  bullishOB: Zone | null;
  bearishOB: Zone | null;
  bullishFVG: Zone | null;
  bearishFVG: Zone | null;
  liquiditySweep: { direction: Direction; time: number } | null;
  zonePosition: "premium" | "discount" | "equilibrium";
  zonePct: number;
}

const MODE_LABEL: Record<SignalMode, string> = {
  scalping: "Scalping",
  intraday: "Intraday",
  swing: "Swing",
  aplus: "A+ Setup",
};

export const MODE_TIMEFRAME_SECONDS: Record<SignalMode, number> = {
  scalping: 300, // 5m
  intraday: 900, // 15m
  swing: 3600, // 1h
  aplus: 900, // 15m primary + 1h HTF confirmation
};

const MODE_MIN_SCORE: Record<SignalMode, number> = {
  scalping: 40,
  intraday: 55,
  swing: 65,
  aplus: 78,
};

function findSwings(candles: Candle[], wing = 2): { highs: SwingPoint[]; lows: SwingPoint[] } {
  const highs: SwingPoint[] = [];
  const lows: SwingPoint[] = [];
  for (let i = wing; i < candles.length - wing; i++) {
    const slice = candles.slice(i - wing, i + wing + 1);
    const c = candles[i];
    if (slice.every((s) => s.high <= c.high)) {
      highs.push({ index: i, time: c.time, price: c.high });
    }
    if (slice.every((s) => s.low >= c.low)) {
      lows.push({ index: i, time: c.time, price: c.low });
    }
  }
  return { highs, lows };
}

function detectBosChoch(
  candles: Candle[],
  swings: { highs: SwingPoint[]; lows: SwingPoint[] },
): { type: "BOS" | "CHoCH" | "none"; direction: Direction | "neutral"; time: number | null } {
  if (swings.highs.length < 1 || swings.lows.length < 1) return { type: "none", direction: "neutral", time: null };

  let bias: "bullish" | "bearish" | "neutral" = "neutral";
  let lastEvent: { type: "BOS" | "CHoCH" | "none"; direction: Direction | "neutral"; time: number | null } = {
    type: "none",
    direction: "neutral",
    time: null,
  };

  const events = [...swings.highs.map((s) => ({ ...s, kind: "high" as const })), ...swings.lows.map((s) => ({ ...s, kind: "low" as const }))].sort(
    (a, b) => a.index - b.index,
  );

  let lastHigh: number | null = null;
  let lastLow: number | null = null;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const swingsBefore = events.filter((e) => e.index < i);
    const highsBefore = swingsBefore.filter((e) => e.kind === "high");
    const lowsBefore = swingsBefore.filter((e) => e.kind === "low");
    lastHigh = highsBefore.length ? highsBefore[highsBefore.length - 1].price : lastHigh;
    lastLow = lowsBefore.length ? lowsBefore[lowsBefore.length - 1].price : lastLow;

    if (lastHigh !== null && c.close > lastHigh) {
      const type: "BOS" | "CHoCH" = bias === "bearish" ? "CHoCH" : "BOS";
      lastEvent = { type, direction: "buy", time: c.time };
      bias = "bullish";
    } else if (lastLow !== null && c.close < lastLow) {
      const type: "BOS" | "CHoCH" = bias === "bullish" ? "CHoCH" : "BOS";
      lastEvent = { type, direction: "sell", time: c.time };
      bias = "bearish";
    }
  }

  return lastEvent;
}

function detectOrderBlocks(candles: Candle[]): { bullish: Zone | null; bearish: Zone | null } {
  let bullish: Zone | null = null;
  let bearish: Zone | null = null;
  const avgRange = candles.reduce((sum, c) => sum + (c.high - c.low), 0) / Math.max(1, candles.length);

  for (let i = candles.length - 2; i >= 1; i--) {
    const cur = candles[i];
    const next = candles[i + 1];
    const isImpulseUp = next.close > next.open && next.close - next.open > avgRange * 1.1;
    const isImpulseDown = next.open - next.close > avgRange * 1.1;

    if (!bullish && cur.close < cur.open && isImpulseUp) {
      const zone: Zone = { high: cur.high, low: cur.low, formedAt: cur.time, fresh: true };
      for (let j = i + 2; j < candles.length; j++) {
        if (candles[j].low <= zone.high && candles[j].low >= zone.low) {
          zone.fresh = false;
          break;
        }
      }
      bullish = zone;
    }
    if (!bearish && cur.close > cur.open && isImpulseDown) {
      const zone: Zone = { high: cur.high, low: cur.low, formedAt: cur.time, fresh: true };
      for (let j = i + 2; j < candles.length; j++) {
        if (candles[j].high >= zone.low && candles[j].high <= zone.high) {
          zone.fresh = false;
          break;
        }
      }
      bearish = zone;
    }
    if (bullish && bearish) break;
  }

  return { bullish, bearish };
}

function detectFVG(candles: Candle[]): { bullish: Zone | null; bearish: Zone | null } {
  let bullish: Zone | null = null;
  let bearish: Zone | null = null;

  for (let i = candles.length - 2; i >= 1; i--) {
    const left = candles[i - 1];
    const right = candles[i + 1];
    if (!bullish && left.high < right.low) {
      const zone: Zone = { high: right.low, low: left.high, formedAt: candles[i].time, fresh: true };
      for (let j = i + 2; j < candles.length; j++) {
        if (candles[j].low <= zone.low) {
          zone.fresh = false;
          break;
        }
      }
      bullish = zone;
    }
    if (!bearish && left.low > right.high) {
      const zone: Zone = { high: left.low, low: right.high, formedAt: candles[i].time, fresh: true };
      for (let j = i + 2; j < candles.length; j++) {
        if (candles[j].high >= zone.high) {
          zone.fresh = false;
          break;
        }
      }
      bearish = zone;
    }
    if (bullish && bearish) break;
  }

  return { bullish, bearish };
}

function detectLiquiditySweep(
  candles: Candle[],
  swings: { highs: SwingPoint[]; lows: SwingPoint[] },
): { direction: Direction; time: number } | null {
  if (candles.length < 5) return null;
  const last = candles[candles.length - 1];
  const priorHighs = swings.highs.filter((h) => h.index < candles.length - 1);
  const priorLows = swings.lows.filter((l) => l.index < candles.length - 1);
  const nearestHigh = priorHighs.length ? priorHighs[priorHighs.length - 1] : null;
  const nearestLow = priorLows.length ? priorLows[priorLows.length - 1] : null;

  if (nearestHigh && last.high > nearestHigh.price && last.close < nearestHigh.price) {
    return { direction: "sell", time: last.time };
  }
  if (nearestLow && last.low < nearestLow.price && last.close > nearestLow.price) {
    return { direction: "buy", time: last.time };
  }
  return null;
}

function zonePosition(candles: Candle[], swings: { highs: SwingPoint[]; lows: SwingPoint[] }, currentPrice: number) {
  const highs = swings.highs.slice(-5).map((h) => h.price);
  const lows = swings.lows.slice(-5).map((l) => l.price);
  const rangeHigh = highs.length ? Math.max(...highs) : Math.max(...candles.map((c) => c.high));
  const rangeLow = lows.length ? Math.min(...lows) : Math.min(...candles.map((c) => c.low));
  const range = rangeHigh - rangeLow || 1;
  const pct = ((currentPrice - rangeLow) / range) * 100;
  let position: "premium" | "discount" | "equilibrium" = "equilibrium";
  if (pct >= 60) position = "premium";
  else if (pct <= 40) position = "discount";
  return { position, pct, rangeHigh, rangeLow };
}

export function analyzeStructure(candles: Candle[], currentPrice: number): StructureAnalysis {
  const swings = findSwings(candles);
  const lastEvent = detectBosChoch(candles, swings);
  const ob = detectOrderBlocks(candles);
  const fvg = detectFVG(candles);
  const sweep = detectLiquiditySweep(candles, swings);
  const zp = zonePosition(candles, swings, currentPrice);

  let bias: "bullish" | "bearish" | "ranging" = "ranging";
  if (lastEvent.direction === "buy") bias = "bullish";
  else if (lastEvent.direction === "sell") bias = "bearish";

  return {
    swingHighs: swings.highs,
    swingLows: swings.lows,
    bias,
    lastEvent,
    bullishOB: ob.bullish,
    bearishOB: ob.bearish,
    bullishFVG: fvg.bullish,
    bearishFVG: fvg.bearish,
    liquiditySweep: sweep,
    zonePosition: zp.position,
    zonePct: zp.pct,
  };
}

export function getKillzone(now = new Date()): { session: string; active: boolean } {
  const h = now.getUTCHours();
  if (h >= 0 && h < 6) return { session: "Asia Killzone", active: true };
  if (h >= 7 && h < 10) return { session: "London Killzone", active: true };
  if (h >= 12 && h < 15) return { session: "New York Killzone", active: true };
  if (h >= 15 && h < 16) return { session: "London Close", active: true };
  if (h >= 6 && h < 7) return { session: "Asia-London Gap", active: false };
  if (h >= 10 && h < 12) return { session: "London Lunch", active: false };
  return { session: "Off-Session", active: false };
}

function smtDivergence(primary: StructureAnalysis, other: StructureAnalysis): { present: boolean; direction: Direction | "neutral"; detail: string } {
  const pLastHigh = primary.swingHighs.at(-1);
  const pPrevHigh = primary.swingHighs.at(-2);
  const oLastHigh = other.swingHighs.at(-1);
  const oPrevHigh = other.swingHighs.at(-2);
  const pLastLow = primary.swingLows.at(-1);
  const pPrevLow = primary.swingLows.at(-2);
  const oLastLow = other.swingLows.at(-1);
  const oPrevLow = other.swingLows.at(-2);

  if (pLastHigh && pPrevHigh && oLastHigh && oPrevHigh) {
    const pHigher = pLastHigh.price > pPrevHigh.price;
    const oHigher = oLastHigh.price > oPrevHigh.price;
    if (pHigher && !oHigher) {
      return { present: true, direction: "sell", detail: "Aset ini membuat higher-high namun pair pasangan gagal konfirmasi (lower high) — SMT bearish divergence." };
    }
    if (!pHigher && oHigher) {
      return { present: true, direction: "buy", detail: "Aset ini gagal membuat higher-high sementara pair pasangan justru higher-high — potensi reversal bullish (SMT)." };
    }
  }
  if (pLastLow && pPrevLow && oLastLow && oPrevLow) {
    const pLower = pLastLow.price < pPrevLow.price;
    const oLower = oLastLow.price < oPrevLow.price;
    if (pLower && !oLower) {
      return { present: true, direction: "buy", detail: "Aset ini membuat lower-low namun pair pasangan tidak ikut (higher low) — SMT bullish divergence." };
    }
    if (!pLower && oLower) {
      return { present: true, direction: "sell", detail: "Aset ini gagal membuat lower-low sementara pair pasangan lower-low — potensi reversal bearish (SMT)." };
    }
  }
  return { present: false, direction: "neutral", detail: "Belum ada divergensi SMT yang signifikan antara XAUUSD dan BTCUSD saat ini." };
}

export interface EngineResult {
  valid: boolean;
  direction: Direction | null;
  score: number;
  minScore: number;
  entry: number | null;
  stopLoss: number | null;
  takeProfit: number | null;
  riskReward: number | null;
  confirmations: ConfirmationItem[];
  reason: string;
}

export function runIctSmcEngine(params: {
  pair: Pair;
  mode: SignalMode;
  primary: Candle[];
  htf: Candle[];
  other: Candle[];
  currentPrice: number;
  now?: Date;
}): EngineResult {
  const { mode, primary, htf, other, currentPrice } = params;
  const now = params.now ?? new Date();
  const minScore = MODE_MIN_SCORE[mode];

  if (primary.length < 15) {
    return {
      valid: false,
      direction: null,
      score: 0,
      minScore,
      entry: null,
      stopLoss: null,
      takeProfit: null,
      riskReward: null,
      confirmations: [
        {
          key: "data",
          label: "Live candle data",
          passed: false,
          detail: "Menunggu histori candle live yang cukup dari feed harga (mengumpulkan tick real-time).",
          direction: "neutral",
        },
      ],
      reason: "Data candle live belum cukup untuk membangun struktur ICT/SMC.",
    };
  }

  const structure = analyzeStructure(primary, currentPrice);
  const htfStructure = htf.length >= 15 ? analyzeStructure(htf, currentPrice) : null;
  const otherStructure = other.length >= 15 ? analyzeStructure(other, currentPrice) : null;
  const killzone = getKillzone(now);
  const smt = otherStructure ? smtDivergence(structure, otherStructure) : { present: false, direction: "neutral" as const, detail: "Data pair pasangan belum cukup untuk analisis SMT." };

  // Determine dominant direction from confluence votes.
  const votes: Direction[] = [];
  if (structure.lastEvent.direction === "buy") votes.push("buy");
  if (structure.lastEvent.direction === "sell") votes.push("sell");
  if (structure.liquiditySweep) votes.push(structure.liquiditySweep.direction);
  if (smt.present && smt.direction !== "neutral") votes.push(smt.direction);
  if (structure.zonePosition === "discount") votes.push("buy");
  if (structure.zonePosition === "premium") votes.push("sell");

  const buyVotes = votes.filter((v) => v === "buy").length;
  const sellVotes = votes.filter((v) => v === "sell").length;
  const direction: Direction | null = buyVotes === sellVotes ? null : buyVotes > sellVotes ? "buy" : "sell";

  const freshOB = direction === "buy" ? structure.bullishOB : direction === "sell" ? structure.bearishOB : null;
  const fvgZone = direction === "buy" ? structure.bullishFVG : direction === "sell" ? structure.bearishFVG : null;
  const poiStack = !!(freshOB && fvgZone && Math.max(freshOB.low, fvgZone.low) <= Math.min(freshOB.high, fvgZone.high));
  const htfAligned = !!(htfStructure && direction && htfStructure.bias === (direction === "buy" ? "bullish" : "bearish"));
  const bosOk = structure.lastEvent.type !== "none" && direction !== null && structure.lastEvent.direction === direction;
  const pdAligned = direction === "buy" ? structure.zonePosition === "discount" : direction === "sell" ? structure.zonePosition === "premium" : false;
  const sweepOk = !!(structure.liquiditySweep && direction && structure.liquiditySweep.direction === direction);
  const smtOk = smt.present && direction !== null && smt.direction === direction;

  const confirmations: ConfirmationItem[] = [
    {
      key: "structure",
      label: "Market Structure (MSS/BOS)",
      passed: bosOk,
      detail: structure.lastEvent.type !== "none"
        ? `${structure.lastEvent.type} ${structure.lastEvent.direction === "buy" ? "Bullish" : "Bearish"} terkonfirmasi.`
        : "Belum ada BOS/CHoCH yang jelas.",
      direction: structure.lastEvent.direction,
    },
    {
      key: "orderblock",
      label: "Order Block",
      passed: !!freshOB,
      detail: freshOB
        ? `${direction === "buy" ? "Bullish" : "Bearish"} OB ${freshOB.fresh ? "FRESH (belum disentuh)" : "sudah pernah dimitigasi"} @ ${freshOB.low.toFixed(2)}-${freshOB.high.toFixed(2)}.`
        : "Tidak ada Order Block valid searah bias saat ini.",
      direction: direction ?? "neutral",
    },
    {
      key: "fvg",
      label: "Fair Value Gap (FVG)",
      passed: !!fvgZone,
      detail: fvgZone
        ? `FVG ${fvgZone.fresh ? "belum terisi" : "sudah terisi sebagian"} @ ${fvgZone.low.toFixed(2)}-${fvgZone.high.toFixed(2)}.`
        : "Tidak ada imbalance FVG signifikan searah bias.",
      direction: direction ?? "neutral",
    },
    {
      key: "sweep",
      label: "Liquidity Sweep / Turtle Soup",
      passed: sweepOk,
      detail: structure.liquiditySweep
        ? `Sweep likuiditas ${structure.liquiditySweep.direction === "buy" ? "sell-side (bullish reversal)" : "buy-side (bearish reversal)"} terdeteksi.`
        : "Belum ada stop-hunt / liquidity sweep baru.",
      direction: structure.liquiditySweep?.direction ?? "neutral",
    },
    {
      key: "smt",
      label: "SSMT / SMT Divergence",
      passed: smtOk,
      detail: smt.detail,
      direction: smt.direction,
    },
    {
      key: "pdra",
      label: "Premium/Discount (PDRA)",
      passed: pdAligned,
      detail: `Harga saat ini berada di zona ${structure.zonePosition} (${structure.zonePct.toFixed(0)}% dari range).`,
      direction: structure.zonePosition === "discount" ? "buy" : structure.zonePosition === "premium" ? "sell" : "neutral",
    },
    {
      key: "killzone",
      label: "Killzone / Sesi Optimal",
      passed: killzone.active,
      detail: `Sesi saat ini: ${killzone.session}.`,
      direction: "neutral",
    },
    {
      key: "poi_stack",
      label: "MSNR: POI Stacking (OB + FVG)",
      passed: poiStack,
      detail: poiStack ? "Order Block dan FVG saling overlap — confluence POI kuat (ALCHEMIST)." : "Belum ada penumpukan POI (OB+FVG) yang overlap.",
      direction: direction ?? "neutral",
    },
    {
      key: "poi_fresh",
      label: "MSNR: POI Fresh (belum disentuh)",
      passed: !!freshOB?.fresh,
      detail: freshOB?.fresh ? "POI entry masih fresh, belum pernah di-retest sejak terbentuk." : "POI sudah pernah disentuh sebelumnya (tidak fresh).",
      direction: direction ?? "neutral",
    },
    {
      key: "mtf",
      label: "MSNR: Multi-Timeframe Alignment",
      passed: htfAligned,
      detail: htfStructure
        ? `Bias HTF: ${htfStructure.bias}. ${htfAligned ? "Selaras dengan timeframe entry." : "Belum selaras dengan timeframe entry."}`
        : "Data HTF belum cukup untuk validasi multi-timeframe.",
      direction: htfStructure?.bias === "bullish" ? "buy" : htfStructure?.bias === "bearish" ? "sell" : "neutral",
    },
  ];

  const weights: Record<string, number> = {
    structure: 15,
    orderblock: 15,
    fvg: 10,
    sweep: 10,
    smt: 15,
    pdra: 10,
    killzone: 10,
    poi_stack: 10,
    poi_fresh: 3,
    mtf: 2,
  };

  const score = Math.round(confirmations.reduce((sum, c) => sum + (c.passed ? weights[c.key] ?? 0 : 0), 0));

  let requiredKeys: string[] = [];
  if (mode === "scalping") requiredKeys = ["structure"];
  if (mode === "intraday") requiredKeys = ["structure", "pdra"];
  if (mode === "swing") requiredKeys = ["structure", "orderblock", "mtf"];
  if (mode === "aplus") requiredKeys = ["structure", "orderblock", "fvg", "smt", "pdra", "poi_stack", "mtf"];

  const requiredPassed = requiredKeys.every((k) => confirmations.find((c) => c.key === k)?.passed);
  const valid = direction !== null && score >= minScore && requiredPassed;

  let entry: number | null = null;
  let stopLoss: number | null = null;
  let takeProfit: number | null = null;
  let riskReward: number | null = null;

  if (valid && direction) {
    entry = currentPrice;
    const buffer = (structure.zonePosition === "equilibrium" ? 0.0015 : 0.0012) * currentPrice;

    if (direction === "buy") {
      const nearestLow = structure.swingLows.at(-1)?.price ?? currentPrice * 0.995;
      stopLoss = Math.min(nearestLow - buffer, currentPrice - buffer);
      const targetHigh = structure.swingHighs.at(-1)?.price;
      takeProfit = targetHigh && targetHigh > entry ? targetHigh : entry + (entry - stopLoss) * 2;
    } else {
      const nearestHigh = structure.swingHighs.at(-1)?.price ?? currentPrice * 1.005;
      stopLoss = Math.max(nearestHigh + buffer, currentPrice + buffer);
      const targetLow = structure.swingLows.at(-1)?.price;
      takeProfit = targetLow && targetLow < entry ? targetLow : entry - (stopLoss - entry) * 2;
    }

    const risk = Math.abs(entry - stopLoss);
    const reward = Math.abs(takeProfit - entry);
    riskReward = risk > 0 ? Number((reward / risk).toFixed(2)) : null;
  }

  const reason = valid
    ? `Setup ${MODE_LABEL[mode]} ${direction === "buy" ? "BUY" : "SELL"} valid dengan skor ALCHEMIST ${score}/100.`
    : `Belum ada setup ${MODE_LABEL[mode]} yang memenuhi ambang minimum (${minScore}/100) atau konfirmasi wajib.`;

  return {
    valid,
    direction,
    score,
    minScore,
    entry,
    stopLoss,
    takeProfit,
    riskReward,
    confirmations,
    reason,
  };
}
