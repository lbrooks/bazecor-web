import type { BoardId } from "../core/types";

interface WelcomeBannerProps {
  webSerialSupported: boolean;
  onConnect: () => void;
  onOpenBackup: () => void;
  onStartDemo: (boardId: BoardId) => void;
}

const DEMO_BOARDS: Array<{ id: BoardId; label: string; desc: string }> = [
  { id: "defy-wired", label: "Dygma Defy", desc: "Split columnar · RGBW · 70 keys" },
  { id: "raise2-ansi", label: "Raise 2 (ANSI)", desc: "Split staggered · RGBW · 69 keys" },
  { id: "raise2-iso", label: "Raise 2 (ISO)", desc: "Split staggered ISO · RGBW · 70 keys" },
  { id: "sonsei", label: "Dygma Sonsei", desc: "Compact split · RGB · 56 keys" },
];

export function WelcomeBanner({
  webSerialSupported,
  onConnect,
  onOpenBackup,
  onStartDemo,
}: WelcomeBannerProps) {
  return (
    <section className="welcome-hero">
      <img src="./icon.svg" alt="Bazecor Web icon" width={64} height={64} />
      <h1>Configure your Dygma keyboard in the browser</h1>
      <p className="muted">
        Lightweight WebSerial PWA for Chromebooks and locked-down laptops. Edit layers, RGB/RGBW
        colors, superkeys, macros, combos, and settings without installing desktop apps. No
        firmware updating or Layer Lens included.
      </p>

      {!webSerialSupported && (
        <div className="banner banner-warn" style={{ marginTop: "1rem", textAlign: "left" }}>
          <span>
            WebSerial is not available in this browser. Use Chrome, Edge, or ChromeOS to connect
            directly over USB. You can still open and edit Bazecor JSON backups offline below.
          </span>
        </div>
      )}

      <div className="welcome-actions">
        <button
          type="button"
          className="primary"
          onClick={onConnect}
          disabled={!webSerialSupported}
        >
          Connect via WebSerial
        </button>
        <button type="button" onClick={onOpenBackup}>
          Open Bazecor Backup (.json)
        </button>
      </div>

      <div className="welcome-grid" style={{ textAlign: "left" }}>
        {DEMO_BOARDS.map((b) => (
          <div key={b.id} className="card">
            <h2 className="card-title">{b.label}</h2>
            <p className="muted small" style={{ margin: "0.35rem 0 0.75rem" }}>
              {b.desc}
            </p>
            <button type="button" onClick={() => onStartDemo(b.id)}>
              Try offline demo
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
