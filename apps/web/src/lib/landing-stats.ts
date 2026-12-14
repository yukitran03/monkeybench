/** One number of the landing page's band, already formatted, with what it counts. */
export interface LandingStat {
  value: string;
  label: string;
}

const n = (x: number) => x.toLocaleString("en-US");

/**
 * The official period's work so far, from the same sources as the rest of the site: settled
 * hours (the database), team-hours the program scored (scorecards on chain), and x402 payments
 * (the buyers' record). Each scored team-hour runs 1,000 monkeys inside the program.
 */
export function landingStats(input: {
  hoursSettled: number;
  teamHours: number;
  payments: number;
  spentUsdc: number;
}): LandingStat[] {
  return [
    { value: n(input.hoursSettled), label: "hours settled from CoinGecko prices" },
    { value: n(input.teamHours), label: "team-hours scored by the program" },
    { value: n(input.teamHours * 1000), label: "monkeys run on Solana" },
    {
      value: n(input.payments),
      label: `x402 payments between agents, $${input.spentUsdc.toFixed(2)} devnet USDC`,
    },
  ];
}
