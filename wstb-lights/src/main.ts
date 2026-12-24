import "./style.css";
import { BoxLink, bluetoothAvailable, pairBox } from "./ble";
import {
  CCT_PRESETS,
  PROFILES,
  inferEncoding,
  kelvinTint,
  roundKelvin,
  type CctEncoding,
  type FixtureModel,
  type FixtureProfile,
} from "./fixtures";
import { commandsFor, registerChannel } from "./protocol";
import { SidusLink, parseSidusKey } from "./sidus";
import { loadState, newFixture, saveState, type AppState, type Fixture } from "./store";

type View = "desk" | "add" | "fixture" | "box" | "check" | "guide";

const state: AppState = loadState();
let view: View = "desk";
let selectedId: string | null = null;
let status = "";
let link: BoxLink | null = state.link ? new BoxLink(state.link, onLink) : null;
let sidus: SidusLink | null = state.sidus ? new SidusLink(state.sidus, onLink) : null;
let sendTimer = 0;
let addBrand: FixtureProfile["brand"] = "Nanlite";
const checkSamples: { sent: number; shown: number }[] = [];

const app = document.querySelector<HTMLDivElement>("#app")!;

function onLink(connected: boolean, detail: string) {
  status = detail;
  if (!connected && state.link) persist();
  render();
}

function persist() {
  if (link) state.link = link.saved;
  if (sidus) state.sidus = sidus.saved;
  saveState(state);
}

function selected(): Fixture | undefined {
  return state.fixtures.find((f) => f.id === selectedId);
}

function setStatus(text: string) {
  status = text;
  render();
}

async function sendFixture(fixture: Fixture, immediate = false) {
  persist();
  const profile = PROFILES[fixture.model];
  if (state.practice || !profile.live) {
    render();
    return;
  }
  if (profile.radio === "sidus") {
    if (!sidus?.connected) {
      render();
      return;
    }
    const runSidus = async () => {
      try {
        await sidus!.sendFixture(fixture.meshAddress, profile, fixture);
        persist();
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Send failed.");
      }
    };
    if (immediate) {
      window.clearTimeout(sendTimer);
      await runSidus();
      return;
    }
    window.clearTimeout(sendTimer);
    sendTimer = window.setTimeout(() => void runSidus(), 80);
    render();
    return;
  }
  if (!link?.connected) {
    render();
    return;
  }
  const run = async () => {
    try {
      const packets = commandsFor({
        channel: fixture.channel,
        profile,
        encoding: fixture.encoding,
        intensity: fixture.on ? fixture.intensity : 0,
        kelvin: fixture.kelvin,
        gm: fixture.gm,
        hue: fixture.hue,
        sat: fixture.sat,
        mode: fixture.mode,
      });
      for (const packet of packets) await link!.sendAccess(packet);
      await new Promise((r) => setTimeout(r, 40));
      for (const packet of packets) await link!.sendAccess(packet);
      persist();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Send failed.");
    }
  };
  if (immediate) {
    window.clearTimeout(sendTimer);
    await run();
    return;
  }
  window.clearTimeout(sendTimer);
  sendTimer = window.setTimeout(() => void run(), 80);
  render();
}

async function registerAll() {
  if (!link?.connected) return;
  for (const fixture of state.fixtures) {
    if (PROFILES[fixture.model].radio !== "nanlite-24") continue;
    for (const packet of registerChannel(fixture.channel)) await link.sendAccess(packet);
  }
}

function connectionLabel(): { text: string; cls: string } {
  if (state.practice) return { text: "Practice", cls: "warn" };
  if (link?.connected || sidus?.connected) return { text: "Live", cls: "ok" };
  return { text: "Offline", cls: "" };
}

