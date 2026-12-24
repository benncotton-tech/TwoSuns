# WS-TB Lights

On-set controller for a NANLINK WS-TB-1. The phone talks Bluetooth to the box. The box talks 2.4 GHz to the lights.

The newer Evoke 150 and Evoke 600 fixtures are the Evoke 150C and Evoke 600C. Their CCT range is 1000–20000K with G/M ±200. Adding a different NANLINK fixture as a stand-in is what throws that range off. Forza 500 lights stay daylight 5600K and take intensity only.

## Use

```bash
cd wstb-lights
npm install
npm run dev
```

Open the app in Chrome on Android, or Chrome/Edge on a computer. iPhone Safari cannot use Web Bluetooth.

## Light settings

- 2.4G on
- Wireless protocol **V1.0** (V2.0 is for the WS-RC-C2 remote)
- Unique channel on each light

## Box

Pairing a factory-reset WS-TB-1 puts the box on this app’s mesh. NANLINK cannot use that box until it is reset and added in NANLINK again. Close NANLINK before connecting.

CCT is sent as Kelvin by default. The CCT check compares the value you send with the number on the fixture panel and can switch encoding if the panel disagrees.

This radio path has not been exercised against a physical WS-TB-1 in the build environment. Confirm one Evoke and one Forza 500 on set before a shoot.
