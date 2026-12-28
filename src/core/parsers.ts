import {
  getHardwareSpec,
  detectCapabilities,
  identifyBoard,
  isRaise1UnsupportedCode,
} from "./hardware";
import {
  KEY_BLANK,
  KEY_TRANSPARENT,
  KEY_UNSET_SUPERKEY,
  LENS_OVERLAY_HOLD,
  LENS_OVERLAY_KEY,
  LENS_OVERLAY_TAP,
  SUPERKEY_MAX,
  SUPERKEY_MIN,
  isLayerKey,
  isModifierKey,
  textToHidMapping,
} from "./keycodes";
import type {
  BazecorBackupFile,
  BoardId,
  ComboRecord,
  KeyboardSettings,
  KeyboardState,
  MacroAction,
  MacroActionType,
  MacroRecord,
  NeuronMetadata,
  RGBColor,
  SuperkeyActions,
  SuperkeyRecord,
} from "./types";

// --- Palette & Color Conversions ---

export const PALETTE_COLORS = 16;

export function rgb2w(color: RGBColor): { r: number; g: number; b: number; w: number } {
  const r = clampByte(color.r);
  const g = clampByte(color.g);
  const b = clampByte(color.b);
  const w = Math.min(r, g, b);
  return { r: r - w, g: g - w, b: b - w, w };
}

export function rgbw2b(color: { r: number; g: number; b: number; w: number }): RGBColor {
  return {
    r: clampByte(color.r + color.w),
    g: clampByte(color.g + color.w),
    b: clampByte(color.b + color.w),
  };
}

function clampByte(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(255, Math.round(n)));
}

export function rgbToHex(color: RGBColor): string {
  const hex = (v: number) => clampByte(v).toString(16).padStart(2, "0");
  return `#${hex(color.r)}${hex(color.g)}${hex(color.b)}`;
}

export function hexToRgb(hex: string): RGBColor {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16) || 0,
      g: parseInt(clean[1] + clean[1], 16) || 0,
      b: parseInt(clean[2] + clean[2], 16) || 0,
    };
  }
  return {
    r: parseInt(clean.slice(0, 2), 16) || 0,
    g: parseInt(clean.slice(2, 4), 16) || 0,
    b: parseInt(clean.slice(4, 6), 16) || 0,
  };
}

export function parsePaletteRaw(raw: string, isRGBW?: boolean): RGBColor[] {
  const tokens = raw
    .trim()
    .split(/\s+/)
    .filter((v) => v.length > 0)
    .map((v) => parseInt(v, 10));

  const effectiveRGBW =
    isRGBW !== undefined ? isRGBW : tokens.length === PALETTE_COLORS * 4;
  const stride = effectiveRGBW ? 4 : 3;

  const colors: RGBColor[] = [];
  for (let i = 0; i < PALETTE_COLORS; i++) {
    const base = i * stride;
    if (base + stride - 1 < tokens.length) {
      if (effectiveRGBW) {
        colors.push(
          rgbw2b({
            r: tokens[base] ?? 0,
            g: tokens[base + 1] ?? 0,
            b: tokens[base + 2] ?? 0,
            w: tokens[base + 3] ?? 0,
          }),
        );
      } else {
        colors.push({
          r: clampByte(tokens[base] ?? 0),
          g: clampByte(tokens[base + 1] ?? 0),
          b: clampByte(tokens[base + 2] ?? 0),
        });
      }
    } else {
      colors.push({ r: 0, g: 0, b: 0 });
    }
  }
  return colors;
}

export function serializePalette(colors: readonly RGBColor[], targetRGBW: boolean): string {
  const padded: RGBColor[] = [];
  for (let i = 0; i < PALETTE_COLORS; i++) {
    padded.push(colors[i] ?? { r: 0, g: 0, b: 0 });
  }
  return padded
    .flatMap((c) => {
      if (!targetRGBW) return [clampByte(c.r), clampByte(c.g), clampByte(c.b)];
      const w = rgb2w(c);
      return [w.r, w.g, w.b, w.w];
    })
    .join(" ");
}

/**
 * Ensures `palette` contains the exact value count expected by the target board:
 * 64 ints for RGBW (Defy, Raise 2) or 48 ints for RGB (Raise 1, Sonsei).
 * Sending the wrong count hangs real keyboard firmware.
 */
export function fitPaletteToFormat(palette: string, targetRGBW: boolean): string {
  const tokens = palette
    .trim()
    .split(/\s+/)
    .filter((v) => v.length > 0);
  const isRGBW = tokens.length === PALETTE_COLORS * 4;
  const isRGB = tokens.length === PALETTE_COLORS * 3;
  if ((!isRGBW && !isRGB) || isRGBW === targetRGBW) {
    return tokens.join(" ");
  }
  const parsed = parsePaletteRaw(palette, isRGBW);
  return serializePalette(parsed, targetRGBW);
}

// --- Keymap & Colormap ---

export function parseIntArray(raw: string, expectedLength?: number, fillValue = 0): number[] {
  const nums = raw
    .trim()
    .split(/\s+/)
    .filter((v) => v.length > 0)
    .map((v) => {
      const n = parseInt(v, 10);
      return Number.isFinite(n) ? n : fillValue;
    });
  if (expectedLength === undefined) return nums;
  if (nums.length >= expectedLength) return nums.slice(0, expectedLength);
  return nums.concat(Array<number>(expectedLength - nums.length).fill(fillValue));
}

export function parseKeymapRaw(raw: string, expectedLength: number): number[] {
  return parseIntArray(raw, expectedLength, KEY_BLANK);
}

