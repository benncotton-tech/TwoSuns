export type FixtureModel = "forza-500" | "evoke-150c" | "evoke-600c";
export type LightMode = "cct" | "hsi";
export type CctEncoding = "kelvin" | "percent-range" | "percent-legacy";

export type FixtureProfile = {
  model: FixtureModel;
  label: string;
  short: string;
  kind: "daylight" | "full-color";
  cctMin: number;
  cctMax: number;
  gmMin: number;
  gmMax: number;
  hasCct: boolean;
  hasGm: boolean;
  hasHsi: boolean;
  note: string;
};

export const PROFILES: Record<FixtureModel, FixtureProfile> = {
  "forza-500": {
    model: "forza-500",
    label: "Forza 500",
    short: "Forza 500",
    kind: "daylight",
    cctMin: 5600,
    cctMax: 5600,
    gmMin: 0,
    gmMax: 0,
    hasCct: false,
    hasGm: false,
    hasHsi: false,
    note: "Daylight 5600K. Intensity only.",
  },
  "evoke-150c": {
    model: "evoke-150c",
    label: "Evoke 150C",
    short: "Evoke 150",
    kind: "full-color",
    cctMin: 1000,
    cctMax: 20000,
    gmMin: -200,
    gmMax: 200,
    hasCct: true,
    hasGm: true,
    hasHsi: true,
    note: "1000–20000K, G/M ±200.",
  },
  "evoke-600c": {
    model: "evoke-600c",
    label: "Evoke 600C",
    short: "Evoke 600",
    kind: "full-color",
    cctMin: 1000,
    cctMax: 20000,
    gmMin: -200,
    gmMax: 200,
    hasCct: true,
    hasGm: true,
    hasHsi: true,
    note: "1000–20000K, G/M ±200.",
  },
};

export const CCT_PRESETS = [1800, 2700, 3200, 4300, 5600, 6500, 8000, 10000];

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

export function roundKelvin(kelvin: number, profile: FixtureProfile): number {
  return clamp(Math.round(kelvin / 50) * 50, profile.cctMin, profile.cctMax);
}

/** Wire value for option 0x03. Kelvin is what Nanlite Bluetooth fixtures use. */
export function encodeCct(kelvin: number, profile: FixtureProfile, encoding: CctEncoding): number {
  const k = clamp(kelvin, profile.cctMin, profile.cctMax);
  if (encoding === "kelvin" || !profile.hasCct) return k;
  const lo = encoding === "percent-legacy" ? 2700 : profile.cctMin;
  const hi = encoding === "percent-legacy" ? 7500 : profile.cctMax;
  const clamped = clamp(k, lo, hi);
  if (hi === lo) return 0;
  return Math.round(((clamped - lo) / (hi - lo)) * 100);
}

export function inferEncoding(
  samples: { sent: number; shown: number }[],
  profile: FixtureProfile,
): { encoding: CctEncoding; error: number } {
  const encodings: CctEncoding[] = ["kelvin", "percent-range", "percent-legacy"];
  let best: { encoding: CctEncoding; error: number } = { encoding: "kelvin", error: Number.POSITIVE_INFINITY };
  for (const encoding of encodings) {
    let error = 0;
    for (const sample of samples) {
      const wire = encodeCct(sample.sent, profile, encoding);
      const predicted = predictShown(wire, profile, encoding);
      error += Math.abs(predicted - sample.shown);
    }
    error /= samples.length || 1;
    if (error < best.error) best = { encoding, error };
  }
  return best;
}

function predictShown(wire: number, profile: FixtureProfile, encoding: CctEncoding): number {
  if (encoding === "kelvin") return wire;
  const lo = encoding === "percent-legacy" ? 2700 : profile.cctMin;
  const hi = encoding === "percent-legacy" ? 7500 : profile.cctMax;
  return Math.round(lo + (wire / 100) * (hi - lo));
}

export function kelvinTint(kelvin: number): string {
  const t = clamp((kelvin - 1000) / 19000, 0, 1);
  const warm = [255, 147, 41];
  const day = [255, 244, 229];
  const cool = [166, 204, 255];
  const mix = (a: number[], b: number[], u: number) =>
    a.map((v, i) => Math.round(v + (b[i] - v) * u));
  const rgb = t < 0.35 ? mix(warm, day, t / 0.35) : mix(day, cool, (t - 0.35) / 0.65);
  return `rgb(${rgb[0]} ${rgb[1]} ${rgb[2]})`;
}
