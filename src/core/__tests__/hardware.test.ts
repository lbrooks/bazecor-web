import { describe, expect, it } from "vitest";
import { detectCapabilities, identifyBoard, isFirmwareAtLeast } from "../hardware";

describe("hardware identification & versionRules", () => {
  it("identifies all Dygma boards by VID/PID and layout", () => {
    expect(identifyBoard(0x35ef, 0x0010, "ANSI", false)).toBe("defy-wired");
    expect(identifyBoard(0x35ef, 0x0012, "ANSI", true)).toBe("defy-wireless");
    expect(identifyBoard(0x35ef, 0x0021, "ANSI", true)).toBe("raise2-ansi");
    expect(identifyBoard(0x35ef, 0x0021, "ISO", true)).toBe("raise2-iso");
    expect(identifyBoard(0x35ef, 0x0031, "ANSI", true)).toBe("sonsei");
    expect(identifyBoard(0x1209, 0x2201, "ANSI", false)).toBe("raise-ansi");
    expect(identifyBoard(0x1209, 0x2201, "ISO", false)).toBe("raise-iso");
  });

  it("gates capabilities per Bazecor versionRules.json", () => {
    expect(isFirmwareAtLeast("v2.4.0-beta.1", "2.4.0")).toBe(false);
    expect(isFirmwareAtLeast("v2.4.0 abc123", "2.4.0")).toBe(true);

    expect(detectCapabilities("Defy", "v2.1.0")).toEqual({
      sk20: false,
      combos: false,
      autoshift: false,
      capsword: false,
    });
    expect(detectCapabilities("Defy", "v2.2.0").sk20).toBe(true);
    expect(detectCapabilities("Defy", "v2.2.0").combos).toBe(false);
    expect(detectCapabilities("Defy", "v2.4.0").combos).toBe(true);
    expect(detectCapabilities("Raise2", "v1.6.0").autoshift).toBe(true);
    expect(detectCapabilities("Sonsei", "v1.2.0").capsword).toBe(true);
    expect(detectCapabilities("Raise", "v1.9.9").combos).toBe(false);
  });
});
