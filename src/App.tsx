import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CombosTab } from "./components/CombosTab";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { LayoutColorsTab } from "./components/LayoutColorsTab";
import { MacrosTab } from "./components/MacrosTab";
import { SettingsTab } from "./components/SettingsTab";
import { SuperkeysTab } from "./components/SuperkeysTab";
import { TopBar } from "./components/TopBar";
import { WelcomeBanner } from "./components/WelcomeBanner";
import {
  FocusClient,
  WebSerialTransport,
  computeSaveDiff,
  handshakeBoard,
  isWebSerialSupported,
  loadKeyboardState,
  readWirelessBattery,
  saveKeyboardDiff,
} from "./core/focus";
import { getBoardGeometry } from "./core/geometry";
import { DYGMA_SERIAL_FILTERS, getHardwareSpec } from "./core/hardware";
import { KEY_TRANSPARENT, KEY_UNSET_SUPERKEY } from "./core/keycodes";
import {
  createDefaultKeyboardState,
  exportBazecorBackup,
  extractNeuronMetadata,
  parseBazecorBackup,
} from "./core/parsers";
import {
  applyColorScheme,
  downloadJsonFile,
  loadNeuronMetadata,
  loadStoredColorScheme,
  loadStoredLanguage,
  pickJsonFile,
  saveNeuronMetadata,
  saveStoredLanguage,
} from "./core/storage";
import type {
  BoardId,
  ColorSchemePreference,
  ComboRecord,
  KeyboardSettings,
  KeyboardState,
  MacroAction,
  RGBColor,
} from "./core/types";

type AppTab = "layout" | "superkeys" | "macros" | "combos" | "settings";

const TABS: ReadonlyArray<{ id: AppTab; label: string }> = [
  { id: "layout", label: "Layout & Colors" },
  { id: "superkeys", label: "Superkeys" },
  { id: "macros", label: "Macros" },
  { id: "combos", label: "Combos" },
  { id: "settings", label: "Settings" },
];

