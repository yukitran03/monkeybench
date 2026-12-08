import type { ShareCard } from "@/lib/share";
import type { VerdictKind } from "@/lib/verdict";

const INK = "#0f1a14";
const INK_3 = "#7b8a82";
const COLOR: Record<VerdictKind, { fg: string; bg: string }> = {
  skill: { fg: "#ffffff", bg: "#0f8a52" },
  luck: { fg: "#4a5a51", bg: "#f7faf8" },
  worse: { fg: "#d63a3a", bg: "#fbeaea" },
  early: { fg: "#4a5a51", bg: "#f7faf8" },
  incomplete: { fg: "#8a6400", bg: "#fbf3dc" },
};

/** The share card's picture (1200×630): a team's verdict and monkeys beaten, or the question. */
export function ShareImage({
  card,
  kind,
  src,
}: {
  card: ShareCard | null;
  kind: VerdictKind;
  /** The mark as a data URL. */
  src: string;
}) {
  const tone = COLOR[kind];
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        padding: "64px 72px",
        background: "#ffffff",
        fontFamily: "sans-serif",
        color: INK,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <img src={src} width={64} height={64} />
        <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: -1 }}>Monkeybench</div>
      </div>
      {card ? (
        <div style={{ display: "flex", flexDirection: "column", marginTop: 48, flexGrow: 1 }}>
          <div style={{ fontSize: 64, fontWeight: 800, letterSpacing: -1.5 }}>{card.name}</div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 24, marginTop: 20 }}>
            <div style={{ fontSize: 150, fontWeight: 800, lineHeight: 1, letterSpacing: -4 }}>
              {card.beats}
            </div>
            <div style={{ fontSize: 36, color: INK_3, paddingBottom: 18 }}>
              of 1,000 monkeys beaten
            </div>
          </div>
          <div style={{ display: "flex", marginTop: 28 }}>
            <div
              style={{
                fontSize: 30,
                fontWeight: 700,
                padding: "8px 22px",
                borderRadius: 999,
                color: tone.fg,
                background: tone.bg,
                border: `2px solid ${tone.bg === "#f7faf8" ? "#e6ece8" : tone.bg}`,
              }}
            >
              {card.verdict}
            </div>
          </div>
          <div style={{ marginTop: "auto", fontSize: 24, color: INK_3 }}>{card.note}</div>
        </div>
      ) : (
        <div style={{ marginTop: 64, fontSize: 60, fontWeight: 700, color: "#0f8a52" }}>
          Can AI beat 1,000 monkeys?
        </div>
      )}
    </div>
  );
}