export function serializeKeymap(keymap: readonly number[], boardIsRaise1 = false): string {
  if (!boardIsRaise1) return keymap.join(" ");
  return keymap.map((code) => (isRaise1UnsupportedCode(code) ? KEY_BLANK : code)).join(" ");
}

export function parseColormapRaw(raw: string, expectedLength: number): number[] {
  return parseIntArray(raw, expectedLength, 15).map((v) =>
    Math.max(0, Math.min(PALETTE_COLORS - 1, v)),
  );
}

export function serializeColormap(colormap: readonly number[]): string {
  return colormap.map((v) => Math.max(0, Math.min(PALETTE_COLORS - 1, v))).join(" ");
}

// --- Superkeys ---

export const EMPTY_SUPERKEYS_FILL_LENGTH = 512;

export function parseSuperkeysRaw(raw: string, storedNames: readonly string[] = []): SuperkeyRecord[] {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "0" || trimmed === "0 0") return [];

  const tokens = trimmed
    .split(/\s+/)
    .filter((v) => v.length > 0)
    .map(Number);

  if (tokens.length === 0 || tokens.every((n) => n === 65535 || Number.isNaN(n))) {
    return [];
  }

  const rawGroups: number[][] = [];
  let current: number[] = [];

  for (const val of tokens) {
    if (val === 0) {
      if (current.length === 0) {
        break;
      }
      rawGroups.push(current);
      current = [];
    } else if (val === 65535) {
      if (current.length > 0) {
        rawGroups.push(current);
        current = [];
      }
      break;
    } else if (Number.isFinite(val)) {
      current.push(val);
    }
  }
  if (current.length > 0) {
    rawGroups.push(current);
  }

  // Guard against malformed / empty first entry (matching Bazecor parser).
  if (rawGroups.length === 0 || rawGroups[0].length === 0 || rawGroups[0].length > 5) {
    return [];
  }

  return rawGroups.map((group, idx) => makeSuperkeyRecord(idx, group, storedNames[idx]));
}

function makeSuperkeyRecord(id: number, rawActions: number[], name?: string): SuperkeyRecord {
  const padded: SuperkeyActions = [
    rawActions[0] ?? KEY_UNSET_SUPERKEY,
    rawActions[1] ?? KEY_UNSET_SUPERKEY,
    rawActions[2] ?? KEY_UNSET_SUPERKEY,
    rawActions[3] ?? KEY_UNSET_SUPERKEY,
    rawActions[4] ?? KEY_UNSET_SUPERKEY,
  ];
  return {
    id,
    name: name ?? "",
    actions: padded.map((act) => (act === 0 ? KEY_UNSET_SUPERKEY : act)) as SuperkeyActions,
  };
}

export function serializeSuperkeys(superkeys: readonly SuperkeyRecord[], boardIsRaise1 = false): string {
  if (superkeys.length === 0) {
    return Array<string>(EMPTY_SUPERKEYS_FILL_LENGTH).fill("65535").join(" ");
  }

  const out: number[] = [];
  for (const sk of superkeys) {
    for (let i = 0; i < 5; i++) {
      let act = sk.actions[i];
      if (!act || act === 0 || !Number.isFinite(act)) {
        act = KEY_UNSET_SUPERKEY;
      } else if (boardIsRaise1 && isRaise1UnsupportedCode(act)) {
        act = KEY_UNSET_SUPERKEY;
      }
      out.push(act);
    }
    out.push(0);
  }
  out.push(0);
  return out.join(" ");
}

// --- Macros ---

export function parseMacrosMemory(raw: string | undefined, fallback: number): number {
  const trimmed = raw?.trim() ?? "";
  if (!/^\d+$/.test(trimmed)) return fallback;
  const parsed = parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || parsed < 64) return fallback;
  return parsed;
}

export function parseMacrosRaw(raw: string, storedNames: readonly string[] = []): MacroRecord[] {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "0" || trimmed === "0 0") return [];

  const allTokens = trimmed
    .split(/\s+/)
    .filter((v) => v.length > 0)
    .map(Number);

  if (allTokens.length === 0 || allTokens.every((n) => n === 255 || Number.isNaN(n))) {
    return [];
  }

  // Stop at the list terminator "0 0" (after the per-macro "0" is consumed, the
  // next outer-loop token being 0 marks the end of the macro list).
  const macros: MacroRecord[] = [];
  let iter = 0;

  while (iter < allTokens.length) {
    if (allTokens[iter] === 0 || allTokens[iter] === 255 || Number.isNaN(allTokens[iter])) {
      break;
    }

    const actions: MacroAction[] = [];
    while (iter < allTokens.length) {
      const type = allTokens[iter];
      if (type === 0 || type === 255) break;

      if (type === 1) {
        if (iter + 4 >= allTokens.length) {
          iter = allTokens.length;
          break;
        }
        const k0 = (allTokens[iter + 1] << 8) + allTokens[iter + 2];
        const k1 = (allTokens[iter + 3] << 8) + allTokens[iter + 4];
        if (Number.isFinite(k0) && Number.isFinite(k1)) {
          actions.push({ type: 1, keyCode: [k0, k1] });
        }
        iter += 5;
      } else if (type >= 2 && type <= 5) {
        if (iter + 2 >= allTokens.length) {
          iter = allTokens.length;
          break;
        }
        const k = (allTokens[iter + 1] << 8) + allTokens[iter + 2];
        if (Number.isFinite(k)) {
          actions.push({ type: type as MacroActionType, keyCode: k });
        }
        iter += 3;
      } else if (type >= 6 && type <= 8) {
        if (iter + 1 >= allTokens.length) {
          iter = allTokens.length;
          break;
        }
        const k = allTokens[iter + 1];
        if (Number.isFinite(k)) {
          actions.push({ type: type as MacroActionType, keyCode: k });
        }
        iter += 2;
      } else {
        // Unknown opcode: advance by 1 to avoid infinite loop.
        iter += 1;
      }
    }

    if (actions.length > 0) {
      macros.push({
        id: macros.length,
        name: storedNames[macros.length] ?? "",
        actions,
      });
    }

    if (iter < allTokens.length && allTokens[iter] === 0) {
      iter += 1;
    } else {
      break;
    }
  }

  return macros;
}

