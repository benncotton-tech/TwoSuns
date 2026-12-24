import { aesEncryptBlock, xorBytes } from "./aes";

function leftShift(block: Uint8Array): Uint8Array {
  const out = new Uint8Array(16);
  let carry = 0;
  for (let i = 15; i >= 0; i--) {
    const next = block[i] & 0x80 ? 1 : 0;
    out[i] = ((block[i] << 1) | carry) & 0xff;
    carry = next;
  }
  return out;
}

function subkeys(key: Uint8Array): { k1: Uint8Array; k2: Uint8Array } {
  const l = aesEncryptBlock(key, new Uint8Array(16));
  const k1 = leftShift(l);
  if (l[0] & 0x80) k1[15] ^= 0x87;
  const k2 = leftShift(k1);
  if (k1[0] & 0x80) k2[15] ^= 0x87;
  return { k1, k2 };
}

export function aesCmac(key: Uint8Array, message: Uint8Array): Uint8Array {
  const { k1, k2 } = subkeys(key);
  const n = Math.max(1, Math.ceil(message.length / 16));
  const complete = message.length > 0 && message.length % 16 === 0;
  let x = new Uint8Array(16);
  for (let i = 0; i < n - 1; i++) {
    const block = message.slice(i * 16, i * 16 + 16);
    x = new Uint8Array(aesEncryptBlock(key, xorBytes(x, block)));
  }
  const last = new Uint8Array(16);
  const rest = message.slice((n - 1) * 16);
  last.set(rest);
  if (complete) {
    for (let i = 0; i < 16; i++) last[i] ^= k1[i];
  } else {
    last[rest.length] = 0x80;
    for (let i = 0; i < 16; i++) last[i] ^= k2[i];
  }
  return aesEncryptBlock(key, xorBytes(x, last));
}
