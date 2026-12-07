"use client";

import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";

/** Light by default (white and jungle green); the reader's choice is kept across visits. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute={["class", "data-theme"]} defaultTheme="light" enableSystem={false}>
      {children}
    </ThemeProvider>
  );
}
