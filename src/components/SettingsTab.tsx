import { useEffect, useState } from "react";
import { BATTERY_STATUS_LABELS, getHardwareSpec } from "../core/hardware";
import type { ColorSchemePreference, KeyboardSettings, KeyboardState } from "../core/types";

interface SettingsTabProps {
  state: KeyboardState;
  colorScheme: ColorSchemePreference;
  isLive: boolean;
  onColorSchemeChange: (pref: ColorSchemePreference) => void;
  onUpdateSettings: (patch: Partial<KeyboardSettings>) => void;
  onRenameNeuron: (name: string) => void;
  onRefreshBattery?: () => void;
}

export function SettingsTab({
  state,
  colorScheme,
  isLive,
  onColorSchemeChange,
  onUpdateSettings,
  onRenameNeuron,
  onRefreshBattery,
}: SettingsTabProps) {
  const spec = getHardwareSpec(state.boardId);
  const s = state.settings;

  const [systemScheme, setSystemScheme] = useState<"light" | "dark">(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light",
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (e: MediaQueryListEvent) => setSystemScheme(e.matches ? "dark" : "light");
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, []);

  return (
    <div className="settings-grid">
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Appearance & Neuron</h2>
        </div>

        <div className="field-row">
          <span className="field-label">Color scheme</span>
          <div className="radio-group" role="radiogroup" aria-label="Color scheme">
            <label className="checkbox-label">
              <input
                type="radio"
                name="color-scheme"
                checked={colorScheme === "system"}
                onChange={() => onColorSchemeChange("system")}
              />
              <span>System (currently {systemScheme})</span>
            </label>
            <label className="checkbox-label">
              <input
                type="radio"
                name="color-scheme"
                checked={colorScheme === "light"}
                onChange={() => onColorSchemeChange("light")}
              />
              <span>Light</span>
            </label>
            <label className="checkbox-label">
              <input
                type="radio"
                name="color-scheme"
                checked={colorScheme === "dark"}
                onChange={() => onColorSchemeChange("dark")}
              />
              <span>Dark</span>
            </label>
          </div>
        </div>

        <div className="field-row">
          <label className="field-label" htmlFor="neuron-name">
            Neuron display name (stored locally)
          </label>
          <input
            id="neuron-name"
            type="text"
            value={state.neuronName}
            onChange={(e) => onRenameNeuron(e.target.value)}
          />
        </div>

        <div className="field-row">
          <label className="field-label" htmlFor="default-layer">
            Default layer
          </label>
          <select
            id="default-layer"
            value={s.defaultLayer}
            onChange={(e) => onUpdateSettings({ defaultLayer: Number(e.target.value) })}
          >
            {state.layerNames.map((name, i) => (
              <option key={i} value={i}>
                Layer {i + 1}: {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">LEDs & Idle Sleep</h2>
        </div>

        <div className="field-row">
          <label className="field-label" htmlFor="led-bright">
            <span>Key brightness (wired)</span>
            <span className="mono">{Math.round((s.ledBrightness / 255) * 100)}%</span>
          </label>
          <input
            id="led-bright"
            type="range"
            min={0}
            max={255}
            value={s.ledBrightness}
            onChange={(e) => onUpdateSettings({ ledBrightness: Number(e.target.value) })}
          />
        </div>

        {spec.underglowLeds > 0 && (
          <div className="field-row">
            <label className="field-label" htmlFor="led-ug">
              <span>Underglow brightness (wired)</span>
              <span className="mono">{Math.round((s.ledBrightnessUG / 255) * 100)}%</span>
            </label>
            <input
              id="led-ug"
              type="range"
              min={0}
              max={255}
              value={s.ledBrightnessUG}
              onChange={(e) => onUpdateSettings({ ledBrightnessUG: Number(e.target.value) })}
            />
          </div>
        )}

        {spec.wireless && (
          <>
            <div className="field-row">
              <label className="field-label" htmlFor="led-bright-wl">
                <span>Key brightness (wireless)</span>
                <span className="mono">{Math.round((s.ledBrightnessWireless / 255) * 100)}%</span>
              </label>
              <input
                id="led-bright-wl"
                type="range"
                min={0}
                max={255}
                value={s.ledBrightnessWireless}
                onChange={(e) => onUpdateSettings({ ledBrightnessWireless: Number(e.target.value) })}
              />
            </div>

            {spec.underglowLeds > 0 && (
              <div className="field-row">
                <label className="field-label" htmlFor="led-ug-wl">
                  <span>Underglow brightness (wireless)</span>
                  <span className="mono">{Math.round((s.ledBrightnessUGWireless / 255) * 100)}%</span>
                </label>
                <input
                  id="led-ug-wl"
                  type="range"
                  min={0}
                  max={255}
                  value={s.ledBrightnessUGWireless}
                  onChange={(e) => onUpdateSettings({ ledBrightnessUGWireless: Number(e.target.value) })}
                />
              </div>
            )}
          </>
        )}

        <div className="field-row">
          <label className="field-label" htmlFor="idle-wired">
            Idle LED timeout (wired, seconds)
          </label>
          <input
            id="idle-wired"
            type="number"
            min={0}
            value={s.idleLedsTimeLimit}
            onChange={(e) => onUpdateSettings({ idleLedsTimeLimit: Math.max(0, Number(e.target.value) || 0) })}
          />
        </div>

        {spec.wireless && (
          <div className="field-row">
            <label className="field-label" htmlFor="idle-wl">
              Idle LED timeout (wireless, seconds)
            </label>
            <input
              id="idle-wl"
              type="number"
              min={0}
              value={s.idleLedsWireless}
              onChange={(e) => onUpdateSettings({ idleLedsWireless: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
        )}

        {spec.family !== "Sonsei" && (
          <>
            <label className="checkbox-label" style={{ marginBottom: "0.5rem" }}>
              <input
                type="checkbox"
                checked={s.idleLedsTrueSleep}
                onChange={(e) => onUpdateSettings({ idleLedsTrueSleep: e.target.checked })}
              />
              <span>Enable True Sleep</span>
            </label>
            <div className="field-row">
              <label className="field-label" htmlFor="true-sleep-time">
                True Sleep delay (seconds)
              </label>
              <input
                id="true-sleep-time"
                type="number"
                min={0}
                value={s.idleLedsTrueSleepTime}
                onChange={(e) => onUpdateSettings({ idleLedsTrueSleepTime: Math.max(0, Number(e.target.value) || 0) })}
              />
            </div>
          </>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Superkeys & Qukeys Timings</h2>
        </div>

        <div className="field-row">
          <label className="field-label" htmlFor="qk-hold">
            Hold timeout (ms)
          </label>
          <input
            id="qk-hold"
            type="number"
            min={0}
            value={s.qukeysHoldTimeout}
            onChange={(e) => onUpdateSettings({ qukeysHoldTimeout: Math.max(0, Number(e.target.value) || 0) })}
          />
        </div>
        <div className="field-row">
          <label className="field-label" htmlFor="qk-overlap">
            <span>Qukeys overlap threshold</span>
            <span className="mono">{s.qukeysOverlapThreshold}%</span>
          </label>
          <input
            id="qk-overlap"
            type="range"
            min={1}
            max={100}
            value={s.qukeysOverlapThreshold}
            onChange={(e) => onUpdateSettings({ qukeysOverlapThreshold: Number(e.target.value) })}
          />
        </div>
        <div className="field-row">
          <label className="field-label" htmlFor="qk-min-hold">
            Minimum hold time (ms, 0–255)
          </label>
          <input
            id="qk-min-hold"
            type="number"
            min={0}
            max={255}
            value={s.qukeysMinimumHoldTime}
            onChange={(e) =>
              onUpdateSettings({
                qukeysMinimumHoldTime: Math.max(0, Math.min(255, Number(e.target.value) || 0)),
              })
            }
          />
        </div>
        <div className="field-row">
          <label className="field-label" htmlFor="sk-timeout">
            Superkey tap timeout (ms)
          </label>
          <input
            id="sk-timeout"
            type="number"
            min={0}
            value={s.superkeysTimeout}
            onChange={(e) => onUpdateSettings({ superkeysTimeout: Math.max(0, Number(e.target.value) || 0) })}
          />
        </div>
        <div className="field-row">
          <label className="field-label" htmlFor="sk-waitfor">
            Superkey wait-for (ms)
          </label>
          <input
            id="sk-waitfor"
            type="number"
            min={0}
            value={s.superkeysWaitfor}
            onChange={(e) => onUpdateSettings({ superkeysWaitfor: Math.max(0, Number(e.target.value) || 0) })}
          />
        </div>
        <div className="field-row">
          <label className="field-label" htmlFor="sk-holdstart">
            Superkey hold start (ms)
          </label>
          <input
            id="sk-holdstart"
            type="number"
            min={0}
            value={s.superkeysHoldstart}
            onChange={(e) => onUpdateSettings({ superkeysHoldstart: Math.max(0, Number(e.target.value) || 0) })}
          />
        </div>
        <div className="field-row">
          <label className="field-label" htmlFor="sk-repeat">
            Superkey repeat (ms)
          </label>
          <input
            id="sk-repeat"
            type="number"
            min={0}
            value={s.superkeysRepeat}
            onChange={(e) => onUpdateSettings({ superkeysRepeat: Math.max(0, Number(e.target.value) || 0) })}
          />
        </div>
      </div>

      {(state.capabilities.combos || state.capabilities.autoshift || state.capabilities.capsword) && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Firmware Features</h2>
          </div>

          {state.capabilities.combos && (
            <>
              <div className="field-row">
                <label className="field-label" htmlFor="combo-win">
                  Combos match window (5–500 ms)
                </label>
                <input
                  id="combo-win"
                  type="number"
                  min={5}
                  max={500}
                  value={s.combosWindow}
                  onChange={(e) =>
                    onUpdateSettings({ combosWindow: Math.max(5, Math.min(500, Number(e.target.value) || 10)) })
                  }
                />
              </div>
              <div className="field-row">
                <label className="field-label" htmlFor="combo-idle">
                  Combos idle time (0–1000 ms, 0 = off)
                </label>
                <input
                  id="combo-idle"
                  type="number"
                  min={0}
                  max={1000}
                  value={s.combosIdleTime}
                  onChange={(e) =>
                    onUpdateSettings({ combosIdleTime: Math.max(0, Math.min(1000, Number(e.target.value) || 0)) })
                  }
                />
              </div>
            </>
          )}

          {state.capabilities.autoshift && (
            <div className="field-row">
              <label className="field-label" htmlFor="as-timeout">
                Autoshift timeout (ms)
              </label>
              <input
                id="as-timeout"
                type="number"
                min={0}
                value={s.autoshiftTimeout}
                onChange={(e) => onUpdateSettings({ autoshiftTimeout: Math.max(0, Number(e.target.value) || 0) })}
              />
            </div>
          )}

          {state.capabilities.capsword && (
            <>
              <div className="field-row">
                <label className="field-label" htmlFor="cw-timeout">
                  CapsWord timeout (ms)
                </label>
                <input
                  id="cw-timeout"
                  type="number"
                  min={0}
                  value={s.capswordTimeout}
                  onChange={(e) => onUpdateSettings({ capswordTimeout: Math.max(0, Number(e.target.value) || 0) })}
                />
              </div>
              <div className="field-row">
                <label className="field-label" htmlFor="cw-cont">
                  CapsWord continuation mask
                </label>
                <input
                  id="cw-cont"
                  type="number"
                  min={0}
                  value={s.capswordContinuation}
                  onChange={(e) => onUpdateSettings({ capswordContinuation: Math.max(0, Number(e.target.value) || 0) })}
                />
              </div>
            </>
          )}
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Mouse Keys</h2>
        </div>

        <div className="field-row">
          <label className="field-label" htmlFor="m-speed">Cursor speed</label>
          <input id="m-speed" type="number" min={0} value={s.mouseSpeed} onChange={(e) => onUpdateSettings({ mouseSpeed: Math.max(0, Number(e.target.value) || 0) })} />
        </div>
        <div className="field-row">
          <label className="field-label" htmlFor="m-sdelay">Cursor speed delay (ms)</label>
          <input id="m-sdelay" type="number" min={0} value={s.mouseSpeedDelay} onChange={(e) => onUpdateSettings({ mouseSpeedDelay: Math.max(0, Number(e.target.value) || 0) })} />
        </div>
        <div className="field-row">
          <label className="field-label" htmlFor="m-accel">Acceleration speed</label>
          <input id="m-accel" type="number" min={0} value={s.mouseAccelSpeed} onChange={(e) => onUpdateSettings({ mouseAccelSpeed: Math.max(0, Number(e.target.value) || 0) })} />
        </div>
        <div className="field-row">
          <label className="field-label" htmlFor="m-adelay">Acceleration delay (ms)</label>
          <input id="m-adelay" type="number" min={0} value={s.mouseAccelDelay} onChange={(e) => onUpdateSettings({ mouseAccelDelay: Math.max(0, Number(e.target.value) || 0) })} />
        </div>
        <div className="field-row">
          <label className="field-label" htmlFor="m-wspeed">Wheel speed</label>
          <input id="m-wspeed" type="number" min={0} value={s.mouseWheelSpeed} onChange={(e) => onUpdateSettings({ mouseWheelSpeed: Math.max(0, Number(e.target.value) || 0) })} />
        </div>
        <div className="field-row">
          <label className="field-label" htmlFor="m-wdelay">Wheel delay (ms)</label>
          <input id="m-wdelay" type="number" min={0} value={s.mouseWheelDelay} onChange={(e) => onUpdateSettings({ mouseWheelDelay: Math.max(0, Number(e.target.value) || 0) })} />
        </div>
        <div className="field-row">
          <label className="field-label" htmlFor="m-limit">Speed limit (0–127)</label>
          <input id="m-limit" type="number" min={0} max={127} value={s.mouseSpeedLimit} onChange={(e) => onUpdateSettings({ mouseSpeedLimit: Math.max(0, Math.min(127, Number(e.target.value) || 0)) })} />
        </div>
      </div>

      {spec.wireless && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Wireless & Bluetooth</h2>
            {isLive && onRefreshBattery && (
              <button type="button" onClick={onRefreshBattery}>
                Refresh Battery
              </button>
            )}
          </div>

          <p className="small" style={{ margin: "0 0 0.75rem" }}>
            Left: <strong>{state.battery.leftLevel !== null ? `${state.battery.leftLevel}%` : "—"}</strong>{" "}
            <span className="muted">
              ({state.battery.leftStatus !== null ? BATTERY_STATUS_LABELS[state.battery.leftStatus] ?? "Unknown" : "—"})
            </span>
            {spec.sides === 2 && (
              <>
                {" · "}Right: <strong>{state.battery.rightLevel !== null ? `${state.battery.rightLevel}%` : "—"}</strong>{" "}
                <span className="muted">
                  ({state.battery.rightStatus !== null ? BATTERY_STATUS_LABELS[state.battery.rightStatus] ?? "Unknown" : "—"})
                </span>
              </>
            )}
          </p>

          <label className="checkbox-label" style={{ marginBottom: "0.75rem" }}>
            <input
              type="checkbox"
              checked={s.wirelessSavingMode}
              onChange={(e) => onUpdateSettings({ wirelessSavingMode: e.target.checked })}
            />
            <span>Battery saving mode</span>
          </label>

          <div className="field-row">
            <label className="field-label" htmlFor="rf-power">RF Power</label>
            <select
              id="rf-power"
              value={s.wirelessRfPower}
              onChange={(e) => onUpdateSettings({ wirelessRfPower: Number(e.target.value) })}
            >
              <option value={0}>Low</option>
              <option value={1}>Medium</option>
              <option value={2}>High</option>
            </select>
          </div>

          <label className="checkbox-label" style={{ marginBottom: "0.75rem" }}>
            <input
              type="checkbox"
              checked={s.wirelessRfChannelHop}
              onChange={(e) => onUpdateSettings({ wirelessRfChannelHop: e.target.checked })}
            />
            <span>RF channel hopping</span>
          </label>

          <div className="field-row">
            <label className="field-label" htmlFor="bt-name">Bluetooth device name</label>
            <input
              id="bt-name"
              type="text"
              value={s.wirelessBtDeviceName}
              onChange={(e) => onUpdateSettings({ wirelessBtDeviceName: e.target.value })}
            />
          </div>
        </div>
      )}
    </div>
  );
}
