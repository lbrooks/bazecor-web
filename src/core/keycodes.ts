import { getLayoutOverrides, getSymbolOverrides } from "./layoutsData";
import type { DecodedKey, FunctionIconName } from "./types";

export const KEY_BLANK = 0;
export const KEY_UNSET_SUPERKEY = 1;
export const KEY_TRANSPARENT = 65535;

export const LAYER_LOCK_MIN = 17408;
export const LAYER_LOCK_MAX = 17417;
export const LAYER_SHIFT_MIN = 17450;
export const LAYER_SHIFT_MAX = 17459;
export const LAYER_MOVE_MIN = 17492;
export const LAYER_MOVE_MAX = 17501;

export const ONESHOT_MOD_MIN = 49153;
export const ONESHOT_MOD_MAX = 49160;
export const LAYER_ONESHOT_MIN = 49161;
export const LAYER_ONESHOT_MAX = 49168;

export const DUAL_MOD_MIN = 49169;
export const DUAL_MOD_BASES = [49169, 49425, 49681, 49937, 50705] as const; // Ctrl, Shift, Alt, OS, AltGr
export const DUAL_MOD_NAMES = ["Ctrl", "Shift", "Alt", "OS", "AltGr"] as const;
export const DUAL_ALTGR_MIN = 50705;
export const DUAL_ALTGR_MAX = 50960;

export const LAYER_DUAL_MIN = 51218;
export const LAYER_DUAL_MAX = 53265;

export const TAPDANCE_MIN = 53267;
export const TAPDANCE_MAX = 53330;
export const LEADER_MIN = 53283;
export const LEADER_MAX = 53290;

export const STENO_MIN = 53549;
const STENO_LABELS = [
  "FN", "N1", "N2", "N3", "N4", "N5", "N6", "S1", "S2", "TL", "KL", "PL", "WL", "HL",
  "RL", "A", "O", "ST1", "ST2", "RE1", "RE2", "PWR", "ST3", "ST4", "E", "U", "FR",
  "RR", "PR", "BR", "LR", "GR", "TR", "SR", "DR", "N7", "N8", "N9", "NA", "NB", "NC", "ZR",
];
export const STENO_MAX = STENO_MIN + STENO_LABELS.length - 1;

export const MACRO_MIN = 53852;
export const MACRO_MAX = 53979;
export const SUPERKEY_MIN = 53980;
export const SUPERKEY_MAX = 54107;

export const LENS_OVERLAY_KEY = 54112;
export const LENS_OVERLAY_TAP = 54113;
export const LENS_OVERLAY_HOLD = 54114;

export const AUTOSHIFT_MIN = 54115;
export const AUTOSHIFT_MAX = 54370;
export const CAPSWORD_CODE = 54371;

// Modifier bit masks per Bazecor db/utils.ts withModifiers().
export const MOD_CTRL = 256;
export const MOD_ALT = 512;
export const MOD_ALTGR = 1024;
export const MOD_SHIFT = 2048;
export const MOD_OS = 4096;

export interface ModifierFlags {
  ctrl: boolean;
  alt: boolean;
  altGr: boolean;
  shift: boolean;
  os: boolean;
}

export const BASE_LABELS: Readonly<Record<number, string>> = {
  4: "A", 5: "B", 6: "C", 7: "D", 8: "E", 9: "F", 10: "G", 11: "H", 12: "I", 13: "J",
  14: "K", 15: "L", 16: "M", 17: "N", 18: "O", 19: "P", 20: "Q", 21: "R", 22: "S", 23: "T",
  24: "U", 25: "V", 26: "W", 27: "X", 28: "Y", 29: "Z",
  30: "1", 31: "2", 32: "3", 33: "4", 34: "5", 35: "6", 36: "7", 37: "8", 38: "9", 39: "0",
  40: "ENTER", 41: "ESC", 42: "BACKSPACE", 43: "TAB", 44: "SPACE",
  45: "-", 46: "=", 47: "[", 48: "]", 49: "\\", 51: ";", 52: "'", 53: "`",
  54: ",", 55: ".", 56: "/", 57: "CAPS LOCK",
  58: "F1", 59: "F2", 60: "F3", 61: "F4", 62: "F5", 63: "F6",
  64: "F7", 65: "F8", 66: "F9", 67: "F10", 68: "F11", 69: "F12",
  70: "PRINT SCRN", 71: "SCROLL LCK", 72: "PAUSE", 73: "INSERT",
  74: "HOME", 75: "PAGE UP", 76: "DEL", 77: "END", 78: "PAGE DOWN",
  79: "→", 80: "←", 81: "↓", 82: "↑",
  100: "<>", 101: "MENU",
  104: "F13", 105: "F14", 106: "F15", 107: "F16", 108: "F17", 109: "F18",
  110: "F19", 111: "F20", 112: "F21", 113: "F22", 114: "F23", 115: "F24",
};

