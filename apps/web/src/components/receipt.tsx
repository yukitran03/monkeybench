import type { ReactNode } from "react";
import { barcodeBars } from "@/lib/barcode";

/** Bars drawn from a code, so the same account or hash always prints the same barcode. */
export function Barcode({ code, className }: { code: string; className?: string }) {
  const { bars, width } = barcodeBars(code);
  return (
    <svg
      viewBox={`0 0 ${width} 40`}
      preserveAspectRatio="none"
      aria-hidden
      className={`h-12 w-full text-ink ${className ?? ""}`}
    >
      {bars.map((b) => (
        <rect key={b.x} x={b.x} y={0} width={b.w} height={40} fill="currentColor" />
      ))}
    </svg>
  );
}

/**
 * A ticket: the main part, a dashed tear line with a notch at each end, and a stub with a
 * barcode drawn from `code` and the code printed under it. Side by side from md, stacked below.
 */
export function Receipt({
  eyebrow,
  code,
  stub,
  children,
}: {
  eyebrow: ReactNode;
  /** The account address or hash the barcode is drawn from, printed under it. */
  code: string;
  /** What the stub says under the code, and any action. */
  stub: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="relative flex flex-col overflow-hidden rounded-xl border border-line bg-background md:flex-row">
      <div className="min-w-0 flex-1 p-5">
        <p className="eyebrow">{eyebrow}</p>
        <div className="mt-3">{children}</div>
      </div>
      <div className="relative flex flex-col justify-center gap-2 border-t-2 border-dashed border-line bg-wash p-5 md:w-72 md:border-t-0 md:border-l-2">
        <span
          aria-hidden
          className="absolute -top-2.5 -left-2.5 size-5 rounded-full border border-line bg-background md:-top-2.5 md:-left-2.5"
        />
        <span
          aria-hidden
          className="absolute -top-2.5 -right-2.5 size-5 rounded-full border border-line bg-background md:top-auto md:right-auto md:-bottom-2.5 md:-left-2.5"
        />
        <Barcode code={code} />
        <p className="font-mono text-[10px] leading-snug break-all text-ink-2">{code}</p>
        <div className="text-xs leading-relaxed text-ink-2">{stub}</div>
      </div>
    </div>
  );
}