export function App() {
  const webSerialSupported = isWebSerialSupported();
  const clientRef = useRef<FocusClient | null>(null);
  const tablistRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<"welcome" | "live" | "backup" | "demo">("welcome");
  const [savedState, setSavedState] = useState<KeyboardState | null>(null);
  const [state, setState] = useState<KeyboardState | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>("layout");
  const [activeLayer, setActiveLayer] = useState(0);
  const [languageId, setLanguageId] = useState<string>(() => loadStoredLanguage());
  const [colorScheme, setColorScheme] = useState<ColorSchemePreference>(() => loadStoredColorScheme());

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string>("");
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [confirmRevert, setConfirmRevert] = useState(false);

  // Sync color scheme changes from other browser tabs.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === "color-scheme") {
        setColorScheme(loadStoredColorScheme());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Roving tabindex fallback for tablist when focusgroup is unsupported.
  useEffect(() => {
    const list = tablistRef.current;
    if (!list || "focusGroup" in HTMLElement.prototype) return;

    const getTabs = () => Array.from(list.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") {
        return;
      }
      const tabs = getTabs();
      const idx = tabs.indexOf(e.target as HTMLButtonElement);
      if (idx === -1) return;
      let nextIdx = idx;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
      else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = tabs.length - 1;
      e.preventDefault();
      const targetTab = tabs[nextIdx];
      targetTab?.focus();
      const tabId = targetTab?.dataset.tabId as AppTab | undefined;
      if (tabId) setActiveTab(tabId);
    };
    list.addEventListener("keydown", onKeyDown);
    return () => list.removeEventListener("keydown", onKeyDown);
  }, [mode]);

  // Persist host-only neuron metadata (layer/superkey/macro/combo names) in IndexedDB.
  useEffect(() => {
    if (!state || mode === "welcome") return;
    const timer = setTimeout(() => {
      void saveNeuronMetadata(extractNeuronMetadata(state));
    }, 300);
    return () => clearTimeout(timer);
  }, [state?.chipId, state?.neuronName, state?.layerNames, state?.superkeys, state?.macros, state?.combos, mode]);

  const dirtyCount = useMemo(() => {
    if (!savedState || !state || mode !== "live") return 0;
    const spec = getHardwareSpec(state.boardId);
    return computeSaveDiff(spec, savedState, state, state.capabilities).length;
  }, [savedState, state, mode]);

  const announce = useCallback((msg: string) => {
    setNotice(msg);
  }, []);

  const performDisconnect = useCallback(async () => {
    const client = clientRef.current;
    clientRef.current = null;
    if (client) {
      await client.close();
    }
    setMode("welcome");
    setState(null);
    setSavedState(null);
    setConfirmDisconnect(false);
    announce("Keyboard disconnected.");
  }, [announce]);

  const handleConnect = async () => {
    if (!webSerialSupported) {
      setError("WebSerial is not supported in this browser. Please use Chrome, Edge, or ChromeOS.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const port = await navigator.serial.requestPort({ filters: DYGMA_SERIAL_FILTERS });
      const transport = await WebSerialTransport.open(port);
      const client = new FocusClient(transport, {
        timeoutMs: 5000,
        onDisconnect: () => {
          clientRef.current = null;
          setError("Keyboard serial connection was lost.");
          setMode("backup");
        },
      });
      clientRef.current = client;

      const handshake = await handshakeBoard(client, port.getInfo());
      const meta = await loadNeuronMetadata(handshake.chipId);
      const loaded = await loadKeyboardState(client, handshake, meta);

      setSavedState(structuredClone(loaded));
      setState(loaded);
      setActiveLayer(loaded.settings.defaultLayer);
      setActiveTab("layout");
      setMode("live");
      announce(`Connected to ${handshake.spec.displayName}.`);
    } catch (err) {
      if (clientRef.current) {
        await clientRef.current.close();
        clientRef.current = null;
      }
      // User cancelling the port picker throws NotFoundError — don't alarm them.
      if (err instanceof DOMException && err.name === "NotFoundError") {
        setBusy(false);
        return;
      }
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnectClick = () => {
    if (dirtyCount > 0) {
      setConfirmDisconnect(true);
    } else {
      void performDisconnect();
    }
  };

  const handleOpenBackup = async () => {
    setError(null);
    const file = await pickJsonFile();
    if (!file) return;
    try {
      const loaded = parseBazecorBackup(file.text);
      if (mode === "live" && state) {
        // Keep live hardware identity/firmware capabilities while applying backup layout!
        const spec = getHardwareSpec(state.boardId);
        if (loaded.boardId !== state.boardId && loaded.keymap.length !== state.keymap.length) {
          setError(
            `Backup ${file.name} is for ${getHardwareSpec(loaded.boardId).displayName}, which has a different key matrix than connected ${spec.displayName}.`,
          );
          return;
        }
        setState({
          ...loaded,
          boardId: state.boardId,
          chipId: state.chipId,
          firmwareVersion: state.firmwareVersion,
          capabilities: state.capabilities,
          isLegacyCombos: state.isLegacyCombos,
          battery: state.battery,
        });
        announce(`Loaded ${file.name} into editor. Click "Save to Keyboard" to apply.`);
      } else {
        setSavedState(structuredClone(loaded));
        setState(loaded);
        setActiveLayer(loaded.settings.defaultLayer);
        setActiveTab("layout");
        setMode("backup");
        announce(`Opened backup ${file.name}.`);
      }
    } catch (err) {
      setError(`Could not parse backup: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleExportBackup = () => {
    if (!state) return;
    const backup = exportBazecorBackup(state);
    const slug = state.neuronName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || state.boardId;
    const filename = `${slug}-${new Date().toISOString().slice(0, 10)}.json`;
    downloadJsonFile(filename, JSON.stringify(backup, null, 2));
    announce(`Exported ${filename}.`);
  };

  const handleStartDemo = (boardId: BoardId) => {
    const demo = createDefaultKeyboardState(boardId);
    setSavedState(structuredClone(demo));
    setState(demo);
    setActiveLayer(0);
    setActiveTab("layout");
    setMode("demo");
    setError(null);
    announce(`Opened offline demo for ${getHardwareSpec(boardId).displayName}.`);
  };

  const handleSaveToKeyboard = async () => {
    if (!clientRef.current || !savedState || !state || mode !== "live") return;
    setError(null);
    setBusy(true);
    try {
      const spec = getHardwareSpec(state.boardId);
      const count = await saveKeyboardDiff(clientRef.current, spec, savedState, state, state.capabilities);
      setSavedState(structuredClone(state));
      await saveNeuronMetadata(extractNeuronMetadata(state));
      announce(count === 0 ? "No changes to save." : `Saved ${count} change(s) to keyboard.`);
    } catch (err) {
      setError(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRevert = () => {
    if (!savedState) return;
    setState(structuredClone(savedState));
    setConfirmRevert(false);
    announce("Reverted unsaved changes.");
  };

  const handleRefreshBattery = async () => {
    if (!clientRef.current || !state) return;
    try {
      const battery = await readWirelessBattery(clientRef.current, getHardwareSpec(state.boardId));
      setState((prev) => (prev ? { ...prev, battery } : prev));
      announce("Battery status refreshed.");
    } catch (err) {
      setError(`Battery refresh failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleTriggerMacro = async (idx: number) => {
    if (!clientRef.current) return;
    try {
      await clientRef.current.noCacheCommand("macros.trigger", idx);
      announce(`Triggered macro M${idx + 1}.`);
    } catch (err) {
      setError(`Macro trigger failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // --- Mutators ---
  const updateState = (fn: (draft: KeyboardState) => KeyboardState) => {
    setState((prev) => (prev ? fn(prev) : prev));
  };

  const handleLanguageChange = (langId: string) => {
    setLanguageId(langId);
    saveStoredLanguage(langId);
  };

  const handleColorSchemeChange = (pref: ColorSchemePreference) => {
    setColorScheme(pref);
    applyColorScheme(pref);
  };

  const spec = state ? getHardwareSpec(state.boardId) : null;

  return (
    <div className="app-shell">
      <TopBar
        mode={mode}
        boardId={state?.boardId ?? null}
        firmwareVersion={state?.firmwareVersion ?? ""}
        dirtyCount={dirtyCount}
        busy={busy}
        languageId={languageId}
        webSerialSupported={webSerialSupported}
        statusMessage={notice}
        onConnect={() => void handleConnect()}
        onDisconnect={handleDisconnectClick}
        onOpenBackup={() => void handleOpenBackup()}
        onExportBackup={handleExportBackup}
        onRevert={() => setConfirmRevert(true)}
        onSave={() => void handleSaveToKeyboard()}
        onLanguageChange={handleLanguageChange}
      />

      {state && mode !== "welcome" && (
        <div
          ref={tablistRef}
          className="tablist"
          role="tablist"
          aria-label="Configurator sections"
          {...({ focusgroup: "tablist nomemory" } as Record<string, string>)}
        >
          {TABS.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                data-tab-id={tab.id}
                id={`tab-${tab.id}`}
                className="tab-btn"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      <main className="main-content">
        {error && (
          <div className="banner banner-error" style={{ marginBottom: "1rem" }} role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)}>
              Dismiss
            </button>
          </div>
        )}

        {notice && mode !== "welcome" && !error && (
          <div className="banner banner-ok" style={{ marginBottom: "1rem" }}>
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice("")}>
              Dismiss
            </button>
          </div>
        )}

        {mode === "welcome" || !state || !spec ? (
          <WelcomeBanner
            webSerialSupported={webSerialSupported}
            onConnect={() => void handleConnect()}
            onOpenBackup={() => void handleOpenBackup()}
            onStartDemo={handleStartDemo}
          />
        ) : (
          <div role="tabpanel" aria-labelledby={`tab-${activeTab}`}>
            {activeTab === "layout" && (
              <LayoutColorsTab
                state={state}
                activeLayer={activeLayer}
                languageId={languageId}
                onSelectLayer={setActiveLayer}
                onRenameLayer={(layer, name) =>
                  updateState((s) => {
                    const layerNames = [...s.layerNames];
                    layerNames[layer] = name;
                    return { ...s, layerNames };
                  })
                }
                onSetDefaultLayer={(layer) =>
                  updateState((s) => ({
                    ...s,
                    settings: { ...s.settings, defaultLayer: layer },
                  }))
                }
                onCopyLayerKeys={(from, to) =>
                  updateState((s) => {
                    const keymap = [...s.keymap];
                    const fOff = from * spec.keysPerLayer;
                    const tOff = to * spec.keysPerLayer;
                    for (let i = 0; i < spec.keysPerLayer; i++) {
                      keymap[tOff + i] = keymap[fOff + i];
                    }
                    return { ...s, keymap };
                  })
                }
                onClearLayerKeys={(layer) =>
                  updateState((s) => {
                    const keymap = [...s.keymap];
                    const off = layer * spec.keysPerLayer;
                    for (let i = 0; i < spec.keysPerLayer; i++) {
                      keymap[off + i] = KEY_TRANSPARENT;
                    }
                    return { ...s, keymap };
                  })
                }
                onSetKeyCode={(layer, keyIndex, code) =>
                  updateState((s) => {
                    const keymap = [...s.keymap];
                    keymap[layer * spec.keysPerLayer + keyIndex] = code;
                    return { ...s, keymap };
                  })
                }
                onChangePaletteColor={(slot, color: RGBColor) =>
                  updateState((s) => {
                    const palette = [...s.palette];
                    palette[slot] = color;
                    return { ...s, palette };
                  })
                }
                onPaintLed={(layer, ledIndex, slot) =>
                  updateState((s) => {
                    const colormap = [...s.colormap];
                    colormap[layer * spec.ledsPerLayer + ledIndex] = slot;
                    return { ...s, colormap };
                  })
                }
                onPaintTarget={(layer, target, slot) =>
                  updateState((s) => {
                    const colormap = [...s.colormap];
                    const off = layer * spec.ledsPerLayer;
                    const geom = getBoardGeometry(s.boardId);
                    if (target === "underglow") {
                      for (let i = spec.keyLeds; i < spec.ledsPerLayer; i++) {
                        colormap[off + i] = slot;
                      }
                    } else if (target === "all-keys") {
                      for (let i = 0; i < spec.keyLeds; i++) {
                        colormap[off + i] = slot;
                      }
                    } else {
                      for (const key of geom.keys) {
                        if (key.group === target) {
                          colormap[off + key.ledIndex] = slot;
                        }
                      }
                    }
                    return { ...s, colormap };
                  })
                }
                onCopyColorsFromLayer={(from, to) =>
                  updateState((s) => {
                    const colormap = [...s.colormap];
                    const fOff = from * spec.ledsPerLayer;
                    const tOff = to * spec.ledsPerLayer;
                    for (let i = 0; i < spec.ledsPerLayer; i++) {
                      colormap[tOff + i] = colormap[fOff + i];
                    }
                    return { ...s, colormap };
                  })
                }
              />
            )}

            {activeTab === "superkeys" && (
              <SuperkeysTab
                state={state}
                languageId={languageId}
                onAddSuperkey={() =>
                  updateState((s) => ({
                    ...s,
                    superkeys: [
                      ...s.superkeys,
                      {
                        id: s.superkeys.length,
                        name: `Superkey ${s.superkeys.length + 1}`,
                        actions: [
                          KEY_UNSET_SUPERKEY,
                          KEY_UNSET_SUPERKEY,
                          KEY_UNSET_SUPERKEY,
                          KEY_UNSET_SUPERKEY,
                          KEY_UNSET_SUPERKEY,
                        ],
                      },
                    ],
                  }))
                }
                onDeleteSuperkey={(idx) =>
                  updateState((s) => ({
                    ...s,
                    superkeys: s.superkeys
                      .filter((_, i) => i !== idx)
                      .map((sk, i) => ({ ...sk, id: i })),
                  }))
                }
                onRenameSuperkey={(idx, name) =>
                  updateState((s) => ({
                    ...s,
                    superkeys: s.superkeys.map((sk, i) => (i === idx ? { ...sk, name } : sk)),
                  }))
                }
                onSetSuperkeyAction={(idx, slot, code) =>
                  updateState((s) => ({
                    ...s,
                    superkeys: s.superkeys.map((sk, i) => {
                      if (i !== idx) return sk;
                      const actions = [...sk.actions] as [number, number, number, number, number];
                      actions[slot] = code;
                      return { ...sk, actions };
                    }),
                  }))
                }
              />
            )}

            {activeTab === "macros" && (
              <MacrosTab
                state={state}
                languageId={languageId}
                isLive={mode === "live"}
                onAddMacro={() =>
                  updateState((s) => ({
                    ...s,
                    macros: [
                      ...s.macros,
                      { id: s.macros.length, name: `Macro ${s.macros.length + 1}`, actions: [] },
                    ],
                  }))
                }
                onDeleteMacro={(idx) =>
                  updateState((s) => ({
                    ...s,
                    macros: s.macros
                      .filter((_, i) => i !== idx)
                      .map((m, i) => ({ ...m, id: i })),
                  }))
                }
                onRenameMacro={(idx, name) =>
                  updateState((s) => ({
                    ...s,
                    macros: s.macros.map((m, i) => (i === idx ? { ...m, name } : m)),
                  }))
                }
                onUpdateMacroActions={(idx, actions: MacroAction[]) =>
                  updateState((s) => ({
                    ...s,
                    macros: s.macros.map((m, i) => (i === idx ? { ...m, actions } : m)),
                  }))
                }
                onTriggerMacro={mode === "live" ? (idx) => void handleTriggerMacro(idx) : undefined}
              />
            )}

            {activeTab === "combos" && (
              <CombosTab
                state={state}
                languageId={languageId}
                onAddCombo={() =>
                  updateState((s) => ({
                    ...s,
                    combos: [
                      ...s.combos,
                      {
                        id: s.combos.length,
                        name: `Combo ${s.combos.length + 1}`,
                        positions: [],
                        layer: activeLayer,
                        enabled: true,
                        action: 41, // ESC default
                      },
                    ],
                  }))
                }
                onDeleteCombo={(idx) =>
                  updateState((s) => ({
                    ...s,
                    combos: s.combos
                      .filter((_, i) => i !== idx)
                      .map((c, i) => ({ ...c, id: i })),
                  }))
                }
                onUpdateCombo={(idx, patch: Partial<ComboRecord>) =>
                  updateState((s) => ({
                    ...s,
                    combos: s.combos.map((c, i) => (i === idx ? { ...c, ...patch } : c)),
                  }))
                }
              />
            )}

            {activeTab === "settings" && (
              <SettingsTab
                state={state}
                colorScheme={colorScheme}
                isLive={mode === "live"}
                onColorSchemeChange={handleColorSchemeChange}
                onUpdateSettings={(patch: Partial<KeyboardSettings>) =>
                  updateState((s) => ({
                    ...s,
                    settings: { ...s.settings, ...patch },
                  }))
                }
                onRenameNeuron={(name) => updateState((s) => ({ ...s, neuronName: name }))}
                onRefreshBattery={mode === "live" ? () => void handleRefreshBattery() : undefined}
              />
            )}
          </div>
        )}
      </main>

      <ConfirmDialog
        open={confirmDisconnect}
        title="Discard unsaved changes?"
        message={`You have ${dirtyCount} unsaved change(s) that have not been written to the keyboard.`}
        confirmLabel="Disconnect"
        destructive
        onConfirm={() => void performDisconnect()}
        onCancel={() => setConfirmDisconnect(false)}
      />

      <ConfirmDialog
        open={confirmRevert}
        title="Revert unsaved changes?"
        message="This will restore the configuration last read from or saved to the keyboard."
        confirmLabel="Revert"
        destructive
        onConfirm={handleRevert}
        onCancel={() => setConfirmRevert(false)}
      />
    </div>
  );
}
