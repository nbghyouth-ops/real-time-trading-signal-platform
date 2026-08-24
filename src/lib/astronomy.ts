import * as Astronomy from "astronomy-engine";

/**
 * All planetary ephemeris data used by the Astrodox engine is computed
 * locally with the `astronomy-engine` library. We NEVER call astrodox.com,
 * astro-seek.com or any other third-party astrology API (CORS + reliability).
 */

export const ZODIAC_SIGNS = [
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
] as const;

export type ZodiacSign = (typeof ZODIAC_SIGNS)[number];

export const PLANETS = [
  { key: "moon", name: "Bulan", body: Astronomy.Body.Moon, glyph: "\u263D" },
  { key: "sun", name: "Matahari", body: Astronomy.Body.Sun, glyph: "\u2609" },
  { key: "mercury", name: "Merkurius", body: Astronomy.Body.Mercury, glyph: "\u263F" },
  { key: "venus", name: "Venus", body: Astronomy.Body.Venus, glyph: "\u2640" },
  { key: "mars", name: "Mars", body: Astronomy.Body.Mars, glyph: "\u2642" },
  { key: "jupiter", name: "Jupiter", body: Astronomy.Body.Jupiter, glyph: "\u2643" },
  { key: "saturn", name: "Saturnus", body: Astronomy.Body.Saturn, glyph: "\u2644" },
  { key: "uranus", name: "Uranus", body: Astronomy.Body.Uranus, glyph: "\u2645" },
  { key: "neptune", name: "Neptunus", body: Astronomy.Body.Neptune, glyph: "\u2646" },
  { key: "pluto", name: "Pluto", body: Astronomy.Body.Pluto, glyph: "\u2647" },
] as const;

export type PlanetKey = (typeof PLANETS)[number]["key"];

export interface PlanetPosition {
  key: PlanetKey;
  name: string;
  glyph: string;
  longitude: number;
  sign: ZodiacSign;
  degreeInSign: number;
  retrograde: boolean;
}

export function longitudeToSign(longitude: number): { sign: ZodiacSign; degreeInSign: number } {
  const norm = ((longitude % 360) + 360) % 360;
  const idx = Math.floor(norm / 30);
  return { sign: ZODIAC_SIGNS[idx], degreeInSign: norm - idx * 30 };
}

export function getPlanetLongitude(body: Astronomy.Body, date: Date): number {
  // The Sun's heliocentric vector is undefined (it's relative to itself), so
  // astronomy-engine's generic EclipticLongitude() throws for Body.Sun.
  // Astronomy.SunPosition() gives the correct geocentric apparent ecliptic
  // longitude of the Sun directly.
  if (body === Astronomy.Body.Sun) {
    return Astronomy.SunPosition(date).elon;
  }
  return Astronomy.EclipticLongitude(body, date);
}

export function getPlanetPositions(date: Date): PlanetPosition[] {
  const before = new Date(date.getTime() - 6 * 60 * 60 * 1000);
  return PLANETS.map((p) => {
    const lon = getPlanetLongitude(p.body, date);
    const lonBefore = getPlanetLongitude(p.body, before);
    let delta = lon - lonBefore;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    const { sign, degreeInSign } = longitudeToSign(lon);
    return {
      key: p.key,
      name: p.name,
      glyph: p.glyph,
      longitude: lon,
      sign,
      degreeInSign,
      retrograde: delta < 0,
    };
  });
}

export const ASPECT_DEFS = [
  { type: "conjunction", angle: 0, orb: 6, nature: "neutral" as const },
  { type: "sextile", angle: 60, orb: 4, nature: "benefic" as const },
  { type: "square", angle: 90, orb: 5, nature: "malefic" as const },
  { type: "trine", angle: 120, orb: 5, nature: "benefic" as const },
  { type: "opposition", angle: 180, orb: 6, nature: "malefic" as const },
];

export interface AspectHit {
  a: PlanetKey;
  b: PlanetKey;
  type: string;
  nature: "benefic" | "malefic" | "neutral";
  angle: number;
  orb: number;
}

function angularDiff(a: number, b: number): number {
  let diff = Math.abs(a - b) % 360;
  if (diff > 180) diff = 360 - diff;
  return diff;
}

export function computeAspects(positions: PlanetPosition[]): AspectHit[] {
  const hits: AspectHit[] = [];
  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      const diff = angularDiff(positions[i].longitude, positions[j].longitude);
      for (const def of ASPECT_DEFS) {
        const orb = Math.abs(diff - def.angle);
        if (orb <= def.orb) {
          hits.push({
            a: positions[i].key,
            b: positions[j].key,
            type: def.type,
            nature: def.nature,
            angle: def.angle,
            orb,
          });
          break;
        }
      }
    }
  }
  return hits.sort((x, y) => x.orb - y.orb);
}

