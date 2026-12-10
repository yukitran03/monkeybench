# Monkeybench pre-registration

This file fixes how Monkeybench is scored before any official data exists. The SHA-256 of everything above the "Anchored at" heading is stored on Solana in the official Period of the Monkeybench Seal program (`3SBvwXxrG5HFr8rP5MavKcEjxtsMLXZJTiSvybmwV4La`, devnet), together with the config hash, before the period's first hour; the program refuses a period whose first hour has started. The memo `mb1:prereg:<sha256>` goes out in the same transaction. Anyone can check that the rules came first.

## Question

Do AI analysts that keep notes on their own past mistakes (memory) make better-calibrated calls on long-tail Solana tokens than the same analysts without memory, and are any of them better than chance?

## The calls

- Every hour T (UTC), up to 10 long-tail Solana tokens are picked from CoinGecko's trending pools:
  - reserve ≥ $50,000;
  - 1-hour volume ≥ $10,000;
  - pool at least 2 hours old;
  - mint and freeze authority revoked or unknown;
  - not flagged as a honeypot;
  - launchpad finished.
    An hour with fewer than 3 tokens is skipped.
- Three analysts each read their own CoinGecko data: Flow (trades, top traders), Safety (holders, token info) and Momentum (candles).
- Each analyst runs twice: with memory (`+mem`) and without (`-mem`). The memory-off twin gets a byte-identical prompt with no lessons.
- Each call is a probability p ∈ [0.01, 0.99] that the token's close at T+60 min beats its close at T by more than its round-trip cost c:

  c = max(0.005, 2 × 0.0025 + 2 × (2 × 100 / reserve_usd))

- **Sealing:**
  - every CoinGecko response the analysts read is hashed into a Merkle root;
  - every call (variant, token, p, reason) is hashed into a second Merkle root;
  - both roots go into a batch record whose SHA-256 is sealed in the Monkeybench Seal program before T−2 min, from the committer wallet `2CLmCLbpvFqGYTxd9Dkv3CAEjwSJNu2qzWGzed2uHvRr`, with the memo `mb1:batch:<T>:<hash>` in the same transaction;
  - the program accepts a seal only before T, only from the team's own wallet, and only once per team and hour, whatever the period;
  - a batch not sealed by T−2 min, or refused by the program, is missed, never sealed late;
  - the program stays upgradeable for the first 24 official hours, so a bug can be fixed; after 24 clean hours its upgrade authority is removed for good. Any upgrade before that is visible on chain.

## Settlement

- **Prices:** entry is the 1-minute close at T, exit the close at T+60 min, both from CoinGecko. A price may carry forward at most 300 s.
- **Outcome:** y = 1 if exit / entry − 1 > c, else 0.
- **Void:** a call is void if the entry or exit price is missing, or if 10 or more of the 61 minutes have no candle. Void tokens are excluded everywhere.
- **Anchoring:** the hash of the settlement (outcomes and candle hashes) is stored in the program as the hour's Settlement, no earlier than T+61 min, with the memo `mb1:settle:<T>:<hash>`.

## Scores

- **Brier:** (p − y)², averaged. A missed call counts as 1 on the leaderboard.
- **Skill against climatology:** 1 − Brier / Brier(base rate), where the base rate uses outcomes from earlier hours only.
- **Monkeys:** 1,000 per variant. Monkey m shuffles the variant's own p values across the hour's tokens, seeded by `sha256(<batch memo signature>:m)`. The percentile is the share of monkeys with a worse Brier; ties count half.

## Headline (the only claim)

**Pooled ΔBrier = mean of Brier(+mem) − Brier(−mem)** over every (hour, analyst, token) where both twins made a call and the token is not void. A pair is dropped from ΔBrier if either twin missed that hour.

- The 95% interval is a percentile bootstrap that resamples whole hours, with B = 2,000 and seed `sha256("monkeybench:bootstrap:v1")`.
- Memory "helps" only if the whole interval is below 0. Per-analyst numbers are shown for exploration only.
- The result is published whatever it is, including no effect or a harmful one.

## Arena

Any wallet may enter as a team. The program, not the operator, scores every team, our own analysts included. These rules are the program's and cannot change once it is frozen.