const TWO_LINE_LABELS: Readonly<Record<number, [string, string]>> = {
  224: ["LEFT", "CTRL"], 225: ["LEFT", "SHIFT"], 226: ["LEFT", "ALT"], 227: ["LEFT", "OS"],
  228: ["RIGHT", "CTRL"], 229: ["RIGHT", "SHIFT"], 230: ["ALT GR", ""], 231: ["RIGHT", "OS"],
  83: ["Num", "LOCK"], 84: ["Num", "/"], 85: ["Num", "*"], 86: ["Num", "-"], 87: ["Num", "+"],
  88: ["Num", "ENTER"], 89: ["Num", "1"], 90: ["Num", "2"], 91: ["Num", "3"], 92: ["Num", "4"],
  93: ["Num", "5"], 94: ["Num", "6"], 95: ["Num", "7"], 96: ["Num", "8"], 97: ["Num", "9"],
  98: ["Num", "0"], 99: ["Num", "."],
  20481: ["Mouse", "UP"], 20482: ["Mouse", "DOWN"], 20484: ["Mouse", "LEFT"], 20488: ["Mouse", "RIGHT"],
  20497: ["M.Wheel", "UP"], 20498: ["M.Wheel", "DOWN"], 20500: ["M.Wheel", "LEFT"], 20504: ["M.Wheel", "RIGHT"],
  20545: ["M.Btn", "LEFT"], 20546: ["M.Btn", "RIGHT"], 20548: ["M.Btn", "MIDDLE"],
  20552: ["M.Btn", "BACK"], 20560: ["M.Btn", "FORW."],
  20576: ["M.Warp", "END"], 20517: ["M.Warp", "NW"], 20518: ["M.Warp", "SW"],
  20521: ["M.Warp", "NE"], 20522: ["M.Warp", "SE"],
  17152: ["LED", "NEXT"], 17153: ["LED", "PREV."], 17154: ["LED", "TOGGLE"],
  53591: ["SCadet", "ENABLE"], 53592: ["SCadet", "DISABLE"],
  54108: ["BATT.", "LEVEL"], 54109: ["BLUET.", "PAIR."], 54111: ["ENERGY", "STATUS"],
  54112: ["LENS", "SK-LENS"], 54113: ["LENS", "TAP"], 54114: ["LENS", "HOLD"],
  54371: ["CAPS", "WORD"],
};

const ONE_SHOT_MOD_NAMES: Readonly<Record<number, string>> = {
  49153: "Ctrl", 49154: "Shift", 49155: "Alt", 49156: "OS",
  49157: "Ctrl", 49158: "Shift", 49159: "AltGr", 49160: "OS",
};

const FUNCTION_ICONS: Readonly<Record<number, FunctionIconName>> = {
  19682: "mute", 23785: "vol-up", 23786: "vol-down", 22733: "play-pause",
  22709: "next", 22710: "prev", 22711: "stop", 22712: "eject", 22713: "shuffle",
  18552: "camera", 18834: "calculator", 23663: "bright-up", 23664: "bright-down",
  20865: "power-off", 20866: "sleep",
};

const FUNCTION_LABELS: Readonly<Record<number, string>> = {
  19682: "Mute", 23785: "Vol +", 23786: "Vol -", 22733: "Play/Pause",
  22709: "Next", 22710: "Prev", 22711: "Stop", 22712: "Eject", 22713: "Shuffle",
  18552: "Camera", 18834: "Calc", 23663: "Bright +", 23664: "Bright -",
  20865: "Power", 20866: "Sleep",
};

function modBitsToArray(modByte: number): string[] {
  const mods: string[] = [];
  if (modByte & 0x01) mods.push("Ctrl");
  if (modByte & 0x02) mods.push("Alt");
  if (modByte & 0x04) mods.push("AltGr");
  if (modByte & 0x08) mods.push("Shift");
  if (modByte & 0x10) mods.push("OS");
  return mods;
}

function baseLabelFor(code: number, layout: Readonly<Record<number, string>>): string {
  const twoLine = TWO_LINE_LABELS[code];
  if (layout[code]) return twoLine ? `${twoLine[0]} ${layout[code]}` : layout[code];
  if (BASE_LABELS[code] !== undefined) return BASE_LABELS[code];
  if (twoLine) return twoLine[1] ? `${twoLine[0]} ${twoLine[1]}` : twoLine[0];
  return "";
}

