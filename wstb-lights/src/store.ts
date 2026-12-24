import type { CctEncoding, FixtureModel, LightMode } from "./fixtures";
import { PROFILES } from "./fixtures";
import type { SavedLink } from "./ble";
import type { SavedSidus } from "./sidus";

export type Fixture = {
  id: string;
  name: string;
  model: FixtureModel;
  channel: number;
  meshAddress: number;
  bluetoothId: string;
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
  sidus: SavedSidus | null;
  practice: boolean;
};

const KEY = "light-desk-v2";

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem("wstb-lights-v1");
    if (!raw) return { fixtures: [], link: null, sidus: null, practice: true };
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      fixtures: Array.isArray(parsed.fixtures)
        ? parsed.fixtures.map((fixture) => ({
            ...fixture,
            meshAddress: fixture.meshAddress || 2,
            bluetoothId: fixture.bluetoothId || "",
          }))
        : [],
      link: parsed.link ?? null,
      sidus: parsed.sidus ?? null,
      practice: parsed.practice ?? !(parsed.link || parsed.sidus),
    };
  } catch {
    return { fixtures: [], link: null, sidus: null, practice: true };
  }
}

export function saveState(state: AppState): void {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function newFixture(
  model: FixtureModel,
  ids: { channel: number; meshAddress: number; bluetoothId: string },
  name: string,
): Fixture {
  const profile = PROFILES[model];
  return {
    id: crypto.randomUUID(),
    name: name || profile.label,
    model,
    channel: ids.channel,
    meshAddress: ids.meshAddress,
    bluetoothId: ids.bluetoothId,
    intensity: 50,
    kelvin: profile.hasCct ? Math.min(5600, profile.cctMax) : profile.cctMin,
    gm: 0,
    hue: 32,
    sat: 100,
    mode: "cct",
    encoding: "kelvin",
    on: true,
  };
}
