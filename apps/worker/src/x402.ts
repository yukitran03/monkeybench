import { USDC_DEVNET, X402_DEVNET } from "@monkeybench/chain";
import { x402Client } from "@x402/core/client";
import { x402HTTPClient } from "@x402/core/http";
import { toClientSvmSigner } from "@x402/svm";
import { ExactSvmScheme } from "@x402/svm/exact/client";
import type { KeyPairSigner } from "@solana/kit";
import type { PayFn } from "./ctx";

/** 0.01 USDC in base units: a buyer never signs for more, whatever a seller asks. */
const MAX_AMOUNT = 10_000n;
/** Each request gets this long, so a hung seller or facilitator cannot hold up the worker. */
const TIMEOUT_MS = 20_000;
/**
 * The facilitator refused the 5th–7th payment a buyer made within a minute, twice in a row, and an
 * immediate retry fared no better: payments from one wallet are spaced out, and a refused one is
 * retried after a pause.
 */
const SPACING_MS = 12_000;
const RETRY_AFTER_MS = 15_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** What the seller said when it refused a payment: the facilitator's reason, wherever it is. */
async function refusalReason(res: Response): Promise<string> {
  const header = res.headers.get("payment-required");
  if (header) {
    try {
      const decoded = JSON.parse(Buffer.from(header, "base64").toString("utf8")) as {
        error?: unknown;
      };
      if (typeof decoded.error === "string" && decoded.error !== "") return decoded.error;
    } catch {
      // not base64 JSON: fall through to the body
    }
  }
  const text = await res.text().catch(() => "");
  try {
    const body = JSON.parse(text) as { error?: unknown };
    if (typeof body.error === "string" && body.error !== "") return body.error;
  } catch {
    // not JSON
  }
  return text.trim().slice(0, 160) || "no reason given";
}

/** Only the offers that pay the team's own wallet: a buyer never pays anyone else, whatever a sale asks. */
export function toTeamWallet<T extends { accepts: { payTo: string }[] }>(
  required: T,
  payTo: string,
): T {
  const accepts = required.accepts.filter((r) => r.payTo === payTo);
  if (accepts.length === 0)
    throw new Error(
      `the sale asks to be paid to ${required.accepts.map((r) => r.payTo).join(", ") || "nobody"}, not the team's wallet ${payTo}`,
    );
  return { ...required, accepts };
}

/** x402 payments from the buyers' wallets: request, pay the 402, return the body and settlement. */
export function x402Pay(
  signers: Record<"skeptic" | "naive", KeyPairSigner>,
  rpcUrl: string,
  fetchFn: typeof fetch = fetch,
): PayFn {
  const clients = Object.fromEntries(
    Object.entries(signers).map(([name, signer]) => {
      const core = new x402Client()
        .register(X402_DEVNET, new ExactSvmScheme(toClientSvmSigner(signer), { rpcUrl }))
        .registerPolicy((_version, accepts) =>
          accepts.filter(
            (r) =>
              r.network === X402_DEVNET &&
              r.asset === USDC_DEVNET &&
              BigInt(r.amount) <= MAX_AMOUNT,
          ),
        );
      return [name, new x402HTTPClient(core)];
    }),
  ) as Record<"skeptic" | "naive", x402HTTPClient>;

  const lastPaid = new Map<string, number>();
  return async (buyer, url, payTo) => {
    const client = clients[buyer];
    const wait = (lastPaid.get(buyer) ?? 0) + SPACING_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastPaid.set(buyer, Date.now());
    const first = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (first.status !== 402) throw new Error(`the sale answered ${first.status}, not 402`);
    const required = toTeamWallet(
      client.getPaymentRequiredResponse(
        (name) => first.headers.get(name),
        await first.json().catch(() => undefined),
      ),
      payTo,
    );
    // A refused payment comes back as a 402 naming the reason; one fresh try (a new
    // transaction, a new blockhash) clears the facilitator's passing refusals.
    let paid: Response | undefined;
    let refusal = "";
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt > 0) await sleep(RETRY_AFTER_MS);
      const payload = await client.createPaymentPayload(required);
      paid = await fetchFn(url, {
        headers: client.encodePaymentSignatureHeader(payload),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (paid.status !== 402) break;
      refusal = await refusalReason(paid);
    }
    if (paid === undefined || paid.status === 402)
      throw new Error(`payment refused twice: ${refusal}`);
    if (!paid.ok) throw new Error(`the paid request answered ${paid.status}`);
    // The settlement first: once it is there the money has moved, whatever the body holds.
    const settled = client.getPaymentSettleResponse((name) => paid.headers.get(name));
    if (!settled.success || !settled.transaction) throw new Error("no settlement transaction");
    return { body: await paid.json().catch(() => null), txSig: settled.transaction };
  };
}