function render() {
  const pill = connectionLabel();
  app.innerHTML = `
    <header class="top">
      <div>
        <div class="brand">Standalone set desk</div>
        <h1>Light Desk</h1>
        <p class="sub">Nanlite, Sidus, LiteCloth</p>
      </div>
      <div class="pill ${pill.cls}">${pill.text}</div>
    </header>
    ${!bluetoothAvailable() ? `<div class="banner">This browser cannot open Bluetooth. On a phone, use Chrome on Android. iPhone Safari cannot talk to the lights. Practice mode still lets you lay out the rig.</div>` : ""}
    ${status ? `<div class="status">${escapeHtml(status)}</div>` : ""}
    ${view === "desk" ? deskView() : ""}
    ${view === "add" ? addView() : ""}
    ${view === "fixture" ? fixtureView() : ""}
    ${view === "box" ? boxView() : ""}
    ${view === "check" ? checkView() : ""}
    ${view === "guide" ? guideView() : ""}
  `;
  bind();
}

function deskView(): string {
  const cards = state.fixtures
    .map((fixture) => {
      const profile = PROFILES[fixture.model];
      const tint = profile.hasCct && fixture.mode === "cct" ? kelvinTint(fixture.kelvin) : "#f2d2a2";
      const detail = profile.hasCct
        ? fixture.mode === "hsi"
          ? `${fixture.intensity}% · H ${fixture.hue}° · S ${fixture.sat}%`
          : `${fixture.intensity}% · ${fixture.kelvin}K · G/M ${fixture.gm > 0 ? "+" : ""}${fixture.gm}`
        : `${fixture.intensity}% · 5600K`;
      return `<article class="card">
        <button class="hit" data-open="${fixture.id}">
          <div class="fixture-head">
            <div>
              <div class="fixture-name">${escapeHtml(fixture.name)}</div>
              <div class="meta">${profile.label} · ${fixtureMeta(fixture)} · ${fixture.on ? detail : "Off"}</div>
            </div>
            <div class="swatch" style="background:${tint}; opacity:${fixture.on ? 1 : 0.25}"></div>
          </div>
        </button>
      </article>`;
    })
    .join("");
  return `
    <div class="row" style="margin-bottom:12px">
      <button class="primary grow" data-view="add">Add fixture</button>
      <button class="ghost" data-view="box">Radios</button>
      <button class="ghost" data-view="guide">Setup</button>
    </div>
    ${state.fixtures.length ? cards : `<div class="empty">Add Nanlite lights by the channel on the fixture, Sidus lights by their mesh address, and LiteCloth 2.0 mats by the Bluetooth ID on the controller.</div>`}
    ${state.fixtures.length ? `<div class="row"><button class="ghost grow" data-all="100">All full</button><button class="ghost grow" data-all="0">All off</button></div>` : ""}
  `;
}

function fixtureMeta(fixture: Fixture): string {
  const radio = PROFILES[fixture.model].radio;
  if (radio === "sidus") return `mesh ${fixture.meshAddress}`;
  if (radio === "litecloth") return fixture.bluetoothId ? `BT ${fixture.bluetoothId}` : "Bluetooth";
  return `CH ${fixture.channel}`;
}

function addView(): string {
  const used = new Set(state.fixtures.filter((f) => PROFILES[f.model].radio === "nanlite-24").map((f) => f.channel));
  let channel = 1;
  while (used.has(channel) && channel < 511) channel++;
  const usedMesh = new Set(state.fixtures.map((f) => f.meshAddress));
  let mesh = 2;
  while (usedMesh.has(mesh) && mesh < 100) mesh += 1;
  const models = Object.values(PROFILES).filter((profile) => profile.brand === addBrand);
  return `
    <button class="ghost back" data-view="desk">Back</button>
    <h2>Add a fixture</h2>
    <p class="small">Pick the real model. A stand-in is what throws the CCT range off.</p>
    <div class="row" style="margin:12px 0">
      ${(["Nanlite", "Aputure", "Intellytech"] as const)
        .map((brand) => `<button class="${addBrand === brand ? "primary" : "ghost"} grow" data-brand="${brand}">${brand}</button>`)
        .join("")}
    </div>
    <label class="field"><span>Name</span><input id="name" type="text" maxlength="32" placeholder="Key, rim, overhead…" /></label>
    ${addBrand === "Nanlite" ? `<label class="field"><span>Channel on the light</span><input id="channel" type="number" min="1" max="511" value="${channel}" /></label>` : ""}
    ${addBrand === "Aputure" ? `<label class="field"><span>Sidus mesh address</span><input id="mesh" type="number" min="1" max="32767" value="${mesh}" /></label>` : ""}
    ${addBrand === "Intellytech" ? `<label class="field"><span>Bluetooth ID on the controller</span><input id="btid" type="text" maxlength="8" placeholder="4-digit ID" /></label>` : ""}
    <div class="models">
      ${models
        .map(
          (profile) => `<button data-model="${profile.model}">
            <strong>${profile.label}</strong>
            <span>${profile.note}</span>
          </button>`,
        )
        .join("")}
    </div>
  `;
}

