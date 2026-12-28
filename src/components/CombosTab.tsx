import { useMemo, useState } from "react";
import { getHardwareSpec } from "../core/hardware";
import { formatKeySummary } from "../core/keycodes";
import {
  MAX_COMBO_MEMBERS,
  MAX_COMBOS,
  MIN_COMBO_MEMBERS,
  comboBreakReason,
  findDuplicateCombos,
} from "../core/parsers";
import type { ComboRecord, KeyboardState } from "../core/types";
import { KeyboardSvg } from "./KeyboardSvg";
import { KeyPicker } from "./KeyPicker";

interface CombosTabProps {
  state: KeyboardState;
  languageId: string;
  onAddCombo: () => void;
  onDeleteCombo: (idx: number) => void;
  onUpdateCombo: (idx: number, patch: Partial<ComboRecord>) => void;
}

export function CombosTab({
  state,
  languageId,
  onAddCombo,
  onDeleteCombo,
  onUpdateCombo,
}: CombosTabProps) {
  const spec = getHardwareSpec(state.boardId);
  const [selectedIdx, setSelectedIdx] = useState(0);

  const macroNames = useMemo(() => state.macros.map((m) => m.name), [state.macros]);
  const superkeyNames = useMemo(() => state.superkeys.map((s) => s.name), [state.superkeys]);
  const duplicates = useMemo(() => findDuplicateCombos(state.combos), [state.combos]);

  if (!state.capabilities.combos) {
    return (
      <div className="card">
        <h2 className="card-title">Combos unavailable on this firmware</h2>
        <p className="muted" style={{ marginBottom: 0 }}>
          Combos require Defy &ge; 2.4.0, Raise 2 &ge; 1.6.0, or Sonsei &ge; 1.2.0.
          {state.firmwareVersion ? ` Detected firmware: ${state.firmwareVersion}.` : ""}
        </p>
      </div>
    );
  }

  if (state.isLegacyCombos) {
    return (
      <div className="banner banner-warn">
        <span>
          This keyboard returned the legacy 225-integer combos format (4 keys per combo, any-layer).
          Saving combos back in the newer 289-integer format is disabled to protect firmware state.
        </span>
      </div>
    );
  }

  const safeIdx = Math.min(selectedIdx, Math.max(0, state.combos.length - 1));
  const current = state.combos[safeIdx] ?? null;

  const memberSet = new Set(current?.positions ?? []);
  const warnSet = new Set<number>();
  const breakWarnings: string[] = [];

  if (current) {
    const offset = current.layer * spec.keysPerLayer;
    for (const pos of current.positions) {
      const keyCode = state.keymap[offset + pos] ?? 0;
      const reason = comboBreakReason(keyCode, state.superkeys);
      if (reason) {
        warnSet.add(pos);
        breakWarnings.push(`Key #${pos}: ${reason}`);
      }
    }
  }

  const togglePosition = (pos: number) => {
    if (!current) return;
    if (memberSet.has(pos)) {
      onUpdateCombo(safeIdx, { positions: current.positions.filter((p) => p !== pos) });
    } else if (current.positions.length < MAX_COMBO_MEMBERS) {
      onUpdateCombo(safeIdx, { positions: [...current.positions, pos] });
    }
  };

  return (
    <div className="split-editor">
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            Combos ({state.combos.length}/{MAX_COMBOS})
          </h2>
          <button
            type="button"
            className="primary"
            disabled={state.combos.length >= MAX_COMBOS}
            onClick={onAddCombo}
          >
            + Add
          </button>
        </div>

        <div className="item-list">
          {state.combos.map((c, idx) => (
            <button
              key={c.id}
              type="button"
              className="list-row"
              aria-pressed={safeIdx === idx}
              onClick={() => setSelectedIdx(idx)}
            >
              <span>
                {c.enabled ? "● " : "○ "}
                {c.name || `Combo #${idx + 1}`}
              </span>
              <span className="muted small">
                L{c.layer + 1} · {c.positions.length}k
                {duplicates.has(idx) ? " ⚠" : ""}
              </span>
            </button>
          ))}
          {state.combos.length === 0 && (
            <p className="muted small" style={{ margin: "0.25rem 0" }}>
              No combos configured. Click "+ Add" to bind a chord of 2–6 keys to an action.
            </p>
          )}
        </div>
      </div>

      {current ? (
        <div className="panel-inner">
          <div className="card">
            <div className="card-header">
              <div className="toolbar-group">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={current.enabled}
                    onChange={(e) => onUpdateCombo(safeIdx, { enabled: e.target.checked })}
                  />
                  <span>Enabled</span>
                </label>
                <input
                  type="text"
                  aria-label="Combo name"
                  placeholder="Combo name"
                  value={current.name}
                  onChange={(e) => onUpdateCombo(safeIdx, { name: e.target.value })}
                />
                <select
                  aria-label="Combo layer"
                  value={current.layer}
                  onChange={(e) => onUpdateCombo(safeIdx, { layer: Number(e.target.value) })}
                >
                  {state.layerNames.map((name, i) => (
                    <option key={i} value={i}>
                      Layer {i + 1}: {name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  onDeleteCombo(safeIdx);
                  setSelectedIdx(Math.max(0, safeIdx - 1));
                }}
              >
                Delete
              </button>
            </div>

            <p className="small muted" style={{ margin: "0 0 0.5rem" }}>
              Click {MIN_COMBO_MEMBERS}–{MAX_COMBO_MEMBERS} trigger keys on Layer {current.layer + 1}:{" "}
              <strong className="mono">
                {current.positions.length > 0 ? current.positions.join(", ") : "none selected"}
              </strong>{" "}
              →{" "}
              <strong>
                {formatKeySummary(current.action, languageId, state.layerNames, macroNames, superkeyNames)}
              </strong>
            </p>

            {current.positions.length < MIN_COMBO_MEMBERS && (
              <div className="banner banner-warn" style={{ marginBottom: "0.5rem" }}>
                <span>Select at least {MIN_COMBO_MEMBERS} trigger keys for this combo to fire.</span>
              </div>
            )}
            {duplicates.has(safeIdx) && (
              <div className="banner banner-warn" style={{ marginBottom: "0.5rem" }}>
                <span>Duplicate combo: another enabled combo uses the same keys on this layer.</span>
              </div>
            )}
            {breakWarnings.length > 0 && (
              <div className="banner banner-error" style={{ marginBottom: "0.5rem" }}>
                <span>{breakWarnings.join(" ")}</span>
              </div>
            )}
          </div>

          <KeyboardSvg
            boardId={state.boardId}
            layer={current.layer}
            keysPerLayer={spec.keysPerLayer}
            ledsPerLayer={spec.ledsPerLayer}
            keymap={state.keymap}
            colormap={state.colormap}
            palette={state.palette}
            languageId={languageId}
            layerNames={state.layerNames}
            macroNames={macroNames}
            superkeyNames={superkeyNames}
            highlightedPositions={memberSet}
            warnPositions={warnSet}
            ariaLabel={`Select trigger keys for combo ${current.name || safeIdx + 1}`}
            onKeyClick={(keyIndex) => togglePosition(keyIndex)}
          />

          <KeyPicker
            title="Combo output action"
            currentCode={current.action}
            languageId={languageId}
            layerNames={state.layerNames}
            superkeys={state.superkeys}
            macros={state.macros}
            capabilities={state.capabilities}
            isRaise1={spec.family === "Raise"}
            allowDualUse={false}
            onSelect={(code) => onUpdateCombo(safeIdx, { action: code })}
          />
        </div>
      ) : (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            Select or add a combo on the left to configure trigger keys and output action.
          </p>
        </div>
      )}
    </div>
  );
}
