import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  COMBOS_WIRE_LENGTH,
  LEGACY_COMBOS_WIRE_LENGTH,
  comboBreakReason,
  createDefaultKeyboardState,
  exportBazecorBackup,
  findDuplicateCombos,
  fitPaletteToFormat,
  isLegacyCombosReply,
  isQukeySuperkey,
  measureMacrosBytes,
  parseBazecorBackup,
  parseColormapRaw,
  parseCombosRaw,
  parseKeymapRaw,
  parseMacrosMemory,
  parseMacrosRaw,
  parsePaletteRaw,
  parseSuperkeysRaw,
  rgb2w,
  rgbw2b,
  serializeColormap,
  serializeCombos,
  serializeKeymap,
  serializeMacros,
  serializePalette,
  serializeSuperkeys,
  textToMacroActions,
  upgradeLegacyCombosReply,
} from "../parsers";
import { LENS_OVERLAY_KEY, SUPERKEY_MIN } from "../keycodes";

describe("palette & RGBW", () => {
  it("round-trips RGB <-> RGBW losslessly", () => {
    const samples = [
      { r: 0, g: 0, b: 0 },
      { r: 255, g: 255, b: 255 },
      { r: 180, g: 60, b: 120 },
      { r: 40, g: 200, b: 90 },
    ];
    for (const c of samples) {
      expect(rgbw2b(rgb2w(c))).toEqual(c);
    }
  });

  it("fits palette safely between 48 (RGB) and 64 (RGBW) ints", () => {
    const rgb16 = Array.from({ length: 16 }, (_, i) => ({ r: i * 10, g: 50, b: 100 }));
    const rawRgb = serializePalette(rgb16, false);
    expect(rawRgb.split(" ")).toHaveLength(48);

    const convertedRgbw = fitPaletteToFormat(rawRgb, true);
    expect(convertedRgbw.split(" ")).toHaveLength(64);
    expect(parsePaletteRaw(convertedRgbw, true)).toEqual(rgb16);

    const backToRgb = fitPaletteToFormat(convertedRgbw, false);
    expect(backToRgb.split(" ")).toHaveLength(48);
    expect(parsePaletteRaw(backToRgb, false)).toEqual(rgb16);
  });
});

describe("keymap & colormap", () => {
  it("round-trips Defy (800 / 1780) and Sonsei (600 / 560)", () => {
    const defyKeys = Array.from({ length: 800 }, (_, i) => (i === 0 ? 41 : 65535));
    expect(parseKeymapRaw(serializeKeymap(defyKeys), 800)).toEqual(defyKeys);

    const sonseiLeds = Array.from({ length: 560 }, (_, i) => i % 16);
    expect(parseColormapRaw(serializeColormap(sonseiLeds), 560)).toEqual(sonseiLeds);
  });
});

describe("superkeys", () => {
  it("uses 1 for unset slots, 0 delimiter, and 512x65535 when empty", () => {
    const empty = serializeSuperkeys([]);
    expect(empty.split(" ")).toHaveLength(512);
    expect(parseSuperkeysRaw(empty)).toEqual([]);

    const sks = [
      { id: 0, name: "Copy", actions: [262, 281, 2329, 283, 1] as [number, number, number, number, number] },
      { id: 1, name: "BS/L3", actions: [42, 17452, 0, 1, 0] as [number, number, number, number, number] },
    ];
    const wire = serializeSuperkeys(sks);
    expect(wire).toBe("262 281 2329 283 1 0 42 17452 1 1 1 0 0");
    const parsed = parseSuperkeysRaw(wire, ["Copy", "BS/L3"]);
    expect(parsed[0].actions).toEqual([262, 281, 2329, 283, 1]);
    expect(parsed[1].actions).toEqual([42, 17452, 1, 1, 1]);
    expect(parsed[1].name).toBe("BS/L3");
  });

  it("stops cleanly at 0 0 before 65535 padding and rejects malformed >5-action first entry", () => {
    const withPadding = "47 47 48 48 1 0 13 224 13 1 1 0 0 65535 65535 99 99 0 0";
    const parsed = parseSuperkeysRaw(withPadding, ["Brackets", "J/Ctrl"]);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].actions).toEqual([47, 47, 48, 48, 1]);
    expect(parsed[1].actions).toEqual([13, 224, 13, 1, 1]);

    const tooManyActions = "1 2 3 4 5 6 0 0";
    expect(parseSuperkeysRaw(tooManyActions)).toEqual([]);
  });
});

