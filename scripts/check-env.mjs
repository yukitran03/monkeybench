#!/usr/bin/env node
// Lists the environment variables each part of Monkeybench needs, and which are missing, by name.
// It never prints a value. Reads ./.env when there is one, then the process environment.
//
//   node scripts/check-env.mjs [worker|web|agent ...]      (all three when none is named)

import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** What each part reads: required variables first, then optional ones with their defaults. */
const PARTS = {
  worker: {
    run: "npm start -w @monkeybench/worker",
    required: {
      COINGECKO_API_KEY: "CoinGecko Pro API key (the analysts read Analyst+ endpoints)",
      DATABASE_URL: "Postgres connection string",
      COMMITTER_SECRET: "base58 secret of the program's admin wallet: opens rounds, posts outcomes",
    },
    optional: {
      ANTHROPIC_API_KEY:
        "Claude for the house analysts; without it they use a placeholder and the official period refuses to start",
      SOLANA_RPC_URL: "defaults to https://api.devnet.solana.com",
      X402_SELLER_URL: "where the teams' calls are sold; defaults to the live site",
    },
  },
  web: {
    run: "npm run dev -w @monkeybench/web",
    required: {
      DATABASE_URL: "the same Postgres the worker writes (without it the site shows empty states)",
    },
    optional: {
      NEXT_PUBLIC_SOLANA_RPC_URL: "the RPC the browser uses on /verify; defaults to devnet",
      SITE_URL: "public origin for share cards",
      X402_FACILITATOR_URL: "defaults to https://x402.org/facilitator (devnet only)",
    },
  },
  agent: {
    run: "npx tsx examples/enter-agent.ts",
    required: {
      AGENT_SECRET: "base58 64-byte secret of the agent's own wallet, funded with devnet SOL",
      COINGECKO_API_KEY: "any CoinGecko key; a free Demo key works",
    },
    optional: {
      COINGECKO_API_BASE: "set https://pro-api.coingecko.com/api/v3 for a Pro key",
      STRATEGY: "momentum (default), bounce or volume",
      AGENT_NAME: "the team name registered on chain; defaults to my-agent",
      SALTS_FILE: "where the salts to reveal are kept; defaults to ./.arena-salts.json",
      SOLANA_RPC_URL: "defaults to https://api.devnet.solana.com",
    },
  },
};

/** KEY=value lines of an env file; comments, blanks and surrounding quotes are dropped. */
export function parseEnvFile(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=(.*)$/.exec(line);
    if (m) out[m[1]] = m[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return out;
}

/**
 * One line per variable of each part asked for (all parts when none is), and whether every
 * required one is set. Empty counts as unset. Values are never part of the output.
 */
export function checkEnv(env, parts) {
  const names = parts.length > 0 ? parts : Object.keys(PARTS);
  const unknown = names.filter((p) => !(p in PARTS));
  if (unknown.length > 0)
    throw new Error(`unknown part ${unknown.join(", ")}: use worker, web or agent`);
  const set = (k) => typeof env[k] === "string" && env[k] !== "";
  const lines = [];
  let ok = true;
  for (const name of names) {
    const part = PARTS[name];
    const missing = Object.keys(part.required).filter((k) => !set(k));
    if (missing.length > 0) ok = false;
    lines.push(`${name}: ${missing.length === 0 ? "ready" : "not ready"} (${part.run})`);
    for (const [k, why] of Object.entries(part.required))
      lines.push(`  ${set(k) ? "ok      " : "missing "}${k}: ${why}`);
    for (const [k, why] of Object.entries(part.optional))
      if (!set(k)) lines.push(`  optional ${k}: ${why}`);
  }
  return { ok, lines };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const fromFile = existsSync(".env") ? parseEnvFile(readFileSync(".env", "utf8")) : {};
  try {
    const { ok, lines } = checkEnv({ ...fromFile, ...process.env }, process.argv.slice(2));
    console.log(lines.join("\n"));
    if (!ok) console.log("\nCopy .env.example to .env and fill in the missing names above.");
    process.exit(ok ? 0 : 1);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(2);
  }
}
