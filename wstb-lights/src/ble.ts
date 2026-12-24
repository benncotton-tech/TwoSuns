import { bytesToHex, concat, hexToBytes } from "./aes";
import {
  NANLINK_APP_KEY,
  PROXY_CONFIGURATION,
  PROXY_NETWORK_PDU,
  PROXY_PROVISIONING,
  ProxyReassembler,
  buildAccessSegments,
  buildProxyConfig,
  confirmation,
  decryptNetworkPdu,
  deriveKeys,
  encryptProvisioningData,
  keyHex,
  provisioningKeys,
  provisioningSalt,
  proxySegments,
  type MeshKeys,
} from "./mesh";
import { aesCcmDecrypt } from "./ccm";

const PROV_SERVICE = "00001827-0000-1000-8000-00805f9b34fb";
const PROV_IN = "00002adb-0000-1000-8000-00805f9b34fb";
const PROV_OUT = "00002adc-0000-1000-8000-00805f9b34fb";
const PROXY_SERVICE = "00001828-0000-1000-8000-00805f9b34fb";
const PROXY_IN = "00002add-0000-1000-8000-00805f9b34fb";
const PROXY_OUT = "00002ade-0000-1000-8000-00805f9b34fb";
const AUTH_SERVICE = "0000fff0-0000-1000-8000-00805f9b34fb";
const AUTH_WRITE = "0000fff2-0000-1000-8000-00805f9b34fb";
const AUTH_NOTIFY = "0000fff1-0000-1000-8000-00805f9b34fb";

export type SavedLink = {
  deviceId: string;
  deviceName: string;
  netKey: string;
  appKey: string;
  deviceKey: string;
  boxAddress: number;
  sourceAddress: number;
  ivIndex: number;
  seq: number;
};

type BluetoothLike = {
  requestDevice(options: unknown): Promise<BluetoothDeviceLike>;
};

type BluetoothDeviceLike = {
  id: string;
  name?: string;
  gatt?: {
    connected: boolean;
    connect(): Promise<GattServer>;
    disconnect(): void;
  };
  addEventListener(type: string, listener: () => void): void;
};

type GattServer = {
  getPrimaryService(uuid: string): Promise<GattService>;
};

type GattService = {
  getCharacteristic(uuid: string): Promise<GattCharacteristic>;
};

type GattCharacteristic = {
  writeValueWithoutResponse?(data: BufferSource): Promise<void>;
  writeValue(data: BufferSource): Promise<void>;
  startNotifications(): Promise<GattCharacteristic>;
  addEventListener(type: string, listener: (event: Event) => void): void;
};

function bluetooth(): BluetoothLike | null {
  const nav = navigator as Navigator & { bluetooth?: BluetoothLike };
  return nav.bluetooth ?? null;
}

export function bluetoothAvailable(): boolean {
  return bluetooth() !== null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function writeChar(char: GattCharacteristic, data: Uint8Array): Promise<void> {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const payload = copy.buffer as ArrayBuffer;
  if (char.writeValueWithoutResponse) await char.writeValueWithoutResponse(payload);
  else await char.writeValue(payload);
}

async function feasyAuth(server: GattServer): Promise<void> {
  try {
    const service = await server.getPrimaryService(AUTH_SERVICE);
    const notify = await service.getCharacteristic(AUTH_NOTIFY);
    const write = await service.getCharacteristic(AUTH_WRITE);
    await notify.startNotifications();
    await writeChar(write, new TextEncoder().encode("$FSCCMD001$\r\n"));
    await sleep(400);
  } catch {
    // Older firmware has no auth service. Continue.
  }
}

class GattChannel {
  private queue: Uint8Array[] = [];
  private waiters: Array<(value: Uint8Array) => void> = [];
  private reasm = new ProxyReassembler();

  constructor(
    private writeTo: GattCharacteristic,
    private expectType: number,
  ) {}

  onNotify = (event: Event) => {
    const value = (event.target as unknown as { value: DataView }).value;
    const pdu = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    const msg = this.reasm.push(pdu);
    if (!msg || msg.type !== this.expectType) return;
    const waiter = this.waiters.shift();
    if (waiter) waiter(msg.payload);
    else this.queue.push(msg.payload);
  };

  async send(type: number, payload: Uint8Array, mtu: number): Promise<void> {
    for (const part of proxySegments(type, payload, mtu)) {
      await writeChar(this.writeTo, part);
    }
  }

  expect(timeoutMs: number): Promise<Uint8Array> {
    const queued = this.queue.shift();
    if (queued) return Promise.resolve(queued);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("The box did not answer.")), timeoutMs);
      this.waiters.push((value) => {
        clearTimeout(timer);
        resolve(value);
      });
    });
  }
}

