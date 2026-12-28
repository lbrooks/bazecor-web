import { describe, expect, it } from "vitest";
import { FocusClient, type FocusTransport } from "../focus";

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
    const client = new FocusClient(transport, { timeoutMs: 40 });
    await expect(client.noCacheCommand("hang.cmd")).rejects.toThrow(/timed out/i);
    expect(await client.noCacheCommand("ok.cmd")).toBe("recovered");
    await client.close();
  });
});
