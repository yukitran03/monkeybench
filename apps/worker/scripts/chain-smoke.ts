import { createHash } from "node:crypto";
import {
  ADMIN,
  decodeEntrant,
  decodePeriod,
  decodeSeal,
  entrantPda,
  openPeriodIx,
  periodPda,
  registerEntrantIx,
  sealIx,
  sealPda,
} from "@monkeybench/chain";
import { getTransferSolInstruction } from "@solana-program/system";
import {
  appendTransactionMessageInstructions,
  assertIsSendableTransaction,
  assertIsTransactionWithBlockhashLifetime,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  createTransactionMessage,
  generateKeyPairSigner,
  getBase58Encoder,
  getSignatureFromTransaction,
  lamports,
  pipe,
  sendAndConfirmTransactionFactory,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Address,
  type Instruction,
  type TransactionSigner,
} from "@solana/kit";

// Devnet smoke test of the seal program through @monkeybench/chain:
// - registers the house team if it isn't there yet;
// - opens a throwaway shakedown period two hours ahead;
// - a fresh test wallet (not the house, so no real hour is used up) registers and seals that
//   period's first hour;
// - every account is read back and decoded.
const rpcUrl = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
const secret = process.env.COMMITTER_SECRET;
if (!secret) {
  console.error("COMMITTER_SECRET must be set.");
  process.exit(1);
}
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

const committer = await createKeyPairSignerFromBytes(getBase58Encoder().encode(secret));
if (committer.address !== ADMIN) throw new Error(`committer ${committer.address} is not ADMIN`);
const rpc = createSolanaRpc(rpcUrl);
const sendAndConfirm = sendAndConfirmTransactionFactory({
  rpc,
  rpcSubscriptions: createSolanaRpcSubscriptions(rpcUrl.replace(/^http/, "ws")),
});

async function send(payer: TransactionSigner, instructions: Instruction[]): Promise<string> {
  const { value: blockhash } = await rpc.getLatestBlockhash().send();
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(payer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );
  const signed = await signTransactionMessageWithSigners(message);
  assertIsSendableTransaction(signed);
  assertIsTransactionWithBlockhashLifetime(signed);
  await sendAndConfirm(signed, { commitment: "confirmed" });
  return getSignatureFromTransaction(signed);
}

async function data(account: Address): Promise<Uint8Array | null> {
  const { value } = await rpc.getAccountInfo(account, { encoding: "base64" }).send();
  return value ? Uint8Array.from(Buffer.from(value.data[0], "base64")) : null;
}

const house = await entrantPda(ADMIN);
if ((await data(house)) === null) {
  const sig = await send(committer, [
    await registerEntrantIx({ authority: committer, name: "monkeybench-house" }),
  ]);
  console.log(`registered the house team: ${sig}`);
}
console.log("house:", decodeEntrant((await data(house))!));

const startT = Math.floor(Date.now() / 3_600_000) * 3600 + 7200;
const configHash = sha(`smoke:${startT}`);
await send(committer, [
  await openPeriodIx({
    admin: committer,
    configHashHex: configHash,
    preregHashHex: sha("smoke"),
    startT,
    official: false,
  }),
]);
const period = decodePeriod((await data(await periodPda(configHash, startT)))!);
console.log("period:", period);
if (period?.configHash !== configHash || period.startT !== startT || period.official)
  throw new Error("period read back wrong");

const tester = await generateKeyPairSigner();
await send(committer, [
  getTransferSolInstruction({
    source: committer,
    destination: tester.address,
    amount: lamports(20_000_000n),
  }),
]);
const commitment = sha("smoke-commitment");
const sig = await send(tester, [
  await registerEntrantIx({ authority: tester, name: "smoke-test" }),
  await sealIx({
    authority: tester,
    periodConfigHashHex: configHash,
    periodStartT: startT,
    t: startT,
    commitmentHex: commitment,
  }),
]);
const entrant = await entrantPda(tester.address);
const seal = decodeSeal((await data(await sealPda(entrant, startT)))!);
console.log("seal:", seal, sig);
if (
  seal?.commitment !== commitment ||
  seal.t !== startT ||
  seal.entrant !== entrant ||
  seal.period !== (await periodPda(configHash, startT))
)
  throw new Error("seal read back wrong");
console.log("smoke ok");
