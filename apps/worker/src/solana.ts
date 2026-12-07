import {
  decodePeriod,
  entrantPda,
  openPeriodIx,
  periodPda,
  registerEntrantIx,
  sealIx,
  settleIx,
} from "@monkeybench/chain";
import { getAddMemoInstruction } from "@solana-program/memo";
import {
  appendTransactionMessageInstructions,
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
  type Address,
  type Instruction,
} from "@solana/kit";
import type { Solana } from "./ctx";

const MAX_MEMO_BYTES = 200;
const HOUSE_NAME = "monkeybench-house";
const ZERO_HASH = "0".repeat(64);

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

/**
 * The committer on Solana: seals, settles and opens periods in the seal program, each in one
 * transaction with its memo, and waits for `confirmed`.
 */
export async function createSolana(options: SolanaOptions): Promise<Solana> {
  const signer = await createKeyPairSignerFromBytes(getBase58Encoder().encode(options.secret));
  const rpc = createSolanaRpc(options.rpcUrl);
  const rpcSubscriptions = createSolanaRpcSubscriptions(
    options.wsUrl ?? options.rpcUrl.replace(/^http/, "ws"),
  );
  const sendAndConfirm = sendAndConfirmTransactionFactory({ rpc, rpcSubscriptions });

  async function send(instructions: Instruction[], memo: string | null): Promise<string> {
    if (memo !== null) validateMemo(memo);
    const all = memo === null ? instructions : [...instructions, getAddMemoInstruction({ memo })];
    const { value: latestBlockhash } = await rpc.getLatestBlockhash().send();
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(signer, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
      (m) => appendTransactionMessageInstructions(all, m),
    );
    const signed = await signTransactionMessageWithSigners(message);
    assertIsSendableTransaction(signed);
    assertIsTransactionWithBlockhashLifetime(signed);
    await sendAndConfirm(signed, { commitment: "confirmed" });
    return getSignatureFromTransaction(signed);
  }

  async function accountData(address: Address): Promise<Uint8Array | null> {
    const { value } = await rpc
      .getAccountInfo(address, { encoding: "base64", commitment: "confirmed" })
      .send();
    return value ? Uint8Array.from(Buffer.from(value.data[0], "base64")) : null;
  }

  return {
    address: signer.address,

    memo: (text) => send([], text),

    async seal({ t, hashHex, period, memo }) {
      const ix = await sealIx({
        authority: signer,
        periodConfigHashHex: period.configHash,
        periodStartT: period.startT,
        t,
        commitmentHex: hashHex,
      });
      return send([ix], memo);
    },

    async settle({ t, hashHex, memo }) {
      return send([await settleIx({ admin: signer, t, outcomesHashHex: hashHex })], memo);
    },

    async openPeriod({ configHash, preregHash, startT, official, memo }) {
      const prereg = preregHash ?? ZERO_HASH;
      const existing = await accountData(await periodPda(configHash, startT));
      if (existing !== null) {
        const period = decodePeriod(existing);
        if (period?.preregHash === prereg && period.official === official) return null;
        throw new Error(`a different period already holds ${configHash.slice(0, 8)}…@${startT}`);
      }
      const ix = await openPeriodIx({
        admin: signer,
        configHashHex: configHash,
        preregHashHex: prereg,
        startT,
        official,
      });
      return send([ix], memo);
    },

    async ensureHouse() {
      if ((await accountData(await entrantPda(signer.address))) !== null) return;
      await send([await registerEntrantIx({ authority: signer, name: HOUSE_NAME })], null);
    },
  };
}
