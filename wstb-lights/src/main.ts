import "./style.css";
import { BoxLink, bluetoothAvailable, pairBox, type SavedLink } from "./ble";
import {
  CCT_PRESETS,
  PROFILES,
  inferEncoding,
  kelvinTint,
  roundKelvin,
  type CctEncoding,
  type FixtureModel,
} from "./fixtures";
import { commandsFor, registerChannel } from "./protocol";
import { loadState, newFixture, saveState, type AppState, type Fixture } from "./store";

type View = "desk" | "add" | "fixture" | "box" | "check" | "guide";

const state: AppState = loadState();
let view: View = "desk";
let selectedId: string | null = null;
let status = "";
let link: BoxLink | null = state.link ? new BoxLink(state.link, onLink) : null;
let sendTimer = 0;
const checkSamples: { sent: number; shown: number }[] = [];

const app = document.querySelector<HTMLDivElement>("#app")!;

function onLink(connected: boolean, detail: string) {
  status = detail;
  if (!connected && state.link) persist();
  render();
}

function persist() {
  if (link) state.link = link.saved;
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
  if (state.practice || !link?.connected) {
    render();
    return;
  }
  const run = async () => {
    try {
      const profile = PROFILES[fixture.model];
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
    for (const packet of registerChannel(fixture.channel)) await link.sendAccess(packet);
  }
}

function connectionLabel(): { text: string; cls: string } {
  if (state.practice) return { text: "Practice", cls: "warn" };
  if (link?.connected) return { text: "2.4 GHz", cls: "ok" };
  return { text: "Box offline", cls: "" };
}

function render() {
  const pill = connectionLabel();
  app.innerHTML = `
    <header class="top">
      <div>
        <div class="brand">WS-TB-1 · 2.4 GHz</div>
        <h1>Lights</h1>
        <p class="sub">Forza 500, Evoke 150C, Evoke 600C</p>
      </div>
      <div class="pill ${pill.cls}">${pill.text}</div>
    </header>
    ${!bluetoothAvailable() ? `<div class="banner">This browser cannot open Bluetooth. On a phone, use Chrome on Android. iPhone Safari cannot talk to the WS-TB-1. Practice mode still lets you lay out the rig.</div>` : ""}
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
              <div class="meta">${profile.label} · CH ${fixture.channel} · ${fixture.on ? detail : "Off"}</div>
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
      <button class="ghost" data-view="box">Box</button>
      <button class="ghost" data-view="guide">Setup</button>
    </div>
    ${state.fixtures.length ? cards : `<div class="empty">Add each light with the channel set on the fixture. The Evoke 150 and 600 in this app are the 150C and 600C, with the full 1000–20000K range.</div>`}
    ${state.fixtures.length ? `<div class="row"><button class="ghost grow" data-all="100">All full</button><button class="ghost grow" data-all="0">All off</button></div>` : ""}
  `;
}

function addView(): string {
  const used = new Set(state.fixtures.map((f) => f.channel));
  let channel = 1;
  while (used.has(channel) && channel < 511) channel++;
  return `
    <button class="ghost back" data-view="desk">Back</button>
    <h2>Add a 2.4 GHz fixture</h2>
    <p class="small">Set the channel and name, then tap the real model. A stand-in fixture is what throws the CCT range off.</p>
    <label class="field"><span>Channel on the light</span><input id="channel" type="number" min="1" max="511" value="${channel}" /></label>
    <label class="field"><span>Name</span><input id="name" type="text" maxlength="32" placeholder="Key, rim, overhead…" /></label>
    <div class="models">
      ${Object.values(PROFILES)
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
    <p class="small">${profile.label} · channel ${fixture.channel} · ${profile.note}</p>
    <div class="row" style="margin:12px 0">
      <button class="${fixture.on ? "primary" : "ghost"} grow" data-toggle>${fixture.on ? "On" : "Off"}</button>
      ${profile.hasCct ? `<button class="ghost" data-view="check">CCT check</button>` : ""}
    </div>
    <label class="field"><span>Intensity <strong>${fixture.on ? fixture.intensity : 0}%</strong></span>
      <input data-k="intensity" type="range" min="0" max="100" value="${fixture.intensity}" /></label>
    ${
      profile.hasCct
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
          <label class="field"><span>Green / magenta <strong>${fixture.gm > 0 ? "+" : ""}${fixture.gm}</strong></span>
            <input data-k="gm" type="range" min="${profile.gmMin}" max="${profile.gmMax}" value="${fixture.gm}" /></label>`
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
      profile.hasCct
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
    <h2>Transmitter box</h2>
    <p class="small">The phone talks Bluetooth to the WS-TB-1. The box talks 2.4 GHz to the lights. Close the NANLINK app before connecting.</p>
    <div class="row" style="margin:12px 0">
      <button class="primary grow" data-connect ${state.link ? "" : "disabled"}>Connect</button>
      <button class="ghost grow" data-pair>Pair a reset box</button>
    </div>
    <label class="checkline"><input data-practice type="checkbox" ${state.practice ? "checked" : ""} /> Practice mode, no radio</label>
    <p class="small">${state.link ? `Paired as ${escapeHtml(state.link.deviceName)}. Pairing a reset box replaces NANLINK on that box until you reset it and add it in NANLINK again.` : "No box paired yet. Factory-reset the WS-TB-1, then pair it here."}</p>
    ${state.link ? `<button class="danger" data-forget>Forget box</button>` : ""}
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
    </ol>
    <p class="small">The WS-TB-1 firmware has not been updated since 2022, so the missing Evoke models are an app-side fixture list problem. This app keeps the 2.4 GHz path and uses each light’s real range.</p>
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
  app.querySelectorAll<HTMLButtonElement>("[data-model]").forEach((el) => {
    el.addEventListener("click", async () => {
      const model = el.dataset.model as FixtureModel;
      const channel = Number((document.querySelector("#channel") as HTMLInputElement).value);
      const name = (document.querySelector("#name") as HTMLInputElement).value.trim();
      if (!Number.isInteger(channel) || channel < 1 || channel > 511) {
        setStatus("Channel must be 1–511.");
        return;
      }
      if (state.fixtures.some((f) => f.channel === channel)) {
        setStatus(`Channel ${channel} is already used.`);
        return;
      }
      const fixture = newFixture(model, channel, name);
      state.fixtures.push(fixture);
      persist();
      selectedId = fixture.id;
      view = "fixture";
      if (link?.connected) {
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
