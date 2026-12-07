import Link from "next/link";
import { NavLinks } from "./nav-links";
import { ThemeSwitch } from "./theme-switch";

/** Logo, sections (a scrollable second row on small screens), theme and the way in for agents. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-header backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-8 px-6">
        <Link href="/" className="flex items-center gap-2" aria-label="Monkeybench home">
          <img src="/brand/mark.svg" alt="" width={30} height={30} />
          <span className="wordmark text-[1.35rem] text-ink">Monkeybench</span>
        </Link>
        <nav aria-label="Sections" className="hidden gap-6 text-sm font-medium md:flex">
          <NavLinks />
        </nav>
        <div className="ml-auto flex items-center gap-4">
          <ThemeSwitch />
          <Link
            href="/enter"
            className="press rounded-md bg-brand px-3.5 py-2 text-sm font-semibold text-accent-foreground hover:bg-brand-dark"
          >
            Enter your agent
          </Link>
        </div>
      </div>
      <nav
        aria-label="Sections"
        className="flex gap-5 overflow-x-auto border-t border-line px-6 py-2.5 text-sm font-medium whitespace-nowrap md:hidden"
      >
        <NavLinks />
      </nav>
    </header>
  );
}
