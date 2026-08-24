import {
  pgTable,
  serial,
  varchar,
  numeric,
  integer,
  jsonb,
  timestamp,
  text,
} from "drizzle-orm/pg-core";

// All generated trading signals (ICT/SMC + MSNR/ALCHEMIST engine)
export const signals = pgTable("signals", {
  id: serial("id").primaryKey(),
  pair: varchar("pair", { length: 16 }).notNull(),
  mode: varchar("mode", { length: 16 }).notNull(), // scalping | intraday | swing | aplus
  direction: varchar("direction", { length: 8 }).notNull(), // buy | sell
  status: varchar("status", { length: 16 }).notNull().default("active"),
  entryPrice: numeric("entry_price", { precision: 18, scale: 6 }).notNull(),
  stopLoss: numeric("stop_loss", { precision: 18, scale: 6 }).notNull(),
  takeProfit: numeric("take_profit", { precision: 18, scale: 6 }).notNull(),
  riskReward: numeric("risk_reward", { precision: 8, scale: 2 }).notNull(),
  score: integer("score").notNull(),
  confirmations: jsonb("confirmations").notNull(),
  narrative: text("narrative").notNull(),
  aiEngine: varchar("ai_engine", { length: 16 }).notNull().default("local"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type SignalRow = typeof signals.$inferSelect;
export type NewSignalRow = typeof signals.$inferInsert;

// Daily cached Astrodox AI planetary analysis snapshot (recomputed once per WIB day)
export const astrodoxSnapshots = pgTable("astrodox_snapshots", {
  id: serial("id").primaryKey(),
  snapshotDate: varchar("snapshot_date", { length: 10 }).notNull().unique(), // YYYY-MM-DD (WIB)
  planets: jsonb("planets").notNull(),
  aspects: jsonb("aspects").notNull(),
  totalScore: integer("total_score").notNull(),
  biasXauusd: varchar("bias_xauusd", { length: 8 }).notNull(),
  biasXauusdConfidence: integer("bias_xauusd_confidence").notNull(),
  biasBtcusd: varchar("bias_btcusd", { length: 8 }).notNull(),
  biasBtcusdConfidence: integer("bias_btcusd_confidence").notNull(),
  overallBias: varchar("overall_bias", { length: 8 }).notNull(),
  overallConfidence: integer("overall_confidence").notNull(),
  sessionBias: jsonb("session_bias").notNull(),
  intradayPrediction: jsonb("intraday_prediction").notNull().default({}),
  timeWindows: jsonb("time_windows").notNull(),
  calendarEvents: jsonb("calendar_events").notNull(),
  importantHours: jsonb("important_hours").notNull(),
  narrative: text("narrative").notNull(),
  headline: text("headline").notNull(),
  aiEngine: varchar("ai_engine", { length: 16 }).notNull().default("local"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type AstrodoxSnapshotRow = typeof astrodoxSnapshots.$inferSelect;
export type NewAstrodoxSnapshotRow = typeof astrodoxSnapshots.$inferInsert;

// Rolling tick history captured from live server-side price fetches.
// Used to build local OHLC structure for XAUUSD (gold-api.com only exposes spot price).
export const priceTicks = pgTable("price_ticks", {
  id: serial("id").primaryKey(),
  pair: varchar("pair", { length: 16 }).notNull(),
  price: numeric("price", { precision: 18, scale: 6 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PriceTickRow = typeof priceTicks.$inferSelect;
