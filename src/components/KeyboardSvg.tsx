import { useRef } from "react";
import { getBoardGeometry } from "../core/geometry";
import { decodeKey } from "../core/keycodes";
import { rgbToHex } from "../core/parsers";
import type { BoardId, RGBColor } from "../core/types";

interface KeyboardSvgProps {
  boardId: BoardId;
  layer: number;
  keysPerLayer: number;
  ledsPerLayer: number;
  keymap: readonly number[];
  colormap: readonly number[];
  palette: readonly RGBColor[];
  languageId: string;
  layerNames: readonly string[];
  macroNames: readonly string[];
  superkeyNames: readonly string[];
  selectedKeyIndex?: number | null;
  paintMode?: boolean;
  highlightedPositions?: ReadonlySet<number>;
  warnPositions?: ReadonlySet<number>;
  ariaLabel?: string;
  onKeyClick: (keyIndex: number, ledIndex: number) => void;
  onKeyPaint?: (ledIndex: number) => void;
}

export function KeyboardSvg({
  boardId,
  layer,
  keysPerLayer,
  ledsPerLayer,
  keymap,
  colormap,
  palette,
  languageId,
  layerNames,
  macroNames,
  superkeyNames,
  selectedKeyIndex = null,
  paintMode = false,
  highlightedPositions,
  warnPositions,
  ariaLabel = "Keyboard layout",
  onKeyClick,
  onKeyPaint,
}: KeyboardSvgProps) {
  const geom = getBoardGeometry(boardId);
  const paintingRef = useRef(false);

  const layerKeyOffset = layer * keysPerLayer;
  const layerLedOffset = layer * ledsPerLayer;

  const endPaint = () => {
    paintingRef.current = false;
  };

  return (
    <div
      className="keyboard-stage"
      onPointerUp={endPaint}
      onPointerLeave={endPaint}
    >
      <svg
        className="keyboard-svg"
        viewBox={geom.viewBox}
        role="img"
        aria-label={ariaLabel}
      >
        {geom.keys.map((key) => {
          const code = keymap[layerKeyOffset + key.index] ?? 0;
          const colorIdx = colormap[layerLedOffset + key.ledIndex] ?? 15;
          const rgb = palette[colorIdx] ?? { r: 0, g: 0, b: 0 };
          const hasLed = colorIdx !== 15 && (rgb.r > 0 || rgb.g > 0 || rgb.b > 0);
          const ledHex = rgbToHex(rgb);

          const decoded = decodeKey(code, languageId, layerNames, macroNames, superkeyNames);
          const isSelected = selectedKeyIndex === key.index;
          const isComboMember = highlightedPositions?.has(key.index) ?? false;
          const isComboWarn = warnPositions?.has(key.index) ?? false;

          const customPath = key.thumbType ? geom.paths[key.thumbType] : undefined;
          const center = key.thumbType
            ? geom.centers[key.thumbType] ?? [key.w / 2, key.h / 2 - 2]
            : [key.w / 2, key.h / 2 - 2];
          const rotation = key.thumbType ? geom.rotations[key.thumbType] ?? 0 : 0;

          const primaryText = decoded.primary;
          const primaryFontSize =
            primaryText.length >= 9 ? 8.5 : primaryText.length >= 6 ? 10 : primaryText.length >= 3 ? 11.5 : 14;
          const modText = decoded.modifiers?.length ? decoded.modifiers.join("+") : "";
          const holdText = decoded.hold ? decoded.hold : "";

          const cls = [
            "key-group",
            isSelected ? "selected" : "",
            isComboMember ? "combo-member" : "",
            isComboWarn ? "combo-warn" : "",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <g
              key={key.index}
              className={cls}
              transform={`translate(${key.x}, ${key.y})`}
              role="button"
              tabIndex={0}
              aria-label={`Key ${key.index}: ${[modText, primaryText, decoded.subtitle, holdText].filter(Boolean).join(" ") || "Blank"}`}
              aria-pressed={isSelected || isComboMember}
              onClick={() => onKeyClick(key.index, key.ledIndex)}
              onPointerDown={() => {
                if (paintMode && onKeyPaint) {
                  paintingRef.current = true;
                  onKeyPaint(key.ledIndex);
                }
              }}
              onPointerEnter={() => {
                if (paintMode && paintingRef.current && onKeyPaint) {
                  onKeyPaint(key.ledIndex);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onKeyClick(key.index, key.ledIndex);
                }
              }}
            >
              {customPath ? (
                <>
                  <path d={customPath.base} className="key-base key-outline" />
                  <path
                    d={customPath.inner}
                    className="key-cap"
                    transform="translate(4, 0)"
                    fill={paintMode && hasLed ? ledHex : undefined}
                    style={
                      hasLed
                        ? { stroke: ledHex, strokeWidth: paintMode ? 1.5 : 2.5 }
                        : undefined
                    }
                  />
                </>
              ) : (
                <>
                  <rect
                    x={0}
                    y={0}
                    width={key.w}
                    height={key.h}
                    rx={6}
                    className="key-base key-outline"
                  />
                  <rect
                    x={3}
                    y={2}
                    width={key.w - 6}
                    height={key.h - 8}
                    rx={4}
                    className="key-cap"
                    style={
                      paintMode && hasLed
                        ? { fill: ledHex, fillOpacity: 0.45 }
                        : undefined
                    }
                  />
                  {hasLed && (
                    <rect
                      x={10}
                      y={key.h - 10}
                      width={key.w - 20}
                      height={3.5}
                      rx={1.75}
                      fill={ledHex}
                    />
                  )}
                </>
              )}

              <g
                transform={
                  rotation !== 0
                    ? `translate(${center[0]}, ${center[1]}) rotate(${rotation})`
                    : `translate(${center[0]}, ${center[1]})`
                }
              >
                {modText && (
                  <text y={-13} fontSize={7.8} className="key-label-hold">
                    {modText}
                  </text>
                )}
                {decoded.subtitle ? (
                  <>
                    <text y={modText ? -3 : -6} fontSize={8.5} className="key-label-sub">
                      {primaryText}
                    </text>
                    <text y={modText ? 8 : 6} fontSize={decoded.subtitle.length > 6 ? 8.5 : 10.5} className="key-label-primary">
                      {decoded.subtitle}
                    </text>
                  </>
                ) : (
                  <text
                    y={modText ? 1 : holdText ? -4 : 0}
                    fontSize={primaryFontSize}
                    className="key-label-primary"
                  >
                    {primaryText}
                  </text>
                )}
                {holdText && (
                  <text y={11} fontSize={8} className="key-label-hold">
                    {holdText}
                  </text>
                )}
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