export function decodeKey(
  code: number,
  languageId = "en-US",
  layerNames: readonly string[] = [],
  macroNames: readonly string[] = [],
  superkeyNames: readonly string[] = [],
): DecodedKey {
  if (code === 0) return { primary: "", hold: "" };
  if (code === 1 || code === 65535) return { primary: "TRANS", hold: "" };

  const layout = getLayoutOverrides(languageId);
  const symbols = getSymbolOverrides(languageId);

  const twoLine = TWO_LINE_LABELS[code];
  if (layout[code]) {
    return twoLine ? { primary: twoLine[0], subtitle: layout[code], hold: "" } : { primary: layout[code], hold: "" };
  }
  if (BASE_LABELS[code] !== undefined) return { primary: BASE_LABELS[code], hold: "" };
  if (twoLine) return twoLine[1] ? { primary: twoLine[0], subtitle: twoLine[1], hold: "" } : { primary: twoLine[0], hold: "" };
  if (ONE_SHOT_MOD_NAMES[code]) return { primary: ONE_SHOT_MOD_NAMES[code], hold: "1shot" };
  if (FUNCTION_ICONS[code]) return { primary: FUNCTION_LABELS[code] ?? "", hold: "", icon: FUNCTION_ICONS[code] };

  if (code >= LAYER_LOCK_MIN && code <= LAYER_LOCK_MAX) {
    return { primary: `${code - LAYER_LOCK_MIN + 1}`, hold: "lock", holdIcon: "lock" };
  }
  if (code >= LAYER_SHIFT_MIN && code <= LAYER_SHIFT_MAX) {
    return { primary: `${code - LAYER_SHIFT_MIN + 1}`, hold: "shift", holdIcon: "shift" };
  }
  if (code >= LAYER_MOVE_MIN && code <= LAYER_MOVE_MAX) {
    return { primary: `${code - LAYER_MOVE_MIN + 1}`, hold: "move", holdIcon: "lock" };
  }
  if (code >= LAYER_ONESHOT_MIN && code <= LAYER_ONESHOT_MAX) {
    return { primary: `${code - LAYER_ONESHOT_MIN + 1}`, hold: "1shot", holdIcon: "oneshot" };
  }
  if (code >= LAYER_DUAL_MIN && code <= LAYER_DUAL_MAX) {
    const layerIdx = Math.trunc((code - LAYER_DUAL_MIN) / 256);
    const tapLabel = baseLabelFor((code - LAYER_DUAL_MIN) % 256, layout);
    const name = layerNames[layerIdx] || `L${layerIdx + 1}`;
    return { primary: tapLabel || name, hold: name };
  }

  if (code >= DUAL_MOD_MIN && code <= 50192) {
    const modName = DUAL_MOD_NAMES[(code - DUAL_MOD_MIN) >> 8] ?? "Mod";
    return { primary: baseLabelFor((code - DUAL_MOD_MIN) % 256, layout) || modName, hold: modName };
  }
  if (code >= DUAL_ALTGR_MIN && code <= DUAL_ALTGR_MAX) {
    return { primary: baseLabelFor(code - DUAL_ALTGR_MIN, layout) || "AltGr", hold: "AltGr" };
  }

  if (code >= SUPERKEY_MIN && code <= SUPERKEY_MAX) {
    const idx = code - SUPERKEY_MIN;
    const name = superkeyNames[idx]?.trim();
    return name ? { primary: "SK", subtitle: name, hold: "" } : { primary: `SK${idx + 1}`, hold: "" };
  }

  if (code >= AUTOSHIFT_MIN && code <= AUTOSHIFT_MAX) {
    const base = baseLabelFor(code - AUTOSHIFT_MIN, layout);
    return { primary: "SHIFT", subtitle: base || `#${code - AUTOSHIFT_MIN}`, hold: "" };
  }

  if (code >= MACRO_MIN && code <= MACRO_MAX) {
    const idx = code - MACRO_MIN;
    return { primary: "MACRO", subtitle: macroNames[idx]?.trim() || `${idx + 1}`, hold: "" };
  }

  if (code >= STENO_MIN && code <= STENO_MAX) {
    return { primary: "Steno", subtitle: STENO_LABELS[code - STENO_MIN], hold: "" };
  }
  if (code >= LEADER_MIN && code <= LEADER_MAX) {
    return { primary: "Leader", subtitle: `#${code - LEADER_MIN}`, hold: "" };
  }
  if (code >= TAPDANCE_MIN && code <= TAPDANCE_MAX) {
    return { primary: "TAPD", subtitle: `${code - TAPDANCE_MIN}`, hold: "" };
  }

  const modFlags = (code >> 8) & 0xff;
  const baseCode = code & 0xff;
  if (modFlags !== 0) {
    if (symbols[code]) return { primary: symbols[code], hold: "" };
    const baseLabel = baseLabelFor(baseCode, layout);
    if (baseLabel) return { primary: baseLabel, hold: "", modifiers: modBitsToArray(modFlags) };
  }

  return { primary: `#${code}`, hold: "" };
}

