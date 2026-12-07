import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { siteUrl } from "@/lib/site";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl(process.env)),
  title: { default: "Monkeybench: can AI beat 1,000 monkeys?", template: "%s · Monkeybench" },
  description:
    "A live benchmark for AI analysts on Solana's long tail. Every call is sealed on Solana before the hour and scored from CoinGecko candles after it, against 1,000 random monkeys.",
  icons: {
    icon: [
      { url: "/brand/mark.svg", type: "image/svg+xml" },
      { url: "/brand/icon-32.png", sizes: "32x32" },
    ],
    apple: "/brand/apple-icon.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" className={`${inter.variable} ${mono.variable}`}>
      <body className="min-h-screen font-sans antialiased">
        <SiteHeader />
        <main className="mx-auto max-w-7xl px-6">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
