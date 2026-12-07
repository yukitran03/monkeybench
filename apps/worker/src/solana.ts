import { getAddMemoInstruction } from "@solana-program/memo";
import {
  appendTransactionMessageInstruction,
  assertIsSendableTransaction,
  assertIsTransactionWithBlockhashLifetime,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  createTransactionMessage,
  getBase58Encoder,
  getSignatureFromTransaction,
  pipe,
  sendAndConfirmTransactionFactory,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from "@solana/kit";
import type { Solana } from "./ctx";

const MAX_MEMO_BYTES = 200;

/** Memos are short printable ASCII, so anyone can read them on an explorer. */
export function validateMemo(text: string): void {
  if (text.length === 0) throw new Error("memo: empty");
  if (!/^[\x20-\x7e]+$/.test(text)) throw new Error("memo: printable ASCII only");
  if (text.length > MAX_MEMO_BYTES) throw new Error(`memo: over ${MAX_MEMO_BYTES} bytes`);
}

export interface SolanaOptions {
  rpcUrl: string;
  /** WebSocket URL; derived from rpcUrl (http→ws) when omitted. */
  wsUrl?: string;
  /** Base58 of the 64-byte secret key (seed ‖ public key), as Phantom and the Solana CLI export it. */
  secret: string;
}

/** Writes memos to Solana from the committer wallet and waits for `confirmed`. */
export async function createSolana(options: SolanaOptions): Promise<Solana> {
  const signer = await createKeyPairSignerFromBytes(getBase58Encoder().encode(options.secret));
  const rpc = createSolanaRpc(options.rpcUrl);
  const rpcSubscriptions = createSolanaRpcSubscriptions(
    options.wsUrl ?? options.rpcUrl.replace(/^http/, "ws"),
  );
  const sendAndConfirm = sendAndConfirmTransactionFactory({ rpc, rpcSubscriptions });

  return {
    address: signer.address,
    async memo(text: string): Promise<string> {
      validateMemo(text);
      const { value: latestBlockhash } = await rpc.getLatestBlockhash().send();
      const message = pipe(
        createTransactionMessage({ version: 0 }),
        (m) => setTransactionMessageFeePayerSigner(signer, m),
        (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
        (m) => appendTransactionMessageInstruction(getAddMemoInstruction({ memo: text }), m),
      );
      const signed = await signTransactionMessageWithSigners(message);
      assertIsSendableTransaction(signed);
      assertIsTransactionWithBlockhashLifetime(signed);
      await sendAndConfirm(signed, { commitment: "confirmed" });
      return getSignatureFromTransaction(signed);
    },
  };
}
