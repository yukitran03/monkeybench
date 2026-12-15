"use client";

import { useEffect, useRef } from "react";
import {
  MONKEYS,
  beatenText,
  grownCounts,
  lineY,
  ringArcs,
  sphere,
  toneAt,
  type MonkeyCounts,
  type Tone,
} from "@/lib/globe";

const POINTS = sphere(MONKEYS);
/** Lean the top cap, where the monkeys that beat the team sit, towards the viewer. */
const PITCH = -0.38;
/** One slow turn every 48 seconds while nobody is dragging. */
const SPIN = (2 * Math.PI) / 48;
/** The team climbs past its monkeys in this long when the globe first shows a team. */
const GROW_MS = 1400;
const RING_STEPS = 96;
/** Depth buckets for the front half: nearer dots are larger and stronger. */
const ALPHA = [0.5, 0.68, 0.84, 1];
const SCALE = [0.8, 0.88, 0.95, 1];
const TONES: (Tone | "none")[] = ["lost", "tied", "beaten", "none"];

type Palette = Record<Tone | "none" | "line" | "disc", string>;

function readPalette(el: Element): Palette {
  const s = getComputedStyle(el);
  const v = (name: string, fallback: string) => s.getPropertyValue(name).trim() || fallback;
  return {
    beaten: v("--mb-brand", "#0f8a52"),
    tied: v("--mb-banana", "#f2c230"),
    lost: v("--mb-bark", "#7a4a2b"),
    none: v("--mb-dot", "#9db3a6"),
    line: v("--mb-ink", "#0f1a14"),
    disc: v("--mb-wash", "#f7faf8"),
  };
}

const easeOut = (k: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);

/**
 * A team's 1,000 monkeys as dots on a slowly turning globe. The monkeys that beat the team sit on
 * the top cap (brown), the ones it beat below (green), and the ring between them, with its bead
 * facing the viewer, is the team. Drag to turn it. Canvas 2D, no WebGL: it pauses off screen and
 * in a hidden tab, and with reduced motion it neither spins nor animates.
 */
