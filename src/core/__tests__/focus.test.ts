import { describe, expect, it, vi } from "vitest";
import { FocusClient, WebSerialTransport, loadKeyboardState, type FocusTransport } from "../focus";
import { detectCapabilities, getHardwareSpec } from "../hardware";

function createMockTransport(handler: (cmd: string) => string | string[]): {
  transport: FocusTransport;
  sent: string[];
} {
  const sent: string[] = [];
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  let inBuf = "";

  const readable = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
  });

  const writable = new WritableStream<Uint8Array>({
    write(chunk) {
      inBuf += decoder.decode(chunk, { stream: true });
      let nl = inBuf.indexOf("\n");
      while (nl !== -1) {
        const line = inBuf.slice(0, nl).trim();
        inBuf = inBuf.slice(nl + 1);
        sent.push(line);
        const reply = handler(line);
        const chunks = Array.isArray(reply) ? reply : [reply];
        for (const c of chunks) {
          controller.enqueue(encoder.encode(c));
        }
        nl = inBuf.indexOf("\n");
      }
    },
  });

  return {
    sent,
    transport: {
      readable,
      writable,
      async close() {
        try {
          controller.close();
        } catch {
          // ignore
        }
      },
    },
  };
}

describe("FocusClient", () => {
  it("parses chunked CRLF responses terminated by standalone dot", async () => {
    const { transport, sent } = createMockTransport((cmd) => {
      if (cmd === "version") return ["v2.4.0 ", "abcdef\r\n", ".\r\n"];
      return ".\r\n";
    });
    const client = new FocusClient(transport, { timeoutMs: 500 });
    expect(await client.command("version")).toBe("v2.4.0 abcdef");
    expect(await client.command("unknown.cmd")).toBe("");
    expect(sent).toEqual(["version", "unknown.cmd"]);
    await client.close();
  });

  it("handles trailing dot on the same line", async () => {
    const { transport } = createMockTransport(() => "hello world.\r\n");
    const client = new FocusClient(transport, { timeoutMs: 500 });
    expect(await client.noCacheCommand("echo")).toBe("hello world");
    await client.close();
  });

  it("serializes concurrent commands strictly in FIFO order", async () => {
    const order: string[] = [];
    const { transport } = createMockTransport((cmd) => {
      order.push(cmd);
      return `${cmd}-ok\r\n.\r\n`;
    });
    const client = new FocusClient(transport, { timeoutMs: 500 });
    const [a, b, c] = await Promise.all([
      client.noCacheCommand("cmd.a"),
      client.noCacheCommand("cmd.b"),
      client.noCacheCommand("cmd.c"),
    ]);
    expect([a, b, c]).toEqual(["cmd.a-ok", "cmd.b-ok", "cmd.c-ok"]);
    expect(order).toEqual(["cmd.a", "cmd.b", "cmd.c"]);
    await client.close();
  });

  it("caches reads and updates cache on writes while noCacheCommand bypasses", async () => {
    let count = 0;
    const { transport } = createMockTransport((cmd) => {
      if (cmd.startsWith("led.brightness ")) return ".\r\n";
      count += 1;
      return `${100 + count}\r\n.\r\n`;
    });
    const client = new FocusClient(transport, { timeoutMs: 500 });
    expect(await client.command("led.brightness")).toBe("101");
    expect(await client.command("led.brightness")).toBe("101"); // cached
    expect(await client.noCacheCommand("led.brightness")).toBe("102");
    await client.command("led.brightness", 200);
    expect(await client.command("led.brightness")).toBe("200");
    await client.close();
  });

  it("rejects on timeout and recovers for subsequent commands", async () => {
    let calls = 0;
    const { transport } = createMockTransport(() => {
      calls += 1;
      if (calls === 1) return []; // hang
      return "recovered\r\n.\r\n";
    });
    const client = new FocusClient(transport, { timeoutMs: 40, drainQuietMs: 10 });
    await expect(client.noCacheCommand("hang.cmd")).rejects.toThrow(/timed out/i);
    expect(await client.noCacheCommand("ok.cmd")).toBe("recovered");
    await client.close();
  });

  it("drains a late two-packet split response after timeout so subsequent commands stay aligned", async () => {
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    let inBuf = "";

    const readable = new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
      },
    });
    const writable = new WritableStream<Uint8Array>({
      write(chunk) {
        inBuf += decoder.decode(chunk, { stream: true });
        let nl = inBuf.indexOf("\n");
        while (nl !== -1) {
          const line = inBuf.slice(0, nl).trim();
          inBuf = inBuf.slice(nl + 1);
          if (line === "superkeys.overlap") {
            // Simulate late response arriving in two separate USB packets after timeout.
            setTimeout(() => controller.enqueue(encoder.encode("80 \r\n")), 55);
            setTimeout(() => controller.enqueue(encoder.encode(".\r\n")), 70);
          } else if (line === "macros.map") {
            controller.enqueue(encoder.encode("8 4 0 0\r\n.\r\n"));
          } else if (line === "macros.memory") {
            controller.enqueue(encoder.encode("2048\r\n.\r\n"));
          }
          nl = inBuf.indexOf("\n");
        }
      },
    });

    const client = new FocusClient(
      {
        readable,
        writable,
        close: async () => {
          try {
            controller.close();
          } catch {
            // ignore already-closed stream
          }
        },
      },
      { timeoutMs: 40, drainQuietMs: 25 },
    );

    await expect(client.noCacheCommand("superkeys.overlap")).rejects.toThrow(/timed out/i);
    expect(await client.noCacheCommand("macros.map")).toBe("8 4 0 0");
    expect(await client.noCacheCommand("macros.memory")).toBe("2048");
    await client.close();
  });

  it("reassembles an 8 KB+ response split into 64-byte chunks", async () => {
    const payload = Array.from({ length: 2048 }, (_, i) => String(i % 256)).join(" ");
    const fullFrame = `${payload} \r\n.\r\n`;
    const chunks: string[] = [];
    for (let i = 0; i < fullFrame.length; i += 64) {
      chunks.push(fullFrame.slice(i, i + 64));
    }

    const { transport } = createMockTransport((cmd) => {
      if (cmd === "macros.map") return chunks;
      return ".\r\n";
    });
    const client = new FocusClient(transport, { timeoutMs: 500 });
    expect(await client.noCacheCommand("macros.map")).toBe(payload);
    await client.close();
  });
});

