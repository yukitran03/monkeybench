import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  createKeyPairSignerFromPrivateKeyBytes,
  getBase58Decoder,
  getBase58Encoder,
} from "@solana/kit";

// Creates the committer wallet and stores its secret in .env. Prints only the public address.
const envPath = process.argv[2] ?? ".env";
const env = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
if (/^COMMITTER_SECRET=\S+/m.test(env)) {
  console.error(`${envPath} already has COMMITTER_SECRET; refusing to replace it.`);
  process.exit(1);
}

const seed = randomBytes(32);
const signer = await createKeyPairSignerFromPrivateKeyBytes(seed);
const publicKey = getBase58Encoder().encode(signer.address);
const secret = getBase58Decoder().decode(new Uint8Array([...seed, ...publicKey]));
const line = `COMMITTER_SECRET=${secret}`;
writeFileSync(
  envPath,
  /^COMMITTER_SECRET=$/m.test(env)
    ? env.replace(/^COMMITTER_SECRET=$/m, line)
    : `${env}${env.endsWith("\n") || env === "" ? "" : "\n"}${line}\n`,
);

console.log(`Committer address: ${signer.address}`);
console.log(
  `Fund it on devnet: https://faucet.solana.com (paste the address), then check https://explorer.solana.com/address/${signer.address}?cluster=devnet`,
);
