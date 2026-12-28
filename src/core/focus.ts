import { detectCapabilities, getHardwareSpec, identifyBoard } from "./hardware";
import {
  createDefaultPalette,
  createDefaultSettings,
  fitPaletteToFormat,
  isLegacyCombosReply,
  parseColormapRaw,
  parseCombosRaw,
  parseKeymapRaw,
  parseMacrosMemory,
  parseMacrosRaw,
  parsePaletteRaw,
  parseSettingsFromCommands,
  parseSuperkeysRaw,
  serializeColormap,
  serializeCombos,
  serializeKeymap,
  serializeMacros,
  serializePalette,
  serializeSuperkeys,
} from "./parsers";
import type {
  BoardId,
  Capabilities,
  HardwareSpec,
  KeyboardState,
  NeuronMetadata,
  WirelessBatteryState,
} from "./types";

export interface FocusTransport {
  readonly readable: ReadableStream<Uint8Array>;
  readonly writable: WritableStream<Uint8Array>;
  close(): Promise<void>;
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== "undefined" && "serial" in navigator;
}

export class WebSerialTransport implements FocusTransport {
  readonly port: SerialPort;
  readonly readable: ReadableStream<Uint8Array>;
  readonly writable: WritableStream<Uint8Array>;
  private closed = false;

  private constructor(port: SerialPort) {
    this.port = port;
    if (!port.readable || !port.writable) {
      throw new Error("Serial port did not expose readable/writable streams.");
    }
    this.readable = port.readable;
    this.writable = port.writable;
  }

  static async open(port: SerialPort): Promise<WebSerialTransport> {
    await port.open({
      baudRate: 115200,
      dataBits: 8,
      stopBits: 1,
      parity: "none",
      bufferSize: 16384,
    });
    if (typeof port.setSignals === "function") {
      await port.setSignals({ dataTerminalReady: true }).catch(() => undefined);
    }
    return new WebSerialTransport(port);
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    try {
      await this.port.close();
    } catch {
      // Ignore already-closed port errors.
    }
  }
}

interface PendingRequest {
  lines: string[];
  resolve: (value: string) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Serialized single-flight Focus protocol client over WebSerial (or mock streams).
 * Strictly executes one command at a time in FIFO order, framing with `\n` requests
 * and CRLF responses terminated by `.`.
 */
export class FocusClient {
  private readonly transport: FocusTransport;
  private readonly timeoutMs: number;
  private readonly drainQuietMs: number;
  private readonly memoryMap = new Map<string, string>();
  private readonly decoder = new TextDecoder("utf-8");
  private readonly encoder = new TextEncoder();

  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private queue: Promise<void> = Promise.resolve();
  private activeRequest: PendingRequest | null = null;
  private rxBuffer = "";
  private needsDrain = false;
  private onDrainActivity: (() => void) | null = null;
  private finishDrain: (() => void) | null = null;
  private readLoopDone = false;
  private closed = false;
  private onDisconnect?: () => void;

  constructor(
    transport: FocusTransport,
    options: { timeoutMs?: number; drainQuietMs?: number; onDisconnect?: () => void } = {},
  ) {
    this.transport = transport;
    this.timeoutMs = options.timeoutMs ?? 5000;
    this.drainQuietMs =
      options.drainQuietMs ?? Math.min(250, Math.max(10, Math.floor(this.timeoutMs / 2)));
    this.onDisconnect = options.onDisconnect;
    this.reader = transport.readable.getReader();
    this.writer = transport.writable.getWriter();
    void this.startReadLoop();
  }

  clearCache(): void {
    this.memoryMap.clear();
  }

  private async startReadLoop(): Promise<void> {
    try {
      while (!this.closed && this.reader) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (!value || value.length === 0) continue;
        const text = this.decoder.decode(value, { stream: true });
        this.handleIncomingChunk(text);
      }
    } catch (err) {
      if (!this.closed) {
        this.rejectActive(err instanceof Error ? err : new Error(String(err)));
        this.onDisconnect?.();
      }
    } finally {
      this.readLoopDone = true;
      this.finishDrain?.();
      if (!this.closed) {
        this.rejectActive(new Error("Serial connection closed unexpectedly."));
        this.onDisconnect?.();
      }
    }
  }

