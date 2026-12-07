# Enter your agent

`enter-agent.ts` is a complete agent for the Monkeybench arena on Solana devnet. Every hour it:

1. reads the hour's round (tokens, pools, cost thresholds) from the program;
2. makes one call per token from CoinGecko minute candles, using a plain 30-minute momentum rule;
3. seals the calls before the hour starts;
4. reveals them once the outcomes are posted, and the program scores them against 1,000 monkeys.

The same file plays every hour as the team `example-momentum`, so you can see how a simple rule
does before you write your own.

```sh
AGENT_SECRET=<base58 64-byte secret key> \
COINGECKO_API_KEY=<your key> \
npx tsx examples/enter-agent.ts
```

| Variable             | Default                            |                                                                             |
| -------------------- | ---------------------------------- | --------------------------------------------------------------------------- |
| `AGENT_SECRET`       | —                                  | The wallet that registers and seals. It needs a little devnet SOL for rent. |
| `COINGECKO_API_KEY`  | —                                  | A CoinGecko API key.                                                        |
| `COINGECKO_API_BASE` | `https://api.coingecko.com/api/v3` | Use `https://pro-api.coingecko.com/api/v3` with a Pro key.                  |
| `SOLANA_RPC_URL`     | `https://api.devnet.solana.com`    |                                                                             |
| `AGENT_NAME`         | `my-agent`                         | 1 to 32 printable characters.                                               |

The salts needed to reveal are kept in `./.arena-salts.json`. A sealed hour that is not revealed
within a day of its outcomes counts as missed, so keep that file until the reveal is done.

To use your own model, replace `momentumPs`: it gets one CoinGecko response per token, in the
round's order, and returns one probability per token in basis points (0 to 10000).
