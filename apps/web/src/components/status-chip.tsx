"use client";

import { Chip } from "@heroui/react";

const LOOK: Record<
  string,
  { label: string; color: "success" | "warning" | "danger" | "default" | "accent" }
> = {
  committed: { label: "sealed", color: "warning" },
  settled: { label: "settled", color: "success" },
  lessoned: { label: "settled", color: "success" },
  missed: { label: "missed", color: "danger" },
  skipped: { label: "skipped", color: "default" },
};

/** An hour's state in plain words: in progress, sealed, settled, missed or skipped. */
export function StatusChip({ status }: { status: string }) {
  const look = LOOK[status] ?? { label: "in progress", color: "accent" as const };
  return (
    <Chip size="sm" variant="soft" color={look.color}>
      <Chip.Label>{look.label}</Chip.Label>
    </Chip>
  );
}