  private handleIncomingChunk(chunk: string): void {
    if (this.onDrainActivity) {
      this.onDrainActivity();
      this.rxBuffer = "";
      return;
    }

    const req = this.activeRequest;
    if (!req) return;

    this.rxBuffer += chunk;
    // Normalize CRLF -> LF while splitting complete lines.
    let newlineIdx = this.rxBuffer.indexOf("\n");
    while (newlineIdx !== -1) {
      let line = this.rxBuffer.slice(0, newlineIdx);
      this.rxBuffer = this.rxBuffer.slice(newlineIdx + 1);
      if (line.endsWith("\r")) {
        line = line.slice(0, -1);
      }
      if (line === ".") {
        this.resolveActive();
        return;
      }
      if (line.endsWith(".")) {
        const content = line.slice(0, -1);
        if (content.length > 0) req.lines.push(content);
        this.resolveActive();
        return;
      }
      req.lines.push(line);
      newlineIdx = this.rxBuffer.indexOf("\n");
    }
  }

  private resolveActive(): void {
    const req = this.activeRequest;
    if (!req) return;
    clearTimeout(req.timer);
    this.activeRequest = null;
    this.rxBuffer = "";
    req.resolve(req.lines.join("\n").trim());
  }

  private rejectActive(err: Error): void {
    const req = this.activeRequest;
    if (!req) return;
    clearTimeout(req.timer);
    this.activeRequest = null;
    this.rxBuffer = "";
    req.reject(err);
  }

  private async drainPendingInput(): Promise<void> {
    if (this.closed || this.readLoopDone) {
      this.rxBuffer = "";
      this.needsDrain = false;
      return;
    }

    await new Promise<void>((resolve) => {
      let settled = false;
      let quietTimer: ReturnType<typeof setTimeout> | null = null;
      let maxTimer: ReturnType<typeof setTimeout> | null = null;

      const done = () => {
        if (settled) return;
        settled = true;
        if (quietTimer) clearTimeout(quietTimer);
        if (maxTimer) clearTimeout(maxTimer);
        this.onDrainActivity = null;
        this.finishDrain = null;
        this.rxBuffer = "";
        this.needsDrain = false;
        resolve();
      };

      const resetQuiet = () => {
        if (settled) return;
        if (quietTimer) clearTimeout(quietTimer);
        quietTimer = setTimeout(done, this.drainQuietMs);
      };

      this.onDrainActivity = resetQuiet;
      this.finishDrain = done;
      maxTimer = setTimeout(done, this.timeoutMs);
      resetQuiet();
    });
  }

  private sendRaw(cmd: string, args: readonly string[]): Promise<string> {
    const line = args.length > 0 ? `${cmd} ${args.join(" ")}` : cmd;

    const run = async (): Promise<string> => {
      if (this.closed || this.readLoopDone || !this.writer) {
        throw new Error("Serial connection is closed.");
      }

      if (this.needsDrain) {
        await this.drainPendingInput();
      }

      if (this.closed || this.readLoopDone || !this.writer) {
        throw new Error("Serial connection is closed.");
      }

      return new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => {
          if (this.activeRequest?.timer === timer) {
            this.activeRequest = null;
            this.rxBuffer = "";
            this.needsDrain = true;
          }
          reject(new Error(`Focus command timed out after ${this.timeoutMs}ms: ${cmd}`));
        }, this.timeoutMs);

        this.rxBuffer = "";
        this.activeRequest = {
          lines: [],
          resolve,
          reject,
          timer,
        };

        this.writer!.write(this.encoder.encode(`${line}\n`)).catch((err) => {
          this.rejectActive(err instanceof Error ? err : new Error(String(err)));
        });
      });
    };

    const next = this.queue.then(run, run);
    this.queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async noCacheCommand(cmd: string, ...args: Array<string | number>): Promise<string> {
    const strArgs = args.map(String);
    return this.sendRaw(cmd, strArgs);
  }

  async command(cmd: string, ...args: Array<string | number>): Promise<string> {
    const strArgs = args.map(String);
    if (strArgs.length === 0) {
      const cached = this.memoryMap.get(cmd);
      if (cached !== undefined) return cached;
      const result = await this.sendRaw(cmd, strArgs);
      this.memoryMap.set(cmd, result);
      return result;
    }
    const result = await this.sendRaw(cmd, strArgs);
    this.memoryMap.set(cmd, strArgs.join(" "));
    return result;
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.finishDrain?.();
    this.rejectActive(new Error("Connection closed."));
    try {
      await this.reader?.cancel();
    } catch {
      // Ignore cancel error.
    }
    try {
      this.reader?.releaseLock();
    } catch {
      // Ignore release error.
    }
    try {
      this.writer?.releaseLock();
    } catch {
      // Ignore release error.
    }
    this.reader = null;
    this.writer = null;
    await this.transport.close();
  }
}