export function MonkeyGlobe({
  counts,
  label,
  className = "",
}: {
  counts: MonkeyCounts | null;
  label: string;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const target = useRef(counts);
  const born = useRef<number | null>(null);
  const redraw = useRef<() => void>(() => {});

  // A new team climbs from the bottom again.
  useEffect(() => {
    target.current = counts;
    born.current = null;
    redraw.current();
  }, [counts]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let palette = readPalette(canvas);
    let w = 0;
    let h = 0;
    let dpr = 1;
    let yaw = 0.6;
    let pitch = PITCH;
    let vel = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let lastT = 0;
    let onScreen = false;
    let raf = 0;
    let prev = performance.now();
    const xy = new Float32Array(2 * MONKEYS);
    const depth = new Float32Array(MONKEYS);

    const shown = (now: number): MonkeyCounts | null => {
      const c = target.current;
      if (c === null || reduce.matches) return c;
      // The climb starts the first time the globe is on screen, not while it waits below the fold.
      if (born.current === null) {
        if (!onScreen) return grownCounts(c, 0);
        born.current = now;
      }
      return grownCounts(c, easeOut((now - born.current) / GROW_MS));
    };
    const growing = (now: number) =>
      target.current !== null &&
      !reduce.matches &&
      (born.current === null || now - born.current < GROW_MS);

    const draw = (now: number) => {
      if (w === 0 || h === 0) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const R = (Math.min(w, h) / 2) * 0.9;
      const cx = w / 2;
      const cy = h / 2;
      const c = shown(now);
      const cyaw = Math.cos(yaw);
      const syaw = Math.sin(yaw);
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const turned = (x: number, y: number, z: number): [number, number, number] => {
        const x1 = x * cyaw + z * syaw;
        const z1 = -x * syaw + z * cyaw;
        return [cx + x1 * R, cy - (y * cp + z1 * sp) * R, -y * sp + z1 * cp];
      };

      // The globe's body: a faint disc, lit from the top left.
      ctx.globalAlpha = 1;
      ctx.fillStyle = palette.disc;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.02, 0, Math.PI * 2);
      ctx.fill();
      const light = ctx.createRadialGradient(
        cx - R * 0.4,
        cy - R * 0.5,
        R * 0.05,
        cx,
        cy,
        R * 1.05,
      );
      light.addColorStop(0, "rgba(255,255,255,0.10)");
      light.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = light;
      ctx.fill();

      for (let i = 0; i < MONKEYS; i++) {
        const [sx, sy, z] = turned(POINTS[3 * i]!, POINTS[3 * i + 1]!, POINTS[3 * i + 2]!);
        xy[2 * i] = sx;
        xy[2 * i + 1] = sy;
        depth[i] = z;
      }
      const toneOf = (i: number): Tone | "none" => (c === null ? "none" : toneAt(i, c));
      const dot = R * 0.036;

      // The team's ring: a faint hairline behind the globe, then in front a line that swells
      // towards the viewer, cut cleanly through the dots, with a bead where the agent sits.
      const ring = c === null ? null : ringArcs(lineY(c), yaw, pitch);
      const at = (a: number) => turned(ring!.rr * Math.cos(a), ring!.y, ring!.rr * Math.sin(a));
      const drawBack = () => {
        if (ring === null || ring.back === null) return;
        const [a0, a1] = ring.back;
        ctx.strokeStyle = palette.line;
        ctx.globalAlpha = 0.3;
        ctx.lineWidth = Math.max(0.75, R * 0.006);
        ctx.beginPath();
        for (let s = 0; s <= RING_STEPS; s++) {
          const [sx, sy] = at(a0 + ((a1 - a0) * s) / RING_STEPS);
          if (s === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      };
      const drawFront = () => {
        if (ring === null || ring.front === null) return;
        const [a0, a1] = ring.front;
        const pts: [number, number, number][] = [];
        for (let s = 0; s <= RING_STEPS; s++) pts.push(at(a0 + ((a1 - a0) * s) / RING_STEPS));
        const width = (z: number) => R * (0.007 + 0.011 * Math.max(0, z));
        ctx.globalAlpha = 1;
        ctx.lineCap = "round";
        // Two passes, each opaque so the rounded joins never double up: a channel in the globe's
        // own colour, then the line itself.
        for (const [style, pad] of [
          [palette.disc, R * 0.024],
          [palette.line, 0],
        ] as const) {
          ctx.strokeStyle = style;
          for (let s = 0; s < RING_STEPS; s++) {
            const [x0, y0, z0] = pts[s]!;
            const [x1, y1, z1] = pts[s + 1]!;
            ctx.lineWidth = width((z0 + z1) / 2) + pad;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.stroke();
          }
        }
        if (ring.bead !== null) {
          const [bx, by] = at(ring.bead);
          const r = Math.max(3, R * 0.032);
          ctx.fillStyle = palette.disc;
          ctx.beginPath();
          ctx.arc(bx, by, r + Math.max(1.5, R * 0.012), 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = palette.line;
          ctx.beginPath();
          ctx.arc(bx, by, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.lineCap = "butt";
      };

      // Back half: small and faint, one fill per colour.
      for (const tone of TONES) {
        ctx.fillStyle = palette[tone];
        ctx.globalAlpha = 0.16;
        ctx.beginPath();
        for (let i = 0; i < MONKEYS; i++) {
          if (depth[i]! >= 0 || toneOf(i) !== tone) continue;
          ctx.moveTo(xy[2 * i]! + dot * 0.6, xy[2 * i + 1]!);
          ctx.arc(xy[2 * i]!, xy[2 * i + 1]!, dot * 0.6, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      drawBack();
      // Front half: four depth buckets per colour.
      for (let b = 0; b < ALPHA.length; b++) {
        for (const tone of TONES) {
          ctx.fillStyle = palette[tone];
          ctx.globalAlpha = ALPHA[b]!;
          const r = dot * SCALE[b]!;
          ctx.beginPath();
          for (let i = 0; i < MONKEYS; i++) {
            const z = depth[i]!;
            if (z < 0 || Math.min(3, Math.floor(z * 4)) !== b || toneOf(i) !== tone) continue;
            ctx.moveTo(xy[2 * i]! + r, xy[2 * i + 1]!);
            ctx.arc(xy[2 * i]!, xy[2 * i + 1]!, r, 0, Math.PI * 2);
          }
          ctx.fill();
        }
      }
      drawFront();
      ctx.globalAlpha = 1;
    };

    const running = () =>
      onScreen &&
      document.visibilityState === "visible" &&
      (!reduce.matches || dragging || Math.abs(vel) > 0.01);
    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      if (!dragging) {
        if (Math.abs(vel) > 0.01) {
          yaw += vel * dt;
          vel *= Math.pow(0.05, dt);
        } else if (!reduce.matches) yaw += SPIN * dt;
      }
      draw(now);
      if (running() || growing(now)) schedule();
    };
    const schedule = () => {
      if (raf === 0 && onScreen && document.visibilityState === "visible") {
        prev = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    redraw.current = () => {
      draw(performance.now());
      schedule();
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      draw(performance.now());
    };

    const down = (e: PointerEvent) => {
      dragging = true;
      vel = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      lastT = performance.now();
      canvas.setPointerCapture(e.pointerId);
      schedule();
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const now = performance.now();
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      yaw += dx * 0.008;
      pitch = Math.min(0.5, Math.max(-1.1, pitch + dy * 0.006));
      vel = (dx * 0.008) / Math.max(0.016, (now - lastT) / 1000);
      lastX = e.clientX;
      lastY = e.clientY;
      lastT = now;
      if (raf === 0) draw(now);
    };
    const up = () => {
      dragging = false;
      if (reduce.matches || performance.now() - lastT > 80) vel = 0;
      schedule();
    };
    const onTheme = () => {
      palette = readPalette(canvas);
      draw(performance.now());
    };
    const onVisibility = () => schedule();

    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);
    const seen = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      schedule();
    });
    seen.observe(canvas);
    const theme = new MutationObserver(onTheme);
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style"],
    });
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    document.addEventListener("visibilitychange", onVisibility);
    reduce.addEventListener("change", onVisibility);
    resize();
    schedule();

    return () => {
      cancelAnimationFrame(raf);
      sizes.disconnect();
      seen.disconnect();
      theme.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      document.removeEventListener("visibilitychange", onVisibility);
      reduce.removeEventListener("change", onVisibility);
      redraw.current = () => {};
    };
  }, []);

  const beaten = counts ? counts.beaten + counts.tied / 2 : null;
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={
        beaten === null
          ? `${label}: no hour scored yet, so all 1,000 monkeys are still grey`
          : `${label} beats ${beatenText(beaten)} of its 1,000 monkeys`
      }
      className={`aspect-square w-full cursor-grab touch-pan-y select-none active:cursor-grabbing ${className}`}
    />
  );
}

/** What the colours on the globe mean, with the counts: read before or instead of the picture. */
export function GlobeLegend({ counts }: { counts: MonkeyCounts | null }) {
  if (counts === null)
    return (
      <p className="text-xs text-ink-3">
        No hour scored yet: every monkey stays grey until the first reveal.
      </p>
    );
  const items = [
    { swatch: "bg-brand", n: counts.beaten, text: "monkeys it beat" },
    { swatch: "bg-banana", n: counts.tied, text: "tied" },
    { swatch: "bg-bark", n: counts.lost, text: "monkeys that beat it" },
  ].filter((i) => i.n > 0 || i.swatch !== "bg-banana");
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-2">
      {items.map((i) => (
        <li key={i.text} className="inline-flex items-center gap-1.5">
          <span aria-hidden className={`size-2.5 rounded-full ${i.swatch}`} />
          <span className="font-mono text-ink tabular-nums">{i.n.toLocaleString("en-US")}</span>
          {i.text}
        </li>
      ))}
      <li className="inline-flex items-center gap-1.5">
        <span aria-hidden className="relative inline-block h-0.5 w-5 rounded-full bg-ink">
          <span className="absolute top-1/2 left-1/2 size-2 -translate-1/2 rounded-full bg-ink" />
        </span>
        the agent itself
      </li>
    </ul>
  );
}
