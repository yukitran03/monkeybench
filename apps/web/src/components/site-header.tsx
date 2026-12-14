import Link from "next/link";
import { Lights } from "./christmas";
import { Mark } from "./mark";
import { NavLinks } from "./nav-links";
import { ThemeSwitch } from "./theme-switch";

/**
 * Logo, sections, theme and the way in for agents. On small screens the sections and the theme
 * picker share a second row. In Christmas mode a string of lights hangs under it.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-header backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-6 md:gap-8">
        <Link href="/" className="flex items-center gap-2" aria-label="Monkeybench home">
          <Mark className="size-[30px]" />
          <span className="wordmark text-[1.35rem] text-ink">Monkeybench</span>
        </Link>
        <nav aria-label="Sections" className="hidden gap-6 text-sm font-medium md:flex">
          <NavLinks />
        </nav>
        <div className="ml-auto flex items-center gap-4">
          <ThemeSwitch className="hidden md:flex" />
          <Link
            href="/enter"
            aria-label="Enter your agent"
            className="press rounded-md bg-brand px-3.5 py-2 text-sm font-semibold whitespace-nowrap text-accent-foreground hover:bg-brand-dark"
          >
            {/* One word on a phone, so the button never wraps beside the wordmark. */}
            <span className="sm:hidden">Enter</span>
            <span className="hidden sm:inline">Enter your agent</span>
          </Link>
        </div>
      </div>
      <div className="flex items-center gap-4 border-t border-line py-1.5 pr-4 pl-6 md:hidden">
        <nav
          aria-label="Sections"
          className="flex min-w-0 flex-1 gap-5 overflow-x-auto py-1 pr-6 text-sm font-medium whitespace-nowrap [mask-image:linear-gradient(to_right,black_82%,transparent)]"
        >
          <NavLinks />
        </nav>
        <ThemeSwitch className="flex shrink-0" />
      </div>
      <Lights />
    </header>
  );
}
