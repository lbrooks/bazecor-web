import { describe, expect, it } from "vitest";
import {
  CAPSWORD_CODE,
  decodeKey,
  encodeAutoshift,
  encodeDualUseLayer,
  encodeDualUseModifier,
  encodeLayerKey,
  encodeMacro,
  encodeModifiedKey,
  encodeSuperkey,
} from "../keycodes";
import { KEYBOARD_LANGUAGES } from "../layoutsData";

describe("keycodes & 21 Bazecor language layouts", () => {
  it("decodes standard, modifier, dual-use, layer, macro, superkey, and special codes", () => {
    expect(decodeKey(0).primary).toBe("");
    expect(decodeKey(65535).primary).toBe("TRANS");
    expect(decodeKey(4).primary).toBe("A");
    expect(decodeKey(encodeModifiedKey(6, { ctrl: true, alt: false, altGr: false, shift: false, os: false }))).toMatchObject({
      primary: "C",
      modifiers: ["Ctrl"],
    });
    expect(decodeKey(encodeDualUseModifier(4, 0))).toMatchObject({ primary: "A", hold: "Ctrl" });
    expect(decodeKey(encodeDualUseLayer(44, 1), "en-US", ["Base", "Nav"])).toMatchObject({
      primary: "SPACE",
      hold: "Nav",
    });
    expect(decodeKey(encodeLayerKey("shift", 2))).toMatchObject({ primary: "3", hold: "shift" });
    expect(decodeKey(encodeMacro(0), "en-US", [], ["Greeting"])).toMatchObject({
      primary: "MACRO",
      subtitle: "Greeting",
    });
    expect(decodeKey(encodeSuperkey(1), "en-US", [], [], ["", "Copy"])).toMatchObject({
      primary: "SK",
      subtitle: "Copy",
    });
    expect(decodeKey(encodeAutoshift(4))).toMatchObject({ primary: "SHIFT", subtitle: "A" });
    expect(decodeKey(CAPSWORD_CODE)).toMatchObject({ primary: "CAPS", subtitle: "WORD" });
  });

  it("includes all 21 Bazecor languages and applies localized overrides", () => {
    expect(KEYBOARD_LANGUAGES).toHaveLength(21);
    expect(decodeKey(28, "en-US").primary).toBe("Y");
    expect(decodeKey(28, "de-DE").primary).toBe("Z");
    expect(decodeKey(4, "fr-FR").primary).toBe("Q");
    for (const lang of KEYBOARD_LANGUAGES) {
      expect(decodeKey(4, lang.id).primary.length).toBeGreaterThan(0);
    }
  });
});