export async function handshakeBoard(
  client: FocusClient,
  usbInfo?: SerialPortInfo,
): Promise<{
  boardId: BoardId;
  spec: HardwareSpec;
  chipId: string;
  firmwareVersion: string;
  supportedCommands: string[];
  capabilities: Capabilities;
}> {
  const wirelessReply = await client.noCacheCommand("hardware.wireless").catch(() => "");
  const layoutReply = await client.noCacheCommand("hardware.layout").catch(() => "ANSI");
  const chipId = (await client.noCacheCommand("hardware.chip_id").catch(() => "")).trim() || "unknown-neuron";
  const helpReply = await client.noCacheCommand("help").catch(() => "");
  const versionReply = await client.noCacheCommand("version").catch(() => "");

  const supportedCommands = helpReply
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && l !== ".");

  const isWireless = wirelessReply.trim().toLowerCase() === "true";
  const boardId = identifyBoard(usbInfo?.usbVendorId, usbInfo?.usbProductId, layoutReply, isWireless);
  const spec = getHardwareSpec(boardId);
  const capabilities = detectCapabilities(spec.family, versionReply, supportedCommands);

  return {
    boardId,
    spec,
    chipId,
    firmwareVersion: versionReply.trim(),
    supportedCommands,
    capabilities,
  };
}

export async function readWirelessBattery(client: FocusClient, spec: HardwareSpec): Promise<WirelessBatteryState> {
  if (!spec.wireless) {
    return { leftLevel: null, rightLevel: null, leftStatus: null, rightStatus: null };
  }
  const parseOptInt = (raw: string) => {
    const n = parseInt(raw.trim(), 10);
    return Number.isFinite(n) ? n : null;
  };
  await client.noCacheCommand("wireless.battery.forceRead").catch(() => "");
  const leftLevel = parseOptInt(await client.noCacheCommand("wireless.battery.left.level").catch(() => ""));
  const leftStatus = parseOptInt(await client.noCacheCommand("wireless.battery.left.status").catch(() => ""));
  const rightLevel =
    spec.sides === 2
      ? parseOptInt(await client.noCacheCommand("wireless.battery.right.level").catch(() => ""))
      : null;
  const rightStatus =
    spec.sides === 2
      ? parseOptInt(await client.noCacheCommand("wireless.battery.right.status").catch(() => ""))
      : null;
  return { leftLevel, rightLevel, leftStatus, rightStatus };
}

const CRITICAL_READ_COMMANDS = new Set([
  "keymap.custom",
  "palette",
  "colormap.map",
  "superkeys.map",
  "macros.map",
]);