describe("WebSerialTransport.open", () => {
  it("opens with bufferSize 16384 and asserts DTR", async () => {
    const open = vi.fn(async () => undefined);
    const setSignals = vi.fn(async () => undefined);
    const close = vi.fn(async () => undefined);
    const fakePort = {
      readable: new ReadableStream<Uint8Array>(),
      writable: new WritableStream<Uint8Array>(),
      open,
      setSignals,
      close,
    } as unknown as SerialPort;

    const transport = await WebSerialTransport.open(fakePort);
    expect(open).toHaveBeenCalledWith({
      baudRate: 115200,
      dataBits: 8,
      stopBits: 1,
      parity: "none",
      bufferSize: 16384,
    });
    expect(setSignals).toHaveBeenCalledWith({ dataTerminalReady: true });
    await transport.close();
    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe("loadKeyboardState resync & validation", () => {
  function makeHandshake() {
    const spec = getHardwareSpec("raise2-iso");
    return {
      boardId: "raise2-iso" as const,
      spec,
      chipId: "d8ecb30ff90dc599",
      firmwareVersion: "v1.6.0",
      supportedCommands: [
        "hardware.chip_id",
        "keymap.custom",
        "palette",
        "colormap.map",
        "idleleds.time_limit",
        "idleleds.wireless",
        "superkeys.map",
        "superkeys.timeout",
        "superkeys.overlap",
        "macros.map",
        "macros.memory",
      ],
      capabilities: detectCapabilities(spec.family, "v1.6.0"),
    };
  }

  function makeBaseReplies(): Record<string, string> {
    return {
      "hardware.chip_id": "d8ecb30ff90dc599",
      "keymap.custom": "41 30 31",
      palette: Array<string>(64).fill("0").join(" "),
      "colormap.map": "1 2 3",
      "idleleds.time_limit": "600",
      "idleleds.wireless": "300",
      "superkeys.map": "47 47 48 48 1 0 13 224 13 1 1 0 0",
      "superkeys.timeout": "250",
      "superkeys.overlap": "80",
      "macros.map": "8 4 8 5 0 0 255 255",
      "macros.memory": "2048",
    };
  }

  it("resyncs and retries without shifting when a command times out and replies late", async () => {
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const replies = makeBaseReplies();
    let timedOutOnce = false;
    let lateStalePending = false;
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    let inBuf = "";

    const readable = new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
      },
    });
    const writable = new WritableStream<Uint8Array>({
      write(chunk) {
        inBuf += decoder.decode(chunk, { stream: true });
        let nl = inBuf.indexOf("\n");
        while (nl !== -1) {
          const line = inBuf.slice(0, nl).trim();
          inBuf = inBuf.slice(nl + 1);
          if (line === "idleleds.time_limit" && !timedOutOnce) {
            timedOutOnce = true;
            lateStalePending = true;
            // Reply never arrives before timeout + drainQuietMs; it will leak onto the next probe instead.
          } else if (line === "hardware.chip_id" && lateStalePending) {
            lateStalePending = false;
            controller.enqueue(encoder.encode("600\r\n.\r\n"));
          } else {
            const val = replies[line] ?? "";
            controller.enqueue(encoder.encode(val ? `${val}\r\n.\r\n` : ".\r\n"));
          }
          nl = inBuf.indexOf("\n");
        }
      },
    });

    const client = new FocusClient(
      {
        readable,
        writable,
        close: async () => {
          try {
            controller.close();
          } catch {
            // ignore already-closed stream
          }
        },
      },
      { timeoutMs: 40, drainQuietMs: 10 },
    );

    const state = await loadKeyboardState(client, makeHandshake());
    expect(state.settings.idleLedsTimeLimit).toBe(600);
    expect(state.settings.idleLedsWireless).toBe(300);
    expect(state.settings.superkeysOverlap).toBe(80);
    expect(state.superkeys).toHaveLength(2);
    expect(state.superkeys[0].actions).toEqual([47, 47, 48, 48, 1]);
    expect(state.macros).toHaveLength(1);
    expect(state.macros[0].actions).toEqual([
      { type: 8, keyCode: 4 },
      { type: 8, keyCode: 5 },
    ]);
    expect(state.macrosMemory).toBe(2048);
    await client.close();
  });

  it("throws instead of silently returning empty macros when macros.map fails permanently", async () => {
    const { transport } = createMockTransport((cmd) => {
      if (cmd === "macros.map") return []; // always hang
      const val = makeBaseReplies()[cmd] ?? "";
      return val ? `${val}\r\n.\r\n` : ".\r\n";
    });
    const client = new FocusClient(transport, { timeoutMs: 30, drainQuietMs: 10 });
    await expect(loadKeyboardState(client, makeHandshake())).rejects.toThrow(/macros\.map/i);
    await client.close();
  });

  it("falls back to default macrosMemory when keyboard returns a malformed multi-token string", async () => {
    const replies = makeBaseReplies();
    replies["macros.memory"] = "8 56 2 0 50";
    const { transport } = createMockTransport((cmd) => {
      const val = replies[cmd] ?? "";
      return val ? `${val}\r\n.\r\n` : ".\r\n";
    });
    const client = new FocusClient(transport, { timeoutMs: 200 });
    const state = await loadKeyboardState(client, makeHandshake());
    expect(state.macrosMemory).toBe(2048);
    await client.close();
  });
});
