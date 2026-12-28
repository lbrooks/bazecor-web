import { useEffect, useRef } from "react";
import { KEYBOARD_LANGUAGES } from "../core/layoutsData";
import { getHardwareSpec } from "../core/hardware";
import type { BoardId } from "../core/types";

interface TopBarProps {
  mode: "welcome" | "live" | "backup" | "demo";
  boardId: BoardId | null;
  firmwareVersion: string;
  dirtyCount: number;
  busy: boolean;
  languageId: string;
  webSerialSupported: boolean;
  statusMessage: string;
  onConnect: () => void;
  onDisconnect: () => void;
  onOpenBackup: () => void;
  onExportBackup: () => void;
  onRevert: () => void;
  onSave: () => void;
  onLanguageChange: (langId: string) => void;
}

export function TopBar({
  mode,
  boardId,
  firmwareVersion,
  dirtyCount,
  busy,
  languageId,
  webSerialSupported,
  statusMessage,
  onConnect,
  onDisconnect,
  onOpenBackup,
  onExportBackup,
  onRevert,
  onSave,
  onLanguageChange,
}: TopBarProps) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const spec = boardId ? getHardwareSpec(boardId) : null;

  // Roving tabindex fallback for toolbars where native focusgroup is unsupported.
  useEffect(() => {
    const bar = toolbarRef.current;
    if (!bar || "focusGroup" in HTMLElement.prototype) return;

    const getItems = () =>
      Array.from(bar.querySelectorAll<HTMLElement>("button, select")).filter(
        (el) => !el.hasAttribute("disabled"),
      );
    const items = getItems();
    items.forEach((el, i) => {
      el.tabIndex = i === 0 ? 0 : -1;
    });

    const onFocusIn = (e: FocusEvent) => {
      const current = getItems();
      const target = e.target as HTMLElement;
      if (current.includes(target)) {
        current.forEach((el) => {
          el.tabIndex = el === target ? 0 : -1;
        });
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") {
        return;
      }
      if ((e.target as HTMLElement).tagName === "SELECT") return;
      const current = getItems();
      const idx = current.indexOf(e.target as HTMLElement);
      if (idx === -1) return;
      let nextIdx = idx;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % current.length;
      else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + current.length) % current.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = current.length - 1;
      e.preventDefault();
      current[nextIdx]?.focus();
    };

    bar.addEventListener("focusin", onFocusIn);
    bar.addEventListener("keydown", onKeyDown);
    return () => {
      bar.removeEventListener("focusin", onFocusIn);
      bar.removeEventListener("keydown", onKeyDown);
    };
  }, [mode, busy, dirtyCount]);

  const statusKind = mode === "live" ? "live" : mode === "backup" || mode === "demo" ? "offline" : "idle";
  const statusText =
    mode === "live" && spec
      ? `${spec.displayName}${firmwareVersion ? ` · ${firmwareVersion.split(/\s+/)[0]}` : ""}`
      : mode === "backup" && spec
        ? `Backup · ${spec.displayName}`
        : mode === "demo" && spec
          ? `Demo · ${spec.displayName}`
          : "Not connected";

  return (
    <>
      <header className="topbar">
        <div className="topbar-brand">
          <img src="./icon.svg" alt="" width={28} height={28} />
          <span className="topbar-title">Bazecor Web</span>
          <span className="status-pill" data-kind={statusKind}>
            <span className="status-dot" aria-hidden="true" />
            {statusText}
          </span>
        </div>

        <div
          ref={toolbarRef}
          role="toolbar"
          aria-label="Keyboard connection and actions"
          className="toolbar-group"
          {...({ focusgroup: "toolbar wrap" } as Record<string, string>)}
        >
          <div role="group" aria-label="Connection" className="toolbar-group">
            {mode === "live" ? (
              <button type="button" onClick={onDisconnect} aria-disabled={busy || undefined}>
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                className="primary"
                onClick={onConnect}
                aria-disabled={busy || !webSerialSupported || undefined}
                title={
                  webSerialSupported
                    ? "Connect a Dygma keyboard over WebSerial"
                    : "WebSerial requires Chrome, Edge, or ChromeOS"
                }
              >
                Connect Keyboard
              </button>
            )}
          </div>

          <span role="separator" aria-orientation="vertical" className="toolbar-sep" />

          <div role="group" aria-label="Backup files" className="toolbar-group">
            <button type="button" onClick={onOpenBackup} aria-disabled={busy || undefined}>
              Open JSON
            </button>
            {mode !== "welcome" && (
              <button type="button" onClick={onExportBackup} aria-disabled={busy || undefined}>
                Export JSON
              </button>
            )}
          </div>

          {mode === "live" && (
            <>
              <span role="separator" aria-orientation="vertical" className="toolbar-sep" />
              <div role="group" aria-label="Save changes" className="toolbar-group">
                <button
                  type="button"
                  onClick={onRevert}
                  aria-disabled={busy || dirtyCount === 0 || undefined}
                >
                  Revert
                </button>
                <button
                  type="button"
                  className={dirtyCount > 0 ? "primary" : undefined}
                  onClick={onSave}
                  aria-disabled={busy || dirtyCount === 0 || undefined}
                >
                  {busy ? "Saving…" : "Save to Keyboard"}
                  {dirtyCount > 0 && <span className="badge">{dirtyCount}</span>}
                </button>
              </div>
            </>
          )}

          <span role="separator" aria-orientation="vertical" className="toolbar-sep" />

          <label className="sr-only" htmlFor="lang-select">
            Keyboard language layout
          </label>
          <select
            id="lang-select"
            value={languageId}
            onChange={(e) => onLanguageChange(e.target.value)}
            title="Keyboard OS language layout"
          >
            {KEYBOARD_LANGUAGES.map((lang) => (
              <option key={lang.id} value={lang.id}>
                {lang.displayName}
              </option>
            ))}
          </select>
        </div>
      </header>
      <p role="status" className="sr-only">
        {statusMessage}
      </p>
    </>
  );
}
