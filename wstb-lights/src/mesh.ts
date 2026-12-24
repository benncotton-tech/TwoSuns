import { aesEncryptBlock, bytesToHex, concat, equalBytes, hexToBytes } from "./aes";
import { aesCcmDecrypt, aesCcmEncrypt } from "./ccm";
import { aesCmac } from "./cmac";

export const PROXY_NETWORK_PDU = 0x00;
export const PROXY_MESH_BEACON = 0x01;
export const PROXY_CONFIGURATION = 0x02;
export const PROXY_PROVISIONING = 0x03;

export const NANLINK_APP_KEY = hexToBytes("63964771734fbd76e3b40519d1d94a48");

function s1(m: Uint8Array): Uint8Array {
  return aesCmac(new Uint8Array(16), m);
}

function k1(n: Uint8Array, salt: Uint8Array, p: Uint8Array): Uint8Array {
  return aesCmac(aesCmac(salt, n), p);
}

export function k2(n: Uint8Array, p: Uint8Array = new Uint8Array([0])): {
  nid: number;
  encryptionKey: Uint8Array;
  privacyKey: Uint8Array;
} {
  const t = aesCmac(s1(new TextEncoder().encode("smk2")), n);
  const t1 = aesCmac(t, concat(p, new Uint8Array([1])));
  const t2 = aesCmac(t, concat(t1, p, new Uint8Array([2])));
  const t3 = aesCmac(t, concat(t2, p, new Uint8Array([3])));
  return { nid: t1[15] & 0x7f, encryptionKey: t2, privacyKey: t3 };
}

export function k3(n: Uint8Array): Uint8Array {
  const t = aesCmac(s1(new TextEncoder().encode("smk3")), n);
  return aesCmac(t, concat(new TextEncoder().encode("id64"), new Uint8Array([1]))).slice(8);
}

export function k4(n: Uint8Array): number {
  const t = aesCmac(s1(new TextEncoder().encode("smk4")), n);
  return aesCmac(t, concat(new TextEncoder().encode("id6"), new Uint8Array([1])))[15] & 0x3f;
}

export type MeshKeys = {
  netKey: Uint8Array;
  appKey: Uint8Array;
  nid: number;
  encryptionKey: Uint8Array;
  privacyKey: Uint8Array;
  networkId: Uint8Array;
  aid: number;
};

export function deriveKeys(netKey: Uint8Array, appKey: Uint8Array): MeshKeys {
  const derived = k2(netKey);
  return {
    netKey,
    appKey,
    nid: derived.nid,
    encryptionKey: derived.encryptionKey,
    privacyKey: derived.privacyKey,
    networkId: k3(netKey),
    aid: k4(appKey),
  };
}

function u16(n: number): Uint8Array {
  return new Uint8Array([(n >> 8) & 0xff, n & 0xff]);
}