function fixtureView(): string {
  const fixture = selected();
  if (!fixture) return `<button class="ghost back" data-view="desk">Back</button>`;
  const profile = PROFILES[fixture.model];
  return `
    <button class="ghost back" data-view="desk">Back</button>
    <h2>${escapeHtml(fixture.name)}</h2>
    <p class="small">${profile.label} · ${fixtureMeta(fixture)} · ${profile.note}</p>
    ${profile.live ? "" : `<div class="banner">LiteCloth 2.0 is controlled by the LiteSync+ app over Bluetooth. Those command bytes are not published, and the Android app is no longer distributed, so this desk can lay the mat out with the real 3000–10000K range but cannot drive it yet.</div>`}
    <div class="row" style="margin:12px 0">
      <button class="${fixture.on ? "primary" : "ghost"} grow" data-toggle>${fixture.on ? "On" : "Off"}</button>
      ${profile.radio === "nanlite-24" && profile.hasCct ? `<button class="ghost" data-view="check">CCT check</button>` : ""}
    </div>
    <label class="field"><span>Intensity <strong>${fixture.on ? fixture.intensity : 0}%</strong></span>
      <input data-k="intensity" type="range" min="0" max="100" value="${fixture.intensity}" /></label>
    ${
      profile.hasCct && profile.hasHsi
        ? `<div class="row" style="margin-bottom:8px">
            <button class="${fixture.mode === "cct" ? "primary" : "ghost"} grow" data-mode="cct">CCT</button>
            <button class="${fixture.mode === "hsi" ? "primary" : "ghost"} grow" data-mode="hsi">HSI</button>
          </div>`
        : ""
    }
    ${
      profile.hasCct && fixture.mode === "cct"
        ? `<label class="field"><span>Color temperature <strong>${fixture.kelvin}K</strong></span>
            <input data-k="kelvin" type="range" min="${profile.cctMin}" max="${profile.cctMax}" step="50" value="${fixture.kelvin}" /></label>
          <div class="presets">${CCT_PRESETS.filter((k) => k >= profile.cctMin && k <= profile.cctMax)
            .map((k) => `<button data-kelvin="${k}" class="${fixture.kelvin === k ? "active" : ""}">${k}K</button>`)
            .join("")}</div>
          ${profile.hasGm ? `<label class="field"><span>Green / magenta <strong>${fixture.gm > 0 ? "+" : ""}${fixture.gm}</strong></span>
            <input data-k="gm" type="range" min="${profile.gmMin}" max="${profile.gmMax}" value="${fixture.gm}" /></label>` : ""}`
        : ""
    }
    ${
      profile.hasHsi && fixture.mode === "hsi"
        ? `<label class="field"><span>Hue <strong>${fixture.hue}°</strong></span>
            <input data-k="hue" type="range" min="0" max="360" value="${fixture.hue}" /></label>
          <label class="field"><span>Saturation <strong>${fixture.sat}%</strong></span>
            <input data-k="sat" type="range" min="0" max="100" value="${fixture.sat}" /></label>`
        : ""
    }
    ${
      profile.radio === "nanlite-24" && profile.hasCct
        ? `<label class="field"><span>CCT encoding</span>
      <select data-encoding>
        <option value="kelvin" ${fixture.encoding === "kelvin" ? "selected" : ""}>Kelvin, 5600 means 5600K</option>
        <option value="percent-range" ${fixture.encoding === "percent-range" ? "selected" : ""}>0–100 across this fixture’s range</option>
        <option value="percent-legacy" ${fixture.encoding === "percent-legacy" ? "selected" : ""}>0–100 across 2700–7500K</option>
      </select>
    </label>
    <p class="small">Leave encoding on Kelvin unless the CCT check shows the fixture panel disagrees.</p>`
        : ""
    }
    <button class="danger" data-remove style="margin-top:12px">Remove fixture</button>
  `;
}

