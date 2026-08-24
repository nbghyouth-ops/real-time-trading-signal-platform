export interface LivePriceDto {
  pair: "XAUUSD" | "BTCUSD";
  price: number;
  changePct: number;
  changeAbs: number;
  source: string;
  updatedAt: string;
}

export interface PriceResponse {
  ok: boolean;
  xauusd: LivePriceDto | null;
  btcusd: LivePriceDto | null;
  serverTime: string;
}

export interface ConfirmationItemDto {
  key: string;
  label: string;
  passed: boolean;
  detail: string;
  direction?: "buy" | "sell" | "neutral";
}

export interface EngineResultDto {
  valid: boolean;
  direction: "buy" | "sell" | null;
  score: number;
  minScore: number;
  entry: number | null;
  stopLoss: number | null;
  takeProfit: number | null;
  riskReward: number | null;
  confirmations: ConfirmationItemDto[];
  reason: string;
}

export interface SignalRowDto {
  id: number;
  pair: string;
  mode: string;
  direction: string;
  status: string;
  entryPrice: string;
  stopLoss: string;
  takeProfit: string;
  riskReward: string;
  score: number;
  confirmations: ConfirmationItemDto[];
  narrative: string;
  aiEngine: string;
  createdAt: string;
}

export interface GenerateSignalResponse {
  ok: boolean;
  valid: boolean;
  signal?: SignalRowDto;
  result: EngineResultDto;
  narrative: string;
  aiEngine: "claude" | "local";
  error?: string;
  message?: string;
}

export interface SignalsListResponse {
  ok: boolean;
  signals: SignalRowDto[];
}

export interface MarketStructurePairDto {
  htfBias: string;
  accumulationZone: { low: number; high: number } | null;
  distributionZone: { low: number; high: number } | null;
  buySideLiquidity: number | null;
  sellSideLiquidity: number | null;
  nextSmartMoneyZone: string;
}

export interface MarketStructureResponse {
  ok: boolean;
  generatedAt: string;
  xauusd: MarketStructurePairDto;
  btcusd: MarketStructurePairDto;
  smtDivergence: { present: boolean; detail: string };
  narrative: string;
  aiEngine: "claude" | "local";
}

export interface PlanetDto {
  key: string;
  name: string;
  glyph: string;
  sign: string;
  degree: number;
  retrograde: boolean;
  score: number;
  trend: string;
}

export interface AspectDto {
  a: string;
  b: string;
  type: string;
  nature: string;
  orb: number;
}

export interface SessionBiasDto {
  bias: string;
  confidence: number;
  ruler: string;
}

export interface TimeWindowDto {
  start: string;
  end: string;
  label: string;
  priority: "high" | "medium" | "low";
}

export interface CalendarEventDto {
  window: string;
  label: string;
  status: "Valid" | "Lemah";
}

export interface ImportantHourDto {
  range: string;
  label: string;
  type: "ENTRY" | "HINDARI";
}

export interface IntradayPredictionDto {
  bias: string;
  confidence: number;
  reason: string;
}

export interface AstrodoxSnapshotDto {
  id: number;
  snapshotDate: string;
  planets: PlanetDto[];
  aspects: AspectDto[];
  totalScore: number;
  biasXauusd: string;
  biasXauusdConfidence: number;
  biasBtcusd: string;
  biasBtcusdConfidence: number;
  overallBias: string;
  overallConfidence: number;
  sessionBias: Record<string, SessionBiasDto>;
  intradayPrediction: Record<string, IntradayPredictionDto>;
  timeWindows: TimeWindowDto[];
  calendarEvents: CalendarEventDto[];
  importantHours: ImportantHourDto[];
  narrative: string;
  headline: string;
  aiEngine: string;
  createdAt: string;
}

export interface AstrodoxResponse {
  ok: boolean;
  snapshot: AstrodoxSnapshotDto;
}

export interface AlignmentDto {
  score: number;
  finalDirectionScore: number;
  recommendation: "Strong Buy" | "Buy" | "Neutral" | "Sell" | "Strong Sell";
  perPair: Record<string, { technicalBias: string; astroBias: string; agreement: "selaras" | "berlawanan" | "netral" }>;
  narrative: string;
}

export interface AlignmentResponse {
  ok: boolean;
  alignment: AlignmentDto;
  marketStructure: MarketStructureResponse;
  astro: AstrodoxSnapshotDto;
}
