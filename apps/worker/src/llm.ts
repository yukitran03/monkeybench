import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { sha256Hex } from "@monkeybench/core";
import type { z } from "zod";
import type { Provider } from "./ctx";

/** The analysts' model. Part of the frozen config: changing it opens a new scoring period. */
export const MODEL = "claude-haiku-5-5";

/**
 * Deterministic stand-in for development without an API key. Never used in an official period.
 * Calls get a hash-derived p in [0.05, 0.95]; lessons are always null.
 */
export function fakeProvider(): Provider {
  return {
    name: "fake",
    async callJson(system: string, user: string): Promise<unknown> {
      const request = JSON.parse(user) as { task?: string; tokens?: { token: string }[] };
      if (request.task !== "calls") return { lesson: null };
      return {
        calls: (request.tokens ?? []).map(({ token }) => ({
          token,
          p: 0.05 + 0.9 * (parseInt(sha256Hex(system + token).slice(0, 8), 16) / 2 ** 32),
          reason: "fake provider",
        })),
      };
    },
  };
}

/** Claude through the Messages API with structured outputs, at low effort to keep cost down. */
export function anthropicProvider(
  apiKey: string,
  options: { fetch?: typeof globalThis.fetch } = {},
): Provider {
  const client = new Anthropic({
    apiKey,
    maxRetries: 2,
    timeout: 90_000,
    ...(options.fetch ? { fetch: options.fetch } : {}),
  });
  return {
    name: "anthropic",
    async callJson(system: string, user: string, schema: z.ZodType): Promise<unknown> {
      const response = await client.messages.parse({
        model: MODEL,
        max_tokens: 4000,
        system,
        messages: [{ role: "user", content: user }],
        output_config: { effort: "low", format: zodOutputFormat(schema) },
      });
      if (response.stop_reason === "refusal")
        throw new Error("anthropic: the model declined the request");
      if (response.parsed_output == null)
        throw new Error(`anthropic: no parsed output (stop: ${response.stop_reason})`);
      return response.parsed_output;
    },
  };
}
