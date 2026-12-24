import type { CctEncoding, FixtureProfile, LightMode } from "./fixtures";
import { encodeCct } from "./fixtures";

export const VENDOR_OPCODE = new Uint8Array([0xc1, 0x11, 0x11]);

const FUNC_SET = 0x20;
const FUNC_SET_24G = 0x28;
const TYPE_CONTROL = 0x01;
const TYPE_SET_MODE = 0x09;

export const OPT_DIM = 0x01;
export const OPT_CCT = 0x03;
export const OPT_GM = 0x04;
export const OPT_HUE = 0x05;
export const OPT_SAT = 0x0c;

export const MODE_CCT = 2;
export const MODE_HSI = 3;

let roll = 0;

export function nextRoll(): number {
  const value = roll & 0xff;
  roll = (roll + 1) & 0xff;
  return value;
}

function u16(n: number): Uint8Array {
  const v = n & 0xffff;
  return new Uint8Array([(v >> 8) & 0xff, v & 0xff]);
}

export function vendorCommand(
  func: number,
  typeCode: number,
  option: number,
  value: number,
  channel: number,
): Uint8Array {
  const out = new Uint8Array(11);
  out.set(VENDOR_OPCODE, 0);
  out[3] = nextRoll();
  out[4] = func;
  out[5] = typeCode;
  out[6] = option;
  out.set(u16(value), 7);
  out.set(u16(channel), 9);
  return out;
}

export function setParam(option: number, value: number, channel: number): Uint8Array {
  return vendorCommand(FUNC_SET_24G, TYPE_CONTROL, option, value, channel);
}

export function setMode(mode: LightMode, channel: number): Uint8Array {
  return vendorCommand(FUNC_SET_24G, TYPE_SET_MODE, mode === "hsi" ? MODE_HSI : MODE_CCT, 0, channel);
}

/** Channel registration captured from the NANLINK app. Intensity needs this after a reset. */
export function registerChannel(channel: number): Uint8Array[] {
  const ch = u16(channel);
  const first = new Uint8Array(11);
  first.set(VENDOR_OPCODE, 0);
  first[3] = nextRoll();
  first[4] = FUNC_SET;
  first[5] = TYPE_CONTROL;
  first[6] = 0x5e;
  first[7] = 0x01;
  first[8] = 0x01;
  first.set(ch, 9);

  const second = new Uint8Array(15);
  second.set(VENDOR_OPCODE, 0);
  second[3] = nextRoll();
  second[4] = 0x2c;
  second.set(ch, 5);
  second.set(Uint8Array.from([0x01, 0x01, 0x01, 0x05, 0x00, 0x00, 0x01, 0x01]), 7);
  return [first, second];
}

export function gmWire(gm: number): number {
  return gm & 0xffff;
}

export type FixtureCommand = {
  channel: number;
  profile: FixtureProfile;
  encoding: CctEncoding;
  intensity: number;
  kelvin: number;
  gm: number;
  hue: number;
  sat: number;
  mode: LightMode;
};

export function commandsFor(state: FixtureCommand): Uint8Array[] {
  const out: Uint8Array[] = [];
  const intensity = Math.round(Math.min(100, Math.max(0, state.intensity)));
  out.push(setParam(OPT_DIM, intensity, state.channel));
  if (!state.profile.hasCct) return out;
  out.push(setMode(state.mode, state.channel));
  if (state.mode === "hsi") {
    out.push(setParam(OPT_HUE, Math.round(state.hue) % 360, state.channel));
    out.push(setParam(OPT_SAT, Math.round(Math.min(100, Math.max(0, state.sat))), state.channel));
  } else {
    out.push(setParam(OPT_CCT, encodeCct(state.kelvin, state.profile, state.encoding), state.channel));
    if (state.profile.hasGm) out.push(setParam(OPT_GM, gmWire(Math.round(state.gm)), state.channel));
  }
  return out;
}
