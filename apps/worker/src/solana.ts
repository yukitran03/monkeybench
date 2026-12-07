import {
  PROGRAM_ID,
  decodeEntrant,
  decodePeriod,
  decodeSeal,
  decodeSettlement,
  entrantPda,
  openPeriodIx,
  periodPda,
  registerEntrantIx,
  sealIx,
  sealPda,
  settleIx,
  settlementPda,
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
import { sendOnce } from "./send-once";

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

  /** Account bytes if the seal program owns the account, else null (absent, or someone else's). */
  async function programData(address: Address): Promise<Uint8Array | null> {
    const { value } = await rpc
      .getAccountInfo(address, { encoding: "base64", commitment: "confirmed" })
      .send();
    if (value === null || value.owner !== PROGRAM_ID) return null;
    return Uint8Array.from(Buffer.from(value.data[0], "base64"));
  }

  /** The oldest signature that touched an address: for these accounts, the one that created it. */
  async function creationSignature(address: Address): Promise<string> {
    const list = await rpc
      .getSignaturesForAddress(address, { limit: 1000, commitment: "confirmed" })
      .send();
    const oldest = list.at(-1);
    if (oldest === undefined) throw new Error(`no transaction found for ${address}`);
    return oldest.signature;
  }

  return {
    address: signer.address,

    memo: (text) => send([], text),

    async seal({ t, hashHex, period, memo }) {
      const address = await sealPda(await entrantPda(signer.address), t);
      const periodAddress = await periodPda(period.configHash, period.startT);
      return sendOnce({
        what: `the house seal for ${t}`,
        existing: async () => {
          const data = await programData(address);
          return data ? decodeSeal(data) : null;
        },
        same: (found) => found.commitment === hashHex && found.period === periodAddress,
        creationSignature: () => creationSignature(address),
        send: async () => {
          const ix = await sealIx({
            authority: signer,
            periodConfigHashHex: period.configHash,
            periodStartT: period.startT,
            t,
            commitmentHex: hashHex,
          });
          return send([ix], memo);
        },
      });
    },

    async settle({ t, hashHex, memo }) {
      const address = await settlementPda(t);
      return sendOnce({
        what: `the settlement of ${t}`,
        existing: async () => {
          const data = await programData(address);
          return data ? decodeSettlement(data) : null;
        },
        same: (found) => found.outcomesHash === hashHex,
        creationSignature: () => creationSignature(address),
        send: async () =>
          send([await settleIx({ admin: signer, t, outcomesHashHex: hashHex })], memo),
      });
    },

    async openPeriod({ configHash, preregHash, startT, official, memo }) {
      const prereg = preregHash ?? ZERO_HASH;
      const address = await periodPda(configHash, startT);
      return sendOnce({
        what: `the period ${configHash.slice(0, 8)}…@${startT}`,
        existing: async () => {
          const data = await programData(address);
          return data ? decodePeriod(data) : null;
        },
        same: (found) => found.preregHash === prereg && found.official === official,
        creationSignature: () => creationSignature(address),
        send: async () => {
          const ix = await openPeriodIx({
            admin: signer,
            configHashHex: configHash,
            preregHashHex: prereg,
            startT,
            official,
          });
          return send([ix], memo);
        },
      });
    },

    async ensureHouse() {
      const address = await entrantPda(signer.address);
      await sendOnce({
        what: "the house team",
        existing: async () => {
          const data = await programData(address);
          return data ? decodeEntrant(data) : null;
        },
        same: (found) => found.authority === signer.address,
        creationSignature: () => creationSignature(address),
        send: async () =>
          send([await registerEntrantIx({ authority: signer, name: HOUSE_NAME })], null),
      });
    },
  };
}