export function encodeMacroAction(action: MacroAction): number[] {
  if (action.type === 1) {
    const pair = Array.isArray(action.keyCode) ? action.keyCode : [0, 0];
    const k0 = Math.max(0, Math.min(65535, Math.round(pair[0] ?? 0)));
    const k1 = Math.max(0, Math.min(65535, Math.round(pair[1] ?? 0)));
    return [1, (k0 >> 8) & 0xff, k0 & 0xff, (k1 >> 8) & 0xff, k1 & 0xff];
  }
  const val = Array.isArray(action.keyCode) ? action.keyCode[0] ?? 0 : action.keyCode;
  if (action.type >= 2 && action.type <= 5) {
    const k = Math.max(0, Math.min(65535, Math.round(val)));
    return [action.type, (k >> 8) & 0xff, k & 0xff];
  }
  return [action.type, Math.max(0, Math.min(255, Math.round(val)))];
}

export function serializeMacros(macros: readonly MacroRecord[], tMem = 2048): string {
  if (macros.length === 0) {
    return Array<string>(tMem).fill("255").join(" ");
  }
  const bytes: number[] = [];
  for (const macro of macros) {
    for (const action of macro.actions) {
      bytes.push(...encodeMacroAction(action));
    }
    bytes.push(0);
  }
  bytes.push(0);
  return bytes.join(" ");
}

export function measureMacrosBytes(macros: readonly MacroRecord[]): number {
  if (macros.length === 0) return 0;
  let total = 1; // trailing list terminator 0
  for (const macro of macros) {
    for (const action of macro.actions) {
      if (action.type === 1) total += 5;
      else if (action.type >= 2 && action.type <= 5) total += 3;
      else total += 2;
    }
    total += 1; // per-macro terminator 0
  }
  return total;
}

/** Converts an ASCII string into macro opcode 6/7/8 actions matching Bazecor's wire format. */
export function textToMacroActions(text: string): { actions: MacroAction[]; skipped: string[] } {
  const actions: MacroAction[] = [];
  const skipped: string[] = [];
  const RSHIFT_HID = 229;

  for (const ch of text) {
    const mapped = textToHidMapping(ch);
    if (!mapped) {
      skipped.push(ch);
      continue;
    }
    const [hid, shift] = mapped;
    if (shift) {
      actions.push({ type: 6, keyCode: RSHIFT_HID });
      actions.push({ type: 8, keyCode: hid });
      actions.push({ type: 7, keyCode: RSHIFT_HID });
    } else {
      actions.push({ type: 8, keyCode: hid });
    }
  }
  return { actions, skipped };
}

// --- Combos ---

export const MAX_COMBOS = 32;
export const MIN_COMBO_MEMBERS = 2;
export const MAX_COMBO_MEMBERS = 6;
export const LEGACY_MAX_COMBO_MEMBERS = 4;
export const COMBO_POSITION_UNUSED = 255;
export const COMBO_FLAG_ENABLED = 0x01;
export const COMBOS_FIELDS = MAX_COMBO_MEMBERS + 3; // 9
export const LEGACY_COMBOS_FIELDS = LEGACY_MAX_COMBO_MEMBERS + 3; // 7
export const COMBOS_WIRE_LENGTH = 1 + MAX_COMBOS * COMBOS_FIELDS; // 289
export const LEGACY_COMBOS_WIRE_LENGTH = 1 + MAX_COMBOS * LEGACY_COMBOS_FIELDS; // 225

export function isLegacyCombosReply(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const tokens = trimmed.split(/\s+/);
  return tokens.length === LEGACY_COMBOS_WIRE_LENGTH;
}

export function upgradeLegacyCombosReply(raw: string): string {
  const nums = raw
    .trim()
    .split(/\s+/)
    .map((v) => parseInt(v, 10));
  if (nums.length !== LEGACY_COMBOS_WIRE_LENGTH) return raw;
  const count = Math.max(0, Math.min(MAX_COMBOS, nums[0] || 0));
  const out: number[] = [count];
  for (let i = 0; i < MAX_COMBOS; i++) {
    const base = 1 + i * LEGACY_COMBOS_FIELDS;
    const p0 = nums[base] ?? COMBO_POSITION_UNUSED;
    const p1 = nums[base + 1] ?? COMBO_POSITION_UNUSED;
    const p2 = nums[base + 2] ?? COMBO_POSITION_UNUSED;
    const p3 = nums[base + 3] ?? COMBO_POSITION_UNUSED;
    const rawLayer = nums[base + 4] ?? 0;
    const layer = rawLayer === 255 ? 0 : Math.max(0, Math.min(9, rawLayer));
    const flags = nums[base + 5] ?? 0;
    const action = nums[base + 6] ?? 0;
    out.push(p0, p1, p2, p3, COMBO_POSITION_UNUSED, COMBO_POSITION_UNUSED, layer, flags, action);
  }
  return out.join(" ");
}