function u24(n: number): Uint8Array {
  return new Uint8Array([(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff]);
}

function u32(n: number): Uint8Array {
  return new Uint8Array([(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
}

function networkNonce(ctlTtl: number, seq: number, src: number, ivIndex: number): Uint8Array {
  return concat(new Uint8Array([0x00, ctlTtl]), u24(seq), u16(src), u16(0), u32(ivIndex));
}

function applicationNonce(seq: number, src: number, dst: number, ivIndex: number, szmic = 0): Uint8Array {
  return concat(new Uint8Array([0x01, (szmic & 1) << 7]), u24(seq), u16(src), u16(dst), u32(ivIndex));
}

function deviceNonce(seq: number, src: number, dst: number, ivIndex: number, szmic = 0): Uint8Array {
  return concat(new Uint8Array([0x02, (szmic & 1) << 7]), u24(seq), u16(src), u16(dst), u32(ivIndex));
}

function proxyNonce(seq: number, src: number, ivIndex: number): Uint8Array {
  return concat(new Uint8Array([0x03, 0x00]), u24(seq), u16(src), u16(0), u32(ivIndex));
}

function pecb(keys: MeshKeys, ivIndex: number, privacyRandom: Uint8Array): Uint8Array {
  const block = concat(new Uint8Array(5), u32(ivIndex), privacyRandom.slice(0, 7));
  return aesEncryptBlock(keys.privacyKey, block).slice(0, 6);
}

export function encryptNetworkPdu(
  keys: MeshKeys,
  ivIndex: number,
  ctl: number,
  ttl: number,
  seq: number,
  src: number,
  dst: number,
  transportPdu: Uint8Array,
  proxy = false,
): Uint8Array {
  const ctlTtl = ((ctl & 1) << 7) | (ttl & 0x7f);
  const micLen = ctl ? 8 : 4;
  const nonce = proxy ? proxyNonce(seq, src, ivIndex) : networkNonce(ctlTtl, seq, src, ivIndex);
  const enc = aesCcmEncrypt(keys.encryptionKey, nonce, concat(u16(dst), transportPdu), micLen);
  const mask = pecb(keys, ivIndex, enc);
  const header = concat(new Uint8Array([ctlTtl]), u24(seq), u16(src));
  const obfuscated = new Uint8Array(6);
  for (let i = 0; i < 6; i++) obfuscated[i] = header[i] ^ mask[i];
  return concat(new Uint8Array([((ivIndex & 1) << 7) | keys.nid]), obfuscated, enc);
}

export type NetworkPdu = {
  ctl: number;
  ttl: number;
  seq: number;
  src: number;
  dst: number;
  transportPdu: Uint8Array;
};

export function decryptNetworkPdu(
  keys: MeshKeys,
  ivIndex: number,
  pdu: Uint8Array,
  proxy = false,
): NetworkPdu | null {
  if (pdu.length < 14 || (pdu[0] & 0x7f) !== keys.nid) return null;
  let iv = ivIndex;
  if ((pdu[0] >> 7) !== (ivIndex & 1)) iv -= 1;
  const enc = pdu.slice(7);
  const mask = pecb(keys, iv, enc);
  const header = new Uint8Array(6);
  for (let i = 0; i < 6; i++) header[i] = pdu[1 + i] ^ mask[i];
  const ctlTtl = header[0];
  const ctl = ctlTtl >> 7;
  const seq = (header[1] << 16) | (header[2] << 8) | header[3];
  const src = (header[4] << 8) | header[5];
  const nonce = proxy ? proxyNonce(seq, src, iv) : networkNonce(ctlTtl, seq, src, iv);
  const plain = aesCcmDecrypt(keys.encryptionKey, nonce, enc, ctl ? 8 : 4);
  if (!plain) return null;
  return {
    ctl,
    ttl: ctlTtl & 0x7f,
    seq,
    src,
    dst: (plain[0] << 8) | plain[1],
    transportPdu: plain.slice(2),
  };
}

export function encryptAccess(
  keys: MeshKeys,
  key: Uint8Array,
  nonce: Uint8Array,
  access: Uint8Array,
): Uint8Array {
  return aesCcmEncrypt(key, nonce, access, 4);
}

export function buildAccessSegments(
  keys: MeshKeys,
  ivIndex: number,
  nextSeq: () => number,
  src: number,
  dst: number,
  accessPdu: Uint8Array,
  deviceKey: Uint8Array | null = null,
  ttl = 5,
): Uint8Array[] {
  const seq = nextSeq();
  const upper = deviceKey
    ? aesCcmEncrypt(deviceKey, deviceNonce(seq, src, dst, ivIndex), accessPdu, 4)
    : aesCcmEncrypt(keys.appKey, applicationNonce(seq, src, dst, ivIndex), accessPdu, 4);
  const akfAid = deviceKey ? 0x00 : 0x40 | keys.aid;
  if (upper.length <= 15) {
    return [encryptNetworkPdu(keys, ivIndex, 0, ttl, seq, src, dst, concat(new Uint8Array([akfAid]), upper))];
  }
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < upper.length; i += 12) chunks.push(upper.slice(i, i + 12));
  const segN = chunks.length - 1;
  const seqZero = seq & 0x1fff;
  return chunks.map((chunk, segO) => {
    const s = segO === 0 ? seq : nextSeq();
    const hdrNum = (seqZero << 10) | (segO << 5) | segN;
    const hdr = u24(hdrNum);
    return encryptNetworkPdu(
      keys,
      ivIndex,
      0,
      ttl,
      s,
      src,
      dst,
      concat(new Uint8Array([0x80 | akfAid]), hdr, chunk),
    );
  });
}

export function buildProxyConfig(
  keys: MeshKeys,
  ivIndex: number,
  seq: number,
  src: number,
  payload: Uint8Array,
): Uint8Array {
  return encryptNetworkPdu(keys, ivIndex, 1, 0, seq, src, 0x0000, payload, true);
}

export function proxySegments(msgType: number, payload: Uint8Array, mtuPayload: number): Uint8Array[] {
  const room = Math.max(1, mtuPayload - 1);
  if (payload.length <= room) return [concat(new Uint8Array([msgType]), payload)];
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < payload.length; i += room) chunks.push(payload.slice(i, i + room));
  return chunks.map((chunk, i) => {
    const sar = i === 0 ? 0b01 : i === chunks.length - 1 ? 0b11 : 0b10;
    return concat(new Uint8Array([(sar << 6) | msgType]), chunk);
  });
}

export class ProxyReassembler {
  private buf = new Uint8Array();
  private type: number | null = null;

  push(pdu: Uint8Array): { type: number; payload: Uint8Array } | null {
    if (!pdu.length) return null;
    const sar = pdu[0] >> 6;
    const msgType = pdu[0] & 0x3f;
    const data = pdu.slice(1);
    if (sar === 0) {
      this.type = null;
      return { type: msgType, payload: data };
    }
    if (sar === 1) {
      this.type = msgType;
      this.buf = data;
      return null;
    }
    if (this.type !== msgType) {
      this.type = null;
      return null;
    }
    this.buf = new Uint8Array(concat(this.buf, data));
    if (sar === 3) {
      this.type = null;
      return { type: msgType, payload: this.buf };
    }
    return null;
  }
}

export function provisioningSalt(confInputs: Uint8Array): Uint8Array {
  return s1(confInputs);
}

export function provisioningKeys(secret: Uint8Array, confSalt: Uint8Array, provRandom: Uint8Array, devRandom: Uint8Array) {
  const confKey = k1(secret, confSalt, new TextEncoder().encode("prck"));
  const provSalt = s1(concat(confSalt, provRandom, devRandom));
  return {
    confKey,
    sessionKey: k1(secret, provSalt, new TextEncoder().encode("prsk")),
    sessionNonce: k1(secret, provSalt, new TextEncoder().encode("prsn")).slice(3),
    deviceKey: k1(secret, provSalt, new TextEncoder().encode("prdk")),
  };
}

export function confirmation(confKey: Uint8Array, random: Uint8Array): Uint8Array {
  return aesCmac(confKey, concat(random, new Uint8Array(16)));
}

export function encryptProvisioningData(
  sessionKey: Uint8Array,
  sessionNonce: Uint8Array,
  netKey: Uint8Array,
  ivIndex: number,
  unicast: number,
): Uint8Array {
  const data = concat(netKey, u16(0), new Uint8Array([0]), u32(ivIndex), u16(unicast));
  return aesCcmEncrypt(sessionKey, sessionNonce, data, 8);
}

export function parseKey(text: string): Uint8Array {
  const key = hexToBytes(text);
  if (key.length !== 16) throw new Error("Key must be 16 bytes");
  return key;
}

export function keyHex(key: Uint8Array): string {
  return bytesToHex(key);
}

export function sameKey(a: Uint8Array, b: Uint8Array): boolean {
  return equalBytes(a, b);
}
