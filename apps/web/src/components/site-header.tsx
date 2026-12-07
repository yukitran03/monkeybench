import { Bot } from "lucide-react";
import Link from "next/link";
import { ThemeSwitch } from "./theme-switch";

const NAV = [
  { href: "/scoreboard", label: "Scoreboard" },
  { href: "/hours", label: "Hours" },
  { href: "/analysts", label: "Analysts" },
  { href: "/verify", label: "Verify" },
  { href: "/method", label: "Method" },
];

/** Logo, navigation (a scrollable second row on small screens), dark mode and the agent link. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-header backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-6">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Monkeybench home">
          <img src="/brand/mark.svg" alt="" width={34} height={34} />
          <span className="text-xl font-extrabold tracking-tight text-ink">Monkeybench</span>
        </Link>
        <nav className="hidden gap-6 text-sm font-semibold text-ink-2 md:flex">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="hover:text-ink">
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <ThemeSwitch />
          <Link
            href="/method#agents"
            className="inline-flex items-center gap-2 rounded-xl bg-brand px-3 py-2 text-sm font-semibold text-accent-foreground hover:bg-brand-dark sm:px-4"
          >
            <Bot className="size-4" aria-hidden />
            For agents
          </Link>
        </div>
      </div>
      <nav
        aria-label="Sections"
        className="flex gap-5 overflow-x-auto whitespace-nowrap border-t border-line px-6 py-2 text-sm font-semibold text-ink-2 md:hidden"
      >
        {NAV.map((item) => (
          <Link key={item.href} href={item.href} className="hover:text-ink">
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