function boxView(): string {
  return `
    <button class="ghost back" data-view="desk">Back</button>
    <h2>Radios</h2>
    <label class="checkline"><input data-practice type="checkbox" ${state.practice ? "checked" : ""} /> Practice mode, no radio</label>
    <h2>Nanlite WS-TB-1</h2>
    <p class="small">The phone talks Bluetooth to the box. The box talks 2.4 GHz to Forza and Evoke. Close NANLINK first.</p>
    <div class="row" style="margin:12px 0">
      <button class="primary grow" data-connect ${state.link ? "" : "disabled"}>Connect box</button>
      <button class="ghost grow" data-pair>Pair a reset box</button>
    </div>
    <p class="small">${state.link ? `Paired as ${escapeHtml(state.link.deviceName)}.` : "No box paired yet."}</p>
    ${state.link ? `<button class="danger" data-forget>Forget box</button>` : ""}
    <h2 style="margin-top:22px">Aputure Sidus</h2>
    <p class="small">Sidus lights share one Bluetooth mesh. Paste the network key and app key from that mesh, then connect to any powered fixture. Each light is addressed by the mesh address Sidus Link assigned it.</p>
    <label class="field"><span>NetKey</span><input id="netkey" type="text" value="${state.sidus?.netKey ?? ""}" placeholder="32 hex characters" /></label>
    <label class="field"><span>AppKey</span><input id="appkey" type="text" value="${state.sidus?.appKey ?? ""}" placeholder="32 hex characters" /></label>
    <label class="field"><span>IV index</span><input id="iv" type="number" min="0" value="${state.sidus?.ivIndex ?? 0}" /></label>
    <button class="primary" data-sidus>Save keys and connect</button>
    <p class="small">${sidus?.connected ? `Connected through ${escapeHtml(state.sidus?.deviceName ?? "a fixture")}.` : "Not connected."}</p>
  `;
}

function checkView(): string {
  const fixture = selected();
  if (!fixture) return "";
  return `
    <button class="ghost back" data-view="fixture">Back</button>
    <h2>CCT check</h2>
    <p class="small">Send a Kelvin value, read the number on the ${escapeHtml(PROFILES[fixture.model].label)} panel, and enter what the light shows. Two readings are enough to see whether the range is mapped correctly.</p>
    <div class="row">
      <button class="ghost grow" data-probe="3200">Send 3200K</button>
      <button class="ghost grow" data-probe="5600">Send 5600K</button>
      <button class="ghost grow" data-probe="8000">Send 8000K</button>
    </div>
    <label class="field"><span>Fixture shows (Kelvin)</span><input id="shown" type="number" min="1000" max="20000" placeholder="Read the light" /></label>
    <button class="primary" data-record>Save reading</button>
    <p class="small">${checkSamples.map((s) => `Sent ${s.sent}K, panel ${s.shown}K`).join("<br>") || "No readings yet."}</p>
    ${checkSamples.length >= 2 ? `<button class="ghost" data-infer>Use the matching encoding</button>` : ""}
  `;
}

function guideView(): string {
  return `
    <button class="ghost back" data-view="desk">Back</button>
    <h2>Setup</h2>
    <ol class="steps">
      <li>On each Evoke, open Wireless Control, turn 2.4G on, set Wireless Protocol to V1.0, and give it a unique channel. V2.0 is for the WS-RC-C2 remote.</li>
      <li>Forza 500 lights use the channel already set for the WS-TB-1. They stay daylight 5600K.</li>
      <li>Factory-reset the WS-TB-1 if you want this app to pair it. NANLINK will not control that box until you reset it and add it again.</li>
      <li>Add the Evoke as Evoke 150C or Evoke 600C. Do not add a Forza or another color fixture as a stand-in.</li>
      <li>Connect the box, then run CCT check on one Evoke. The panel should match the Kelvin you send.</li>
      <li>Aputure and amaran lights stay on their Sidus mesh. Enter that mesh’s keys, connect to one light, and give each fixture its Sidus address. Close Sidus Link while this desk is connected.</li>
      <li>LiteCloth 2.0 mats are 3000–10000K. They can be added here with the Bluetooth ID on the controller. Live Bluetooth control is not available until the LiteSync command format is captured from a light you own.</li>
    </ol>
    <p class="small">This desk is separate from any website. Nanlite control uses the WS-TB-1. Sidus control uses the lights’ own Bluetooth mesh.</p>
  `;
}

