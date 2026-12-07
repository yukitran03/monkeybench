/**
 * The site's public origin, for absolute links such as the share card. Off Vercel, Next would
 * otherwise fall back to localhost and every shared link preview would break.
 */
export function siteUrl(env: Record<string, string | undefined>): string {
  if (env.SITE_URL) return env.SITE_URL.replace(/\/+$/, "");
  if (env.RAILWAY_PUBLIC_DOMAIN) return `https://${env.RAILWAY_PUBLIC_DOMAIN}`;
  return "http://localhost:3100";
}