async function exportPublic(key: CryptoKey): Promise<Uint8Array> {
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", key));
  return raw.slice(1);
}

async function importPeer(xy: Uint8Array): Promise<CryptoKey> {
  const raw = concat(new Uint8Array([0x04]), xy);
  return crypto.subtle.importKey("raw", raw.buffer as ArrayBuffer, { name: "ECDH", namedCurve: "P-256" }, false, []);
}

export async function pairBox(onProgress: (text: string) => void): Promise<SavedLink> {
  const api = bluetooth();
  if (!api) throw new Error("This browser cannot talk to Bluetooth. Use Chrome on Android or a computer.");
  onProgress("Choose the reset WS-TB-1.");
  const device = await api.requestDevice({
    filters: [{ services: [PROV_SERVICE] }, { namePrefix: "WS_TB" }],
    optionalServices: [PROV_SERVICE, PROXY_SERVICE, AUTH_SERVICE],
  });
  if (!device.gatt) throw new Error("No GATT connection.");
  onProgress("Pairing the box.");
  const server = await device.gatt.connect();
  await feasyAuth(server);
  const service = await server.getPrimaryService(PROV_SERVICE);
  const provIn = await service.getCharacteristic(PROV_IN);
  const provOut = await service.getCharacteristic(PROV_OUT);
  const channel = new GattChannel(provIn, PROXY_PROVISIONING);
  await provOut.startNotifications();
  provOut.addEventListener("characteristicvaluechanged", channel.onNotify);
  const mtu = 20;

  const invite = new Uint8Array([5]);
  await channel.send(PROXY_PROVISIONING, concat(new Uint8Array([0]), invite), mtu);
  const caps = await channel.expect(15000);
  if (caps[0] !== 1 || caps.length < 12) throw new Error("Unexpected pairing reply.");
  const start = new Uint8Array([2, 0, 0, 0, 0, 0]);
  await channel.send(PROXY_PROVISIONING, start, mtu);

  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const ourPub = await exportPublic(pair.publicKey);
  await channel.send(PROXY_PROVISIONING, concat(new Uint8Array([3]), ourPub), mtu);
  const peerPdu = await channel.expect(15000);
  if (peerPdu[0] !== 3) throw new Error("The box did not send its public key.");
  const peerPub = peerPdu.slice(1, 65);
  const peerKey = await importPeer(peerPub);
  const secret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: peerKey }, pair.privateKey, 256),
  );

  const confInputs = concat(invite, caps.slice(1, 12), start.slice(1), ourPub, peerPub);
  const confSalt = provisioningSalt(confInputs);
  const ourRandom = crypto.getRandomValues(new Uint8Array(16));
  const draft = provisioningKeys(secret, confSalt, ourRandom, ourRandom);
  await channel.send(PROXY_PROVISIONING, concat(new Uint8Array([5]), confirmation(draft.confKey, ourRandom)), mtu);
  const devConfPdu = await channel.expect(15000);
  await channel.send(PROXY_PROVISIONING, concat(new Uint8Array([6]), ourRandom), mtu);
  const devRandPdu = await channel.expect(15000);
  const devRandom = devRandPdu.slice(1, 17);
  const keys = provisioningKeys(secret, confSalt, ourRandom, devRandom);
  const expectConf = confirmation(keys.confKey, devRandom);
  if (bytesToHex(expectConf) !== bytesToHex(devConfPdu.slice(1, 17))) {
    throw new Error("Pairing confirmation failed. Reset the box and try again.");
  }

  const netKey = crypto.getRandomValues(new Uint8Array(16));
  const boxAddress = 0x0002;
  const sourceAddress = 0x0001;
  const data = encryptProvisioningData(keys.sessionKey, keys.sessionNonce, netKey, 0, boxAddress);
  await channel.send(PROXY_PROVISIONING, concat(new Uint8Array([7]), data), mtu);
  const complete = await channel.expect(20000);
  if (complete[0] !== 8) throw new Error("The box rejected pairing.");
  device.gatt.disconnect();
  onProgress("Box paired. Connecting.");
  await sleep(2500);

  const link: SavedLink = {
    deviceId: device.id,
    deviceName: device.name || "WS_TB_1",
    netKey: keyHex(netKey),
    appKey: keyHex(NANLINK_APP_KEY),
    deviceKey: keyHex(keys.deviceKey),
    boxAddress,
    sourceAddress,
    ivIndex: 0,
    seq: 1,
  };
  await configureBox(device, link, onProgress);
  return link;
}