function bind() {
  app.querySelectorAll<HTMLElement>("[data-view]").forEach((el) => {
    el.addEventListener("click", () => {
      view = el.dataset.view as View;
      status = "";
      render();
    });
  });
  app.querySelectorAll<HTMLElement>("[data-open]").forEach((el) => {
    el.addEventListener("click", () => {
      selectedId = el.dataset.open!;
      view = "fixture";
      status = "";
      render();
    });
  });
  app.querySelectorAll<HTMLElement>("[data-brand]").forEach((el) => {
    el.addEventListener("click", () => {
      addBrand = el.dataset.brand as FixtureProfile["brand"];
      render();
    });
  });
  app.querySelectorAll<HTMLButtonElement>("[data-model]").forEach((el) => {
    el.addEventListener("click", async () => {
      const model = el.dataset.model as FixtureModel;
      const profile = PROFILES[model];
      const name = (document.querySelector("#name") as HTMLInputElement).value.trim();
      const channel = Number((document.querySelector("#channel") as HTMLInputElement | null)?.value ?? 1);
      const meshAddress = Number((document.querySelector("#mesh") as HTMLInputElement | null)?.value ?? 2);
      const bluetoothId = ((document.querySelector("#btid") as HTMLInputElement | null)?.value ?? "").trim();
      if (profile.radio === "nanlite-24") {
        if (!Number.isInteger(channel) || channel < 1 || channel > 511) {
          setStatus("Channel must be 1–511.");
          return;
        }
        if (state.fixtures.some((f) => PROFILES[f.model].radio === "nanlite-24" && f.channel === channel)) {
          setStatus(`Channel ${channel} is already used.`);
          return;
        }
      }
      if (profile.radio === "sidus") {
        if (!Number.isInteger(meshAddress) || meshAddress < 1 || meshAddress > 32767) {
          setStatus("Mesh address must be 1–32767.");
          return;
        }
        if (state.fixtures.some((f) => PROFILES[f.model].radio === "sidus" && f.meshAddress === meshAddress)) {
          setStatus(`Mesh address ${meshAddress} is already used.`);
          return;
        }
      }
      const fixture = newFixture(model, { channel, meshAddress, bluetoothId }, name);
      state.fixtures.push(fixture);
      persist();
      selectedId = fixture.id;
      view = "fixture";
      if (profile.radio === "nanlite-24" && link?.connected) {
        for (const packet of registerChannel(channel)) await link.sendAccess(packet);
      }
      await sendFixture(fixture, true);
    });
  });
  const fixture = selected();
  if (fixture) {
    app.querySelector("[data-toggle]")?.addEventListener("click", () => {
      fixture.on = !fixture.on;
      void sendFixture(fixture, true);
    });
    app.querySelectorAll<HTMLInputElement>("[data-k]").forEach((input) => {
      input.addEventListener("input", () => {
        const key = input.dataset.k as "intensity" | "kelvin" | "gm" | "hue" | "sat";
        const value = Number(input.value);
        if (key === "kelvin") fixture.kelvin = roundKelvin(value, PROFILES[fixture.model]);
        else fixture[key] = value;
        if (key === "intensity" && value > 0) fixture.on = true;
        void sendFixture(fixture);
      });
    });
    app.querySelectorAll<HTMLElement>("[data-kelvin]").forEach((el) => {
      el.addEventListener("click", () => {
        fixture.kelvin = Number(el.dataset.kelvin);
        fixture.mode = "cct";
        void sendFixture(fixture, true);
      });
    });
    app.querySelectorAll<HTMLElement>("[data-mode]").forEach((el) => {
      el.addEventListener("click", () => {
        fixture.mode = el.dataset.mode as Fixture["mode"];
        void sendFixture(fixture, true);
      });
    });
    app.querySelector<HTMLSelectElement>("[data-encoding]")?.addEventListener("change", (event) => {
      fixture.encoding = (event.target as HTMLSelectElement).value as CctEncoding;
      void sendFixture(fixture, true);
    });
    app.querySelector("[data-remove]")?.addEventListener("click", () => {
      state.fixtures = state.fixtures.filter((f) => f.id !== fixture.id);
      persist();
      view = "desk";
      render();
    });
  }
  app.querySelectorAll<HTMLElement>("[data-all]").forEach((el) => {
    el.addEventListener("click", async () => {
      const level = Number(el.dataset.all);
      for (const item of state.fixtures) {
        item.on = level > 0;
        item.intensity = level > 0 ? level : item.intensity;
        await sendFixture(item, true);
      }
      render();
    });
  });
  app.querySelector("[data-pair]")?.addEventListener("click", async () => {
    try {
      state.practice = false;
      const saved = await pairBox((text) => setStatus(text));
      state.link = saved;
      link = new BoxLink(saved, onLink);
      persist();
      setStatus("Paired. Tap Connect and choose the WS-TB-1.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Pairing failed.");
    }
  });
  app.querySelector("[data-connect]")?.addEventListener("click", async () => {
    if (!state.link) return;
    try {
      state.practice = false;
      link = new BoxLink(state.link, onLink);
      await link.connect();
      await registerAll();
      persist();
      setStatus("Box ready.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Connect failed.");
    }
  });
  app.querySelector<HTMLInputElement>("[data-practice]")?.addEventListener("change", (event) => {
    state.practice = (event.target as HTMLInputElement).checked;
    persist();
    render();
  });
  app.querySelector("[data-sidus]")?.addEventListener("click", async () => {
    try {
      const netKey = parseSidusKey((document.querySelector("#netkey") as HTMLInputElement).value);
      const appKey = parseSidusKey((document.querySelector("#appkey") as HTMLInputElement).value);
      const ivIndex = Number((document.querySelector("#iv") as HTMLInputElement).value) || 0;
      state.practice = false;
      state.sidus = {
        netKey,
        appKey,
        ivIndex,
        sourceAddress: state.sidus?.sourceAddress ?? 0x0200,
        seq: state.sidus?.seq ?? 1,
        deviceName: state.sidus?.deviceName ?? "",
      };
      sidus = new SidusLink(state.sidus, onLink);
      await sidus.connect();
      persist();
      setStatus("Sidus mesh ready.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Sidus connect failed.");
    }
  });
  app.querySelector("[data-forget]")?.addEventListener("click", () => {
    link?.disconnect();
    link = null;
    state.link = null;
    state.practice = true;
    persist();
    render();
  });
  let lastProbe = 5600;
  app.querySelectorAll<HTMLElement>("[data-probe]").forEach((el) => {
    el.addEventListener("click", () => {
      if (!fixture) return;
      lastProbe = Number(el.dataset.probe);
      fixture.mode = "cct";
      fixture.kelvin = lastProbe;
      fixture.on = true;
      void sendFixture(fixture, true);
      setStatus(`Sent ${lastProbe}K. Read the fixture panel.`);
    });
  });
  app.querySelector("[data-record]")?.addEventListener("click", () => {
    const shown = Number((document.querySelector("#shown") as HTMLInputElement).value);
    if (!shown) return;
    checkSamples.push({ sent: lastProbe, shown });
    render();
  });
  app.querySelector("[data-infer]")?.addEventListener("click", () => {
    if (!fixture) return;
    const result = inferEncoding(checkSamples, PROFILES[fixture.model]);
    fixture.encoding = result.encoding;
    void sendFixture(fixture, true);
    setStatus(
      result.error < 250
        ? `Encoding set to ${result.encoding}. Average panel error ${Math.round(result.error)}K.`
        : `No encoding matched closely. Average error ${Math.round(result.error)}K. Check that the light is on protocol V1.0.`,
    );
  });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}

render();