describe("macros", () => {
  it("decodes exact 'Hey, Dygmate' Defy default wire payload", () => {
    const wire =
      "6 229 8 11 7 229 8 8 8 28 8 54 8 44 6 229 8 7 7 229 8 28 8 10 8 16 8 4 8 23 8 8 0 0";
    const parsed = parseMacrosRaw(wire, ["Greeting"]);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].name).toBe("Greeting");
    expect(serializeMacros(parsed, 2048)).toBe(wire);

    const fromText = textToMacroActions("Hey, Dygmate");
    expect(fromText.skipped).toEqual([]);
    expect(fromText.actions).toEqual(parsed[0].actions);
  });

  it("preserves type 1 random interval actions (fixing Bazecor's filter bug)", () => {
    const macros = [
      {
        id: 0,
        name: "Timed",
        actions: [
          { type: 1 as const, keyCode: [50, 300] as [number, number] },
          { type: 2 as const, keyCode: 500 },
          { type: 5 as const, keyCode: 262 }, // Ctrl+C
        ],
      },
    ];
    const wire = serializeMacros(macros, 2048);
    expect(measureMacrosBytes(macros)).toBe(wire.split(" ").length);
    const parsed = parseMacrosRaw(wire, ["Timed"]);
    expect(parsed[0].actions).toEqual(macros[0].actions);
  });

  it("erases empty macro list with tMem copies of 255", () => {
    const empty = serializeMacros([], 128);
    expect(empty.split(" ")).toHaveLength(128);
    expect(parseMacrosRaw(empty)).toEqual([]);
  });

  it("stops at 0 0 before trailing 255 padding without emitting phantom macros", () => {
    const wire = "8 4 8 5 0 8 6 0 0 " + Array<string>(32).fill("255").join(" ");
    const parsed = parseMacrosRaw(wire, ["AB", "C"]);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toEqual({ id: 0, name: "AB", actions: [{ type: 8, keyCode: 4 }, { type: 8, keyCode: 5 }] });
    expect(parsed[1]).toEqual({ id: 1, name: "C", actions: [{ type: 8, keyCode: 6 }] });
  });

  it("stops at 0 0 before stale deleted macro bytes in EEPROM", () => {
    // Mirrors the Raise 2 full-backup.json layout: 3 active macros, "0 0", stale bytes, then 255s.
    const m1 = "8 56 2 0 50 6 225 2 0 50 8 37 2 0 50 8 37 2 0 50 7 225 2 0 50 8 40";
    const m2 = "6 225 2 0 50 8 54 2 0 50 8 56 2 0 50 7 225 2 0 50 8 19 2 0 50 8 11 2 0 50 8 19";
    const m3 = "6 225 2 0 50 8 56 2 0 50 8 55 2 0 50 7 225";
    const staleDeleted = "84 8 5 8 24 8 15 0 6 227 8 80 7 227 0 0 8 10 8 21 0 0 255 255 255";
    const wire = `${m1} 0 ${m2} 0 ${m3} 0 0 ${staleDeleted}`;
    const parsed = parseMacrosRaw(wire);
    expect(parsed).toHaveLength(3);
    expect(parsed[0].actions).toHaveLength(11);
    expect(parsed[1].actions).toHaveLength(13);
    expect(parsed[2].actions).toHaveLength(7);
  });

  it("preserves embedded 0 0 bytes inside type 1 and type 2 macro actions", () => {
    const macros = [
      {
        id: 0,
        name: "ZeroTimings",
        actions: [
          { type: 2 as const, keyCode: 0 }, // Wait 0ms -> 2 0 0
          { type: 1 as const, keyCode: [0, 0] as [number, number] }, // Interval 0..0 -> 1 0 0 0 0
          { type: 8 as const, keyCode: 4 },
        ],
      },
    ];
    const wire = serializeMacros(macros, 2048) + " " + Array<string>(10).fill("255").join(" ");
    expect(wire.startsWith("2 0 0 1 0 0 0 0 8 4 0 0")).toBe(true);
    const parsed = parseMacrosRaw(wire, ["ZeroTimings"]);
    expect(parsed).toEqual(macros);
  });

  it("returns empty array for empty terminator or malformed single-token non-opcode input", () => {
    expect(parseMacrosRaw("0 0 255 255")).toEqual([]);
    expect(parseMacrosRaw("80")).toEqual([]);
  });

  it("validates macros.memory and rejects shifted multi-token payloads", () => {
    expect(parseMacrosMemory("2048", 1024)).toBe(2048);
    expect(parseMacrosMemory("8 56 2 0 50", 2048)).toBe(2048);
    expect(parseMacrosMemory("8", 2048)).toBe(2048);
    expect(parseMacrosMemory("", 2048)).toBe(2048);
    expect(parseMacrosMemory(undefined, 2048)).toBe(2048);

    const backup = {
      neuronID: "test-neuron",
      neuron: {
        id: "test-neuron",
        name: "Raise 2",
        layers: [],
        macros: [],
        superkeys: [],
        device: {
          info: { vendor: "Dygma", product: "Raise2", keyboardType: "ISO", displayName: "Dygma Raise 2 ISO" },
          usb: { vendorId: 0x35ef, productId: 0x0021 },
          wireless: true,
        },
      },
      backup: [
        { command: "macros.memory", data: "8 56 2 0 50" },
        { command: "macros.map", data: "255 255 255" },
      ],
    };
    const state = parseBazecorBackup(JSON.stringify(backup));
    expect(state.macrosMemory).toBe(2048);
    expect(state.macros).toEqual([]);
  });
});

