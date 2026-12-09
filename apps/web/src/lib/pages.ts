// Pagination for the long lists (hours, buyer decisions, agents): ?page=N, 15 rows a page, the
// newest (or the best ranked) first.

export const PAGE_SIZE = 15;

export function pageCount(total: number, size = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / size));
}

/** ?page= as a whole page number, not yet checked against the list's length; else page 1. */
export function askedPage(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === undefined || !/^\d+$/.test(value)) return 1;
  return Math.max(Number(value), 1);
}

/** ?page= as a page that exists: past the end is the last page, anything else the first. */
export function pageParam(raw: string | string[] | undefined, pages: number): number {
  return Math.min(askedPage(raw), pages);
}

/** The page numbers to link: the first, the last, and the current one with its neighbours. */
export function pageLinks(page: number, pages: number): (number | "gap")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const keep = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((p) => p >= 1 && p <= pages)
    .sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  for (const p of keep) {
    const prev = out.at(-1);
    if (typeof prev === "number" && p - prev === 2) out.push(prev + 1);
    else if (typeof prev === "number" && p - prev > 2) out.push("gap");
    out.push(p);
  }
  return out;
}

export function pageSlice<T>(rows: readonly T[], page: number, size = PAGE_SIZE): T[] {
  return rows.slice((page - 1) * size, page * size);
}