export function parseCombosRaw(
  raw: string,
  storedNames: readonly string[] = [],
): { combos: ComboRecord[]; isLegacy: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) return { combos: [], isLegacy: false };

  const isLegacy = isLegacyCombosReply(trimmed);
  const effectiveRaw = isLegacy ? upgradeLegacyCombosReply(trimmed) : trimmed;
  const nums = effectiveRaw
    .split(/\s+/)
    .filter((v) => v.length > 0)
    .map((v) => parseInt(v, 10));

  if (nums.length < 1 + COMBOS_FIELDS) return { combos: [], isLegacy };
  const count = Math.max(0, Math.min(MAX_COMBOS, nums[0] || 0));
  const combos: ComboRecord[] = [];

  for (let i = 0; i < count; i++) {
    const base = 1 + i * COMBOS_FIELDS;
    if (base + COMBOS_FIELDS > nums.length) break;
    const positions: number[] = [];
    for (let j = 0; j < MAX_COMBO_MEMBERS; j++) {
      const p = nums[base + j];
      if (Number.isFinite(p) && p !== COMBO_POSITION_UNUSED) {
        positions.push(p);
      }
    }
    const layer = Math.max(0, Math.min(9, nums[base + 6] ?? 0));
    const flags = nums[base + 7] ?? 0;
    const action = nums[base + 8] ?? 0;
    combos.push({
      id: i,
      name: storedNames[i] ?? "",
      positions,
      layer,
      enabled: (flags & COMBO_FLAG_ENABLED) !== 0,
      action,
    });
  }

  return { combos, isLegacy };
}

export function serializeCombos(combos: readonly ComboRecord[]): string {
  const active = combos.slice(0, MAX_COMBOS);
  const out: number[] = [active.length];

  for (let i = 0; i < MAX_COMBOS; i++) {
    const combo = active[i];
    if (!combo) {
      out.push(
        COMBO_POSITION_UNUSED,
        COMBO_POSITION_UNUSED,
        COMBO_POSITION_UNUSED,
        COMBO_POSITION_UNUSED,
        COMBO_POSITION_UNUSED,
        COMBO_POSITION_UNUSED,
        0,
        0,
        0,
      );
      continue;
    }
    const positions = combo.positions.slice(0, MAX_COMBO_MEMBERS);
    for (let j = 0; j < MAX_COMBO_MEMBERS; j++) {
      out.push(positions[j] ?? COMBO_POSITION_UNUSED);
    }
    out.push(
      Math.max(0, Math.min(9, combo.layer)),
      combo.enabled ? COMBO_FLAG_ENABLED : 0,
      Math.max(0, Math.min(65535, combo.action)),
    );
  }
  return out.join(" ");
}

export function isQukeySuperkey(sk?: SuperkeyRecord): boolean {
  if (!sk) return false;
  const [tap, hold, tapHold, twoTap, twoTapHold] = sk.actions;
  const isSet = (c: number) => c !== 0 && c !== 1 && c !== 65535;
  if (!isSet(tap) || !isSet(hold)) return false;
  if (isSet(tapHold) || isSet(twoTap) || isSet(twoTapHold)) return false;
  return isModifierKey(hold) || isLayerKey(hold);
}

export function comboBreakReason(
  keyCode: number,
  superkeys: readonly SuperkeyRecord[],
): string | null {
  if (keyCode === LENS_OVERLAY_KEY || keyCode === LENS_OVERLAY_TAP || keyCode === LENS_OVERLAY_HOLD) {
    return "Lens overlay key breaks combos on this firmware.";
  }
  if (keyCode >= SUPERKEY_MIN && keyCode <= SUPERKEY_MAX) {
    const idx = keyCode - SUPERKEY_MIN;
    const sk = superkeys[idx];
    if (!isQukeySuperkey(sk)) {
      return `Superkey #${idx + 1} is not Qukey-compatible (must be Tap + Hold modifier/layer only).`;
    }
  }
  return null;
}

export function findDuplicateCombos(combos: readonly ComboRecord[]): Set<number> {
  const seen = new Map<string, number>();
  const duplicates = new Set<number>();

  for (let i = 0; i < combos.length; i++) {
    const c = combos[i];
    if (!c.enabled || c.positions.length < MIN_COMBO_MEMBERS) continue;
    const sig = `${c.layer}:${[...c.positions].sort((a, b) => a - b).join(",")}`;
    const firstIdx = seen.get(sig);
    if (firstIdx !== undefined) {
      duplicates.add(firstIdx);
      duplicates.add(i);
    } else {
      seen.set(sig, i);
    }
  }
  return duplicates;
}

// --- Settings Helpers ---

export function createDefaultSettings(): KeyboardSettings {
  return {
    defaultLayer: 0,
    onlyCustom: true,

    ledBrightness: 153,
    ledBrightnessWireless: 125,
    ledBrightnessUG: 153,
    ledBrightnessUGWireless: 125,
    ledFade: 0,

    idleLedsTimeLimit: 300,
    idleLedsWireless: 300,
    idleLedsTrueSleep: false,
    idleLedsTrueSleepTime: 0,

    qukeysHoldTimeout: 250,
    qukeysOverlapThreshold: 80,
    qukeysMinimumHoldTime: 50,
    qukeysMinimumPriorInterval: null,

    superkeysTimeout: 250,
    superkeysWaitfor: 500,
    superkeysRepeat: 20,
    superkeysHoldstart: 200,
    superkeysOverlap: 20,

    combosWindow: 10,
    combosIdleTime: 100,

    autoshiftTimeout: 175,

    capswordTimeout: 5000,
    capswordContinuation: 7,

    mouseSpeed: 20,
    mouseSpeedDelay: 2,
    mouseAccelSpeed: 20,
    mouseAccelDelay: 2,
    mouseWheelSpeed: 2,
    mouseWheelDelay: 100,
    mouseSpeedLimit: 127,

    wirelessSavingMode: false,
    wirelessRfPower: 0,
    wirelessRfChannelHop: false,
    wirelessBtDeviceName: "",
  };
}