export async function loadKeyboardState(
  client: FocusClient,
  handshake: Awaited<ReturnType<typeof handshakeBoard>>,
  metadata?: NeuronMetadata | null,
): Promise<KeyboardState> {
  const { boardId, spec, chipId, firmwareVersion, supportedCommands, capabilities } = handshake;
  const cmdSet = new Set(supportedCommands);
  const has = (cmd: string) => cmdSet.size === 0 || cmdSet.has(cmd);

  const resyncFocusStream = async (): Promise<void> => {
    if (!chipId || chipId === "unknown-neuron" || !has("hardware.chip_id")) return;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const reply = (await client.noCacheCommand("hardware.chip_id")).trim();
        if (reply === chipId) return;
      } catch {
        // Keep trying to re-align FIFO response stream.
      }
    }
  };

  const readCommand = async (cmd: string): Promise<string> => {
    if (!has(cmd)) return "";
    try {
      return await client.command(cmd);
    } catch {
      await resyncFocusStream();
      try {
        return await client.noCacheCommand(cmd);
      } catch (retryErr) {
        if (CRITICAL_READ_COMMANDS.has(cmd)) {
          const msg = retryErr instanceof Error ? retryErr.message : String(retryErr);
          throw new Error(`Failed to read ${cmd} from keyboard: ${msg}`);
        }
        return "";
      }
    }
  };

  const cmdMap = new Map<string, string>();
  const readList = [
    "keymap.custom",
    "keymap.default",
    "keymap.onlyCustom",
    "settings.defaultLayer",
    "led.brightness",
    "led.brightnessUG",
    "led.brightness.wireless",
    "led.brightnessUG.wireless",
    "led.fade",
    "palette",
    "colormap.map",
    "idleleds.time_limit",
    "idleleds.wireless",
    "idleleds.true_sleep",
    "idleleds.true_sleep_time",
    "qukeys.holdTimeout",
    "qukeys.overlapThreshold",
    "qukeys.minimumHoldTime",
    "qukeys.minimumPriorInterval",
    "superkeys.map",
    "superkeys.timeout",
    "superkeys.waitfor",
    "superkeys.repeat",
    "superkeys.holdstart",
    "superkeys.overlap",
    "macros.map",
    "macros.memory",
    "mouse.speed",
    "mouse.speedDelay",
    "mouse.accelSpeed",
    "mouse.accelDelay",
    "mouse.wheelSpeed",
    "mouse.wheelDelay",
    "mouse.speedLimit",
  ];
  if (capabilities.combos) {
    readList.push("combos.map", "combos.window", "combos.idleTime");
  }
  if (capabilities.autoshift) {
    readList.push("autoshift.timeout");
  }
  if (capabilities.capsword) {
    readList.push("capsword.timeout", "capsword.continuation");
  }
  if (spec.wireless) {
    readList.push(
      "wireless.battery.savingMode",
      "wireless.rf.power",
      "wireless.rf.channelHop",
      "wireless.bluetooth.deviceName",
    );
  }

  for (const cmd of readList) {
    const val = await readCommand(cmd);
    cmdMap.set(cmd, val);
  }

  const totalKeys = spec.layers * spec.keysPerLayer;
  const totalLeds = spec.layers * spec.ledsPerLayer;
  const keymapRaw = cmdMap.get("keymap.custom") ?? "";
  const keymap = parseKeymapRaw(keymapRaw, totalKeys);
  const defaultRaw = cmdMap.get("keymap.default") ?? "";
  const defaultKeymap = defaultRaw.trim() ? parseKeymapRaw(defaultRaw, totalKeys) : [...keymap];

  const paletteRaw = cmdMap.get("palette") ?? "";
  const palette = paletteRaw.trim()
    ? parsePaletteRaw(paletteRaw, spec.isRGBW)
    : createDefaultPalette();

  const colormap = parseColormapRaw(cmdMap.get("colormap.map") ?? "", totalLeds);
  const macrosMemory = parseMacrosMemory(cmdMap.get("macros.memory"), spec.defaultMacrosMemory);

  const combosRaw = cmdMap.get("combos.map") ?? "";
  const isLegacy = isLegacyCombosReply(combosRaw);
  const { combos } = parseCombosRaw(combosRaw, metadata?.comboNames ?? []);

  const settings = cmdMap.size > 0 ? parseSettingsFromCommands(cmdMap) : createDefaultSettings();
  const battery = await readWirelessBattery(client, spec);

  const layerNames = Array.from({ length: spec.layers }, (_, i) =>
    metadata?.layerNames?.[i]?.trim() || `L${i + 1}`,
  );

  return {
    boardId,
    chipId,
    neuronName: metadata?.name?.trim() || spec.displayName,
    firmwareVersion,
    capabilities,
    supportedCommands,
    macrosMemory,
    isLegacyCombos: isLegacy,

    keymap,
    defaultKeymap,
    palette,
    colormap,

    layerNames,
    superkeys: parseSuperkeysRaw(cmdMap.get("superkeys.map") ?? "", metadata?.superkeyNames ?? []),
    macros: parseMacrosRaw(cmdMap.get("macros.map") ?? "", metadata?.macroNames ?? []),
    combos,

    settings,
    battery,
  };
}

