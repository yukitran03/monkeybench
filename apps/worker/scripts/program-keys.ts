import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { getTransferSolInstruction } from "@solana-program/system";
import {
  address,
  appendTransactionMessageInstruction,
  assertIsSendableTransaction,
  assertIsTransactionWithBlockhashLifetime,
  createKeyPairSignerFromBytes,
  createKeyPairSignerFromPrivateKeyBytes,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  createTransactionMessage,
  getBase58Encoder,
  getSignatureFromTransaction,
  lamports,
  pipe,
  sendAndConfirmTransactionFactory,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
} from "@solana/kit";

// Creates the deployer and program keypairs for the seal program in Solana CLI format (a JSON
// array of 64 bytes: seed ‖ public key) under .local/keys/, never overwriting. Prints only the
// public addresses. With `--fund <SOL>`, sends that much devnet SOL from the committer
// (COMMITTER_SECRET) to the deployer.
const dir = "../../.local/keys";
const rpcUrl = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";

async function ensureKey(name: string): Promise<string> {
  const path = `${dir}/${name}.json`;
  if (existsSync(path)) {
    const bytes = new Uint8Array(JSON.parse(readFileSync(path, "utf8")) as number[]);
    return (await createKeyPairSignerFromBytes(bytes)).address;
  }
  const seed = randomBytes(32);
  const signer = await createKeyPairSignerFromPrivateKeyBytes(seed);
  const pub = getBase58Encoder().encode(signer.address);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path, JSON.stringify([...seed, ...pub]), { mode: 0o600 });
  return signer.address;
}

const deployer = await ensureKey("deployer");
const program = await ensureKey("program");
console.log(`Deployer: ${deployer}`);
console.log(`Program id: ${program}`);

const fundAt = process.argv.indexOf("--fund");
if (fundAt > 0) {
  const sol = Number(process.argv[fundAt + 1]);
  const secret = process.env.COMMITTER_SECRET;
  if (!Number.isFinite(sol) || sol <= 0 || !secret) {
    console.error("--fund needs a positive SOL amount and COMMITTER_SECRET in the environment.");
    process.exit(1);
  }
  const committer = await createKeyPairSignerFromBytes(getBase58Encoder().encode(secret));
  const rpc = createSolanaRpc(rpcUrl);
  const sendAndConfirm = sendAndConfirmTransactionFactory({
    rpc,
    rpcSubscriptions: createSolanaRpcSubscriptions(rpcUrl.replace(/^http/, "ws")),
  });
  const { value: blockhash } = await rpc.getLatestBlockhash().send();
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(committer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) =>
      appendTransactionMessageInstruction(
        getTransferSolInstruction({
          source: committer,
          destination: address(deployer),
          amount: lamports(BigInt(Math.round(sol * 1e9))),
        }),
        m,
      ),
  );
  const signed = await signTransactionMessageWithSigners(message);
  assertIsSendableTransaction(signed);
  assertIsTransactionWithBlockhashLifetime(signed);
  await sendAndConfirm(signed, { commitment: "confirmed" });
  console.log(`Sent ${sol} SOL to the deployer: ${getSignatureFromTransaction(signed)}`);
}
