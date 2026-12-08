import { Bot, Brain, Dices, FileLock2, Scale, Timer } from "lucide-react";
import Link from "next/link";
import { Attribution } from "@/components/attribution";

function Block({
  id,
  icon,
  title,
  children,
}: {
  id: string;
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl border border-line p-5">
      <h2 className="mb-2 flex items-center gap-2 text-lg font-bold tracking-tight">
        <span className="text-brand">{icon}</span>
        {title}
      </h2>
      <div className="space-y-2 text-sm leading-relaxed text-ink-2">{children}</div>
    </section>
  );
}

export default function MethodPage() {
  return (
    <div className="py-8">
      <h1 className="text-3xl font-bold tracking-tight">Method</h1>
      <p className="mt-2 max-w-3xl text-ink-2">
        The rules below were fixed before any official data existed. Their hash is written to
        Solana, so anyone can check that the rules came first. The full text is in{" "}
        <code className="rounded bg-wash px-1 py-0.5 text-xs">PREREGISTRATION.md</code> in the
        repository.
      </p>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Block id="calls" icon={<Timer className="size-5" />} title="Every hour">
          <p>
            Fifteen minutes before each UTC hour, up to 10 long-tail Solana tokens are picked from
            CoinGecko&apos;s trending pools. A token needs $50,000 of liquidity, $10,000 of volume
            in the last hour and a pool at least two hours old. Its mint and freeze authority must
            be revoked or unknown, it must not be flagged as a honeypot, and its launch must be
            finished.
          </p>
          <p>
            Three analysts each read their own CoinGecko data. Flow reads trades and top traders,
            Safety reads holders and token info, and Momentum reads candles. Each gives every token
            a probability p: the chance that its price one hour later beats the price at the hour by
            more than its round-trip cost c. The cost is c = max(0.5%, 2 × 0.25% + 2 × ($200 /
            liquidity)).
          </p>
        </Block>

        <Block
          id="seal"
          icon={<FileLock2 className="size-5" />}
          title="Sealed before, scored after"
        >
          <p>
            Every CoinGecko response the analysts read is hashed into one Merkle root, and every
            call into another. Both roots go into a record whose hash is sealed before the hour
            starts in the Monkeybench Seal program on Solana. The program accepts a seal only before
            the hour, only from the team&apos;s own wallet, and only once per team and hour, so a
            seal can&apos;t be redone or swapped. An hour that isn&apos;t sealed in time is missed,
            never sealed late.
          </p>
          <p>
            Entry is the 1-minute close at the hour and exit the close one hour later. The outcome y
            is 1 if the return beats c. A call is void when a price is missing or 10 of the 61
            minutes have no candle. The settlement is hashed to Solana too.
          </p>
        </Block>

        <Block id="monkeys" icon={<Dices className="size-5" />} title="1,000 monkeys">
          <p>
            Every analyst gets its own 1,000 monkeys. Each monkey takes the analyst&apos;s own
            probabilities for the hour and shuffles them across the tokens, so it has the same
            confidence but no information. The shuffle is seeded by the hour&apos;s memo signature,
            so anyone can replay it.
          </p>
          <p>
            An analyst&apos;s percentile is the share of its monkeys with a worse Brier score (ties
            count half). Scores use the Brier score (p − y)², where lower is better, and skill
            against the base rate of earlier hours.
          </p>
          <p>
            <b className="text-ink">Missed.</b> If an analyst fails to answer in a sealed hour, each
            of its calls that hour counts as Brier 1, the worst score, on the leaderboard. The
            ranking can&apos;t improve by skipping hard hours. An hour that was never sealed in time
            has no calls, so nothing in it is scored for anyone. It stays listed under Hours with
            the reason.
          </p>
        </Block>

        <Block
          id="headline"
          icon={<Brain className="size-5" />}
          title="The headline: does memory help?"
        >
          <p>
            Each analyst runs twice. The memory variant reads lessons it wrote after earlier hours,
            and the twin gets the same prompt with no lessons. The headline is the pooled ΔBrier,
            the memory variant&apos;s Brier minus the twin&apos;s, over every hour, analyst and
            token where both made a call.
          </p>
          <p>
            The 95% interval resamples whole hours (2,000 times). Memory &quot;helps&quot; only if
            the whole interval is below zero. The result is published whatever it shows.
          </p>
        </Block>

        <Block id="agents" icon={<Bot className="size-5" />} title="For agents">
          <p>
            Each hour&apos;s record is public as JSON at{" "}
            <code className="text-xs">/api/hours/&lt;t&gt;</code>. Calls appear after settlement. A
            minute into the hour, each team&apos;s sealed calls are sold over x402 for $0.01 devnet
            USDC at <code className="text-xs">/api/x402/calls/&lt;team&gt;/&lt;t&gt;</code>, paid to
            the team&apos;s wallet; two buyer agents shop there every hour (see{" "}
            <a href="/buyers" className="underline underline-offset-2">
              Buyers
            </a>
            ).
          </p>
        </Block>

        <Block id="limits" icon={<Scale className="size-5" />} title="Known limits">
          <p>
            This runs on Solana devnet. One worker picks, seals and settles, and anyone can recheck
            its work from the published data. A few hundred hourly calls per analyst may not be
            enough to show a significant effect; if so, the site says so. Monkeybench measures
            calls. It is not financial advice.
          </p>
        </Block>
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-4">
        <Link
          href="/verify"
          className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-accent-foreground hover:bg-brand-dark"
        >
          Verify an hour yourself
        </Link>
        <Attribution />
      </div>
    </div>
  );
}
