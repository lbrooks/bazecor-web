import { useMemo, useState } from "react";
import {
  DUAL_MOD_NAMES,
  KEY_BLANK,
  KEY_PICKER_SECTIONS,
  KEY_TRANSPARENT,
  decodeKey,
  encodeAutoshift,
  encodeDualUseLayer,
  encodeDualUseModifier,
  encodeMacro,
  encodeModifiedKey,
  encodeSuperkey,
  extractModifiers,
  formatKeySummary,
  isAutoshiftCode,
  isAutoshiftEligible,
  AUTOSHIFT_MIN,
  type ModifierFlags,
} from "../core/keycodes";
import { isRaise1UnsupportedCode } from "../core/hardware";
import type { Capabilities, MacroRecord, SuperkeyRecord } from "../core/types";

interface KeyPickerProps {
  title: string;
  currentCode: number;
  languageId: string;
  layerNames: readonly string[];
  superkeys: readonly SuperkeyRecord[];
  macros: readonly MacroRecord[];
  capabilities: Capabilities;
  isRaise1: boolean;
  allowModifiers?: boolean;
  allowDualUse?: boolean;
  onSelect: (code: number) => void;
}

export function KeyPicker({
  title,
  currentCode,
  languageId,
  layerNames,
  superkeys,
  macros,
  capabilities,
  isRaise1,
  allowModifiers = true,
  allowDualUse = true,
  onSelect,
}: KeyPickerProps) {
  const [sectionId, setSectionId] = useState<string>("letters");
  const [search, setSearch] = useState("");
  const [dualKind, setDualKind] = useState<"none" | "mod" | "layer">("none");
  const [dualModSlot, setDualModSlot] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [dualLayerIdx, setDualLayerIdx] = useState<number>(1);

  const macroNames = useMemo(() => macros.map((m) => m.name), [macros]);
  const superkeyNames = useMemo(() => superkeys.map((s) => s.name), [superkeys]);

  const currentMods = extractModifiers(currentCode);
  const isBaseKey = currentCode > 0 && currentCode < 8192;
  const baseHid = isAutoshiftCode(currentCode)
    ? currentCode - AUTOSHIFT_MIN
    : isBaseKey
      ? currentCode & 0xff
      : -1;
  const canAutoshift = capabilities.autoshift && isAutoshiftEligible(baseHid);

  const handleToggleMod = (key: keyof ModifierFlags) => {
    if (!isBaseKey || baseHid <= 0) return;
    const next: ModifierFlags = { ...currentMods, [key]: !currentMods[key] };
    onSelect(encodeModifiedKey(baseHid, next));
  };

  const handleToggleAutoshift = () => {
    if (!canAutoshift) return;
    if (isAutoshiftCode(currentCode)) {
      onSelect(baseHid);
    } else {
      onSelect(encodeAutoshift(baseHid));
    }
  };

  const handlePickCode = (code: number) => {
    if (allowDualUse && dualKind !== "none" && code > 0 && code < 256) {
      if (dualKind === "mod") {
        onSelect(encodeDualUseModifier(code, dualModSlot));
        return;
      }
      onSelect(encodeDualUseLayer(code, dualLayerIdx));
      return;
    }
    if (allowModifiers && code > 0 && code < 256) {
      const anyMod = currentMods.ctrl || currentMods.alt || currentMods.altGr || currentMods.shift || currentMods.os;
      if (anyMod) {
        onSelect(encodeModifiedKey(code, currentMods));
        return;
      }
    }
    onSelect(code);
  };

  const visibleCodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filterRaise = (code: number) => !(isRaise1 && isRaise1UnsupportedCode(code));

    if (q) {
      const all = KEY_PICKER_SECTIONS.flatMap((s) => s.codes);
      const unique = Array.from(new Set(all)).filter(filterRaise);
      return unique.filter((code) => {
        const sum = formatKeySummary(code, languageId, layerNames, macroNames, superkeyNames).toLowerCase();
        return sum.includes(q) || String(code) === q;
      });
    }

    const sec = KEY_PICKER_SECTIONS.find((s) => s.id === sectionId) ?? KEY_PICKER_SECTIONS[0];
    return sec.codes.filter(filterRaise);
  }, [search, sectionId, languageId, layerNames, macroNames, superkeyNames, isRaise1]);

  return (
    <div className="card">
      <div className="picker-header">
        <div className="picker-current">
          <h2 className="card-title">{title}</h2>
          <span className="status-pill">
            {formatKeySummary(currentCode, languageId, layerNames, macroNames, superkeyNames)}
          </span>
          <span className="muted small mono">#{currentCode}</span>
        </div>
        <div className="toolbar-group">
          <button type="button" onClick={() => onSelect(KEY_BLANK)}>
            No Key
          </button>
          <button type="button" onClick={() => onSelect(KEY_TRANSPARENT)}>
            Transparent
          </button>
        </div>
      </div>

      {(allowModifiers || allowDualUse) && (
        <div className="picker-mods">
          {allowModifiers && (
            <>
              <span className="small muted" style={{ fontWeight: 600 }}>Modifiers:</span>
              {(["ctrl", "shift", "alt", "altGr", "os"] as const).map((m) => (
                <label key={m} className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={currentMods[m]}
                    disabled={!isBaseKey || baseHid <= 0}
                    onChange={() => handleToggleMod(m)}
                  />
                  <span>{m === "altGr" ? "AltGr" : m === "os" ? "OS" : m[0].toUpperCase() + m.slice(1)}</span>
                </label>
              ))}
            </>
          )}

          {canAutoshift && (
            <label className="checkbox-label" style={{ marginInlineStart: "0.5rem" }}>
              <input
                type="checkbox"
                checked={isAutoshiftCode(currentCode)}
                onChange={handleToggleAutoshift}
              />
              <span>Autoshift</span>
            </label>
          )}

          {allowDualUse && (
            <div className="toolbar-group" style={{ marginInlineStart: "auto" }}>
              <span className="small muted" style={{ fontWeight: 600 }}>Dual-use hold:</span>
              <select
                aria-label="Dual-use hold type"
                value={dualKind}
                onChange={(e) => setDualKind(e.target.value as "none" | "mod" | "layer")}
              >
                <option value="none">None (normal)</option>
                <option value="mod">Modifier</option>
                <option value="layer">Layer (1–8)</option>
              </select>
              {dualKind === "mod" && (
                <select
                  aria-label="Dual-use modifier"
                  value={dualModSlot}
                  onChange={(e) => setDualModSlot(Number(e.target.value) as 0 | 1 | 2 | 3 | 4)}
                >
                  {DUAL_MOD_NAMES.map((name, idx) => (
                    <option key={name} value={idx}>
                      {name}
                    </option>
                  ))}
                </select>
              )}
              {dualKind === "layer" && (
                <select
                  aria-label="Dual-use layer"
                  value={dualLayerIdx}
                  onChange={(e) => setDualLayerIdx(Number(e.target.value))}
                >
                  {layerNames.slice(0, 8).map((name, idx) => (
                    <option key={idx} value={idx}>
                      L{idx + 1}: {name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>
      )}

      <div className="picker-cats" style={{ alignItems: "center" }}>
        <input
          type="search"
          aria-label="Search keycodes"
          placeholder="Search keys…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ minWidth: "150px", maxWidth: "200px" }}
        />
        {!search &&
          KEY_PICKER_SECTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              className="layer-pill"
              aria-pressed={sectionId === sec.id}
              onClick={() => setSectionId(sec.id)}
            >
              {sec.label}
            </button>
          ))}

        {superkeys.length > 0 && (
          <select
            aria-label="Assign superkey"
            value=""
            onChange={(e) => {
              if (e.target.value !== "") onSelect(encodeSuperkey(Number(e.target.value)));
            }}
          >
            <option value="">Assign Superkey…</option>
            {superkeys.map((sk) => (
              <option key={sk.id} value={sk.id}>
                SK{sk.id + 1}{sk.name ? `: ${sk.name}` : ""}
              </option>
            ))}
          </select>
        )}

        {macros.length > 0 && (
          <select
            aria-label="Assign macro"
            value=""
            onChange={(e) => {
              if (e.target.value !== "") onSelect(encodeMacro(Number(e.target.value)));
            }}
          >
            <option value="">Assign Macro…</option>
            {macros.map((m) => (
              <option key={m.id} value={m.id}>
                M{m.id + 1}{m.name ? `: ${m.name}` : ""}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="picker-grid">
        {visibleCodes.map((code) => {
          const d = decodeKey(code, languageId, layerNames, macroNames, superkeyNames);
          const label = code === KEY_BLANK ? "NO KEY" : d.primary || `#${code}`;
          const sub = d.subtitle || (d.hold ? `(${d.hold})` : d.modifiers?.join("+") || "");
          return (
            <button
              key={code}
              type="button"
              className="picker-key"
              aria-pressed={currentCode === code}
              onClick={() => handlePickCode(code)}
              title={`${formatKeySummary(code, languageId, layerNames, macroNames, superkeyNames)} (#${code})`}
            >
              <span>{label}</span>
              {sub && <span className="picker-key-sub">{sub}</span>}
            </button>
          );
        })}
        {visibleCodes.length === 0 && (
          <p className="muted small" style={{ gridColumn: "1 / -1", margin: "0.5rem 0" }}>
            No keys match "{search}".
          </p>
        )}
      </div>
    </div>
  );
}