export function createDefaultPalette(): RGBColor[] {
  return [
    { r: 0, g: 0, b: 0 }, // 0: Off
    { r: 226, g: 232, b: 240 }, // 1: White
    { r: 239, g: 68, b: 68 }, // 2: Red
    { r: 249, g: 115, b: 22 }, // 3: Orange
    { r: 250, g: 204, b: 21 }, // 4: Yellow
    { r: 34, g: 197, b: 94 }, // 5: Green
    { r: 20, g: 184, b: 166 }, // 6: Teal
    { r: 56, g: 189, b: 248 }, // 7: Sky
    { r: 59, g: 130, b: 246 }, // 8: Blue
    { r: 99, g: 102, b: 241 }, // 9: Indigo
    { r: 168, g: 85, b: 247 }, // 10: Purple
    { r: 236, g: 72, b: 153 }, // 11: Pink
    { r: 132, g: 204, b: 22 }, // 12: Lime
    { r: 148, g: 163, b: 184 }, // 13: Slate
    { r: 71, g: 85, b: 105 }, // 14: Dim
    { r: 0, g: 0, b: 0 }, // 15: Unlit
  ];
}

// --- Bazecor Backup JSON Import / Export ---

export function extractNeuronMetadata(state: KeyboardState): NeuronMetadata {
  return {
    chipId: state.chipId,
    name: state.neuronName,
    layerNames: [...state.layerNames],
    macroNames: state.macros.map((m) => m.name),
    superkeyNames: state.superkeys.map((s) => s.name),
    comboNames: state.combos.map((c) => c.name),
  };
}

export function parseSettingsFromCommands(
  cmdMap: ReadonlyMap<string, string>,
): KeyboardSettings {
  const s = createDefaultSettings();
  const num = (key: string, fallback: number) => {
    const v = cmdMap.get(key);
    if (v === undefined || v.trim() === "") return fallback;
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? n : fallback;
  };
  const bool = (key: string, fallback: boolean) => {
    const v = cmdMap.get(key);
    if (v === undefined || v.trim() === "") return fallback;
    return v.trim() === "1" || v.trim().toLowerCase() === "true";
  };

  const defLayer = num("settings.defaultLayer", 0);
  s.defaultLayer = defLayer > 126 ? 0 : Math.max(0, Math.min(9, defLayer));
  s.onlyCustom = bool("keymap.onlyCustom", true);

  s.ledBrightness = Math.max(0, Math.min(255, num("led.brightness", 153)));
  s.ledBrightnessWireless = Math.max(0, Math.min(255, num("led.brightness.wireless", 125)));
  s.ledBrightnessUG = Math.max(0, Math.min(255, num("led.brightnessUG", 153)));
  s.ledBrightnessUGWireless = Math.max(0, Math.min(255, num("led.brightnessUG.wireless", 125)));
  s.ledFade = num("led.fade", 0);

  s.idleLedsTimeLimit = Math.max(0, num("idleleds.time_limit", 300));
  s.idleLedsWireless = Math.max(0, num("idleleds.wireless", 300));
  s.idleLedsTrueSleep = bool("idleleds.true_sleep", false);
  s.idleLedsTrueSleepTime = Math.max(0, num("idleleds.true_sleep_time", 0));

  s.qukeysHoldTimeout = Math.max(0, num("qukeys.holdTimeout", 250));
  s.qukeysOverlapThreshold = Math.max(1, Math.min(100, num("qukeys.overlapThreshold", 80)));
  s.qukeysMinimumHoldTime = Math.max(0, Math.min(255, num("qukeys.minimumHoldTime", 50)));
  const minPriorRaw = cmdMap.get("qukeys.minimumPriorInterval")?.trim();
  s.qukeysMinimumPriorInterval =
    minPriorRaw && !Number.isNaN(parseInt(minPriorRaw, 10)) ? parseInt(minPriorRaw, 10) : null;

  s.superkeysTimeout = Math.max(0, num("superkeys.timeout", 250));
  s.superkeysWaitfor = Math.max(0, num("superkeys.waitfor", 500));
  s.superkeysRepeat = Math.max(0, num("superkeys.repeat", 20));
  s.superkeysHoldstart = Math.max(0, num("superkeys.holdstart", 200));
  s.superkeysOverlap = Math.max(0, Math.min(100, num("superkeys.overlap", 20)));

  s.combosWindow = Math.max(5, Math.min(500, num("combos.window", 10)));
  s.combosIdleTime = Math.max(0, Math.min(1000, num("combos.idleTime", 100)));

  s.autoshiftTimeout = Math.max(0, num("autoshift.timeout", 175));

  s.capswordTimeout = Math.max(0, num("capsword.timeout", 5000));
  s.capswordContinuation = Math.max(0, num("capsword.continuation", 7));

  s.mouseSpeed = Math.max(0, num("mouse.speed", 20));
  s.mouseSpeedDelay = Math.max(0, num("mouse.speedDelay", 2));
  s.mouseAccelSpeed = Math.max(0, num("mouse.accelSpeed", 20));
  s.mouseAccelDelay = Math.max(0, num("mouse.accelDelay", 2));
  s.mouseWheelSpeed = Math.max(0, num("mouse.wheelSpeed", 2));
  s.mouseWheelDelay = Math.max(0, num("mouse.wheelDelay", 100));
  s.mouseSpeedLimit = Math.max(0, Math.min(127, num("mouse.speedLimit", 127)));

  s.wirelessSavingMode = bool("wireless.battery.savingMode", false);
  s.wirelessRfPower = Math.max(0, Math.min(2, num("wireless.rf.power", 0)));
  s.wirelessRfChannelHop = bool("wireless.rf.channelHop", false);
  s.wirelessBtDeviceName = cmdMap.get("wireless.bluetooth.deviceName")?.trim() ?? "";

  return s;
}

