import { hexToBytes } from "./aes";
import {
  PROXY_NETWORK_PDU,
  ProxyReassembler,
  buildAccessSegments,
  buildProxyConfig,
  deriveKeys,
  proxySegments,
  type MeshKeys,
} from "./mesh";
import { telinkAccess, telinkBrightness, telinkCct, telinkHsi, telinkOnOff } from "./telink";
import type { FixtureProfile, LightMode } from "./fixtures";

const PROXY_SERVICE = "00001828-0000-1000-8000-00805f9b34fb";
const PROXY_IN = "00002add-0000-1000-8000-00805f9b34fb";
const PROXY_OUT = "00002ade-0000-1000-8000-00805f9b34fb";

export type SavedSidus = {
  netKey: string;
  appKey: string;
  ivIndex: number;
  sourceAddress: number;
  seq: number;
  deviceName: string;
};

type BluetoothLike = { requestDevice(options: unknown): Promise<DeviceLike> };
type DeviceLike = {
  name?: string;
  gatt?: { connect(): Promise<ServerLike>; disconnect(): void };
  addEventListener(type: string, listener: () => void): void;
};
type ServerLike = { getPrimaryService(uuid: string): Promise<ServiceLike> };
type ServiceLike = { getCharacteristic(uuid: string): Promise<CharLike> };
type CharLike = {
  writeValueWithoutResponse?(data: BufferSource): Promise<void>;
  writeValue(data: BufferSource): Promise<void>;
  startNotifications(): Promise<CharLike>;
};

function bluetooth(): BluetoothLike | null {
  return (navigator as Navigator & { bluetooth?: BluetoothLike }).bluetooth ?? null;
}

async function writeChar(char: CharLike, data: Uint8Array): Promise<void> {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const payload = copy.buffer as ArrayBuffer;
  if (char.writeValueWithoutResponse) await char.writeValueWithoutResponse(payload);
  else await char.writeValue(payload);
}

export class SidusLink {
  private proxyIn: CharLike | null = null;
  private device: DeviceLike | null = null;
  private keys: MeshKeys | null = null;
  connected = false;

  constructor(
    public saved: SavedSidus,
    private onState: (connected: boolean, detail: string) => void,
  ) {}

  async connect(): Promise<void> {
    const api = bluetooth();
    if (!api) throw new Error("This browser cannot talk to Bluetooth.");
    this.onState(false, "Choose any powered Sidus fixture. It relays to the others.");
    const device = await api.requestDevice({
      filters: [{ services: [PROXY_SERVICE] }],
      optionalServices: [PROXY_SERVICE],
    });
    if (!device.gatt) throw new Error("No GATT connection.");
    device.addEventListener("gattserverdisconnected", () => {
      this.connected = false;
      this.onState(false, "Sidus fixture disconnected.");
    });
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(PROXY_SERVICE);
    this.proxyIn = await service.getCharacteristic(PROXY_IN);
    const proxyOut = await service.getCharacteristic(PROXY_OUT);
    await proxyOut.startNotifications();
    this.keys = deriveKeys(hexToBytes(this.saved.netKey), hexToBytes(this.saved.appKey));
    this.device = device;
    this.saved.deviceName = device.name || "Sidus fixture";
    await this.sendNetwork([
      buildProxyConfig(this.keys, this.saved.ivIndex, this.takeSeq(), this.saved.sourceAddress, new Uint8Array([0x00, 0x01])),
    ]);
    this.connected = true;
    this.onState(true, this.saved.deviceName);
  }

  disconnect(): void {
    this.device?.gatt?.disconnect();
    this.connected = false;
  }

  async sendFixture(address: number, profile: FixtureProfile, state: {
    on: boolean;
    intensity: number;
    kelvin: number;
    gm: number;
    hue: number;
    sat: number;
    mode: LightMode;
  }): Promise<void> {
    const level = state.on ? state.intensity : 0;
    if (!state.on || level <= 0) {
      await this.sendAccess(address, telinkAccess(telinkOnOff(false)));
      return;
    }
    await this.sendAccess(address, telinkAccess(telinkOnOff(true)));
    if (profile.hasHsi && state.mode === "hsi") {
      await this.sendAccess(address, telinkAccess(telinkHsi(state.hue, state.sat, level)));
      return;
    }
    if (profile.hasCct) {
      await this.sendAccess(address, telinkAccess(telinkCct(state.kelvin, level, profile.hasGm ? state.gm : 0)));
      return;
    }
    await this.sendAccess(address, telinkAccess(telinkBrightness(level)));
  }

  private async sendAccess(dst: number, access: Uint8Array): Promise<void> {
    if (!this.connected || !this.keys) throw new Error("Connect a Sidus fixture first.");
    const pdus = buildAccessSegments(
      this.keys,
      this.saved.ivIndex,
      () => this.takeSeq(),
      this.saved.sourceAddress,
      dst,
      access,
      null,
      7,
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
    const reasm = new ProxyReassembler();
    void reasm;
    for (const pdu of pdus) {
      for (const part of proxySegments(PROXY_NETWORK_PDU, pdu, 20)) await writeChar(this.proxyIn, part);
    }
  }
}

export function parseSidusKey(text: string): string {
  const key = hexToBytes(text);
  if (key.length !== 16) throw new Error("Sidus keys must be 16 bytes.");
  return Array.from(key, (b) => b.toString(16).padStart(2, "0")).join("");
}
