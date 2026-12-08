"use client";

import { Chip, Table } from "@heroui/react";
import { IconPulse, IconShieldCheck, IconTrendUp } from "@/components/icons";
import Link from "next/link";
import { analystLabel, fmtBrier, fmtPercentile } from "@/lib/format";
import { Sparkline } from "./sparkline";

export interface AnalystRow {
  variant: string;
  analyst: string;
  memory: boolean;
  brier: number | null;
  bss: number | null;
  percentile: number | null;
  calls: number;
  missed: number;
  series: number[];
}

const ICON = { flow: IconPulse, safety: IconShieldCheck, momentum: IconTrendUp } as const;

export function AnalystIcon({ analyst }: { analyst: string }) {
  const Icon = ICON[analyst as keyof typeof ICON] ?? IconPulse;
  return (
    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

export function MemoryChip({ memory }: { memory: boolean }) {
  return (
    <Chip size="sm" variant="soft" color={memory ? "success" : "default"}>
      <Chip.Label>{memory ? "memory" : "no memory"}</Chip.Label>
    </Chip>
  );
}

/** The six analyst variants ranked by Brier score, like a market table. */
export function AnalystsTable({ rows }: { rows: AnalystRow[] }) {
  return (
    <Table>
      <Table.ScrollContainer>
        <Table.Content aria-label="Analysts against 1,000 monkeys">
          <Table.Header>
            <Table.Column>#</Table.Column>
            <Table.Column isRowHeader>Analyst</Table.Column>
            <Table.Column className="text-right">Brier</Table.Column>
            <Table.Column className="text-right">Skill</Table.Column>
            <Table.Column>vs 1,000 monkeys</Table.Column>
            <Table.Column className="text-right">Calls</Table.Column>
            <Table.Column className="text-right">Missed</Table.Column>
            <Table.Column>By hour</Table.Column>
          </Table.Header>
          <Table.Body>
            {rows.map((r, i) => (
              <Table.Row key={r.variant} id={r.variant}>
                <Table.Cell className="text-ink-3">{i + 1}</Table.Cell>
                <Table.Cell>
                  <Link
                    href={`/analysts/${encodeURIComponent(r.variant)}`}
                    className="flex items-center gap-2.5 font-semibold hover:text-brand"
                  >
                    <AnalystIcon analyst={r.analyst} />
                    {analystLabel(r.analyst)}
                    <MemoryChip memory={r.memory} />
                  </Link>
                </Table.Cell>
                <Table.Cell className="text-right font-mono">{fmtBrier(r.brier)}</Table.Cell>
                <Table.Cell
                  className={`text-right ${r.bss !== null && r.bss < 0 ? "text-down" : "text-up"}`}
                >
                  {r.bss === null ? "—" : `${r.bss >= 0 ? "+" : ""}${(r.bss * 100).toFixed(1)}%`}
                </Table.Cell>
                <Table.Cell>
                  <span className="flex items-center gap-2">
                    <span className="h-1.5 w-24 overflow-hidden rounded-full bg-line">
                      <span
                        className="block h-full rounded-full bg-brand"
                        style={{ width: `${Math.round((r.percentile ?? 0) * 100)}%` }}
                      />
                    </span>
                    <b className="text-sm">{fmtPercentile(r.percentile)}</b>
                  </span>
                </Table.Cell>
                <Table.Cell className="text-right">{r.calls.toLocaleString("en-US")}</Table.Cell>
                <Table.Cell className="text-right">{r.missed}</Table.Cell>
                <Table.Cell>
                  <Sparkline values={r.series.slice(-24)} />
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
    </Table>
  );
}
