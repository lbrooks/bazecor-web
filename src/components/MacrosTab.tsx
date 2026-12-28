import { useState } from "react";
import { decodeKey } from "../core/keycodes";
import { measureMacrosBytes, textToMacroActions } from "../core/parsers";
import type { KeyboardState, MacroAction, MacroActionType } from "../core/types";

interface MacrosTabProps {
  state: KeyboardState;
  languageId: string;
  isLive: boolean;
  onAddMacro: () => void;
  onDeleteMacro: (idx: number) => void;
  onRenameMacro: (idx: number, name: string) => void;
  onUpdateMacroActions: (idx: number, actions: MacroAction[]) => void;
  onTriggerMacro?: (idx: number) => void;
}

const ACTION_TYPE_LABELS: Record<MacroActionType, string> = {
  1: "Random Interval (ms)",
  2: "Wait (ms)",
  3: "Key Down (16-bit)",
  4: "Key Up (16-bit)",
  5: "Tap Key (16-bit)",
  6: "HID Code Down",
  7: "HID Code Up",
  8: "HID Code Tap",
};

export function MacrosTab({
  state,
  languageId,
  isLive,
  onAddMacro,
  onDeleteMacro,
  onRenameMacro,
  onUpdateMacroActions,
  onTriggerMacro,
}: MacrosTabProps) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [quickText, setQuickText] = useState("");
  const [skippedNote, setSkippedNote] = useState("");

  const safeIdx = Math.min(selectedIdx, Math.max(0, state.macros.length - 1));
  const current = state.macros[safeIdx] ?? null;

  const usedBytes = measureMacrosBytes(state.macros);
  const memoryPct = Math.min(100, Math.round((usedBytes / Math.max(1, state.macrosMemory)) * 100));

  const appendText = () => {
    if (!current || !quickText) return;
    const { actions, skipped } = textToMacroActions(quickText);
    if (skipped.length > 0) {
      setSkippedNote(`Skipped unsupported non-US characters: ${Array.from(new Set(skipped)).join(" ")}`);
    } else {
      setSkippedNote("");
    }
    onUpdateMacroActions(safeIdx, [...current.actions, ...actions]);
    setQuickText("");
  };

  const addAction = (type: MacroActionType) => {
    if (!current) return;
    const defaultCode: number | [number, number] =
      type === 1 ? [50, 150] : type === 2 ? 100 : 4; // 'A' or 100ms
    onUpdateMacroActions(safeIdx, [...current.actions, { type, keyCode: defaultCode }]);
  };

  const moveStep = (stepIdx: number, delta: -1 | 1) => {
    if (!current) return;
    const target = stepIdx + delta;
    if (target < 0 || target >= current.actions.length) return;
    const copy = [...current.actions];
    const tmp = copy[stepIdx];
    copy[stepIdx] = copy[target];
    copy[target] = tmp;
    onUpdateMacroActions(safeIdx, copy);
  };

  const updateStep = (stepIdx: number, next: MacroAction) => {
    if (!current) return;
    const copy = [...current.actions];
    copy[stepIdx] = next;
    onUpdateMacroActions(safeIdx, copy);
  };

  const removeStep = (stepIdx: number) => {
    if (!current) return;
    onUpdateMacroActions(
      safeIdx,
      current.actions.filter((_, i) => i !== stepIdx),
    );
  };

  return (
    <div className="split-editor">
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Macros ({state.macros.length})</h2>
          <button type="button" className="primary" onClick={onAddMacro}>
            + Add
          </button>
        </div>

        <div className="field-row">
          <div className="field-label">
            <span className="muted small">Memory</span>
            <span className="mono small">
              {usedBytes} / {state.macrosMemory} B ({memoryPct}%)
            </span>
          </div>
          <div className="meter-bar" role="progressbar" aria-valuenow={usedBytes} aria-valuemin={0} aria-valuemax={state.macrosMemory}>
            <div className="meter-fill" style={{ width: `${memoryPct}%` }} />
          </div>
        </div>

        <div className="item-list">
          {state.macros.map((m, idx) => (
            <button
              key={m.id}
              type="button"
              className="list-row"
              aria-pressed={safeIdx === idx}
              onClick={() => setSelectedIdx(idx)}
            >
              <span>
                M{idx + 1}
                {m.name ? ` · ${m.name}` : ""}
              </span>
              <span className="muted small">{m.actions.length} steps</span>
            </button>
          ))}
          {state.macros.length === 0 && (
            <p className="muted small" style={{ margin: "0.25rem 0" }}>
              No macros defined yet. Click "+ Add" to create one.
            </p>
          )}
        </div>
      </div>

      {current ? (
        <div className="card">
          <div className="card-header">
            <div className="toolbar-group">
              <label className="small muted" htmlFor="macro-name" style={{ fontWeight: 600 }}>
                M{safeIdx + 1} name:
              </label>
              <input
                id="macro-name"
                type="text"
                value={current.name}
                placeholder="e.g. Email signature"
                onChange={(e) => onRenameMacro(safeIdx, e.target.value)}
              />
            </div>

            <div className="toolbar-group">
              {isLive && onTriggerMacro && (
                <button type="button" onClick={() => onTriggerMacro(safeIdx)}>
                  Test Macro
                </button>
              )}
              <button
                type="button"
                className="danger"
                onClick={() => {
                  onDeleteMacro(safeIdx);
                  setSelectedIdx(Math.max(0, safeIdx - 1));
                }}
              >
                Delete
              </button>
            </div>
          </div>

          <div className="toolbar-group" style={{ marginBottom: "0.65rem" }}>
            <input
              type="text"
              aria-label="Quick type text into macro"
              placeholder="Type text to append as HID steps…"
              value={quickText}
              onChange={(e) => setQuickText(e.target.value)}
              style={{ flex: 1, minWidth: "200px" }}
              onKeyDown={(e) => {
                if (e.key === "Enter") appendText();
              }}
            />
            <button type="button" onClick={appendText}>
              Append Text
            </button>
          </div>

          {skippedNote && (
            <p className="small" style={{ color: "var(--warn)", margin: "0 0 0.5rem" }}>
              {skippedNote}
            </p>
          )}

          <div className="toolbar-group">
            <button type="button" onClick={() => addAction(8)}>+ HID Tap</button>
            <button type="button" onClick={() => addAction(6)}>+ HID Down</button>
            <button type="button" onClick={() => addAction(7)}>+ HID Up</button>
            <button type="button" onClick={() => addAction(5)}>+ Key Tap</button>
            <button type="button" onClick={() => addAction(2)}>+ Wait (ms)</button>
            <button type="button" onClick={() => addAction(1)}>+ Interval (ms)</button>
          </div>

          <div className="macro-steps">
            {current.actions.map((step, i) => {
              const isInterval = step.type === 1;
              const isDelay = step.type === 2;
              const val = Array.isArray(step.keyCode) ? step.keyCode : [step.keyCode, 0];
              const labelPreview =
                !isInterval && !isDelay ? decodeKey(val[0], languageId).primary || `#${val[0]}` : "";

              return (
                <div key={i} className="macro-step">
                  <span className="muted mono small" style={{ minWidth: "24px" }}>
                    {i + 1}.
                  </span>
                  <select
                    aria-label={`Step ${i + 1} type`}
                    value={step.type}
                    onChange={(e) => {
                      const nextType = Number(e.target.value) as MacroActionType;
                      updateStep(i, {
                        type: nextType,
                        keyCode: nextType === 1 ? [val[0] || 50, val[1] || 150] : val[0],
                      });
                    }}
                  >
                    {([1, 2, 3, 4, 5, 6, 7, 8] as MacroActionType[]).map((t) => (
                      <option key={t} value={t}>
                        {ACTION_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>

                  {isInterval ? (
                    <>
                      <input
                        type="number"
                        aria-label={`Step ${i + 1} min ms`}
                        min={0}
                        max={65535}
                        value={val[0]}
                        style={{ width: "86px" }}
                        onChange={(e) =>
                          updateStep(i, { type: 1, keyCode: [Number(e.target.value) || 0, val[1]] })
                        }
                      />
                      <span className="small muted">to</span>
                      <input
                        type="number"
                        aria-label={`Step ${i + 1} max ms`}
                        min={0}
                        max={65535}
                        value={val[1]}
                        style={{ width: "86px" }}
                        onChange={(e) =>
                          updateStep(i, { type: 1, keyCode: [val[0], Number(e.target.value) || 0] })
                        }
                      />
                    </>
                  ) : (
                    <>
                      <input
                        type="number"
                        aria-label={`Step ${i + 1} value`}
                        min={0}
                        max={step.type >= 6 ? 255 : 65535}
                        value={val[0]}
                        style={{ width: "92px" }}
                        onChange={(e) =>
                          updateStep(i, { type: step.type, keyCode: Number(e.target.value) || 0 })
                        }
                      />
                      {labelPreview && (
                        <span className="status-pill mono">{labelPreview}</span>
                      )}
                    </>
                  )}

                  <div className="toolbar-group" style={{ marginInlineStart: "auto" }}>
                    <button type="button" onClick={() => moveStep(i, -1)} disabled={i === 0} aria-label="Move step up">
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => moveStep(i, 1)}
                      disabled={i === current.actions.length - 1}
                      aria-label="Move step down"
                    >
                      ↓
                    </button>
                    <button type="button" className="danger" onClick={() => removeStep(i)} aria-label="Remove step">
                      ×
                    </button>
                  </div>
                </div>
              );
            })}
            {current.actions.length === 0 && (
              <p className="muted small" style={{ margin: "0.25rem 0" }}>
                This macro has no steps yet.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="card">
          <p className="muted" style={{ margin: 0 }}>
            Select or add a macro on the left to edit its sequence.
          </p>
        </div>
      )}
    </div>
  );
}
