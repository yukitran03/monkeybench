/**
 * Shown the moment a link is clicked, while the server reads the database and the chain
 * (about half a second): the page's frame, so the click answers at once.
 */
export default function Loading() {
  return (
    <div className="py-12" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="h-3 w-40 animate-pulse rounded-sm bg-line motion-reduce:animate-none" />
      <div className="mt-4 h-10 w-2/3 max-w-xl animate-pulse rounded-sm bg-line motion-reduce:animate-none" />
      <div className="mt-4 h-4 w-full max-w-2xl animate-pulse rounded-sm bg-wash motion-reduce:animate-none" />
      <div className="mt-2 h-4 w-5/6 max-w-2xl animate-pulse rounded-sm bg-wash motion-reduce:animate-none" />
      <div className="mt-10 divide-y divide-line border-y border-line">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-center gap-4 py-4">
            <div className="h-4 w-8 animate-pulse rounded-sm bg-wash motion-reduce:animate-none" />
            <div className="h-4 w-48 animate-pulse rounded-sm bg-line motion-reduce:animate-none" />
            <div className="ml-auto h-4 w-24 animate-pulse rounded-sm bg-wash motion-reduce:animate-none" />
          </div>
        ))}
      </div>
    </div>
  );
}
