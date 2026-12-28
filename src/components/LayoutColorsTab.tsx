import { useMemo, useState } from "react";
import { getBoardGeometry } from "../core/geometry";
import { getHardwareSpec } from "../core/hardware";
import { KEY_TRANSPARENT } from "../core/keycodes";
import type { KeyboardState, RGBColor } from "../core/types";
import { ColorPalettePanel } from "./ColorPalettePanel";
import { KeyboardSvg } from "./KeyboardSvg";
import { KeyPicker } from "./KeyPicker";

interface LayoutColorsTabProps {
  state: KeyboardState;
  activeLayer: number;
  languageId: string;
  onSelectLayer: (layer: number) => void;
  onRenameLayer: (layer: number, name: string) => void;
  onSetDefaultLayer: (layer: number) => void;
  onCopyLayerKeys: (fromLayer: number, toLayer: number) => void;
  onClearLayerKeys: (layer: number) => void;
  onSetKeyCode: (layer: number, keyIndex: number, code: number) => void;
  onChangePaletteColor: (slot: number, color: RGBColor) => void;
  onPaintLed: (layer: number, ledIndex: number, slot: number) => void;
  onPaintTarget: (layer: number, target: "all-keys" | "left" | "right" | "underglow", slot: number) => void;
  onCopyColorsFromLayer: (fromLayer: number, toLayer: number) => void;
}

export function LayoutColorsTab({
  state,
  activeLayer,
  languageId,
  onSelectLayer,
  onRenameLayer,
  onSetDefaultLayer,
  onCopyLayerKeys,
  onClearLayerKeys,
  onSetKeyCode,
  onChangePaletteColor,
  onPaintLed,
  onPaintTarget,
  onCopyColorsFromLayer,
}: LayoutColorsTabProps) {
  const spec = getHardwareSpec(state.boardId);
  const geom = useMemo(() => getBoardGeometry(state.boardId), [state.boardId]);
  const [selectedKeyIndex, setSelectedKeyIndex] = useState<number>(geom.keys[0]?.index ?? 0);
  const [editorMode, setEditorMode] = useState<"keys" | "colors">("keys");
  const [activeSwatch, setActiveSwatch] = useState<number>(7);
  const [copySource, setCopySource] = useState<number>(0);

  const macroNames = useMemo(() => state.macros.map((m) => m.name), [state.macros]);
  const superkeyNames = useMemo(() => state.superkeys.map((s) => s.name), [state.superkeys]);
  const currentCode = state.keymap[activeLayer * spec.keysPerLayer + selectedKeyIndex] ?? 0;

  return (
    <div className="panel-inner">
      <div className="card" style={{ padding: "0.75rem" }}>
        <div className="layer-strip">
          <div className="layer-pills" role="group" aria-label="Layers">
            {state.layerNames.map((name, idx) => (
              <button
                key={idx}
                type="button"
                className="layer-pill"
                aria-pressed={activeLayer === idx}
                onClick={() => onSelectLayer(idx)}
              >
                L{idx + 1}: {name}
                {state.settings.defaultLayer === idx ? " ★" : ""}
              </button>
            ))}
          </div>

          <div className="toolbar-group">
            <button
              type="button"
              aria-pressed={editorMode === "keys"}
              onClick={() => setEditorMode("keys")}
            >
              Keys
            </button>
            <button
              type="button"
              aria-pressed={editorMode === "colors"}
              onClick={() => setEditorMode("colors")}
            >
              Colors
            </button>
          </div>
        </div>

        <div className="toolbar-group" style={{ marginTop: "0.65rem" }}>
          <label className="small muted" htmlFor="layer-name-input" style={{ fontWeight: 600 }}>
            Layer name:
          </label>
          <input
            id="layer-name-input"
            type="text"
            value={state.layerNames[activeLayer] ?? ""}
            onChange={(e) => onRenameLayer(activeLayer, e.target.value)}
            style={{ maxWidth: "180px" }}
          />
          <button
            type="button"
            disabled={state.settings.defaultLayer === activeLayer}
            onClick={() => onSetDefaultLayer(activeLayer)}
          >
            {state.settings.defaultLayer === activeLayer ? "Default Layer ★" : "Set Default"}
          </button>

          <div className="toolbar-group" style={{ marginInlineStart: "auto" }}>
            <select
              aria-label="Copy keys from layer"
              value={copySource}
              onChange={(e) => setCopySource(Number(e.target.value))}
            >
              {state.layerNames.map((name, idx) => (
                <option key={idx} value={idx}>
                  L{idx + 1}: {name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={copySource === activeLayer}
              onClick={() => onCopyLayerKeys(copySource, activeLayer)}
            >
              Copy Keys
            </button>
            <button
              type="button"
              onClick={() => onClearLayerKeys(activeLayer)}
              title="Set all keys on this layer to Transparent"
            >
              Clear Layer
            </button>
          </div>
        </div>
      </div>

      <KeyboardSvg
        boardId={state.boardId}
        layer={activeLayer}
        keysPerLayer={spec.keysPerLayer}
        ledsPerLayer={spec.ledsPerLayer}
        keymap={state.keymap}
        colormap={state.colormap}
        palette={state.palette}
        languageId={languageId}
        layerNames={state.layerNames}
        macroNames={macroNames}
        superkeyNames={superkeyNames}
        selectedKeyIndex={editorMode === "keys" ? selectedKeyIndex : null}
        paintMode={editorMode === "colors"}
        ariaLabel={`${spec.displayName} layer ${activeLayer + 1} (${state.layerNames[activeLayer]})`}
        onKeyClick={(keyIndex, ledIndex) => {
          if (editorMode === "colors") {
            onPaintLed(activeLayer, ledIndex, activeSwatch);
          } else {
            setSelectedKeyIndex(keyIndex);
          }
        }}
        onKeyPaint={(ledIndex) => onPaintLed(activeLayer, ledIndex, activeSwatch)}
      />

      {editorMode === "keys" ? (
        <KeyPicker
          title={`Key #${selectedKeyIndex} (Layer ${activeLayer + 1})`}
          currentCode={currentCode}
          languageId={languageId}
          layerNames={state.layerNames}
          superkeys={state.superkeys}
          macros={state.macros}
          capabilities={state.capabilities}
          isRaise1={spec.family === "Raise"}
          onSelect={(code) => onSetKeyCode(activeLayer, selectedKeyIndex, code)}
        />
      ) : (
        <ColorPalettePanel
          spec={spec}
          boardId={state.boardId}
          activeLayer={activeLayer}
          layerNames={state.layerNames}
          palette={state.palette}
          activeSwatch={activeSwatch}
          paintMode={true}
          onSelectSwatch={setActiveSwatch}
          onTogglePaintMode={() => setEditorMode("keys")}
          onChangeColor={onChangePaletteColor}
          onPaintTarget={(target) => onPaintTarget(activeLayer, target, activeSwatch)}
          onCopyColorsFromLayer={(src) => onCopyColorsFromLayer(src, activeLayer)}
        />
      )}

      {currentCode === KEY_TRANSPARENT && activeLayer === 0 && editorMode === "keys" && (
        <p className="muted small" style={{ margin: 0 }}>
          Note: Transparent keys on Layer 1 fall through to nothing unless another layer is active underneath.
        </p>
      )}
    </div>
  );
}
