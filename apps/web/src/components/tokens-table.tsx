"use client";

import { Table } from "@heroui/react";
import { fmtPct, fmtPrice, fmtUsd } from "@/lib/format";
import type { TokenView } from "@/lib/data";
import { TokenLogo } from "./token-logo";

function Change({ value }: { value: number | null }) {
  if (value === null) return <span className="text-ink-3">—</span>;
  return <span className={value >= 0 ? "text-up" : "text-down"}>{fmtPct(value)}</span>;
}

/** The hour's tokens, GeckoTerminal style: logo, price, moves, volume, liquidity and cost threshold. */
export function TokensTable({ tokens }: { tokens: TokenView[] }) {
  return (
    <Table>
      <Table.ScrollContainer>
        <Table.Content aria-label="This hour's tokens">
          <Table.Header>
            <Table.Column>#</Table.Column>
            <Table.Column isRowHeader>Token</Table.Column>
            <Table.Column className="text-right">Price</Table.Column>
            <Table.Column className="text-right">1h</Table.Column>
            <Table.Column className="text-right">24h</Table.Column>
            <Table.Column className="text-right">Vol 1h</Table.Column>
            <Table.Column className="text-right">Liquidity</Table.Column>
            <Table.Column className="text-right">Cost c</Table.Column>
          </Table.Header>
          <Table.Body>
            {tokens.map((t, i) => (
              <Table.Row key={t.token} id={t.token}>
                <Table.Cell className="text-ink-3">{i + 1}</Table.Cell>
                <Table.Cell>
                  <a
                    href={`https://www.geckoterminal.com/solana/pools/${t.pool}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 font-semibold hover:text-brand"
                  >
                    <TokenLogo image={t.image} symbol={t.symbol} />
                    <span className="max-w-40 truncate">{t.name}</span>
                    <span className="text-xs font-medium text-ink-3">{t.symbol}</span>
                  </a>
                </Table.Cell>
                <Table.Cell className="text-right font-mono">{fmtPrice(t.price)}</Table.Cell>
                <Table.Cell className="text-right">
                  <Change value={t.change1h} />
                </Table.Cell>
                <Table.Cell className="text-right">
                  <Change value={t.change24h} />
                </Table.Cell>
                <Table.Cell className="text-right">{fmtUsd(t.volH1)}</Table.Cell>
                <Table.Cell className="text-right">{fmtUsd(t.reserveUsd)}</Table.Cell>
                <Table.Cell className="text-right font-mono">{(t.c * 100).toFixed(2)}%</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
    </Table>
  );
}
