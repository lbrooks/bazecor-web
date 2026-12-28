import { useMemo, useState } from "react";
import { getHardwareSpec } from "../core/hardware";
import { KEY_UNSET_SUPERKEY, formatKeySummary } from "../core/keycodes";
import { isQukeySuperkey } from "../core/parsers";
import type { KeyboardState } from "../core/types";
import { KeyPicker } from "./KeyPicker";

interface SuperkeysTabProps {
  state: KeyboardState;
  languageId: string;
  onAddSuperkey: () => void;
  onDeleteSuperkey: (idx: number) => void;
  onRenameSuperkey: (idx: number, name: string) => void;
  onSetSuperkeyAction: (idx: number, slot: number, code: number) => void;
}

const SLOT_LABELS = ["Tap", "Hold", "Tap & Hold", "2× Tap", "2× Tap & Hold"] as const;

export function SuperkeysTab({
  state,
  languageId,
  onAddSuperkey,
  onDeleteSuperkey,
  onRenameSuperkey,
  onSetSuperkeyAction,
}: SuperkeysTabProps) {
  const spec = getHardwareSpec(state.boardId);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState(0);

  const safeIdx = Math.min(selectedIdx, Math.max(0, state.superkeys.length - 1));
  const current = state.superkeys[safeIdx] ?? null;
  const macroNames = useMemo(() => state.macros.map((m) => m.name), [state.macros]);
  const superkeyNames = useMemo(() => state.superkeys.map((s) => s.name), [state.superkeys]);

  return (
    <div className="split-editor">
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Superkeys ({state.superkeys.length})</h2>
          <button type="button" className="primary" onClick={onAddSuperkey}>
            + Add
          </button>
        </div>

        <div className="item-list">
          {state.superkeys.map((sk, idx) => {
            const qukey = isQukeySuperkey(sk);
            return (
              <button
                key={sk.id}
                type="button"
                className="list-row"
                aria-pressed={safeIdx === idx}
                onClick={() => setSelectedIdx(idx)}
              >
                <span>
                  SK{idx + 1}
                  {sk.name ? ` · ${sk.name}` : ""}
                </span>
                {qukey && <span className="badge badge-ok">Qukey</span>}
              </button>
            );
          })}
          {state.superkeys.length === 0 && (
            <p className="muted small" style={{ margin: "0.25rem 0" }}>
              No superkeys defined yet. Click "+ Add" to create one.
            </p>
          )}
        </div>
      </div>

      {current ? (
        <div className="panel-inner">
          <div className="card">
            <div className="card-header">
              <div className="toolbar-group">
                <label className="small muted" htmlFor="sk-name" style={{ fontWeight: 600 }}>
                  SK{safeIdx + 1} name:
                </label>
                <input
                  id="sk-name"
                  type="text"
                  value={current.name}
                  placeholder="e.g. Space / Nav"
                  onChange={(e) => onRenameSuperkey(safeIdx, e.target.value)}
                />
                {isQukeySuperkey(current) ? (
                  <span className="badge badge-ok">Combo / Qukey compatible</span>
                ) : (
                  <span className="badge badge-warn">Not Qukey-compatible</span>
                )}
              </div>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  onDeleteSuperkey(safeIdx);
                  setSelectedIdx(Math.max(0, safeIdx - 1));
                }}
              >
                Delete
              </button>
            </div>

            <p className="muted small" style={{ margin: "0 0 0.75rem" }}>
              Empty slots serialize as code <code>1</code> (never <code>0</code>, which delimits
              superkeys in firmware memory).
            </p>

            <div className="slot-grid">
              {SLOT_LABELS.map((label, slotIdx) => {
                const code = current.actions[slotIdx] ?? KEY_UNSET_SUPERKEY;
                const display =
                  code === KEY_UNSET_SUPERKEY || code === 0
                    ? "Unset"
                    : formatKeySummary(code, languageId, state.layerNames, macroNames, superkeyNames);
                return (
                  <button
                    key={label}
                    type="button"
                    className="slot-btn"
                    aria-pressed={selectedSlot === slotIdx}
                    onClick={() => setSelectedSlot(slotIdx)}
                  >
                    <span className="small muted">{label}</span>
                    <strong>{display}</strong>
                  </button>
                );
              })}
            </div>

            <div className="toolbar-group">
              <button
                type="button"
                onClick={() => onSetSuperkeyAction(safeIdx, selectedSlot, KEY_UNSET_SUPERKEY)}
              >
                Clear Slot
              </button>
            </div>
          </div>

          <KeyPicker
            title={`Assign ${SLOT_LABELS[selectedSlot]} action`}
            currentCode={current.actions[selectedSlot] === KEY_UNSET_SUPERKEY ? 0 : current.actions[selectedSlot]}
            languageId={languageId}
            layerNames={state.layerNames}
            superkeys={state.superkeys}
            macros={state.macros}
            capabilities={state.capabilities}
            isRaise1={spec.family === "Raise"}
            allowDualUse={false}
            onSelect={(code) =>
              onSetSuperkeyAction(safeIdx, selectedSlot, code === 0 || code === 65535 ? KEY_UNSET_SUPERKEY : code)
            }
          />
        </div>
      ) : (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            Select or add a superkey on the left to configure its 5 actions.
          </p>
        </div>
      )}
    </div>
  );
}
