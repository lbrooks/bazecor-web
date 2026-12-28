import { useState } from "react";
import { getBoardGeometry } from "../core/geometry";
import { hexToRgb, rgb2w, rgbToHex } from "../core/parsers";
import type { BoardId, HardwareSpec, RGBColor } from "../core/types";

interface ColorPalettePanelProps {
  spec: HardwareSpec;
  boardId: BoardId;
  activeLayer: number;
  layerNames: readonly string[];
  palette: readonly RGBColor[];
  activeSwatch: number;
  paintMode: boolean;
  onSelectSwatch: (idx: number) => void;
  onTogglePaintMode: () => void;
  onChangeColor: (idx: number, rgb: RGBColor) => void;
  onPaintTarget: (target: "all-keys" | "left" | "right" | "underglow") => void;
  onCopyColorsFromLayer: (sourceLayer: number) => void;
}

export function ColorPalettePanel({
  spec,
  boardId,
  activeLayer,
  layerNames,
  palette,
  activeSwatch,
  paintMode,
  onSelectSwatch,
  onTogglePaintMode,
  onChangeColor,
  onPaintTarget,
  onCopyColorsFromLayer,
}: ColorPalettePanelProps) {
  const [copyFrom, setCopyFrom] = useState(0);
  const current = palette[activeSwatch] ?? { r: 0, g: 0, b: 0 };
  const rgbw = rgb2w(current);
  const geom = getBoardGeometry(boardId);
  const keyCount = geom.keys.length;

  return (
    <div className="card">
      <div className="card-header">
        <div className="toolbar-group">
          <h2 className="card-title">Palette ({spec.isRGBW ? "RGBW" : "RGB"} · 16 slots)</h2>
          <button
            type="button"
            aria-pressed={paintMode}
            onClick={onTogglePaintMode}
          >
            {paintMode ? "Paint Mode: ON" : "Paint Mode: OFF"}
          </button>
        </div>

        <div className="toolbar-group">
          <input
            type="color"
            aria-label={`Color for palette slot ${activeSwatch}`}
            value={rgbToHex(current)}
            onChange={(e) => onChangeColor(activeSwatch, hexToRgb(e.target.value))}
          />
          <span className="mono small">
            {rgbToHex(current).toUpperCase()} · RGB({current.r}, {current.g}, {current.b})
          </span>
          {spec.isRGBW && (
            <span className="status-pill mono" title="Converted RGBW wire values">
              W:{rgbw.w}
            </span>
          )}
        </div>
      </div>

      <div className="palette-strip">
        {palette.map((c, idx) => {
          const hex = rgbToHex(c);
          return (
            <button
              key={idx}
              type="button"
              className="swatch-btn"
              aria-pressed={activeSwatch === idx}
              onClick={() => onSelectSwatch(idx)}
              title={`Slot ${idx}: ${hex.toUpperCase()}`}
            >
              <span className="swatch-box" style={{ background: hex }} />
              <span className="mono">{idx === 15 ? "Off/15" : `#${idx}`}</span>
            </button>
          );
        })}
      </div>

      <div className="toolbar-group" style={{ marginTop: "0.75rem" }}>
        <span className="small muted" style={{ fontWeight: 600 }}>Quick fill (Layer {activeLayer + 1}):</span>
        <button type="button" onClick={() => onPaintTarget("all-keys")}>
          All Keys ({keyCount})
        </button>
        <button type="button" onClick={() => onPaintTarget("left")}>
          Left Half
        </button>
        <button type="button" onClick={() => onPaintTarget("right")}>
          Right Half
        </button>
        {spec.underglowLeds > 0 && (
          <button type="button" onClick={() => onPaintTarget("underglow")}>
            Underglow ({spec.underglowLeds})
          </button>
        )}

        <div className="toolbar-group" style={{ marginInlineStart: "auto" }}>
          <select
            aria-label="Source layer to copy colors from"
            value={copyFrom}
            onChange={(e) => setCopyFrom(Number(e.target.value))}
          >
            {layerNames.map((name, i) => (
              <option key={i} value={i}>
                L{i + 1}: {name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={copyFrom === activeLayer}
            onClick={() => onCopyColorsFromLayer(copyFrom)}
          >
            Copy Colors
          </button>
        </div>
      </div>
    </div>
  );
}
