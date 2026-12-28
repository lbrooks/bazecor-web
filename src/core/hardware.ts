import type { BoardFamily, BoardId, Capabilities, HardwareSpec } from "./types";

export const DYGMA_SERIAL_FILTERS: SerialPortFilter[] = [
  { usbVendorId: 0x35ef },
  { usbVendorId: 0x1209, usbProductId: 0x2201 },
];

export const HARDWARE_SPECS: Record<BoardId, HardwareSpec> = {
  "defy-wired": {
    id: "defy-wired",
    family: "Defy",
    displayName: "Dygma Defy (Wired)",
    vendorId: 0x35ef,
    productId: 0x0010,
    layout: "ORTHO",
    wireless: false,
    sides: 2,
    rows: 5,
    cols: 16,
    keysPerLayer: 80,
    layers: 10,
    keyLeds: 70,
    underglowLeds: 108,
    ledsPerLayer: 178,
    isRGBW: true,
    defaultMacrosMemory: 2048,
  },
  "defy-wireless": {
    id: "defy-wireless",
    family: "Defy",
    displayName: "Dygma Defy (Wireless)",
    vendorId: 0x35ef,
    productId: 0x0012,
    layout: "ORTHO",
    wireless: true,
    sides: 2,
    rows: 5,
    cols: 16,
    keysPerLayer: 80,
    layers: 10,
    keyLeds: 70,
    underglowLeds: 108,
    ledsPerLayer: 178,
    isRGBW: true,
    defaultMacrosMemory: 2048,
  },
  "raise2-ansi": {
    id: "raise2-ansi",
    family: "Raise2",
    displayName: "Dygma Raise 2 (ANSI)",
    vendorId: 0x35ef,
    productId: 0x0021,
    layout: "ANSI",
    wireless: true,
    sides: 2,
    rows: 5,
    cols: 16,
    keysPerLayer: 80,
    layers: 10,
    keyLeds: 69,
    underglowLeds: 107,
    ledsPerLayer: 176,
    isRGBW: true,
    defaultMacrosMemory: 2048,
  },
  "raise2-iso": {
    id: "raise2-iso",
    family: "Raise2",
    displayName: "Dygma Raise 2 (ISO)",
    vendorId: 0x35ef,
    productId: 0x0021,
    layout: "ISO",
    wireless: true,
    sides: 2,
    rows: 5,
    cols: 16,
    keysPerLayer: 80,
    layers: 10,
    keyLeds: 69,
    underglowLeds: 107,
    ledsPerLayer: 176,
    isRGBW: true,
    defaultMacrosMemory: 2048,
  },
  sonsei: {
    id: "sonsei",
    family: "Sonsei",
    displayName: "Dygma Sonsei",
    vendorId: 0x35ef,
    productId: 0x0031,
    layout: "ORTHO",
    wireless: true,
    sides: 1,
    rows: 5,
    cols: 12,
    keysPerLayer: 60,
    layers: 10,
    keyLeds: 56,
    underglowLeds: 0,
    ledsPerLayer: 56,
    isRGBW: false,
    defaultMacrosMemory: 2048,
  },
  "raise-ansi": {
    id: "raise-ansi",
    family: "Raise",
    displayName: "Dygma Raise (ANSI)",
    vendorId: 0x1209,
    productId: 0x2201,
    layout: "ANSI",
    wireless: false,
    sides: 2,
    rows: 5,
    cols: 16,
    keysPerLayer: 80,
    layers: 10,
    keyLeds: 69,
    underglowLeds: 63,
    ledsPerLayer: 132,
    isRGBW: false,
    defaultMacrosMemory: 2048,
  },
  "raise-iso": {
    id: "raise-iso",
    family: "Raise",
    displayName: "Dygma Raise (ISO)",
    vendorId: 0x1209,
    productId: 0x2201,
    layout: "ISO",
    wireless: false,
    sides: 2,
    rows: 5,
    cols: 16,
    keysPerLayer: 80,
    layers: 10,
    keyLeds: 69,
    underglowLeds: 63,
    ledsPerLayer: 132,
    isRGBW: false,
    defaultMacrosMemory: 2048,
  },
};

