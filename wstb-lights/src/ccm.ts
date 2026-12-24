import { aesEncryptBlock, concat, xorBytes } from "./aes";

function ccmBlock0(nonce: Uint8Array, micLen: number, plaintextLen: number): Uint8Array {
  const b = new Uint8Array(16);
  const l = 15 - nonce.length;
  b[0] = ((micLen - 2) / 2 << 3) | (l - 1);
  b.set(nonce, 1);
  let len = plaintextLen;
  for (let i = 0; i < l; i++) {
    b[15 - i] = len & 0xff;
    len >>= 8;
  }
  return b;
}

function ctrBlock(nonce: Uint8Array, counter: number): Uint8Array {
  const a = new Uint8Array(16);
  const l = 15 - nonce.length;
  a[0] = l - 1;
  a.set(nonce, 1);
  let c = counter;
  for (let i = 0; i < l; i++) {
    a[15 - i] = c & 0xff;
    c >>= 8;
  }
  return a;
}

function cbcMac(key: Uint8Array, nonce: Uint8Array, plaintext: Uint8Array, micLen: number): Uint8Array {
  let x = aesEncryptBlock(key, ccmBlock0(nonce, micLen, plaintext.length));
  for (let i = 0; i < plaintext.length; i += 16) {
    const block = new Uint8Array(16);
    block.set(plaintext.slice(i, i + 16));
    x = aesEncryptBlock(key, xorBytes(x, block));
  }
  return x.slice(0, micLen);
}

function ctrCrypt(key: Uint8Array, nonce: Uint8Array, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length);
  for (let i = 0, counter = 1; i < data.length; i += 16, counter++) {
    const stream = aesEncryptBlock(key, ctrBlock(nonce, counter));
    const n = Math.min(16, data.length - i);
    for (let j = 0; j < n; j++) out[i + j] = data[i + j] ^ stream[j];
  }
  return out;
}

export function aesCcmEncrypt(
  key: Uint8Array,
  nonce: Uint8Array,
  plaintext: Uint8Array,
  micLen: number,
): Uint8Array {
  const tag = cbcMac(key, nonce, plaintext, micLen);
  const encTag = xorBytes(tag, aesEncryptBlock(key, ctrBlock(nonce, 0)).slice(0, micLen));
  return concat(ctrCrypt(key, nonce, plaintext), encTag);
}

export function aesCcmDecrypt(
  key: Uint8Array,
  nonce: Uint8Array,
  ciphertext: Uint8Array,
  micLen: number,
): Uint8Array | null {
  if (ciphertext.length < micLen) return null;
  const body = ciphertext.slice(0, ciphertext.length - micLen);
  const tag = ciphertext.slice(ciphertext.length - micLen);
  const plain = ctrCrypt(key, nonce, body);
  const expect = xorBytes(cbcMac(key, nonce, plain, micLen), aesEncryptBlock(key, ctrBlock(nonce, 0)).slice(0, micLen));
  let diff = 0;
  for (let i = 0; i < micLen; i++) diff |= tag[i] ^ expect[i];
  return diff === 0 ? plain : null;
}
