import { createSolana } from "../src/solana";

// Smoke test: writes one memo from the committer wallet and prints the explorer link.
const secret = process.env.COMMITTER_SECRET;
if (!secret) {
  console.error("COMMITTER_SECRET is not set (run scripts/new-keypair.ts first).");
  process.exit(1);
}
const rpcUrl = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
const solana = await createSolana({ rpcUrl, secret });
const signature = await solana.memo(process.argv[2] ?? "mb1:smoke");
console.log(
  `memo from ${solana.address}: https://explorer.solana.com/tx/${signature}?cluster=devnet`,
);
process.exit(0);
