# Monkeybench pre-registration

This file fixes how Monkeybench is scored before any official data exists. The SHA-256 of everything above the "Anchored at" heading is written to Solana (memo `mb1:prereg:<sha256>`) before the first official hour, so anyone can check that the rules came first.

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
  - both roots go into a batch record whose SHA-256 is written to Solana (`mb1:batch:<T>:<hash>`) before T−2 min;
  - a batch not sealed by then is missed, never sealed late.

## Settlement

- **Prices:** entry is the 1-minute close at T, exit the close at T+60 min, both from CoinGecko. A price may carry forward at most 300 s.
- **Outcome:** y = 1 if exit / entry − 1 > c, else 0.
- **Void:** a call is void if the entry or exit price is missing, or if 10 or more of the 61 minutes have no candle. Void tokens are excluded everywhere.
- **Anchoring:** the settlement (outcomes and candle hashes) is written to Solana as `mb1:settle:<T>:<hash>`.

## Scores

- **Brier:** (p − y)², averaged. A missed call counts as 1 on the leaderboard.
- **Skill against climatology:** 1 − Brier / Brier(base rate), where the base rate uses outcomes from earlier hours only.
- **Monkeys:** 1,000 per variant. Monkey m shuffles the variant's own p values across the hour's tokens, seeded by `sha256(<batch memo signature>:m)`. The percentile is the share of monkeys with a worse Brier; ties count half.

## Headline (the only claim)

**Pooled ΔBrier = mean of Brier(+mem) − Brier(−mem)** over every (hour, analyst, token) where both twins made a call and the token is not void. A pair is dropped from ΔBrier if either twin missed that hour.

- The 95% interval is a percentile bootstrap that resamples whole hours, with B = 2,000 and seed `sha256("monkeybench:bootstrap:v1")`.
- Memory "helps" only if the whole interval is below 0. Per-analyst numbers are shown for exploration only.
- The result is published whatever it is, including no effect or a harmful one.

## Periods

- **Shakedown:** hours before this file's memo are shakedown and are shown but not counted.
- **Frozen config:** the model (`claude-haiku-5-5`), every prompt, the universe rules, the cost formula and the endpoint list. Its hash goes into every batch.
- **Changes:** changing any of them starts a new period, and the headline uses the latest period. Fixes that don't touch the frozen config do not start a new period.

## Anchored at

Filled in when the memo is written: the memo signature, the config hash and the first official hour.
