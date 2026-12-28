export type BoardId =
  | "defy-wired"
  | "defy-wireless"
  | "raise2-ansi"
  | "raise2-iso"
  | "sonsei"
  | "raise-ansi"
  | "raise-iso";

export type BoardFamily = "Defy" | "Raise2" | "Sonsei" | "Raise";

export interface HardwareSpec {
  readonly id: BoardId;
  readonly family: BoardFamily;
  readonly displayName: string;
  readonly vendorId: number;
  readonly productId: number;
  readonly layout: "ANSI" | "ISO" | "ORTHO";
  readonly wireless: boolean;
  readonly sides: 1 | 2;
  readonly rows: number;
  readonly cols: number;
  readonly keysPerLayer: number;
  readonly layers: number;
  readonly keyLeds: number;
  readonly underglowLeds: number;
  readonly ledsPerLayer: number;
  readonly isRGBW: boolean;
  readonly defaultMacrosMemory: number;
}

export interface Capabilities {
  sk20: boolean;
  combos: boolean;
  autoshift: boolean;
  capsword: boolean;
}

export interface RGBColor {
  r: number;
  g: number;
  b: number;
}

export type MacroActionType = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface MacroAction {
  type: MacroActionType;
  /** Type 1 uses [min, max]; types 2..8 use a single number. */
  keyCode: number | [number, number];
}

export interface MacroRecord {
  id: number;
  name: string;
  actions: MacroAction[];
}

export type SuperkeyActions = [number, number, number, number, number];

export interface SuperkeyRecord {
  id: number;
  name: string;
  actions: SuperkeyActions;
}

export interface ComboRecord {
  id: number;
  name: string;
  positions: number[];
  layer: number;
  enabled: boolean;
  action: number;
}

export interface WirelessBatteryState {
  leftLevel: number | null;
  rightLevel: number | null;
  leftStatus: number | null;
  rightStatus: number | null;
}

export interface KeyboardSettings {
  defaultLayer: number;
  onlyCustom: boolean;

  ledBrightness: number;
  ledBrightnessWireless: number;
  ledBrightnessUG: number;
  ledBrightnessUGWireless: number;
  ledFade: number;

  idleLedsTimeLimit: number;
  idleLedsWireless: number;
  idleLedsTrueSleep: boolean;
  idleLedsTrueSleepTime: number;

  qukeysHoldTimeout: number;
  qukeysOverlapThreshold: number;
  qukeysMinimumHoldTime: number;
  qukeysMinimumPriorInterval: number | null;

  superkeysTimeout: number;
  superkeysWaitfor: number;
  superkeysRepeat: number;
  superkeysHoldstart: number;
  superkeysOverlap: number;

  combosWindow: number;
  combosIdleTime: number;

  autoshiftTimeout: number;

  capswordTimeout: number;
  capswordContinuation: number;

  mouseSpeed: number;
  mouseSpeedDelay: number;
  mouseAccelSpeed: number;
  mouseAccelDelay: number;
  mouseWheelSpeed: number;
  mouseWheelDelay: number;
  mouseSpeedLimit: number;

  wirelessSavingMode: boolean;
  wirelessRfPower: number;
  wirelessRfChannelHop: boolean;
  wirelessBtDeviceName: string;
}

export interface NeuronMetadata {
  chipId: string;
  name: string;
  layerNames: string[];
  macroNames: string[];
  superkeyNames: string[];
  comboNames: string[];
}

export interface KeyboardState {
  boardId: BoardId;
  chipId: string;
  neuronName: string;
  firmwareVersion: string;
  capabilities: Capabilities;
  supportedCommands: string[];
  macrosMemory: number;
  isLegacyCombos: boolean;

  /** Length = layers * keysPerLayer (800 for Defy/Raise/Raise2, 600 for Sonsei). */
  keymap: number[];
  /** Default layer keymap (read-only reference when available). */
  defaultKeymap: number[];
  /** Always 16 RGB entries. Converted to/from RGBW on wire for Defy/Raise2. */
  palette: RGBColor[];
  /** Length = layers * ledsPerLayer. Values are palette indices 0..15. */
  colormap: number[];

  layerNames: string[];
  superkeys: SuperkeyRecord[];
  macros: MacroRecord[];
  combos: ComboRecord[];

  settings: KeyboardSettings;
  battery: WirelessBatteryState;

  /** Commands originally loaded from backup/hardware for preserving unknown entries on export. */
  rawBackupExtra?: Array<{ command: string; data: string }>;
  /** Original backup envelope (device metadata etc.) if loaded from JSON. */
  rawDevice?: BazecorBackupDevice;
}

export interface BazecorBackupDevice {
  info?: {
    vendor?: string;
    product?: string;
    keyboardType?: string;
    displayName?: string;
    urls?: Array<{ name: string; url: string }>;
  };
  usb?: {
    vendorId?: number;
    productId?: number;
  };
  keyboard?: {
    rows?: number;
    columns?: number;
    left?: number[][];
    right?: number[][];
  };
  [key: string]: unknown;
}

export interface BazecorBackupFile {
  neuronID: string;
  neuron: {
    id: string;
    name: string;
    layers: Array<{ id: number; name: string }>;
    macros: Array<{ id?: number; name?: string; actions?: MacroAction[]; macro?: string }>;
    superkeys: Array<{ id?: number; name?: string; actions?: number[] }>;
    combos?: Array<{ id?: number; name?: string }>;
    device?: BazecorBackupDevice;
    [key: string]: unknown;
  };
  backup: Array<{ command: string; data: string }>;
}

export type FunctionIconName =
  | "mute"
  | "vol-up"
  | "vol-down"
  | "play-pause"
  | "next"
  | "prev"
  | "stop"
  | "eject"
  | "shuffle"
  | "camera"
  | "calculator"
  | "bright-up"
  | "bright-down"
  | "power-off"
  | "sleep";

export interface DecodedKey {
  primary: string;
  subtitle?: string;
  hold: string;
  holdIcon?: "lock" | "shift" | "oneshot";
  icon?: FunctionIconName;
  modifiers?: string[];
}

export type ColorSchemePreference = "system" | "light" | "dark";