const KNOWN_BACKUP_COMMANDS = new Set([
  "keymap.custom",
  "keymap.default",
  "keymap.onlyCustom",
  "settings.defaultLayer",
  "led.brightness",
  "led.brightnessUG",
  "led.brightness.wireless",
  "led.brightnessUG.wireless",
  "led.fade",
  "palette",
  "colormap.map",
  "idleleds.time_limit",
  "idleleds.wireless",
  "idleleds.true_sleep",
  "idleleds.true_sleep_time",
  "qukeys.holdTimeout",
  "qukeys.overlapThreshold",
  "qukeys.minimumHoldTime",
  "qukeys.minimumPriorInterval",
  "superkeys.map",
  "superkeys.waitfor",
  "superkeys.timeout",
  "superkeys.repeat",
  "superkeys.holdstart",
  "superkeys.overlap",
  "macros.map",
  "macros.memory",
  "combos.map",
  "combos.window",
  "combos.idleTime",
  "autoshift.enabled",
  "autoshift.timeout",
  "capsword.enabled",
  "capsword.timeout",
  "capsword.continuation",
  "mouse.speed",
  "mouse.speedDelay",
  "mouse.accelSpeed",
  "mouse.accelDelay",
  "mouse.wheelSpeed",
  "mouse.wheelDelay",
  "mouse.speedLimit",
  "wireless.battery.savingMode",
  "wireless.rf.power",
  "wireless.rf.channelHop",
  "wireless.bluetooth.deviceName",
]);

export function parseBazecorBackup(jsonText: string): KeyboardState {
  const parsed = JSON.parse(jsonText) as Partial<BazecorBackupFile>;
  if (!parsed || !Array.isArray(parsed.backup)) {
    throw new Error("Invalid Bazecor backup file: missing backup command array.");
  }

  const cmdMap = new Map<string, string>();
  const extra: Array<{ command: string; data: string }> = [];
  for (const entry of parsed.backup) {
    if (entry && typeof entry.command === "string") {
      const data = typeof entry.data === "string" ? entry.data : String(entry.data ?? "");
      cmdMap.set(entry.command, data);
      if (!KNOWN_BACKUP_COMMANDS.has(entry.command)) {
        extra.push({ command: entry.command, data });
      }
    }
  }

  const dev = parsed.neuron?.device;
  const vendorId = dev?.usb?.vendorId;
  const productId = dev?.usb?.productId;
  const isWireless =
    typeof dev?.wireless === "boolean"
      ? dev.wireless
      : dev?.info?.keyboardType === "wireless";
  const displayName = (dev?.info?.displayName ?? "").toUpperCase();
  const layout = displayName.includes("ISO") ? "ISO" : "ANSI";

  const boardId = identifyBoard(vendorId, productId, layout, isWireless);
  const spec = getHardwareSpec(boardId);
  const totalKeys = spec.layers * spec.keysPerLayer;
  const totalLeds = spec.layers * spec.ledsPerLayer;

  const layerNames = Array.from({ length: spec.layers }, (_, i) => {
    const found = parsed.neuron?.layers?.find((l) => l.id === i);
    return found?.name?.trim() || `L${i + 1}`;
  });

  const macroNames = (parsed.neuron?.macros ?? []).map((m) => m.name ?? "");
  const superkeyNames = (parsed.neuron?.superkeys ?? []).map((s) => s.name ?? "");
  const comboNames = (parsed.neuron?.combos ?? []).map((c) => c.name ?? "");

  const paletteRaw = cmdMap.get("palette") ?? "";
  const palette = paletteRaw.trim()
    ? parsePaletteRaw(paletteRaw)
    : createDefaultPalette();

  const combosRaw = cmdMap.get("combos.map") ?? "";
  const { combos, isLegacy } = parseCombosRaw(combosRaw, comboNames);

  const supportedCommands = Array.from(cmdMap.keys());
  const capabilities = detectCapabilities(spec.family, "", supportedCommands);
  // Also allow sk20 UI if qukeys/superkeys exist cleanly in backup.
  if (spec.family !== "Raise") {
    capabilities.sk20 = true;
  }

  const macrosMemory = parseMacrosMemory(cmdMap.get("macros.memory"), spec.defaultMacrosMemory);
  const keymap = parseKeymapRaw(cmdMap.get("keymap.custom") ?? "", totalKeys);
  const defaultKeymap = cmdMap.has("keymap.default")
    ? parseKeymapRaw(cmdMap.get("keymap.default") ?? "", totalKeys)
    : [...keymap];

  return {
    boardId,
    chipId: parsed.neuronID || parsed.neuron?.id || "backup-offline",
    neuronName: parsed.neuron?.name || spec.displayName,
    firmwareVersion: "",
    capabilities,
    supportedCommands,
    macrosMemory,
    isLegacyCombos: isLegacy,

    keymap,
    defaultKeymap,
    palette,
    colormap: parseColormapRaw(cmdMap.get("colormap.map") ?? "", totalLeds),

    layerNames,
    superkeys: parseSuperkeysRaw(cmdMap.get("superkeys.map") ?? "", superkeyNames),
    macros: parseMacrosRaw(cmdMap.get("macros.map") ?? "", macroNames),
    combos,

    settings: parseSettingsFromCommands(cmdMap),
    battery: { leftLevel: null, rightLevel: null, leftStatus: null, rightStatus: null },
    rawBackupExtra: extra,
    rawDevice: dev,
  };
}