export function getHardwareSpec(boardId: BoardId): HardwareSpec {
  return HARDWARE_SPECS[boardId];
}

export function identifyBoard(
  vendorId?: number,
  productId?: number,
  layoutString?: string,
  isWireless?: boolean,
): BoardId {
  const isIso = (layoutString ?? "").trim().toUpperCase() === "ISO";

  if (vendorId === 0x35ef) {
    if (productId === 0x0010) return isWireless ? "defy-wireless" : "defy-wired";
    if (productId === 0x0012) return "defy-wireless";
    if (productId === 0x0021) return isIso ? "raise2-iso" : "raise2-ansi";
    if (productId === 0x0031) return "sonsei";
  }
  if (vendorId === 0x1209 && productId === 0x2201) {
    return isIso ? "raise-iso" : "raise-ansi";
  }
  return "defy-wired";
}

// Minimum firmware versions mirrored verbatim from Bazecor/src/versionRules.json.
const FEATURE_MIN_FIRMWARE: Record<keyof Capabilities, Partial<Record<BoardFamily, string>>> = {
  sk20: { Defy: "2.2.0", Raise2: "1.4.0", Sonsei: "0.0.0" },
  combos: { Defy: "2.4.0", Raise2: "1.6.0", Sonsei: "1.2.0" },
  autoshift: { Defy: "2.4.0", Raise2: "1.6.0", Sonsei: "1.2.0" },
  capsword: { Defy: "2.4.0", Raise2: "1.6.0", Sonsei: "1.2.0" },
};

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string | null;
}

export function parseFirmwareSemver(raw: string): ParsedSemver | null {
  const firstToken = raw.trim().split(/\s+/)[0] ?? "";
  const match = firstToken.match(/^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? null,
  };
}

/** Returns true if `version` >= `minVersion` (prerelease sorts before release of same core). */
export function isFirmwareAtLeast(version: string, minVersion: string): boolean {
  const a = parseFirmwareSemver(version);
  const b = parseFirmwareSemver(minVersion);
  if (!a || !b) return false;
  if (a.major !== b.major) return a.major > b.major;
  if (a.minor !== b.minor) return a.minor > b.minor;
  if (a.patch !== b.patch) return a.patch > b.patch;
  // Same core: a prerelease (e.g., 2.4.0-beta.1) is still < 2.4.0.
  if (a.prerelease && !b.prerelease) return false;
  return true;
}

export function detectCapabilities(
  family: BoardFamily,
  firmwareVersion: string,
  supportedCommands: readonly string[] = [],
): Capabilities {
  const cmdSet = new Set(supportedCommands);
  const hasCommands = cmdSet.size > 0;

  const check = (feature: keyof Capabilities, requiredCmd?: string): boolean => {
    const minFw = FEATURE_MIN_FIRMWARE[feature][family];
    if (!minFw) return false;
    const fwOk = firmwareVersion.trim().length > 0 ? isFirmwareAtLeast(firmwareVersion, minFw) : false;
    if (fwOk) return true;
    // If firmware string is missing (e.g., from backup JSON), fall back to command presence.
    if (!firmwareVersion.trim() && requiredCmd && hasCommands) {
      return cmdSet.has(requiredCmd);
    }
    return false;
  };

  return {
    sk20: check("sk20"),
    combos: check("combos", "combos.map"),
    autoshift: check("autoshift", "autoshift.timeout"),
    capsword: check("capsword", "capsword.timeout"),
  };
}

/** Codes 54108..54371 are unsupported on Raise 1 firmware. */
export function isRaise1UnsupportedCode(code: number): boolean {
  return code >= 54108 && code <= 54371;
}

export const BATTERY_STATUS_LABELS: Record<number, string> = {
  0: "Discharging",
  1: "Charging",
  2: "Full",
  3: "Read error",
  4: "Disconnected",
  255: "Fatal error",
};