async function configureBox(device: BluetoothDeviceLike, link: SavedLink, onProgress: (text: string) => void) {
  if (!device.gatt) throw new Error("No GATT connection.");
  const server = await device.gatt.connect();
  await feasyAuth(server);
  const service = await server.getPrimaryService(PROXY_SERVICE);
  const proxyIn = await service.getCharacteristic(PROXY_IN);
  const proxyOut = await service.getCharacteristic(PROXY_OUT);
  const meshKeys = deriveKeys(hexToBytes(link.netKey), hexToBytes(link.appKey));
  const deviceKey = hexToBytes(link.deviceKey);
  const replies: Uint8Array[] = [];
  const reasm = new ProxyReassembler();
  await proxyOut.startNotifications();
  proxyOut.addEventListener("characteristicvaluechanged", (event) => {
    const value = (event.target as unknown as { value: DataView }).value;
    const msg = reasm.push(new Uint8Array(value.buffer, value.byteOffset, value.byteLength));
    if (!msg || msg.type !== PROXY_NETWORK_PDU) return;
    const net = decryptNetworkPdu(meshKeys, link.ivIndex, msg.payload);
    if (!net || net.ctl) return;
    if (net.transportPdu[0] & 0x80) return;
    if (net.transportPdu[0] & 0x40) return;
    const plain = aesCcmDecrypt(
      deviceKey,
      concat(
        new Uint8Array([0x02, 0]),
        new Uint8Array([(net.seq >> 16) & 0xff, (net.seq >> 8) & 0xff, net.seq & 0xff]),
        new Uint8Array([(net.src >> 8) & 0xff, net.src & 0xff, (net.dst >> 8) & 0xff, net.dst & 0xff]),
        new Uint8Array([
          (link.ivIndex >>> 24) & 0xff,
          (link.ivIndex >>> 16) & 0xff,
          (link.ivIndex >>> 8) & 0xff,
          link.ivIndex & 0xff,
        ]),
      ),
      net.transportPdu.slice(1),
      4,
    );
    if (plain) replies.push(plain);
  });

  const sendNet = async (pdus: Uint8Array[]) => {
    for (const pdu of pdus) {
      for (const part of proxySegments(PROXY_NETWORK_PDU, pdu, 20)) await writeChar(proxyIn, part);
      await sleep(40);
    }
  };

  const nextSeq = () => {
    const seq = link.seq;
    link.seq += 1;
    return seq;
  };

  await sendNet([
    buildProxyConfig(meshKeys, link.ivIndex, nextSeq(), link.sourceAddress, new Uint8Array([0x00, 0x01])),
  ]);

  const call = async (access: Uint8Array, status: Uint8Array, label: string) => {
    for (let attempt = 0; attempt < 4; attempt++) {
      replies.length = 0;
      await sendNet(
        buildAccessSegments(meshKeys, link.ivIndex, nextSeq, link.sourceAddress, link.boxAddress, access, deviceKey),
      );
      const start = Date.now();
      while (Date.now() - start < 4000) {
        const hit = replies.find((r) => status.every((b, i) => r[i] === b));
        if (hit) return hit.slice(status.length);
        await sleep(50);
      }
    }
    throw new Error(`The box did not confirm ${label}.`);
  };

  onProgress("Installing the light key.");
  const appKeyAdd = concat(new Uint8Array([0x00, 0x00, 0x00, 0x00]), hexToBytes(link.appKey));
  const addStatus = await call(appKeyAdd, new Uint8Array([0x80, 0x03]), "the app key");
  if (addStatus[0] !== 0x00 && addStatus[0] !== 0x06) throw new Error("App key install failed.");

  onProgress("Enabling 2.4 GHz commands.");
  const bind = new Uint8Array([
    0x80, 0x3d,
    link.boxAddress & 0xff, (link.boxAddress >> 8) & 0xff,
    0x00, 0x00,
    0x11, 0x11,
    0x11, 0x11,
  ]);
  const bindStatus = await call(bind, new Uint8Array([0x80, 0x3e]), "the Nanlite model");
  if (bindStatus[0] !== 0x00) throw new Error("Could not enable light commands.");
  device.gatt.disconnect();
}

