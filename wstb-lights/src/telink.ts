/** Telink vendor opcode 0x26 packets used by Aputure / amaran Sidus Mesh lights. */

function checksum(packet: Uint8Array): number {
  let sum = 0;
  for (let i = 1; i < 10; i++) sum += packet[i];
  return sum & 0xff;
}

function finish(packet: Uint8Array): Uint8Array {
  packet[0] = checksum(packet);
  return packet;
}

export function telinkOnOff(on: boolean): Uint8Array {
  const packet = new Uint8Array(10);
  packet[8] = on ? 1 : 0;
  packet[9] = 0x8c;
  return finish(packet);
}

export function telinkBrightness(percent: number): Uint8Array {
  const value = Math.max(0, Math.min(1000, Math.round(percent * 10)));
  const packet = new Uint8Array(10);
  packet[7] = (value & 3) << 6;
  packet[8] = (value >> 2) & 0xff;
  packet[9] = 0x8f;
  return finish(packet);
}

/** kelvin, intensity percent, gm -10..+10 with 0 neutral. */
export function telinkCct(kelvin: number, percent: number, gmOffset = 0): Uint8Array {
  const intensity = Math.max(0, Math.min(1000, Math.round(percent * 10)));
  let telinkCctValue = Math.trunc((kelvin + 5) / 10);
  if (telinkCctValue < 80) telinkCctValue = 80;
  if (telinkCctValue > 2000) telinkCctValue = 2000;
  let gm = Math.round(gmOffset) + 10;
  if (gm < 0) gm = 0;
  if (gm > 20) gm = 20;

  let low = BigInt(intensity & 3) << 62n;
  let high = 0x8200 | ((intensity >> 2) & 0xff);
  if (telinkCctValue < 1001) {
    low |= BigInt(telinkCctValue) << 52n;
    high |= (telinkCctValue >> 12) & 0xff;
  } else {
    low |= BigInt((telinkCctValue + 0x18) & 0x3ff) << 52n;
    low |= 0x0000040000000000n;
  }
  low |= BigInt(gm & 0x7f) << 45n;

  const packet = new Uint8Array(10);
  for (let i = 0; i < 8; i++) packet[i] = Number((low >> BigInt(i * 8)) & 0xffn);
  packet[8] = high & 0xff;
  packet[9] = (high >> 8) & 0xff;
  return finish(packet);
}

export function telinkHsi(hue: number, saturation: number, percent: number): Uint8Array {
  const intensity = Math.max(0, Math.min(1000, Math.round(percent * 10)));
  const h = Math.max(0, Math.min(360, Math.round(hue))) & 0x1ff;
  const s = Math.max(0, Math.min(100, Math.round(saturation))) & 0x7f;
  const packet = new Uint8Array(10);
  packet[5] = (s & 3) << 6;
  packet[6] = ((h & 7) << 5) | ((s >> 2) & 0x1f);
  packet[7] = ((h >> 3) & 0x3f) | ((intensity & 3) << 6);
  packet[8] = (intensity >> 2) & 0xff;
  packet[9] = 0x81;
  return finish(packet);
}

export function telinkAccess(packet: Uint8Array): Uint8Array {
  const access = new Uint8Array(11);
  access[0] = 0x26;
  access.set(packet, 1);
  return access;
}

export function telinkChecksumOk(packet: Uint8Array): boolean {
  return packet.length === 10 && packet[0] === checksum(packet);
}
