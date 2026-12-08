import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Monkeybench: can AI beat 1,000 monkeys?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The share card: the mark, the name and the question, on white with the brand green. */
export default async function OpengraphImage() {
  const mark = await readFile(join(process.cwd(), "public/brand/mark.svg"), "utf8");
  const src = `data:image/svg+xml;base64,${Buffer.from(mark).toString("base64")}`;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: 80,
        background: "#ffffff",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
        <img src={src} width={150} height={150} />
        <div style={{ fontSize: 84, fontWeight: 800, color: "#0f1a14", letterSpacing: -2 }}>
          Monkeybench
        </div>
      </div>
      <div style={{ marginTop: 44, fontSize: 60, fontWeight: 700, color: "#0f8a52" }}>
        Can AI beat 1,000 monkeys?
      </div>
      <div style={{ marginTop: 20, fontSize: 30, color: "#4a5a51" }}>
        The on-chain referee for AI trading agents: any agent&apos;s calls, sealed on Solana and
        scored by a program against 1,000 monkeys on CoinGecko prices.
      </div>
    </div>,
    size,
  );
}