export class BoxLink {
  private device: BluetoothDeviceLike | null = null;
  private proxyIn: GattCharacteristic | null = null;
  private keys: MeshKeys | null = null;
  connected = false;

  constructor(
    public saved: SavedLink,
    private onState: (connected: boolean, detail: string) => void,
  ) {}

  async connect(): Promise<void> {
    const api = bluetooth();
    if (!api) throw new Error("This browser cannot talk to Bluetooth.");
    this.onState(false, "Choose the WS-TB-1.");
    const device = await api.requestDevice({
      filters: [{ services: [PROXY_SERVICE] }, { namePrefix: "WS_TB" }, { name: this.saved.deviceName }],
      optionalServices: [PROXY_SERVICE, AUTH_SERVICE, PROV_SERVICE],
    });
    if (!device.gatt) throw new Error("No GATT connection.");
    device.addEventListener("gattserverdisconnected", () => {
      this.connected = false;
      this.onState(false, "Box disconnected.");
    });
    const server = await device.gatt.connect();
    await feasyAuth(server);
    const service = await server.getPrimaryService(PROXY_SERVICE);
    this.proxyIn = await service.getCharacteristic(PROXY_IN);
    const proxyOut = await service.getCharacteristic(PROXY_OUT);
    await proxyOut.startNotifications();
    this.keys = deriveKeys(hexToBytes(this.saved.netKey), hexToBytes(this.saved.appKey));
    this.device = device;
    this.saved.deviceId = device.id;
    this.saved.deviceName = device.name || this.saved.deviceName;
    await this.sendNetwork([
      buildProxyConfig(this.keys, this.saved.ivIndex, this.takeSeq(), this.saved.sourceAddress, new Uint8Array([0x00, 0x01])),
    ]);
    this.connected = true;
    this.onState(true, device.name || "WS-TB-1");
  }

  disconnect(): void {
    this.device?.gatt?.disconnect();
    this.connected = false;
    this.onState(false, "Disconnected.");
  }

  async sendAccess(access: Uint8Array): Promise<void> {
    if (!this.connected || !this.keys) throw new Error("Connect the WS-TB-1 first.");
    const pdus = buildAccessSegments(
      this.keys,
      this.saved.ivIndex,
      () => this.takeSeq(),
      this.saved.sourceAddress,
      this.saved.boxAddress,
      access,
    );
    await this.sendNetwork(pdus);
  }

  private takeSeq(): number {
    const seq = this.saved.seq;
    this.saved.seq += 1;
    return seq;
  }

  private async sendNetwork(pdus: Uint8Array[]): Promise<void> {
    if (!this.proxyIn) throw new Error("Not connected.");
    for (const pdu of pdus) {
      for (const part of proxySegments(PROXY_NETWORK_PDU, pdu, 20)) {
        await writeChar(this.proxyIn, part);
      }
    }
  }
}
