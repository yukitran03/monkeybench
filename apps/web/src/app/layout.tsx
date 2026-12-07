import type { Metadata } from "next";
import { Acme, Eczar, IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { Providers } from "@/components/providers";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { siteMetadata } from "@/lib/site";
import "./globals.css";

// IBM Plex: one family for words, tables and hashes, with even tabular figures.
const sans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans",
});
// Acme for headings and the wordmark; it has one weight, so headings stay at 400.
const display = Acme({ subsets: ["latin"], weight: "400", variable: "--font-acme" });
// Eczar for the "Monkeybench" wordmark only.
const wordmark = Eczar({ subsets: ["latin"], weight: ["700"], variable: "--font-eczar" });
const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
});

export const metadata: Metadata = siteMetadata(process.env);

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${sans.variable} ${mono.variable} ${display.variable} ${wordmark.variable}`}
    >
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <Providers>
          <SiteHeader />
          <main className="mx-auto max-w-7xl px-6">{children}</main>
          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}
