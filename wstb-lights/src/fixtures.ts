export type FixtureModel =
  | "forza-500"
  | "evoke-150c"
  | "evoke-600c"
  | "lc-50-2"
  | "lc-100-2"
  | "lc-120-2"
  | "lc-160-2"
  | "lc-160rgbww-2"
  | "ls-600d-pro"
  | "ls-1200d-pro"
  | "ls-300x"
  | "ls-600x-pro"
  | "ls-600c-pro"
  | "amaran-300c"
  | "sidus-custom";
export type LightMode = "cct" | "hsi";
export type CctEncoding = "kelvin" | "percent-range" | "percent-legacy";
export type Radio = "nanlite-24" | "sidus" | "litecloth";

export type FixtureProfile = {
  model: FixtureModel;
  label: string;
  short: string;
  brand: "Nanlite" | "Intellytech" | "Aputure";
  radio: Radio;
  kind: "daylight" | "bi-color" | "full-color";
  cctMin: number;
  cctMax: number;
  gmMin: number;
  gmMax: number;
  hasCct: boolean;
  hasGm: boolean;
  hasHsi: boolean;
  live: boolean;
  note: string;
};

function profile(
  partial: Omit<FixtureProfile, "short"> & { short?: string },
): FixtureProfile {
  return { short: partial.label, ...partial };
}

export const PROFILES: Record<FixtureModel, FixtureProfile> = {
  "forza-500": profile({
    model: "forza-500",
    label: "Forza 500",
    brand: "Nanlite",
    radio: "nanlite-24",
    kind: "daylight",
    cctMin: 5600,
    cctMax: 5600,
    gmMin: 0,
    gmMax: 0,
    hasCct: false,
    hasGm: false,
    hasHsi: false,
    live: true,
    note: "Daylight 5600K. Intensity only, through the WS-TB-1.",
  }),
  "evoke-150c": profile({
    model: "evoke-150c",
    label: "Evoke 150C",
    short: "Evoke 150",
    brand: "Nanlite",
    radio: "nanlite-24",
    kind: "full-color",
    cctMin: 1000,
    cctMax: 20000,
    gmMin: -200,
    gmMax: 200,
    hasCct: true,
    hasGm: true,
    hasHsi: true,
    live: true,
    note: "1000–20000K, G/M ±200. Through the WS-TB-1.",
  }),
  "evoke-600c": profile({
    model: "evoke-600c",
    label: "Evoke 600C",
    short: "Evoke 600",
    brand: "Nanlite",
    radio: "nanlite-24",
    kind: "full-color",
    cctMin: 1000,
    cctMax: 20000,
    gmMin: -200,
    gmMax: 200,
    hasCct: true,
    hasGm: true,
    hasHsi: true,
    live: true,
    note: "1000–20000K, G/M ±200. Through the WS-TB-1.",
  }),
  "lc-50-2": cloth("lc-50-2", "LiteCloth LC-50 2.0", false),
  "lc-100-2": cloth("lc-100-2", "LiteCloth LC-100 2.0", false),
  "lc-120-2": cloth("lc-120-2", "LiteCloth LC-120 2.0", false),
  "lc-160-2": cloth("lc-160-2", "LiteCloth LC-160 2.0", false),
  "lc-160rgbww-2": cloth("lc-160rgbww-2", "LiteCloth LC-160RGBWW 2.0", true),
  "ls-600d-pro": sidus("ls-600d-pro", "LS 600d Pro", "daylight", 5600, 5600, false, false),
  "ls-1200d-pro": sidus("ls-1200d-pro", "LS 1200d Pro", "daylight", 5600, 5600, false, false),
  "ls-300x": sidus("ls-300x", "LS 300x", "bi-color", 2700, 6500, false, false),
  "ls-600x-pro": sidus("ls-600x-pro", "LS 600x Pro", "bi-color", 2700, 6500, false, false),
  "ls-600c-pro": sidus("ls-600c-pro", "LS 600c Pro", "full-color", 2300, 10000, true, true),
  "amaran-300c": sidus("amaran-300c", "amaran 300c", "full-color", 2500, 7500, true, true),
  "sidus-custom": sidus("sidus-custom", "Other Sidus fixture", "bi-color", 2700, 6500, true, true),
};

function cloth(model: FixtureModel, label: string, color: boolean): FixtureProfile {
  return profile({
    model,
    label,
    brand: "Intellytech",
    radio: "litecloth",
    kind: color ? "full-color" : "bi-color",
    cctMin: 3000,
    cctMax: 10000,
    gmMin: color ? -100 : 0,
    gmMax: color ? 100 : 0,
    hasCct: true,
    hasGm: color,
    hasHsi: color,
    live: false,
    note: color
      ? "3000–10000K, G/M, HSI. Bluetooth via LiteSync+. Live commands are not published."
      : "3000–10000K. Bluetooth via LiteSync+. Live commands are not published.",
  });
}

function sidus(
  model: FixtureModel,
  label: string,
  kind: FixtureProfile["kind"],
  cctMin: number,
  cctMax: number,
  gm: boolean,
  hsi: boolean,
): FixtureProfile {
  const range = cctMin === cctMax ? `${cctMin}K` : `${cctMin}–${cctMax}K`;
  return profile({
    model,
    label,
    brand: "Aputure",
    radio: "sidus",
    kind,
    cctMin,
    cctMax,
    gmMin: gm ? -10 : 0,
    gmMax: gm ? 10 : 0,
    hasCct: cctMin !== cctMax,
    hasGm: gm,
    hasHsi: hsi,
    live: true,
    note: `${range}. Sidus Mesh Bluetooth.`,
  });
}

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
