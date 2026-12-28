# Bazecor Web

A lightweight, static **WebSerial PWA** configurator for Dygma keyboards (**Defy** wired/wireless, **Raise 2** ANSI/ISO, **Raise 1** ANSI/ISO, and **Sonsei**), built for Chromebooks and locked-down work laptops where installing desktop Bazecor isn't possible.

## Scope

- **Included:**
  - Direct USB WebSerial Focus protocol (`115200` baud, CRLF `.`-terminated framing, serialized single-flight queue, diff-only saves).
  - Interactive SVG **Layout & Colors** editor (10 layers, layer rename/copy/clear, full keycode picker with modifiers/dual-use/autoshift, all 21 Bazecor keyboard language layouts, 16-slot RGB/RGBW palette with click-and-drag painting).
  - **Superkeys** editor (5 action slots, Qukey-compatibility badge).
  - **Macros** editor (opcodes `1–8`, live byte meter, quick ASCII text expansion, test trigger when live).
  - **Combos** editor (up to 32 combos, 2–6 trigger keys, legacy 225-int format protection, duplicate & break warnings, firmware-gated).
  - **Settings** (adaptive light/dark/system color scheme, LED/underglow brightness, idle timeouts, true sleep, qukeys/superkeys/combos/autoshift/capsword timings, mouse keys, wireless battery/RF/BT).
  - **Bazecor JSON backup import & export** + **Offline Demo Mode** (works without a keyboard connected).
  - Local IndexedDB persistence for host-only metadata (neuron/layer/superkey/macro/combo names).
  - Offline-capable PWA (`manifest.webmanifest` + service worker + relative Vite base path).
- **Intentionally excluded:**
  - **No firmware updating** (no bootloader or `upgrade.*` commands).
  - **No Layer Lens** (no WebHID overlay listener or floating HUD).

## Browser Support

- **WebSerial USB connection:** Chrome, Edge, and ChromeOS (Chromium-based desktop browsers).
- **Offline backup editing & demo mode:** Any modern browser.

## Development

```bash
npm install
npm run sync-layouts   # Refresh all 21 language tables from ../Bazecor
npm run dev            # Start Vite dev server
npm run typecheck      # Strict TypeScript check
npm test               # Run Vitest unit test suite
npm run build          # Production static bundle in dist/
```

## Deploying to GitHub Pages

Live URL (once enabled): `https://lbrooks.github.io/bazecor-web/`

`vite.config.ts` uses `base: "./"`, so the static bundle works cleanly under a GitHub Pages subpath over HTTPS (required for WebSerial and Service Workers).

Pushes to `main` automatically typecheck, test, build, and deploy via [pages.yml](.github/workflows/pages.yml). In your repository settings under **Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions**.