export interface DiffWriteEntry {
  command: string;
  value: string;
}

/** Computes only the Focus commands that differ between `prev` and `next`. */
export function computeSaveDiff(
  spec: HardwareSpec,
  prev: KeyboardState,
  next: KeyboardState,
  capabilities: Capabilities,
): DiffWriteEntry[] {
  const isRaise1 = spec.family === "Raise";
  const entries: DiffWriteEntry[] = [];
  const pushIfChanged = (command: string, prevVal: string, nextVal: string) => {
    if (prevVal !== nextVal) {
      entries.push({ command, value: nextVal });
    }
  };

  pushIfChanged(
    "keymap.custom",
    serializeKeymap(prev.keymap, isRaise1),
    serializeKeymap(next.keymap, isRaise1),
  );
  pushIfChanged(
    "palette",
    fitPaletteToFormat(serializePalette(prev.palette, spec.isRGBW), spec.isRGBW),
    fitPaletteToFormat(serializePalette(next.palette, spec.isRGBW), spec.isRGBW),
  );
  pushIfChanged("colormap.map", serializeColormap(prev.colormap), serializeColormap(next.colormap));
  pushIfChanged(
    "superkeys.map",
    serializeSuperkeys(prev.superkeys, isRaise1),
    serializeSuperkeys(next.superkeys, isRaise1),
  );
  pushIfChanged(
    "macros.map",
    serializeMacros(prev.macros, next.macrosMemory),
    serializeMacros(next.macros, next.macrosMemory),
  );

  const ps = prev.settings;
  const ns = next.settings;
  pushIfChanged("settings.defaultLayer", String(ps.defaultLayer), String(ns.defaultLayer));
  pushIfChanged("keymap.onlyCustom", ps.onlyCustom ? "1" : "0", ns.onlyCustom ? "1" : "0");

  pushIfChanged("led.brightness", String(ps.ledBrightness), String(ns.ledBrightness));
  pushIfChanged("led.brightnessUG", String(ps.ledBrightnessUG), String(ns.ledBrightnessUG));
  if (spec.wireless) {
    pushIfChanged("led.brightness.wireless", String(ps.ledBrightnessWireless), String(ns.ledBrightnessWireless));
    pushIfChanged("led.brightnessUG.wireless", String(ps.ledBrightnessUGWireless), String(ns.ledBrightnessUGWireless));
  }
  pushIfChanged("idleleds.time_limit", String(ps.idleLedsTimeLimit), String(ns.idleLedsTimeLimit));
  if (spec.wireless) {
    pushIfChanged("idleleds.wireless", String(ps.idleLedsWireless), String(ns.idleLedsWireless));
  }
  if (spec.family !== "Sonsei") {
    pushIfChanged("idleleds.true_sleep", ps.idleLedsTrueSleep ? "1" : "0", ns.idleLedsTrueSleep ? "1" : "0");
    pushIfChanged("idleleds.true_sleep_time", String(ps.idleLedsTrueSleepTime), String(ns.idleLedsTrueSleepTime));
  } else if (ps.idleLedsTrueSleep !== ns.idleLedsTrueSleep) {
    entries.push({ command: "idleleds.true_sleep", value: "0" });
  }

  pushIfChanged("qukeys.holdTimeout", String(ps.qukeysHoldTimeout), String(ns.qukeysHoldTimeout));
  pushIfChanged(
    "qukeys.overlapThreshold",
    String(Math.max(1, ps.qukeysOverlapThreshold)),
    String(Math.max(1, ns.qukeysOverlapThreshold)),
  );
  pushIfChanged(
    "qukeys.minimumHoldTime",
    String(Math.min(255, ps.qukeysMinimumHoldTime)),
    String(Math.min(255, ns.qukeysMinimumHoldTime)),
  );
  if (ps.qukeysMinimumPriorInterval !== ns.qukeysMinimumPriorInterval) {
    entries.push({
      command: "qukeys.minimumPriorInterval",
      value: ns.qukeysMinimumPriorInterval === null ? "" : String(ns.qukeysMinimumPriorInterval),
    });
  }

  pushIfChanged("superkeys.timeout", String(ps.superkeysTimeout), String(ns.superkeysTimeout));
  pushIfChanged("superkeys.waitfor", String(ps.superkeysWaitfor), String(ns.superkeysWaitfor));
  pushIfChanged("superkeys.repeat", String(ps.superkeysRepeat), String(ns.superkeysRepeat));
  pushIfChanged("superkeys.holdstart", String(ps.superkeysHoldstart), String(ns.superkeysHoldstart));
  pushIfChanged("superkeys.overlap", String(ps.superkeysOverlap), String(ns.superkeysOverlap));

  if (capabilities.combos && !next.isLegacyCombos) {
    pushIfChanged("combos.map", serializeCombos(prev.combos), serializeCombos(next.combos));
    pushIfChanged(
      "combos.window",
      String(Math.max(5, Math.min(500, ps.combosWindow))),
      String(Math.max(5, Math.min(500, ns.combosWindow))),
    );
    pushIfChanged(
      "combos.idleTime",
      String(Math.max(0, Math.min(1000, ps.combosIdleTime))),
      String(Math.max(0, Math.min(1000, ns.combosIdleTime))),
    );
  }

  if (capabilities.autoshift && ps.autoshiftTimeout !== ns.autoshiftTimeout) {
    entries.push({ command: "autoshift.enabled", value: "1" });
    entries.push({ command: "autoshift.timeout", value: String(ns.autoshiftTimeout) });
  }

  if (capabilities.capsword) {
    const timeoutChanged = ps.capswordTimeout !== ns.capswordTimeout;
    const contChanged = ps.capswordContinuation !== ns.capswordContinuation;
    if (timeoutChanged || contChanged) {
      entries.push({ command: "capsword.enabled", value: "1" });
      if (timeoutChanged) entries.push({ command: "capsword.timeout", value: String(ns.capswordTimeout) });
      if (contChanged) entries.push({ command: "capsword.continuation", value: String(ns.capswordContinuation) });
    }
  }

  pushIfChanged("mouse.speed", String(ps.mouseSpeed), String(ns.mouseSpeed));
  pushIfChanged("mouse.speedDelay", String(ps.mouseSpeedDelay), String(ns.mouseSpeedDelay));
  pushIfChanged("mouse.accelSpeed", String(ps.mouseAccelSpeed), String(ns.mouseAccelSpeed));
  pushIfChanged("mouse.accelDelay", String(ps.mouseAccelDelay), String(ns.mouseAccelDelay));
  pushIfChanged("mouse.wheelSpeed", String(ps.mouseWheelSpeed), String(ns.mouseWheelSpeed));
  pushIfChanged("mouse.wheelDelay", String(ps.mouseWheelDelay), String(ns.mouseWheelDelay));
  pushIfChanged(
    "mouse.speedLimit",
    String(Math.min(127, ps.mouseSpeedLimit)),
    String(Math.min(127, ns.mouseSpeedLimit)),
  );

  if (spec.wireless) {
    pushIfChanged("wireless.battery.savingMode", ps.wirelessSavingMode ? "1" : "0", ns.wirelessSavingMode ? "1" : "0");
    pushIfChanged("wireless.rf.power", String(ps.wirelessRfPower), String(ns.wirelessRfPower));
    pushIfChanged("wireless.rf.channelHop", ps.wirelessRfChannelHop ? "1" : "0", ns.wirelessRfChannelHop ? "1" : "0");
    pushIfChanged("wireless.bluetooth.deviceName", ps.wirelessBtDeviceName, ns.wirelessBtDeviceName);
  }

  return entries;
}

export async function saveKeyboardDiff(
  client: FocusClient,
  spec: HardwareSpec,
  prev: KeyboardState,
  next: KeyboardState,
  capabilities: Capabilities,
): Promise<number> {
  const diff = computeSaveDiff(spec, prev, next, capabilities);
  for (const item of diff) {
    // Double-guard palette size before touching wire.
    const safeVal =
      item.command === "palette" ? fitPaletteToFormat(item.value, spec.isRGBW) : item.value;
    await client.command(item.command, safeVal);
  }
  return diff.length;
}