export function exportBazecorBackup(state: KeyboardState): BazecorBackupFile {
  const spec = getHardwareSpec(state.boardId);
  const isRaise1 = spec.family === "Raise";

  const backup: Array<{ command: string; data: string }> = [
    { command: "keymap.custom", data: serializeKeymap(state.keymap, isRaise1) },
    { command: "keymap.onlyCustom", data: state.settings.onlyCustom ? "1" : "0" },
    { command: "settings.defaultLayer", data: String(state.settings.defaultLayer) },
    { command: "led.brightness", data: String(state.settings.ledBrightness) },
    { command: "led.brightnessUG", data: String(state.settings.ledBrightnessUG) },
    { command: "led.brightness.wireless", data: String(state.settings.ledBrightnessWireless) },
    { command: "led.brightnessUG.wireless", data: String(state.settings.ledBrightnessUGWireless) },
    { command: "palette", data: serializePalette(state.palette, spec.isRGBW) },
    { command: "colormap.map", data: serializeColormap(state.colormap) },
    { command: "idleleds.time_limit", data: String(state.settings.idleLedsTimeLimit) },
    { command: "idleleds.wireless", data: String(state.settings.idleLedsWireless) },
    { command: "idleleds.true_sleep", data: spec.family === "Sonsei" ? "0" : state.settings.idleLedsTrueSleep ? "1" : "0" },
    { command: "idleleds.true_sleep_time", data: String(state.settings.idleLedsTrueSleepTime) },
    { command: "qukeys.holdTimeout", data: String(state.settings.qukeysHoldTimeout) },
    { command: "qukeys.overlapThreshold", data: String(state.settings.qukeysOverlapThreshold) },
    { command: "qukeys.minimumHoldTime", data: String(Math.min(255, state.settings.qukeysMinimumHoldTime)) },
    {
      command: "qukeys.minimumPriorInterval",
      data: state.settings.qukeysMinimumPriorInterval === null ? "" : String(state.settings.qukeysMinimumPriorInterval),
    },
    { command: "superkeys.map", data: serializeSuperkeys(state.superkeys, isRaise1) },
    { command: "superkeys.waitfor", data: String(state.settings.superkeysWaitfor) },
    { command: "superkeys.timeout", data: String(state.settings.superkeysTimeout) },
    { command: "superkeys.repeat", data: String(state.settings.superkeysRepeat) },
    { command: "superkeys.holdstart", data: String(state.settings.superkeysHoldstart) },
    { command: "superkeys.overlap", data: String(state.settings.superkeysOverlap) },
    { command: "macros.map", data: serializeMacros(state.macros, state.macrosMemory) },
    { command: "mouse.speed", data: String(state.settings.mouseSpeed) },
    { command: "mouse.speedDelay", data: String(state.settings.mouseSpeedDelay) },
    { command: "mouse.accelSpeed", data: String(state.settings.mouseAccelSpeed) },
    { command: "mouse.accelDelay", data: String(state.settings.mouseAccelDelay) },
    { command: "mouse.wheelSpeed", data: String(state.settings.mouseWheelSpeed) },
    { command: "mouse.wheelDelay", data: String(state.settings.mouseWheelDelay) },
    { command: "mouse.speedLimit", data: String(state.settings.mouseSpeedLimit) },
  ];

  if (state.capabilities.combos && !state.isLegacyCombos) {
    backup.push(
      { command: "combos.map", data: serializeCombos(state.combos) },
      { command: "combos.window", data: String(state.settings.combosWindow) },
      { command: "combos.idleTime", data: String(state.settings.combosIdleTime) },
    );
  }
  if (state.capabilities.autoshift) {
    backup.push(
      { command: "autoshift.enabled", data: "1" },
      { command: "autoshift.timeout", data: String(state.settings.autoshiftTimeout) },
    );
  }
  if (state.capabilities.capsword) {
    backup.push(
      { command: "capsword.enabled", data: "1" },
      { command: "capsword.timeout", data: String(state.settings.capswordTimeout) },
      { command: "capsword.continuation", data: String(state.settings.capswordContinuation) },
    );
  }
  if (spec.wireless) {
    backup.push(
      { command: "wireless.battery.savingMode", data: state.settings.wirelessSavingMode ? "1" : "0" },
      { command: "wireless.rf.power", data: String(state.settings.wirelessRfPower) },
      { command: "wireless.rf.channelHop", data: state.settings.wirelessRfChannelHop ? "1" : "0" },
      { command: "wireless.bluetooth.deviceName", data: state.settings.wirelessBtDeviceName },
    );
  }

  if (state.rawBackupExtra) {
    for (const extra of state.rawBackupExtra) {
      backup.push(extra);
    }
  }

  return {
    neuronID: state.chipId,
    neuron: {
      id: state.chipId,
      name: state.neuronName,
      layers: state.layerNames.map((name, id) => ({ id, name })),
      macros: state.macros.map((m) => ({ id: m.id, name: m.name, actions: m.actions })),
      superkeys: state.superkeys.map((s) => ({ id: s.id, name: s.name, actions: [...s.actions] })),
      combos: state.combos.map((c) => ({ id: c.id, name: c.name })),
      device: state.rawDevice ?? {
        info: {
          vendor: "Dygma",
          product: spec.family,
          keyboardType: spec.wireless ? "wireless" : "wired",
          displayName: spec.displayName,
        },
        usb: { vendorId: spec.vendorId, productId: spec.productId },
        RGBWMode: spec.isRGBW,
        wireless: spec.wireless,
        chipId: state.chipId,
      },
    },
    backup,
  };
}

