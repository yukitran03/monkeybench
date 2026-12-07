import {
  SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR,
  isSolanaError,
  type RpcTransport,
} from "@solana/kit";

const TRIES = 6;
const FIRST_WAIT_MS = 400;

/**
 * Wraps an RPC transport so a 429 (the public devnet RPC rate-limits bursts) is retried with
 * growing waits: 0.4 s, 0.8 s, 1.6 s … six tries in all. Any other error goes straight through.
 */
export function retryOnTooManyRequests(
  base: RpcTransport,
  options: { sleep?: (ms: number) => Promise<void> } = {},
): RpcTransport {
  const sleep = options.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  return (async (config: Parameters<RpcTransport>[0]) => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await base(config);
      } catch (error) {
        const tooMany =
          isSolanaError(error, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR) &&
          error.context.statusCode === 429;
        if (!tooMany || attempt >= TRIES) throw error;
        await sleep(FIRST_WAIT_MS * 2 ** (attempt - 1) + Math.random() * 200);
      }
    }
  }) as RpcTransport;
}
