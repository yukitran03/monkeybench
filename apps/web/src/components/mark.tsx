/**
 * Our monkey, the logo mark. In Christmas mode it wears a Santa hat: a second picture drawn on the
 * same 512 grid, laid over it, and shown only under html.xmas (it loads only once it shows).
 * Size it with a class.
 */
export function Mark({ className = "size-8" }: { className?: string }) {
  return (
    <span className={`relative block shrink-0 ${className}`}>
      <img src="/brand/mark.svg" alt="" className="block size-full" />
      <img
        src="/brand/santa-hat.svg"
        alt=""
        loading="lazy"
        className="xmas-only absolute inset-0 size-full"
      />
    </span>
  );
}
