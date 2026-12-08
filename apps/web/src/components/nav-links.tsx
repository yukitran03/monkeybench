"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const NAV = [
  { href: "/agents", label: "Agents" },
  { href: "/buyers", label: "Buyers" },
  { href: "/hours", label: "Hours" },
  { href: "/scoreboard", label: "Research" },
  { href: "/verify", label: "Verify" },
  { href: "/method", label: "Method" },
];

/** The section links; the current section is underlined in brand green. */
export function NavLinks({ className }: { className?: string }) {
  const path = usePathname();
  return (
    <>
      {NAV.map((item) => {
        const active = path === item.href || path.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`${className ?? ""} underline-offset-[1.15rem] ${
              active
                ? "text-ink underline decoration-brand decoration-2"
                : "text-ink-2 hover:text-ink"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </>
  );
}
