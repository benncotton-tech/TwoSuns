import assert from "node:assert/strict";
import { aesDecryptBlock, aesEncryptBlock, bytesToHex, hexToBytes } from "../src/aes.ts";
import { aesCcmDecrypt, aesCcmEncrypt } from "../src/ccm.ts";
import { aesCmac } from "../src/cmac.ts";
import { encodeCct, inferEncoding, PROFILES } from "../src/fixtures.ts";
import { deriveKeys, encryptNetworkPdu, k2, k4 } from "../src/mesh.ts";
import { commandsFor, registerChannel } from "../src/protocol.ts";
import { telinkCct, telinkChecksumOk, telinkOnOff } from "../src/telink.ts";

const key = hexToBytes("2b7e151628aed2a6abf7158809cf4f3c");
const plain = hexToBytes("6bc1bee22e409f96e93d7e117393172a");
assert.equal(bytesToHex(aesEncryptBlock(key, plain)), "3ad77bb40d7a3660a89ecaf32466ef97");
assert.equal(bytesToHex(aesDecryptBlock(key, aesEncryptBlock(key, plain))), bytesToHex(plain));

assert.equal(
  bytesToHex(aesCmac(hexToBytes("2b7e151628aed2a6abf7158809cf4f3c"), new Uint8Array())),
  "bb1d6929e95937287fa37d129b756746",
);

const netKey = hexToBytes("7dd7364cd842ad18c17c2b820c84c3d6");
const appKey = hexToBytes("63964771734fbd76e3b40519d1d94a48");
const derived = k2(netKey);
assert.equal(derived.nid, 0x68);
assert.equal(bytesToHex(derived.encryptionKey), "0953fa93e7caac9638f58820220a398e");
assert.equal(bytesToHex(derived.privacyKey), "8b84eedec100067d670971dd2aa700cf");
assert.equal(k4(appKey), 0x26);

const nonce = hexToBytes("01000000071201ffff12345678");
const access = hexToBytes("0400000000");
const sealed = aesCcmEncrypt(appKey, nonce, access, 4);
assert.equal(bytesToHex(sealed), "5a8bde6d9106ea078a");
assert.equal(bytesToHex(aesCcmDecrypt(appKey, nonce, sealed, 4)!), "0400000000");

const keys = deriveKeys(netKey, appKey);
const transport = hexToBytes("665a8bde6d9106ea078a");
const pdu = encryptNetworkPdu(keys, 0x12345678, 0, 3, 7, 0x1201, 0xffff, transport);
assert.equal(bytesToHex(pdu), "6848cba437860e5673728a627fb938535508e21a6baf57");

const evoke = PROFILES["evoke-150c"];
assert.equal(encodeCct(5600, evoke, "kelvin"), 5600);
assert.equal(encodeCct(1000, evoke, "percent-range"), 0);
assert.equal(encodeCct(20000, evoke, "percent-range"), 100);
assert.equal(encodeCct(5600, evoke, "percent-legacy"), 60);

const inferred = inferEncoding(
  [
    { sent: 3200, shown: 3200 },
    { sent: 5600, shown: 5600 },
  ],
  evoke,
);
assert.equal(inferred.encoding, "kelvin");

const reg = registerChannel(6);
assert.equal(reg[0].length, 11);
assert.equal(reg[1].length, 15);
assert.equal(bytesToHex(reg[1].slice(5, 7)), "0006");

const cmds = commandsFor({
  channel: 6,
  profile: evoke,
  encoding: "kelvin",
  intensity: 40,
  kelvin: 5600,
  gm: 0,
  hue: 0,
  sat: 0,
  mode: "cct",
});
assert.equal(cmds.length, 4);
assert.equal(cmds[2][7] * 256 + cmds[2][8], 5600);

const onPacket = telinkOnOff(true);
assert.equal(telinkChecksumOk(onPacket), true);
assert.equal(onPacket[9], 0x8c);
const cctPacket = telinkCct(5600, 50, 0);
assert.equal(telinkChecksumOk(cctPacket), true);
assert.equal(cctPacket[9], 0x82);
assert.equal(PROFILES["lc-160-2"].cctMin, 3000);
assert.equal(PROFILES["lc-160-2"].cctMax, 10000);
assert.equal(PROFILES["ls-600c-pro"].cctMin, 2300);
assert.equal(PROFILES["ls-600d-pro"].hasCct, false);

console.log("protocol tests passed");