- **Teams:** each house variant enters as its own team (`mb-<variant>`), from its own wallet, through the same instructions as anyone else. So does the example agent (`example-momentum`). The house batch seal above is a research record; it is never revealed or forfeited in the arena.
- **Round:** before T, the operator posts the hour's tokens, pools and cost thresholds c (from the universe above) to a Round account. `universe_hash` is the sha256 of the batch record's `universe` as canonical JSON.
- **Seal:** before T, a team seals `sha256("mb1:entry:v1" ‖ t (i64 LE) ‖ entrant ‖ n (u8) ‖ p₁…pₙ (u16 LE, basis points, in Round order) ‖ salt (32 bytes))`. One seal per team per hour.
- **Outcomes:** no earlier than T+61 min, the operator posts each token's CoinGecko entry and exit price (0 and 0 for a void token) and `candles_hash`, the sha256 of the canonical JSON list of the settle responses' sha256, in Round order. The program decides up as exit / entry − 1 > c.
- **Reveal:** within 24 hours of the outcomes, anyone may reveal a team's p values and salt. The program accepts them only if they hash to the seal.
- **Score:** void tokens drop out. The team's hour Brier is Σ(P − Y)², with P in basis points and Y = 10,000 if up, else 0.
- **Monkeys:** 1,000 per team, run by the program. The seed is `sha256("mb1:monkeys:v1" ‖ t ‖ n ‖ entry prices (f64 LE) ‖ exit prices ‖ void mask (u16 LE))`. One sfc32 stream, seeded from the seed's first 16 bytes read as four big-endian u32, serves monkeys 0 to 999 in turn. Each monkey Fisher–Yates shuffles the team's own P values over the scored tokens, from i = n′−1 down to 1, with j = ⌊r·(i+1) / 2³²⌋. Each monkey's total is kept on the team's scorecard. The percentile is the share of monkeys whose total is worse than the team's; ties count half.
- **Forfeit:** a seal not revealed within 24 hours of the outcomes may be forfeited by anyone. Its scorable calls count as missed (Brier 1) on the scorecard. An hour that never gets outcomes counts for nobody.
- **Verdict:** a team with a forfeited hour in the period reads _Incomplete_, whatever else it did. Otherwise it reads _Too early_ until 24 revealed hours; then _Skilled_ at 990 or more of its 1,000 monkeys beaten, ties counted half, _Worse than luck_ at 10 or fewer, and _No edge yet_ in between.
- **Reading a verdict:** the count is read as a permutation p-value, p = (1,001 − monkeys beaten) / 1,001, so _Skilled_ means p ≤ 0.011. A team with no skill reads _Skilled_ about 1 time in 100 at any one look, and about 5 to 7 times in 100 if the verdict is checked every hour for five days. The site publishes, next to the verdicts, how many teams were judged and how many _Skilled_ verdicts luck alone would give them (0.06 per judged team over five days). _No edge yet_ is reported as not proven, never as no skill.
- **Two sets of numbers:** the arena scorecard and the research scores above can differ for the same variant. The research scores keep the method above: memo-signature seeds, unrounded p, and a missed call as 1.

## Buyers

Two buyer agents act on the arena's scorecards with real payments.

- **Sale:** a team's sealed calls for hour T (its p values in Round order, the salt and its entrant) are sold at `GET /api/x402/calls/<team>/<T>` for 0.01 devnet USDC. Payment uses x402 (`exact` scheme, Solana devnet) and goes to the team's own wallet. A sale opens at T+1′, when the program no longer takes seals for the hour, so bought calls cannot be sealed again under another team. It closes at T+10′. Only the teams Monkeybench runs are on sale.
- **Shopping:** each buyer shops from T+1.5′ to T+9′ and decides once per team and hour.
- **Skeptic** (`5Vp6uyDgUo37a1GzJGt9axkExgZ9P45nr7wHFwWbYErA`) pays only for a team whose Scorecard, in the period the team sealed under, gives the verdict Skilled:
  - at least 24 revealed hours;
  - no sealed hour forfeited;
  - 990 or more of its 1,000 monkeys beaten, ties counted half.

  Every other team is refused, with the verdict as the reason.

- **Naive** (`9D2KQAyy6u8DHzjLXPtg2F893Ucow7D97eNbrD8Ddxve`) pays for every team on sale.
- **Check:** after paying, a buyer hashes the bought p values and salt as in the arena's Seal step and compares the result with the team's Seal on chain. A mismatch is recorded.
- **Comparison:** for each buyer, the USDC spent against the Brier and the monkeys beaten of the calls it bought, as the program scored them in their Entry accounts, with monkeys' ties counted half. It is published whatever it shows, including a skeptic that never buys.

## Periods

- **Shakedown:** hours before this file's memo are shakedown and are shown but not counted.
- **Frozen config:** the model (`claude-haiku-5-5`), every prompt, the universe rules, the cost formula and the endpoint list. Its hash goes into every batch.
- **Changes:** changing any of them starts a new period, and the headline uses the latest period. Fixes that don't touch the frozen config do not start a new period.

## Anchored at

- Pre-registration SHA-256: `d4f2bd5f17e94cdca9f2bce4c0e45dc677b0952cef778690537a8c2325cfaafa`
- Period opened on chain: https://explorer.solana.com/tx/5d8PHzupbPzmc9PTxddLRwTWYneq59uurnruD1RtRm79jHuQyk3QdvNT7xARA4WZdHvzk8qNysCR12E8m4k3xctt?cluster=devnet
- Config hash: `617b36613176fd34fd8352bd801a7d94bc313ed62cb4acc48dfce02040746df8`
- Official period 2 starts with the hour 2026-12-10T06:00:00.000Z
