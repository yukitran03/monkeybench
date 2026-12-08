import { IconHourglass } from "@/components/icons";

/** Shown before the benchmark has data for a section. */
export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line bg-wash px-6 py-10 text-center">
      <IconHourglass className="size-6 text-brand" aria-hidden />
      <p className="font-semibold">{title}</p>
      {children ? <p className="max-w-md text-sm text-ink-2">{children}</p> : null}
    </div>
  );
}
