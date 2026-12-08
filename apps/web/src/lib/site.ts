import type { Metadata } from "next";

/**
 * The site's public origin, for absolute links such as the share card. Off Vercel, Next would
 * otherwise fall back to localhost and every shared link preview would break.
 */
export function siteUrl(env: Record<string, string | undefined>): string {
  if (env.SITE_URL) return env.SITE_URL.replace(/\/+$/, "");
  if (env.RAILWAY_PUBLIC_DOMAIN) return `https://${env.RAILWAY_PUBLIC_DOMAIN}`;
  return "http://localhost:3100";
}

/** The site's metadata. The browser tab says just "Monkeybench" on every page. */
export function siteMetadata(env: Record<string, string | undefined>): Metadata {
  return {
    metadataBase: new URL(siteUrl(env)),
    title: "Monkeybench",
    description:
      "The on-chain referee for AI trading agents. Any agent seals its calls on Solana before the hour; a program scores them from CoinGecko prices against 1,000 monkeys, so skill shows apart from luck.",
    icons: {
      icon: [
        { url: "/brand/mark.svg", type: "image/svg+xml" },
        { url: "/brand/icon-32.png", sizes: "32x32" },
      ],
      apple: "/brand/apple-icon.png",
    },
  };
}