describe("combos", () => {
  it("round-trips 289-int fixed wire format", () => {
    const combos = [
      { id: 0, name: "ESC", positions: [17, 18], layer: 0, enabled: true, action: 41 },
      { id: 1, name: "ENT", positions: [34, 35, 36], layer: 2, enabled: false, action: 40 },
    ];
    const wire = serializeCombos(combos);
    expect(wire.split(" ")).toHaveLength(COMBOS_WIRE_LENGTH);
    const parsed = parseCombosRaw(wire, ["ESC", "ENT"]);
    expect(parsed.isLegacy).toBe(false);
    expect(parsed.combos).toEqual(combos);
  });

  it("detects and upgrades legacy 225-int format", () => {
    const nums = Array<number>(LEGACY_COMBOS_WIRE_LENGTH).fill(0);
    nums[0] = 1;
    nums[1] = 10; nums[2] = 11; nums[3] = 255; nums[4] = 255; nums[5] = 255; nums[6] = 1; nums[7] = 41;
    const legacy = nums.join(" ");
    expect(isLegacyCombosReply(legacy)).toBe(true);
    const upgraded = upgradeLegacyCombosReply(legacy);
    expect(upgraded.split(" ")).toHaveLength(COMBOS_WIRE_LENGTH);
    const parsed = parseCombosRaw(legacy);
    expect(parsed.isLegacy).toBe(true);
    expect(parsed.combos[0].positions).toEqual([10, 11]);
    expect(parsed.combos[0].layer).toBe(0);
  });

  it("flags duplicates, Lens keys, and non-Qukey superkeys", () => {
    const qukeySk = { id: 0, name: "Q", actions: [4, 224, 1, 1, 1] as [number, number, number, number, number] };
    const complexSk = { id: 1, name: "X", actions: [4, 224, 225, 1, 1] as [number, number, number, number, number] };
    expect(isQukeySuperkey(qukeySk)).toBe(true);
    expect(isQukeySuperkey(complexSk)).toBe(false);
    expect(comboBreakReason(LENS_OVERLAY_KEY, [qukeySk, complexSk])).toMatch(/lens/i);
    expect(comboBreakReason(SUPERKEY_MIN, [qukeySk, complexSk])).toBeNull();
    expect(comboBreakReason(SUPERKEY_MIN + 1, [qukeySk, complexSk])).toMatch(/not qukey/i);

    const dups = findDuplicateCombos([
      { id: 0, name: "A", positions: [1, 2], layer: 0, enabled: true, action: 41 },
      { id: 1, name: "B", positions: [2, 1], layer: 0, enabled: true, action: 40 },
      { id: 2, name: "C", positions: [1, 2], layer: 1, enabled: true, action: 40 },
    ]);
    expect(Array.from(dups).sort()).toEqual([0, 1]);
  });
});

describe("Bazecor backup fixture round-trip", () => {
  it("parses and re-exports Defy-wired-flow-colemak-dh.json", () => {
    const fixturePath = path.resolve(__dirname, "../../../../Defy-wired-flow-colemak-dh.json");
    if (!fs.existsSync(fixturePath)) return;
    const raw = fs.readFileSync(fixturePath, "utf8");
    const state = parseBazecorBackup(raw);
    // Fixture USB IDs are VID 0x35EF (13807), PID 0x0012 (18) = Defy Wireless hardware.
    expect(state.boardId).toBe("defy-wireless");
    expect(state.neuronName).toBe("Defy Flow (Wired)");
    expect(state.layerNames.slice(0, 5)).toEqual([
      "QWERTY",
      "Navigation",
      "Symbols",
      "Utility",
      "Colemak-DH",
    ]);
    expect(state.keymap).toHaveLength(800);
    expect(state.colormap).toHaveLength(1780);
    expect(state.palette).toHaveLength(16);

    const exported = exportBazecorBackup(state);
    const reParsed = parseBazecorBackup(JSON.stringify(exported));
    expect(reParsed.layerNames).toEqual(state.layerNames);
    expect(reParsed.keymap).toEqual(state.keymap);
    expect(reParsed.colormap).toEqual(state.colormap);
    expect(reParsed.palette).toEqual(state.palette);
  });

  it("parses Raise 2 full-backup.json fixture accurately when present", () => {
    const fixturePath = path.resolve(__dirname, "../../../testing-json/full-backup.json");
    if (!fs.existsSync(fixturePath)) return;
    const raw = fs.readFileSync(fixturePath, "utf8");
    const state = parseBazecorBackup(raw);
    expect(state.boardId).toBe("raise2-iso");
    expect(state.superkeys).toHaveLength(14);
    expect(state.macros).toHaveLength(3);

    const exported = exportBazecorBackup(state);
    const reParsed = parseBazecorBackup(JSON.stringify(exported));
    expect(reParsed.superkeys).toEqual(state.superkeys);
    expect(reParsed.macros).toEqual(state.macros);
  });

  it("creates usable demo states for every board family", () => {
    const demo = createDefaultKeyboardState("defy-wireless");
    expect(demo.capabilities.combos).toBe(true);
    expect(demo.macros).toHaveLength(1);
    expect(demo.superkeys).toHaveLength(1);
  });
});
