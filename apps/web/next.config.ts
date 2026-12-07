import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@monkeybench/chain", "@monkeybench/core", "@monkeybench/db"],
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "assets.geckoterminal.com" },
      { protocol: "https", hostname: "coin-images.coingecko.com" },
    ],
  },
};

export default config;
