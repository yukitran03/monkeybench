import Link from "next/link";
import { pageLinks } from "@/lib/pages";

const STEP =
  "inline-flex h-9 min-w-9 items-center justify-center rounded-md px-2.5 font-semibold tabular-nums";

/**
 * Links between the pages of a long list, with where this page sits in it. Page 1 holds the
 * newest rows (or the best ranked); `href` gives a page's address. Nothing when it all fits.
 */
export function Pager({
  page,
  pages,
  total,
  size,
  href,
  label,
  noun,
  back = "Newer",
  forward = "Older",
}: {
  page: number;
  pages: number;
  total: number;
  size: number;
  href: (page: number) => string;
  /** Names the navigation for screen readers, e.g. "Hours pages". */
  label: string;
  /** What the rows are, e.g. "hours". */
  noun: string;
  back?: string;
  forward?: string;
}) {
  if (pages <= 1) return null;
  const first = (page - 1) * size + 1;
  const last = Math.min(page * size, total);
  const step = (to: number, text: string, rel: "prev" | "next") =>
    to >= 1 && to <= pages ? (
      <Link href={href(to)} rel={rel} className={`${STEP} text-ink-2 hover:bg-wash hover:text-ink`}>
        {text}
      </Link>
    ) : (
      <span aria-disabled="true" className={`${STEP} text-ink-3 opacity-50`}>
        {text}
      </span>
    );

  return (
    <nav
      aria-label={label}
      className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-4 text-sm"
    >
      <p className="font-mono text-xs text-ink-3 tabular-nums">
        {first}–{last} of {total} {noun}
      </p>
      <ul className="flex flex-wrap items-center gap-1">
        <li>{step(page - 1, `← ${back}`, "prev")}</li>
        {pageLinks(page, pages).map((p, i) => (
          <li key={p === "gap" ? `gap${i}` : p}>
            {p === "gap" ? (
              <span aria-hidden className="px-1 text-ink-3">
                …
              </span>
            ) : p === page ? (
              <span
                aria-current="page"
                aria-label={`Page ${p}`}
                className={`${STEP} bg-brand text-accent-foreground`}
              >
                {p}
              </span>
            ) : (
              <Link
                href={href(p)}
                aria-label={`Page ${p}`}
                className={`${STEP} text-ink-2 hover:bg-wash hover:text-ink`}
              >
                {p}
              </Link>
            )}
          </li>
        ))}
        <li>{step(page + 1, `${forward} →`, "next")}</li>
      </ul>
    </nav>
  );
}