export function formatKeySummary(
  code: number,
  languageId = "en-US",
  layerNames: readonly string[] = [],
  macroNames: readonly string[] = [],
  superkeyNames: readonly string[] = [],
): string {
  if (code === 0) return "No Key";
  if (code === 65535 || code === 1) return "Transparent";
  const d = decodeKey(code, languageId, layerNames, macroNames, superkeyNames);
  const modPrefix = d.modifiers?.length ? `${d.modifiers.join("+")}+` : "";
  const core = d.subtitle ? `${d.primary} ${d.subtitle}` : d.primary || `#${code}`;
  if (d.hold) return `${modPrefix}${core} (Hold: ${d.hold})`;
  return `${modPrefix}${core}`;
}

// --- Encoders ---

export function extractModifiers(code: number): ModifierFlags {
  if (code <= 0 || code >= 8192) {
    return { ctrl: false, alt: false, altGr: false, shift: false, os: false };
  }
  return {
    ctrl: (code & MOD_CTRL) !== 0,
    alt: (code & MOD_ALT) !== 0,
    altGr: (code & MOD_ALTGR) !== 0,
    shift: (code & MOD_SHIFT) !== 0,
    os: (code & MOD_OS) !== 0,
  };
}

export function encodeModifiedKey(baseHid: number, mods: ModifierFlags): number {
  const hid = baseHid & 0xff;
  let result = hid;
  if (mods.ctrl) result |= MOD_CTRL;
  if (mods.alt) result |= MOD_ALT;
  if (mods.altGr) result |= MOD_ALTGR;
  if (mods.shift) result |= MOD_SHIFT;
  if (mods.os) result |= MOD_OS;
  return result;
}

export function encodeDualUseModifier(baseHid: number, modSlot: 0 | 1 | 2 | 3 | 4): number {
  return DUAL_MOD_BASES[modSlot] + (baseHid & 0xff);
}

export function encodeDualUseLayer(baseHid: number, layerIdx: number): number {
  const clamped = Math.max(0, Math.min(7, layerIdx));
  return LAYER_DUAL_MIN + clamped * 256 + (baseHid & 0xff);
}

export function isAutoshiftEligible(hid: number): boolean {
  return hid >= 4 && hid <= 56;
}

export function encodeAutoshift(hid: number): number {
  return AUTOSHIFT_MIN + (hid & 0xff);
}

export function isAutoshiftCode(code: number): boolean {
  return code >= AUTOSHIFT_MIN && code <= AUTOSHIFT_MAX;
}

export function encodeLayerKey(kind: "lock" | "shift" | "move" | "oneshot", layerIdx: number): number {
  const clamped = Math.max(0, Math.min(kind === "oneshot" ? 7 : 9, layerIdx));
  if (kind === "lock") return LAYER_LOCK_MIN + clamped;
  if (kind === "shift") return LAYER_SHIFT_MIN + clamped;
  if (kind === "move") return LAYER_MOVE_MIN + clamped;
  return LAYER_ONESHOT_MIN + clamped;
}

export function encodeMacro(index: number): number {
  return MACRO_MIN + Math.max(0, Math.min(127, index));
}

export function encodeSuperkey(index: number): number {
  return SUPERKEY_MIN + Math.max(0, Math.min(127, index));
}

export function isModifierKey(code: number): boolean {
  const base = code & 0xff;
  return code < 0x2000 && base >= 224 && base <= 231;
}

export function isLayerKey(code: number): boolean {
  return (
    (code >= LAYER_LOCK_MIN && code <= LAYER_LOCK_MAX) ||
    (code >= LAYER_SHIFT_MIN && code <= LAYER_SHIFT_MAX) ||
    (code >= LAYER_MOVE_MIN && code <= LAYER_MOVE_MAX)
  );
}

export function superkeyIndexOf(code: number): number | null {
  if (code >= SUPERKEY_MIN && code <= SUPERKEY_MAX) return code - SUPERKEY_MIN;
  return null;
}

// --- Picker sections ---

export interface KeyPickerSection {
  readonly id: string;
  readonly label: string;
  readonly codes: readonly number[];
  readonly hideOnRaise1?: boolean;
}

