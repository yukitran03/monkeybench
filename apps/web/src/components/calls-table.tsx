"use client";

import { Table } from "@heroui/react";
import { IconCheck, IconX } from "@/components/icons";
import Link from "next/link";
import type { CallView, TokenView } from "@/lib/data";
import { analystLabel, fmtBrier } from "@/lib/format";
import { MemoryChip } from "./analysts-table";
import { TokenLogo } from "./token-logo";

/** Revealed calls: probability, what happened, the Brier score and the analyst's own reason. */
export function CallsTable({
  calls,
  tokens,
  showVariant = true,
}: {
  calls: CallView[];
  tokens: TokenView[];
  showVariant?: boolean;
}) {
  const images = new Map(tokens.map((t) => [t.token, t.image]));
  return (
    <Table>
      <Table.ScrollContainer>
        <Table.Content aria-label="Revealed calls">
          <Table.Header>
            {showVariant ? <Table.Column>Analyst</Table.Column> : <Table.Column>Hour</Table.Column>}
            <Table.Column isRowHeader>Token</Table.Column>
            <Table.Column className="text-right">p</Table.Column>
            <Table.Column>Outcome</Table.Column>
            <Table.Column className="text-right">Brier</Table.Column>
            <Table.Column>Reason</Table.Column>
          </Table.Header>
          <Table.Body>
            {calls.map((c) => (
              <Table.Row
                key={`${c.t}-${c.variant}-${c.token}`}
                id={`${c.t}-${c.variant}-${c.token}`}
              >
                <Table.Cell>
                  {showVariant ? (
                    <span className="flex items-center gap-2 font-semibold">
                      {analystLabel(c.analyst)} <MemoryChip memory={c.memory} />
                    </span>
                  ) : (
                    <Link href={`/hours/${c.t}`} className="font-mono text-xs hover:text-brand">
                      {new Date(c.t * 1000).toISOString().slice(5, 16).replace("T", " ")}
                    </Link>
                  )}
                </Table.Cell>
                <Table.Cell>
                  <span className="flex items-center gap-2 font-semibold">
                    <TokenLogo image={images.get(c.token) ?? null} symbol={c.symbol} />
                    {c.symbol}
                  </span>
                </Table.Cell>
                <Table.Cell className="text-right font-mono">{c.p.toFixed(2)}</Table.Cell>
                <Table.Cell>
                  {c.void ? (
                    <span className="text-xs text-ink-3">void</span>
                  ) : c.y === 1 ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-up">
                      <IconCheck className="size-3.5" aria-hidden /> beat its cost
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-2">
                      <IconX className="size-3.5" aria-hidden /> did not
                    </span>
                  )}
                </Table.Cell>
                <Table.Cell className="text-right font-mono">{fmtBrier(c.brier)}</Table.Cell>
                <Table.Cell className="max-w-96 truncate text-xs text-ink-2">{c.reason}</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
    </Table>
  );
}
