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

  return async (buyer, url) => {
    const client = clients[buyer];
    const first = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (first.status !== 402) throw new Error(`the sale answered ${first.status}, not 402`);
    const required = client.getPaymentRequiredResponse(
      (name) => first.headers.get(name),
      await first.json().catch(() => undefined),
    );
    const payload = await client.createPaymentPayload(required);
    const paid = await fetchFn(url, {
      headers: client.encodePaymentSignatureHeader(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!paid.ok) throw new Error(`the paid request answered ${paid.status}`);
    // The settlement first: once it is there the money has moved, whatever the body holds.
    const settled = client.getPaymentSettleResponse((name) => paid.headers.get(name));
    if (!settled.success || !settled.transaction) throw new Error("no settlement transaction");
    return { body: await paid.json().catch(() => null), txSig: settled.transaction };
  };
}