const range = (start: number, end: number) =>
  Array.from({ length: end - start + 1 }, (_, i) => start + i);

export const KEY_PICKER_SECTIONS: readonly KeyPickerSection[] = [
  {
    id: "letters",
    label: "Letters & Digits",
    codes: [...range(4, 29), ...range(30, 39)],
  },
  {
    id: "symbols",
    label: "Punctuation",
    codes: [
      45, 46, 47, 48, 49, 51, 52, 53, 54, 55, 56, 100,
      // Common US shifted symbols (localized by selected keyboard language)
      2078, 2079, 2080, 2081, 2082, 2083, 2084, 2085, 2086, 2087,
      2093, 2094, 2095, 2096, 2097, 2099, 2100, 2101, 2102, 2103, 2104,
    ],
  },
  {
    id: "nav",
    label: "Modifiers & Nav",
    codes: [
      41, 43, 57, 44, 40, 42, 76, 73, 74, 77, 75, 78,
      82, 81, 80, 79, 101, 70, 71, 72,
      224, 225, 226, 227, 228, 229, 230, 231,
      ...range(49153, 49160),
    ],
  },
  {
    id: "function",
    label: "Function Keys",
    codes: [...range(58, 69), ...range(104, 115)],
  },
  {
    id: "numpad",
    label: "Numpad",
    codes: range(83, 99),
  },
  {
    id: "layers",
    label: "Layers",
    codes: [
      ...range(LAYER_SHIFT_MIN, LAYER_SHIFT_MAX),
      ...range(LAYER_LOCK_MIN, LAYER_LOCK_MAX),
      ...range(LAYER_MOVE_MIN, LAYER_MOVE_MAX),
      ...range(LAYER_ONESHOT_MIN, LAYER_ONESHOT_MAX),
    ],
  },
  {
    id: "media",
    label: "Media & System",
    codes: [
      19682, 23785, 23786, 22733, 22709, 22710, 22711, 22712, 22713,
      23663, 23664, 18552, 18834, 20865, 20866,
    ],
  },
  {
    id: "mouse",
    label: "Mouse",
    codes: [
      20481, 20482, 20484, 20488,
      20497, 20498, 20500, 20504,
      20545, 20546, 20548, 20552, 20560,
      20517, 20521, 20518, 20522, 20576,
    ],
  },
  {
    id: "special",
    label: "LED & Special",
    codes: [
      17152, 17153, 17154,
      54371, 54108, 54109, 54111,
      53591, 53592,
      KEY_BLANK, KEY_TRANSPARENT,
    ],
  },
];

// ASCII -> USB HID + shift flag helper for quick macro text expansion.
const ASCII_TO_HID: Readonly<Record<string, [number, boolean]>> = {
  a: [4, false], b: [5, false], c: [6, false], d: [7, false], e: [8, false],
  f: [9, false], g: [10, false], h: [11, false], i: [12, false], j: [13, false],
  k: [14, false], l: [15, false], m: [16, false], n: [17, false], o: [18, false],
  p: [19, false], q: [20, false], r: [21, false], s: [22, false], t: [23, false],
  u: [24, false], v: [25, false], w: [26, false], x: [27, false], y: [28, false],
  z: [29, false],
  "1": [30, false], "2": [31, false], "3": [32, false], "4": [33, false], "5": [34, false],
  "6": [35, false], "7": [36, false], "8": [37, false], "9": [38, false], "0": [39, false],
  "!": [30, true], "@": [31, true], "#": [32, true], "$": [33, true], "%": [34, true],
  "^": [35, true], "&": [36, true], "*": [37, true], "(": [38, true], ")": [39, true],
  "\n": [40, false], "\t": [43, false], " ": [44, false],
  "-": [45, false], "_": [45, true], "=": [46, false], "+": [46, true],
  "[": [47, false], "{": [47, true], "]": [48, false], "}": [48, true],
  "\\": [49, false], "|": [49, true], ";": [51, false], ":": [51, true],
  "'": [52, false], '"': [52, true], "`": [53, false], "~": [53, true],
  ",": [54, false], "<": [54, true], ".": [55, false], ">": [55, true],
  "/": [56, false], "?": [56, true],
};

export function textToHidMapping(ch: string): [number, boolean] | null {
  if (ASCII_TO_HID[ch]) return ASCII_TO_HID[ch];
  const lower = ch.toLowerCase();
  if (lower >= "a" && lower <= "z" && ASCII_TO_HID[lower]) {
    return [ASCII_TO_HID[lower][0], true];
  }
  return null;
}