export interface ExactAspectEvent {
  a: PlanetKey;
  b: PlanetKey;
  type: string;
  nature: "benefic" | "malefic" | "neutral";
  exactUtc: Date;
}

/**
 * Numerically scans a UTC day for planetary aspects reaching exactness
 * (angle separation crossing the target angle). Uses 5-minute sampling with
 * linear interpolation refinement — accurate enough for +/-15/20 minute
 * trading time-window generation.
 */
export function findExactAspectsForDay(dayStartUtc: Date): ExactAspectEvent[] {
  const stepMinutes = 5;
  const totalSteps = Math.floor((24 * 60) / stepMinutes);
  const events: ExactAspectEvent[] = [];

  const pairs: Array<[PlanetKey, PlanetKey]> = [];
  for (let i = 0; i < PLANETS.length; i++) {
    for (let j = i + 1; j < PLANETS.length; j++) {
      // Limit to fast/medium bodies for meaningful intraday timing windows.
      const fastKeys: PlanetKey[] = ["moon", "sun", "mercury", "venus", "mars"];
      if (!fastKeys.includes(PLANETS[i].key) && !fastKeys.includes(PLANETS[j].key)) continue;
      pairs.push([PLANETS[i].key, PLANETS[j].key]);
    }
  }

  const bodyByKey = new Map(PLANETS.map((p) => [p.key, p.body]));

  for (const [a, b] of pairs) {
    const bodyA = bodyByKey.get(a)!;
    const bodyB = bodyByKey.get(b)!;

    let prevSignedDiffs: number[] = ASPECT_DEFS.map(() => NaN);

    for (let step = 0; step <= totalSteps; step++) {
      const t = new Date(dayStartUtc.getTime() + step * stepMinutes * 60 * 1000);
      const lonA = getPlanetLongitude(bodyA, t);
      const lonB = getPlanetLongitude(bodyB, t);
      let raw = lonA - lonB;
      raw = ((raw % 360) + 360) % 360;
      const diff = raw > 180 ? 360 - raw : raw;

      ASPECT_DEFS.forEach((def, idx) => {
        const signed = diff - def.angle;
        const prev = prevSignedDiffs[idx];
        if (!Number.isNaN(prev) && Math.sign(prev) !== Math.sign(signed) && Math.abs(prev) < 8 && Math.abs(signed) < 8) {
          const prevTime = dayStartUtc.getTime() + (step - 1) * stepMinutes * 60 * 1000;
          const frac = Math.abs(prev) / (Math.abs(prev) + Math.abs(signed) || 1);
          const exactMs = prevTime + frac * stepMinutes * 60 * 1000;
          events.push({
            a,
            b,
            type: def.type,
            nature: def.nature,
            exactUtc: new Date(exactMs),
          });
        }
        prevSignedDiffs[idx] = signed;
      });
    }
  }

  return events.sort((x, y) => x.exactUtc.getTime() - y.exactUtc.getTime());
}

const CHALDEAN_ORDER: PlanetKey[] = ["saturn", "jupiter", "mars", "sun", "venus", "mercury", "moon"];
const DAY_RULERS: PlanetKey[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"]; // Sun..Sat, index = getUTCDay of local day

/**
 * Simplified equal-length planetary hour ruler for a given WIB moment.
 * Assumes local sunrise 06:00 WIB / sunset 18:00 WIB (valid approximation
 * near the equator for Indonesia year-round).
 */
export function getPlanetaryHourRuler(wibDate: Date): PlanetKey {
  const hour = wibDate.getHours() + wibDate.getMinutes() / 60;
  const weekday = wibDate.getDay(); // 0 = Sunday
  const dayRuler = DAY_RULERS[weekday];
  const startIdx = CHALDEAN_ORDER.indexOf(dayRuler);

  // Hour index 0-23 starting from sunrise (06:00 WIB) for 24 equal hours.
  let hourIndex = Math.floor(hour - 6);
  if (hourIndex < 0) hourIndex += 24;

  const rulerIdx = (startIdx + hourIndex) % CHALDEAN_ORDER.length;
  return CHALDEAN_ORDER[rulerIdx];
}

export function toWibString(date: Date): string {
  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
    hour12: false,
  });
}

export function wibDateString(date: Date): string {
  return date.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }); // YYYY-MM-DD
}
