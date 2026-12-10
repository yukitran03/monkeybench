"use client";

import { IconReplay } from "@/components/icons";
import { useEffect, useRef, useState } from "react";
import { dropPlan, pathTo } from "@/lib/galton";

export interface GaltonHeroProps {
  /** Monkeys per Brier bin, best (lowest Brier) on the left. */
  counts: number[];
  /**
   * Where the team lands, 0 (left edge) to 1 (right edge), what to call it, and how many of its
   * 1,000 monkeys it beats (counted up as it lands).
   */
  pin: { at: number; label: string; beaten: number } | null;
  /** Brier per call at the axis's two ends. */
  scale?: { lo: number; hi: number } | null;
  /** True when there is no data yet and the counts are only an illustration. */
  illustration?: boolean;
}

const ROW_MS = 55;
const SPAWN_MS = 9;
const PIN_MS = 900;
const RIPPLE_MS = 700;

function color(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888";
}

/**
 * A Galton board: the analyst's 1,000 monkeys fall through the pegs and pile up as their real Brier
 * distribution, then the analyst's own score drops in. With reduced motion it draws the end state.
 */
export function GaltonHero({ counts, pin, scale = null, illustration = false }: GaltonHeroProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [run, setRun] = useState(0);

  useEffect(() => {
    const host = wrap.current;
    const el = canvas.current;
    if (!host || !el || counts.length < 2) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;

    const bins = counts.length;
    const rows = bins - 1;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let start = 0;
    let palette = { dot: "", peg: "", ball: "", pin: "", ink: "", line: "", beat: "" };
    const readPalette = () => {
      palette = {
        dot: color("--mb-dot"),
        peg: color("--mb-line"),
        ball: color("--mb-ink-3"),
        pin: color("--mb-brand"),
        ink: color("--mb-ink-2"),
        line: color("--mb-brand-line"),
        beat: color("--mb-brand-line"),
      };
    };
    readPalette();
    // Canvas can't read CSS variables in `font`, so take the page's resolved family.
    const face = getComputedStyle(document.body).fontFamily || "sans-serif";

    let geo = layout();
    function layout() {
      const width = host!.clientWidth;
      const height = Math.max(320, Math.min(420, width * 0.78));
      const dpr = window.devicePixelRatio || 1;
      el!.width = width * dpr;
      el!.height = height * dpr;
      el!.style.height = `${height}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const slot = (width - 24) / bins;
      const left = 12;
      const top = 26;
      const rowH = Math.min(18, (height * 0.42) / rows);
      const binsTop = top + rows * rowH + 18;
      const bottom = height - 30;
      const r = Math.max(1.4, Math.min(3, slot * 0.18));
      const perRow = Math.max(1, Math.floor((slot - 2) / (2 * r)));
      const maxShare = Math.max(...counts) / counts.reduce((a, b) => a + b, 0);
      const n = Math.max(
        60,
        Math.min(420, Math.floor((((bottom - binsTop) / (2 * r)) * perRow) / maxShare)),
      );
      return { width, height, slot, left, top, rowH, binsTop, bottom, r, perRow, n };
    }

    let plan = dropPlan(counts, geo.n, 20261207);
    let paths = plan.map((bin, i) => pathTo(bin, rows, i + 1));
    const cx = () => geo.left + (bins * geo.slot) / 2;
    const binX = (b: number) => geo.left + (b + 0.5) * geo.slot;

    function pileSpot(bin: number, k: number) {
      const col = k % geo.perRow;
      const row = Math.floor(k / geo.perRow);
      const span = geo.perRow * 2 * geo.r;
      return {
        x: binX(bin) - span / 2 + geo.r + col * 2 * geo.r,
        y: geo.bottom - geo.r - row * 2 * geo.r,
      };
    }

    function draw(now: number) {
      const t = reduce ? Number.POSITIVE_INFINITY : now - start;
      const { width, height, r } = geo;
      ctx!.clearRect(0, 0, width, height);

      ctx!.fillStyle = palette.peg;
      for (let row = 0; row < rows; row++)
        for (let k = 0; k <= row; k++) {
          ctx!.beginPath();
          ctx!.arc(cx() + (k - row / 2) * geo.slot, geo.top + row * geo.rowH, 1.6, 0, Math.PI * 2);
          ctx!.fill();
        }
      ctx!.strokeStyle = palette.peg;
      ctx!.lineWidth = 1;
      for (let b = 0; b <= bins; b++) {
        const x = geo.left + b * geo.slot;
        ctx!.beginPath();
        ctx!.moveTo(x, geo.binsTop);
        ctx!.lineTo(x, geo.bottom + 2);
        ctx!.stroke();
      }

      const landed = new Array<number>(bins).fill(0);
      const doneAt = (plan.length - 1) * SPAWN_MS + (rows + 3) * ROW_MS;
      const pinP = pin ? Math.min(1, Math.max(0, (t - doneAt) / PIN_MS)) : 0;
      const pinX = pin ? geo.left + Math.min(0.995, Math.max(0.005, pin.at)) * bins * geo.slot : 0;
      const fallMs = (rows + 3) * ROW_MS;
      let flying = 0;
      for (let i = 0; i < plan.length; i++) {
        const age = t - i * SPAWN_MS;
        if (age < 0) break;
        const bin = plan[i]!;
        if (age >= fallMs) {
          const spot = pileSpot(bin, landed[bin]!++);
          const beaten = pin !== null && pinP > 0 && binX(bin) > pinX;
          ctx!.fillStyle = beaten ? palette.beat : palette.dot;
          ctx!.globalAlpha = beaten ? 0.35 + 0.65 * pinP : 1;
          ctx!.beginPath();
          ctx!.arc(spot.x, spot.y, r * 0.92, 0, Math.PI * 2);
          ctx!.fill();
          ctx!.globalAlpha = 1;
          continue;
        }
        flying++;
        const step = age / ROW_MS;
        const row = Math.min(rows, Math.floor(step));
        const frac = Math.min(1, step - Math.floor(step));
        const path = paths[i]!;
        let rights = 0;
        for (let k = 0; k < row; k++) rights += path[k]!;
        let x = cx() + (rights - row / 2) * geo.slot;
        let y = geo.top - geo.rowH + row * geo.rowH;
        if (row < rows) {
          const dir = path[row]! === 1 ? 0.5 : -0.5;
          x += dir * geo.slot * frac;
          y += geo.rowH * frac - Math.sin(frac * Math.PI) * geo.rowH * 0.35;
        } else {
          const target = pileSpot(bin, landed[bin]!);
          x = binX(bin);
          y =
            geo.top -
            geo.rowH +
            rows * geo.rowH +
            (target.y - (geo.top - geo.rowH + rows * geo.rowH)) * Math.min(1, frac * 1.4);
        }
        ctx!.fillStyle = palette.ball;
        ctx!.beginPath();
        ctx!.arc(x, y, r, 0, Math.PI * 2);
        ctx!.fill();
      }

      if (pin) {
        const p = pinP;
        if (p > 0) {
          const x = pinX;
          const ease = 1 - (1 - p) ** 3;
          const y = geo.top - 10 + (geo.bottom - geo.r * 2 - (geo.top - 10)) * ease;
          ctx!.strokeStyle = palette.pin;
          ctx!.globalAlpha = 0.35 + 0.65 * p;
          ctx!.setLineDash([3, 3]);
          ctx!.beginPath();
          ctx!.moveTo(x, geo.top - 6);
          ctx!.lineTo(x, geo.bottom + 2);
          ctx!.stroke();
          ctx!.setLineDash([]);
          ctx!.globalAlpha = 1;
          ctx!.fillStyle = palette.pin;
          ctx!.beginPath();
          ctx!.arc(x, y, Math.max(5, r * 2.2), 0, Math.PI * 2);
          ctx!.fill();
          // A ripple where the team lands.
          const q = Math.min(1, Math.max(0, (t - doneAt - PIN_MS) / RIPPLE_MS));
          if (q > 0 && q < 1) {
            ctx!.strokeStyle = palette.pin;
            ctx!.globalAlpha = 1 - q;
            ctx!.lineWidth = 1.5;
            ctx!.beginPath();
            ctx!.arc(x, y, Math.max(5, r * 2.2) + q * 18, 0, Math.PI * 2);
            ctx!.stroke();
            ctx!.globalAlpha = 1;
            ctx!.lineWidth = 1;
          }
          {
            ctx!.font = `600 12px ${face}`;
            const toRight = x < width * 0.6;
            ctx!.textAlign = toRight ? "left" : "right";
            ctx!.fillStyle = palette.pin;
            ctx!.globalAlpha = Math.min(1, p * 2);
            ctx!.fillText(pin.label, x + (toRight ? 10 : -10), geo.top + 4);
            ctx!.fillStyle = palette.ink;
            ctx!.font = `500 11px ${face}`;
            const shown = Math.round(pin.beaten * (1 - (1 - p) ** 3));
            ctx!.fillText(
              `beats ${shown.toLocaleString("en-US")} of its 1,000 monkeys`,
              x + (toRight ? 10 : -10),
              geo.top + 20,
            );
            ctx!.globalAlpha = 1;
          }
        }
      }

      ctx!.fillStyle = palette.ink;
      ctx!.font = `500 11px ${face}`;
      ctx!.textAlign = "left";
      ctx!.fillText(
        scale ? `← better · Brier ${scale.lo.toFixed(3)}` : "← lower Brier, better calls",
        geo.left,
        height - 10,
      );
      ctx!.textAlign = "right";
      ctx!.fillText(
        illustration
          ? "illustration until data settles"
          : scale
            ? `${scale.hi.toFixed(3)} · worse →`
            : "worse →",
        width - geo.left,
        height - 10,
      );

      const finished = t >= doneAt + (pin ? PIN_MS + RIPPLE_MS : 0);
      if (!finished || flying > 0) frame = requestAnimationFrame(draw);
    }

    const resize = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      geo = layout();
      plan = dropPlan(counts, geo.n, 20261207);
      paths = plan.map((bin, i) => pathTo(bin, rows, i + 1));
      start = performance.now() - 1e9; // after a resize, show the finished board
      frame = requestAnimationFrame(draw);
    });
    const theme = new MutationObserver(() => {
      readPalette();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    });
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });

    let started = false;
    const seen = new IntersectionObserver((entries) => {
      if (started || !entries.some((e) => e.isIntersecting)) return;
      started = true;
      start = performance.now();
      frame = requestAnimationFrame(draw);
      resize.observe(host);
    });
    seen.observe(host);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      theme.disconnect();
      seen.disconnect();
    };
  }, [counts, pin, scale, illustration, run]);

  return (
    <div ref={wrap} className="relative w-full">
      <canvas
        ref={canvas}
        className="block w-full"
        role="img"
        aria-label={
          pin
            ? `1,000 monkeys' Brier scores pile up; ${pin.label} beats ${pin.beaten} of them`
            : "1,000 monkeys' Brier scores pile up"
        }
      />
      <button
        type="button"
        onClick={() => setRun((r) => r + 1)}
        className="absolute top-0 right-0 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-ink-3 hover:text-ink"
      >
        <IconReplay className="size-3" aria-hidden /> Replay
      </button>
    </div>
  );
}