// --- Offline Demo State Generator ---

export function createDefaultKeyboardState(boardId: BoardId): KeyboardState {
  const spec = getHardwareSpec(boardId);
  const totalKeys = spec.layers * spec.keysPerLayer;
  const totalLeds = spec.layers * spec.ledsPerLayer;

  const keymap = Array<number>(totalKeys).fill(KEY_TRANSPARENT);
  const layer0 = keymap;

  if (spec.cols === 12) {
    // Sonsei 5x12 QWERTY base
    const row0 = [41, 20, 26, 8, 21, 23, 28, 24, 12, 18, 19, 42];
    const row1 = [43, 4, 22, 7, 9, 10, 11, 13, 14, 15, 51, 52];
    const row2 = [225, 29, 27, 6, 25, 5, 17, 16, 54, 55, 56, 229];
    row0.forEach((k, c) => (layer0[c] = k));
    row1.forEach((k, c) => (layer0[12 + c] = k));
    row2.forEach((k, c) => (layer0[24 + c] = k));
    // Thumbs row 4
    layer0[48] = 224; layer0[49] = 17451; layer0[50] = 44; layer0[51] = 40;
    layer0[56] = 42; layer0[57] = 44; layer0[58] = 17452; layer0[59] = 230;
  } else {
    // Defy / Raise 5x16 QWERTY base
    const r0 = [41, 30, 31, 32, 33, 34, 45, 0, 0, 46, 35, 36, 37, 38, 39, 42];
    const r1 = [43, 20, 26, 8, 21, 23, 47, 0, 0, 48, 28, 24, 12, 18, 19, 76];
    const r2 = [57, 4, 22, 7, 9, 10, 49, 0, 0, 52, 11, 13, 14, 15, 51, 40];
    const r3 = [225, 29, 27, 6, 25, 5, 0, 0, 0, 0, 17, 16, 54, 55, 56, 229];
    const r4 = [224, 227, 226, 17451, 44, 42, 76, 53980, 53852, 43, 40, 44, 17452, 230, 231, 228];
    r0.forEach((k, c) => (layer0[c] = k));
    r1.forEach((k, c) => (layer0[16 + c] = k));
    r2.forEach((k, c) => (layer0[32 + c] = k));
    r3.forEach((k, c) => (layer0[48 + c] = k));
    r4.forEach((k, c) => (layer0[64 + c] = k));
  }

  // Put arrows on Layer 1 (Navigation)
  const l1 = spec.keysPerLayer;
  if (spec.cols === 12) {
    keymap[l1 + 12 + 7] = 80; // Left
    keymap[l1 + 12 + 8] = 81; // Down
    keymap[l1 + 12 + 9] = 82; // Up
    keymap[l1 + 12 + 10] = 79; // Right
  } else {
    keymap[l1 + 16 + 12] = 82; // Up
    keymap[l1 + 32 + 11] = 80; // Left
    keymap[l1 + 32 + 12] = 81; // Down
    keymap[l1 + 32 + 13] = 79; // Right
    keymap[l1 + 16 + 11] = 74; // Home
    keymap[l1 + 16 + 13] = 77; // End
    keymap[l1 + 16 + 14] = 75; // PgUp
    keymap[l1 + 32 + 14] = 78; // PgDn
  }

  // Gentle default colormap: Indigo/Sky on L0, Teal on L1, Purple on L2
  const colormap = Array<number>(totalLeds).fill(15);
  for (let i = 0; i < spec.keyLeds; i++) {
    colormap[i] = 7;
    colormap[spec.ledsPerLayer + i] = 6;
    colormap[spec.ledsPerLayer * 2 + i] = 10;
  }

  const demoFw = spec.family === "Defy" ? "2.4.0" : spec.family === "Raise2" ? "1.6.0" : spec.family === "Sonsei" ? "1.2.0" : "1.0.0";
  const layerNames = ["QWERTY", "Navigation", "Symbols", "Media", "L5", "L6", "L7", "L8", "L9", "L10"];

  return {
    boardId,
    chipId: `demo-${boardId}`,
    neuronName: `${spec.displayName} (Demo)`,
    firmwareVersion: demoFw,
    capabilities: detectCapabilities(spec.family, demoFw),
    supportedCommands: [],
    macrosMemory: spec.defaultMacrosMemory,
    isLegacyCombos: false,

    keymap,
    defaultKeymap: [...keymap],
    palette: createDefaultPalette(),
    colormap,

    layerNames,
    superkeys: [
      {
        id: 0,
        name: "Space / Nav",
        actions: [44, 17451, KEY_UNSET_SUPERKEY, KEY_UNSET_SUPERKEY, KEY_UNSET_SUPERKEY],
      },
    ],
    macros: [
      {
        id: 0,
        name: "Hey, Dygmate",
        actions: textToMacroActions("Hey, Dygmate").actions,
      },
    ],
    combos: [],

    settings: createDefaultSettings(),
    battery: spec.wireless
      ? { leftLevel: 85, rightLevel: 80, leftStatus: 0, rightStatus: 0 }
      : { leftLevel: null, rightLevel: null, leftStatus: null, rightStatus: null },
  };
}
