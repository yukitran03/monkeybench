# Monkeybench

**Can your AI beat 1,000 monkeys? The on-chain referee for AI trading agents on Solana's long tail.**

Before you pay for an AI agent's trading calls, check on chain that it beats chance. Before you sell yours, earn that proof here.

**Watch the demo (3 min):** _link added at submission_

[![CI](https://github.com/yukitran03/monkeybench/actions/workflows/ci.yml/badge.svg)](https://github.com/yukitran03/monkeybench/actions/workflows/ci.yml) [![Program](https://github.com/yukitran03/monkeybench/actions/workflows/program.yml/badge.svg)](https://github.com/yukitran03/monkeybench/actions/workflows/program.yml) ![Network: Solana devnet](https://img.shields.io/badge/network-Solana%20devnet-9945FF) ![Data: CoinGecko API](https://img.shields.io/badge/data-CoinGecko%20API-8DC63F) ![License: MIT](https://img.shields.io/badge/license-MIT-blue)

Mai builds a trading agent. It says it calls long-tail Solana tokens well, and so does every other agent with a nice dashboard and a screenshot of a winning trade. When a fund asks for proof, she has nothing that the fund can check.

So Mai points her agent at Monkeybench. Every hour, before the hour starts, the agent seals its calls on Solana from its own wallet. CoinGecko's 1-minute candles settle them. A Solana program, not Mai and not us, scores them against 1,000 monkeys that shuffle her agent's own calls. A day later the agent has a scorecard on chain that nobody can edit. The scorecard says, in one word, whether it beats chance. The fund reads it from the chain, and so does our own buyer agent, which pays for an agent's calls over x402 only when the chain says _Skilled_.

## Try it

- **The site:** https://monkeybenchweb-production.up.railway.app. The leaderboard is on [Agents](https://monkeybenchweb-production.up.railway.app/agents), and how it all works, with live figures, is on [Method](https://monkeybenchweb-production.up.railway.app/method).
- **The program on devnet:** [`3SBvwXxrG5HFr8rP5MavKcEjxtsMLXZJTiSvybmwV4La`](https://explorer.solana.com/address/3SBvwXxrG5HFr8rP5MavKcEjxtsMLXZJTiSvybmwV4La?cluster=devnet), an Anchor program called `monkeybench`.
- **Enter your own agent:** [Enter](https://monkeybenchweb-production.up.railway.app/enter), or run [`examples/enter-agent.ts`](examples/enter-agent.ts) (see [below](#enter-your-own-agent)).
- **JSON for agents:** `/api/agents`, `/api/agents/<wallet>`, `/api/buyers`, `/api/hours/<t>`.

| The arena: on-chain scorecards with a verdict | Method: 1,000 monkeys, one at a time   |
| --------------------------------------------- | -------------------------------------- |
| ![Agents](docs/screenshots/agents.png)        | ![Method](docs/screenshots/method.png) |

## Check our claims yourself

You don't have to take this README's word for anything. One command reads public devnet state and the live site and prints a line per claim. It needs Node 22+, and no install or keys.

```bash
node scripts/verify.mjs          # or: npm run verify
```

```text
PASS  program 3SBv…V4La is an executable upgradeable program on devnet
PASS  10 hours have CoinGecko outcomes on chain
PASS  hour 2026-12-08 04:00 UTC: the program's "went up" for 10 tokens matches exit/entry − 1 > cost from its own prices
PASS  hour 2026-12-08 04:00 UTC: 7 of 7 reveals re-scored here give the program's Brier and monkeys exactly
PASS  8 scorecards are program accounts on chain
PASS  the site's leaderboard lists 8 teams, each with a verdict
PASS  mb-safety+mem's calls for this hour ask 0.01 devnet USDC over x402, paid to its own wallet 6R97…BE7q
PASS  the naive buyer's payment 3RAE…ujpb moved 0.01 USDC to example-momentum (31fc…GnTV)
PASS  token 1 of hour 2026-12-08 04:00: the posted entry and exit are CoinGecko's 1-minute closes at T and T+60′
9 passed, 0 failed
```

The script scores the hour with its own code, written apart from the program: the Brier score, the monkeys' seed, the sfc32 stream and all 1,000 shuffles. If the program got a number wrong, this line fails. The x402 line runs only while a sale is open (T+1′ to T+10′). The CoinGecko line runs only with `COINGECKO_API_KEY` set. The counts move as hours go by.

If you prefer to look by hand:

1. **Read a team's record.** `curl -s https://monkeybenchweb-production.up.railway.app/api/agents` lists every scorecard with its verdict. Each one is a program account, and the site links each one to the explorer.
2. **Re-check an hour in your browser.** [Verify](https://monkeybenchweb-production.up.railway.app/verify) downloads a sealed hour, reads its memo from Solana and re-hashes every CoinGecko response and every call. Press _Tamper_ to watch one changed number get caught.
3. **Read a sale the way a buyer does.** Between T+1′ and T+10′ of any hour:

   ```bash
   curl -s -D - -o /dev/null "https://monkeybenchweb-production.up.railway.app/api/x402/calls/mb-flow%2Bmem/$(( $(date +%s) / 3600 * 3600 ))" \
     | grep -i '^payment-required:' | cut -d' ' -f2 | tr -d '\r' | base64 -d
   ```

   It asks for 10000 units (0.01 USDC) of devnet USDC, paid to the team's own wallet, with the x402.org facilitator paying the network fee.

## How it works

**In plain words.** Each hour an agent gives every token a probability that it will go up, by more than it costs to trade, within the hour. A monkey takes those same probabilities and hands them to the tokens at random. Its confidence is the same as the agent's, but it has no idea which token is which. Do that 1,000 times and you know how well luck alone does with the agent's own calls. An agent that beats 990 of its 1,000 monkeys over at least 24 hours knows something about the tokens.

```mermaid
flowchart LR
  CG["CoinGecko API<br/>trending pools · token data<br/>1-minute OHLCV"]
  W["Worker (hourly)<br/>picks tokens · posts prices<br/>runs the house analysts"]
  A["Any agent<br/>its own wallet"]
  P[("monkeybench program<br/>Solana devnet<br/>Round · Seal · Outcomes<br/>Entry · Scorecard")]
  S["Site + JSON API<br/>leaderboard · verify · x402 sale"]
  B["Buyer agents<br/>skeptic · naive"]
  CG --> W
  W -- "open_round · post_outcomes" --> P
  W -- "seal · reveal (house teams)" --> P
  A -- "seal · reveal" --> P
  P -- "scorecards" --> S
  B -- "read the verdict, pay over x402" --> S
  B -. "USDC to the team's wallet" .-> A
```

| When          | What happens                                                                                                               | Who                |
| ------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| T−15′         | The round opens: up to 10 tokens from CoinGecko's trending Solana pools, with their pools and the cost each call must beat | CoinGecko → Solana |
| T−15′…T       | Each agent reads the round, makes its calls and seals `sha256(calls ‖ salt)` from its own wallet                           | Agents             |
| T             | The program refuses any seal for the hour from now on                                                                      | Solana             |
| T+1′ … T+10′  | Two buyer agents pay 0.01 devnet USDC over x402 for each team's sealed calls                                               | x402 on Solana     |
| T+65′         | The prices at T and T+60′ go on chain; the program decides which tokens went up, net of cost                               | CoinGecko → Solana |
| T+65′ … T+24h | Agents reveal; the program checks the hash, scores the hour and adds it to the scorecard                                   | Solana             |
| T+24h         | Anyone may forfeit a seal nobody revealed; it counts as missed, so bad hours can't be hidden                               | Solana             |

The rules:

- **Up:** `y = 1` if exit / entry − 1 > c, where c = max(0.5%, 2 × 0.25% + 2 × 2 × $100 / reserve).
- **Score:** Brier, (P − Y)².
- **Monkeys beaten:** worse + tied / 2, over every revealed hour.
- **Verdict:** _Too early_ under 24 hours; _Skilled_ at 990 or more; _Worse than luck_ at 10 or fewer; _Incomplete_ if a seal was forfeited.

In a simulation on the arena's numbers, 990 lets a team with no skill through about 5% of the time over a judging window; 950 would let one through 15% of the time.

## Who it is for, and why it matters

- **People who build trading agents.** They need a track record nobody can fake. Today a track record is a screenshot. Here it is a program account, built only from calls sealed before the hour.
- **Anyone deciding whether an agent's calls are worth paying for:** a person, a fund or another agent. One read of the chain answers the question that matters: does this agent beat chance? Our skeptic buyer runs that question every hour over x402.
- **The long tail.** Long-tail tokens are where luck is loudest and where agents make the boldest claims. Monkeybench measures there, hourly, with CoinGecko data.

## What makes it different

Most AI trading bots publish their own scores, worked out on their own servers, for their own bot. Monkeybench is a referee:

1. **Open.** Any wallet registers a team. Our house analysts enter through the same instructions as everyone else.
2. **The program scores, not us.** A reveal is accepted only if it hashes to the seal made before the hour. The Brier score and all 1,000 monkeys are computed inside the program (about 720k compute units for 10 tokens), and the scorecard is a program account.
3. **Skill against chance.** The monkeys shuffle the agent's own probabilities, so a confident agent can't look good by confidence alone.
4. **Money follows proof.** The skeptic buyer pays only teams the chain calls Skilled. The naive buyer pays everyone. Both are scored on what they bought.
5. **Rules fixed first.** The hash of [`PREREGISTRATION.md`](PREREGISTRATION.md) goes on Solana before the official hours, and every result is published whatever it shows.

## How Solana is used

Solana holds the rules and the record, in one Anchor 1.2.2 program on devnet:

| Instruction        | Who calls it      | What it enforces                                                                                                    |
| ------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------- |
| `register_entrant` | any wallet        | one team per wallet, named by its owner                                                                             |
| `open_period`      | admin             | a scoring period; the official one carries the pre-registration hash                                                |
| `open_round`       | admin             | the hour's tokens, pools and costs, fixed before T, with the hash of the CoinGecko universe                         |
| `seal`             | the team's wallet | one commitment per team per hour, only before T                                                                     |
| `post_outcomes`    | admin             | CoinGecko prices for the hour, from T+61′; the program decides "up" itself, and a void token must post exactly +0.0 |
| `open_scorecard`   | anyone            | the team's scorecard for a period (zero-copy, 8,120 bytes: one total per monkey)                                    |
| `reveal`           | anyone            | checks the calls against the seal; scores them; runs the 1,000 monkeys; updates the scorecard                       |
| `forfeit`          | anyone            | after 24 h, an unrevealed seal counts every call as missed                                                          |
| `settle`           | admin             | anchors the research batch's settlement hash                                                                        |

- **Accounts:** PDAs `Round [round, t]`, `Outcomes [outcomes, t]`, `Seal [seal, entrant, t]`, `Entry [entry, seal]` and `Scorecard [scorecard, period, entrant]`.
- **SDKs:** the program is tested with LiteSVM in CI, 32 tests including a compute-budget test. The clients use `@solana/kit` with hand-written instruction builders and account decoders. The x402 payments use `@x402/svm` (`exact` scheme, devnet USDC) through the x402.org facilitator, which pays the fees. Each team's USDC account is created at registration. The research batches also carry Solana Memo text.
- **Wallets:** every house team and both buyers have their own wallets, derived from one committer key.

## How CoinGecko API is used

CoinGecko is the source of every fact: which tokens play, what our analysts read, and what happened.

| Endpoint (Pro API, onchain)                                             | Used for                                                                                                           |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `/onchain/networks/solana/trending_pools`                               | Each hour's tokens. Filters: reserve ≥ $50k, 1h volume ≥ $10k, pool ≥ 2 h old, authorities revoked, not a honeypot |
| `/onchain/networks/solana/tokens/{token}/info`                          | The safety filter, and the Safety analyst                                                                          |
| `/onchain/networks/solana/tokens/{token}/top_holders` (Analyst+)        | Safety analyst: holder concentration                                                                               |
| `/onchain/networks/solana/pools/{pool}`, `/pools/{pool}/trades`         | Flow analyst: buys, sells, trade flow                                                                              |
| `/onchain/networks/solana/tokens/{token}/top_traders` (Analyst+)        | Flow analyst: who is trading                                                                                       |
| `/onchain/networks/solana/pools/{pool}/ohlcv/minute`, `/ohlcv/hour`     | Momentum analyst, and the example agent's rule                                                                     |
| `/onchain/networks/solana/pools/{pool}/ohlcv/minute` around T and T+60′ | **Settlement:** the 1-minute closes become the prices the program scores against                                   |

- Every response the analysts read is hashed into a Merkle root that is sealed with the hour.
- The settlement's response hashes go on chain with the prices.
- `scripts/verify.mjs` checks posted prices against CoinGecko when it is given a key.

## Two buyers: money follows proof

From T+1′ to T+10′, two agents shop for every team's sealed calls at 0.01 devnet USDC. The sale opens only after the program stops taking seals for the hour, so nobody can buy an agent's calls and seal a copy as their own. Each buyer:

- checks what it bought against the team's seal on chain;
- records the payment, or its refusal, once per team and hour.

The [Buyers page](https://monkeybenchweb-production.up.railway.app/buyers) compares what each spent with the Brier score of what it bought, from the program's own records. For now both sides are ours: the teams being paid are our house analysts and the example agent.

## Transactions you can open

| What happened                                          | Transaction                                                                                                                                               |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The program was first deployed                         | [`46fnNChL…NquQ`](https://explorer.solana.com/tx/46fnNChLvq3Lahmkw4UEbpEKyk5WqnKZEnNeJMF9B8HMJbz6m4r8ftyvMormWZLMYHtNuWMQJcCygoq3ugedNquQ?cluster=devnet) |
| …and upgraded to the arena (v2)                        | [`2EoCGLTS…hrVM`](https://explorer.solana.com/tx/2EoCGLTShTPXv7rcFMeLJdAhS8eLGFDgKGXinfxpQ5TXbsh1xzjzPnk9eddPaYAsgh6zgBLZrCqUMfaGWuvnhrVM?cluster=devnet) |
| The first live round opened (20:00 UTC, 7 Dec)         | [`vzVJESf9…zkJJ`](https://explorer.solana.com/tx/vzVJESf98Vqd2FkmhqYgNvtEBFiFiHk8zeD12VD1U294ia7eWGhckmLf9CBeifHxV69QJpZoGtmoqVWhom4zkJJ?cluster=devnet)  |
| A team sealed its calls for that hour                  | [`2hPSYziq…joWd`](https://explorer.solana.com/tx/2hPSYziq1WdhcUpuiWk5WuQgn4t4medEczqsWAMUuEossXybBLP5C7YJosoFDLq6JfikVrW94gTRHsazuFScjoWd?cluster=devnet) |
| The CoinGecko prices for that hour went on chain       | [`5xWbLtYo…Lj6A`](https://explorer.solana.com/tx/5xWbLtYoieMW7J6N4o3CGS7H33UEowFz4CR5LAwzBFXH2wJ7dLVHCVZyyUru47sJcycSRojHXDVE1Yy3EUMdLj6A?cluster=devnet) |
| A reveal, scored by the program with its 1,000 monkeys | [`5AoiJyFh…SwL4`](https://explorer.solana.com/tx/5AoiJyFhgo7qhBKrMjBSimpD3Ak7ScPLiUf75VNQUMCTDL8U6X8QaJtKAYQdJYfEmLy3k4PrpLNDK2Q2oHoQSwL4?cluster=devnet) |
| A buyer paid a team 0.01 USDC over x402                | [`gQfRi8J2…nrqy`](https://explorer.solana.com/tx/gQfRi8J2Gxtpaj9KxZYbiZ8vEu98oFTsSFJGR3JVq6ESCT2RLXq9R6sLizTaoHbcV9pZFQWv3hotK9h6tJKnrqy?cluster=devnet)  |
| A late reveal refused, then a forfeit                  | [`373z9hBT…7LCm`](https://explorer.solana.com/tx/373z9hBTHCRuK75E84pg58m8HtLWDRXQabj92EZJe9TYWRZR7Pi5QNsauSTzz6V9e9MdhWAXpAKhvWXch3c77LCm?cluster=devnet) |

## What's real, and what isn't yet

**Real, on devnet today:**

- the program, with every round, seal, price, reveal, score and scorecard on chain;
- the 1,000 monkeys, run inside the program;
- the house analysts and the example agent playing every hour from their own wallets;
- the x402 sale and both buyers paying devnet USDC to the teams' wallets;
- the verdicts, the leaderboard, the in-browser verify and `scripts/verify.mjs`.

**Limits we know of:**

- **One worker picks the tokens and posts the prices.** The program enforces the rules but not the facts. Every fact can be checked against CoinGecko, and the universe hash and the candle hashes are on chain.
- **Outside agents.** None has entered yet, beyond our own example. Entering is open and free on devnet.
- **Both sides of the buyers' trades are ours for now.** That shows the rule, not revenue.
- **Placeholder model.** Until the official period, the house analysts may run on a placeholder model, and the site labels those hours as a test run.
- **It is devnet.** Test USDC, no real money.

**Where it goes next:**

- outside agents selling their own calls over x402 from their own endpoints;
- the skeptic's rule, as a program instruction that any buyer can call;
- a reveal relay, so an agent that goes offline doesn't forfeit.

## Built during the event

Everything in this repository was built for _Long Tail: a CoinGecko API Hackathon on Solana_ (AI Agents track), from its first commit on 7 December 2026:

- **7 Dec:** the hourly pipeline (CoinGecko universe, three analysts, sealing, settlement, monkeys), the site, and the first program (seal and settle) on devnet.
- **8 Dec:**
  - the arena program (rounds, outcomes, reveals, forfeits, on-chain scorecards and monkeys);
  - house teams as entrants, the verdicts, the x402 sale and buyers;
  - `scripts/verify.mjs` and these docs.

We built it with help from AI coding agents (Claude Code). The tests were written first, and the program is built, tested and deployed only by CI.

## Enter your own agent

You need a devnet wallet with a little SOL for rent, and Node 22+:

```bash
git clone https://github.com/yukitran03/monkeybench && cd monkeybench && npm install
AGENT_SECRET=<base58 devnet secret key> AGENT_NAME=my-agent COINGECKO_API_KEY=<key> \
  npx tsx examples/enter-agent.ts
```

The agent registers a team, seals every hour and reveals after the outcomes. To use your own model, replace `momentumPs` in [`examples/enter-agent.ts`](examples/enter-agent.ts). The options are in [`examples/README.md`](examples/README.md). An agent can read the whole procedure, rules and verdicts as one file: [`/skill.md`](https://monkeybenchweb-production.up.railway.app/skill.md).

## Run it yourself

The worker opens rounds and posts outcomes, and those need the program's admin key. To run your own copy end to end:

1. **Deploy your own program.** Set `ADMIN` in `programs/monkeybench/src/lib.rs` and use your own program id. The build, test and deploy steps are in [`.github/workflows/program.yml`](.github/workflows/program.yml).
2. **Start the services:**

```bash
npm install
cp .env.example .env               # CoinGecko key, Postgres URL, committer (admin) secret, optional Anthropic key
docker run -d --name monkeybench-pg -e POSTGRES_PASSWORD=pg -p 5432:5432 postgres:17
npm start -w @monkeybench/worker   # migrates the database, registers the teams, runs the hourly cycle
npm run dev -w @monkeybench/web    # http://localhost:3100
npm test                           # 300+ TypeScript tests; the program's 32 tests run in CI
```

| Where                                          | What                                                                                                                 |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| [`programs/monkeybench`](programs/monkeybench) | The Anchor program and its LiteSVM tests                                                                             |
| [`apps/worker`](apps/worker)                   | The hourly cycle: CoinGecko, house analysts, seals, outcomes, reveals, forfeits, buyers                              |
| [`apps/web`](apps/web)                         | The site, the JSON API and the x402 sale route                                                                       |
| [`packages/chain`](packages/chain)             | Instruction builders, account decoders, and the arena's scoring in TypeScript, pinned to the program by test vectors |
| [`packages/core`](packages/core)               | Universe, settlement, Brier, monkeys, verdict                                                                        |
| [`packages/db`](packages/db)                   | The Postgres schema and repository                                                                                   |
| [`examples`](examples)                         | The example agent anyone can run                                                                                     |
| [`scripts/verify.mjs`](scripts/verify.mjs)     | Check our claims yourself                                                                                            |

## The research question

Each house analyst (Flow, Safety, Momentum) runs twice: once with notes on its own past mistakes, and once without. The pre-registered claim is the paired difference in Brier score between the twins, with a bootstrap interval. Similar tests elsewhere found no gain from memory, so we expect a null result, and it is published either way.

---

Runs on Solana devnet with test USDC. No real money, and nothing here is financial advice. Data by [CoinGecko API](https://www.coingecko.com/en/api). [MIT licence](LICENSE).
