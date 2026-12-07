/** One CoinGecko response, with the body kept exactly as received so it can be hashed. */
export interface CgResponse {
  path: string;
  status: number;
  body: string;
  json: unknown;
  fetchedAt: number;
}

export interface CoinGecko {
  get(path: string): Promise<CgResponse>;
}

export interface CoinGeckoOptions {
  apiKey: string;
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
}

const DEFAULT_BASE_URL = "https://pro-api.coingecko.com/api/v3";

function retryable(status: number): boolean {
  return status === 429 || status >= 500;
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
}

/** Waits `Retry-After` seconds when given, otherwise 500 ms doubled per attempt. */
function backoffMs(attempt: number, retryAfter: string | null): number {
  const seconds = retryAfter === null ? NaN : Number(retryAfter);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : 500 * 2 ** attempt;
}

/**
 * CoinGecko Pro REST client. Retries 429 and 5xx (honoring Retry-After) and network errors.
 * After the last retry it returns the last HTTP response rather than throwing; it throws only
 * when no response arrived at all. The API key travels in a header and never appears in errors.
 */
export function createCoinGecko(options: CoinGeckoOptions): CoinGecko {
  const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const maxRetries = options.maxRetries ?? 3;
  const sleep =
    options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  return {
    async get(path: string): Promise<CgResponse> {
      if (!path.startsWith("/")) throw new Error(`coingecko: path must start with "/": ${path}`);
      let lastError: unknown;
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const res = await fetchImpl(baseUrl + path, {
            headers: { "x-cg-pro-api-key": options.apiKey, accept: "application/json" },
          });
          const body = await res.text();
          if (retryable(res.status) && attempt < maxRetries) {
            await sleep(backoffMs(attempt, res.headers.get("retry-after")));
            continue;
          }
          return {
            path,
            status: res.status,
            body,
            json: parseJson(body),
            fetchedAt: Math.floor(Date.now() / 1000),
          };
        } catch (error) {
          lastError = error;
          if (attempt < maxRetries) await sleep(backoffMs(attempt, null));
        }
      }
      const reason = lastError instanceof Error ? lastError.name : "unknown error";
      throw new Error(`coingecko: request failed for ${path} (${reason})`);
    },
  };
}
