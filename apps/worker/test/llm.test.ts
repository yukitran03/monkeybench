import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { anthropicProvider, fakeProvider } from "../src/llm";
import { runVariant } from "../src/run-variant";

const T = 1_796_623_200;
const tokens = [
  { token: "tokA", symbol: "AAA", c: 0.009, features: {} },
  { token: "tokB", symbol: "BBB", c: 0.012, features: {} },
];
const opts = { deadlineSec: T, clock: { nowSec: () => T - 600 }, retryDelayMs: 0 };

describe("fakeProvider", () => {
  it("answers calls deterministically within [0.05, 0.95]", async () => {
    const first = await runVariant(fakeProvider(), "flow+mem", T, tokens, [], opts);
    const second = await runVariant(fakeProvider(), "flow+mem", T, tokens, [], opts);
    expect(first).toEqual(second);
    for (const call of first) {
      expect(call.p).toBeGreaterThanOrEqual(0.05);
      expect(call.p).toBeLessThanOrEqual(0.95);
    }
  });

  it("writes no lesson", async () => {
    const reply = await fakeProvider().callJson(
      "sys",
      JSON.stringify({ task: "lesson" }),
      z.object({}),
    );
    expect(reply).toEqual({ lesson: null });
  });
});

describe("anthropicProvider", () => {
  it("asks Haiku 5.5 at low effort for schema-shaped JSON and returns the parsed object", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(
      async () =>
        new Response(
          JSON.stringify({
            id: "msg_1",
            type: "message",
            role: "assistant",
            model: "claude-haiku-5-5",
            content: [{ type: "text", text: '{"calls":[{"token":"tokA","p":0.3,"reason":"r"}]}' }],
            stop_reason: "end_turn",
            stop_sequence: null,
            usage: { input_tokens: 10, output_tokens: 10 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    );
    const schema = z.object({
      calls: z.array(z.object({ token: z.string(), p: z.number(), reason: z.string() })),
    });
    const reply = await anthropicProvider("sk-test", { fetch }).callJson(
      "system text",
      "user text",
      schema,
    );
    expect(reply).toEqual({ calls: [{ token: "tokA", p: 0.3, reason: "r" }] });

    const body = JSON.parse(String(fetch.mock.calls[0]![1]?.body)) as Record<string, unknown>;
    expect(body.model).toBe("claude-haiku-5-5");
    expect(body.system).toBe("system text");
    expect((body.output_config as { effort: string; format: { type: string } }).effort).toBe("low");
    expect((body.output_config as { format: { type: string } }).format.type).toBe("json_schema");
  });
});
