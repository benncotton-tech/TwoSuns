import type { CctEncoding, FixtureModel, LightMode } from "./fixtures";
import { PROFILES } from "./fixtures";
import type { SavedLink } from "./ble";

export type Fixture = {
  id: string;
  name: string;
  model: FixtureModel;
  channel: number;
  intensity: number;
  kelvin: number;
  gm: number;
  hue: number;
  sat: number;
  mode: LightMode;
  encoding: CctEncoding;
  on: boolean;
};

export type AppState = {
  fixtures: Fixture[];
  link: SavedLink | null;
  practice: boolean;
};

const KEY = "wstb-lights-v1";

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { fixtures: [], link: null, practice: true };
    const parsed = JSON.parse(raw) as AppState;
    return {
      fixtures: Array.isArray(parsed.fixtures) ? parsed.fixtures : [],
      link: parsed.link ?? null,
      practice: parsed.practice ?? !parsed.link,
    };
  } catch {
    return { fixtures: [], link: null, practice: true };
  }
}

export function saveState(state: AppState): void {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function newFixture(model: FixtureModel, channel: number, name: string): Fixture {
  const profile = PROFILES[model];
  return {
    id: crypto.randomUUID(),
    name: name || profile.label,
    model,
    channel,
    intensity: 50,
    kelvin: profile.hasCct ? 5600 : 5600,
    gm: 0,
    hue: 32,
    sat: 100,
    mode: "cct",
    encoding: "kelvin",
    on: true,
  };
}
