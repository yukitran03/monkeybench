"use client";

import { useIsHydrated } from "@heroui/react";
import { useTheme } from "next-themes";
import { type KeyboardEvent, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { IconMoon, IconSun, IconTree } from "@/components/icons";
import { type Mode, XMAS_CLASS, XMAS_KEY, modeOf, settingsFor } from "@/lib/xmas";

const MODES = [
  { mode: "light", label: "Light", Icon: IconSun },
  { mode: "dark", label: "Dark", Icon: IconMoon },
  { mode: "christmas", label: "Christmas", Icon: IconTree },
] as const;

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

// The decorations are a class on <html>, put there before paint by XMAS_SCRIPT; this keeps the
// picker in step with it, in this tab and in the reader's other tabs.
const listeners = new Set<() => void>();

function setXmas(on: boolean, remember = true) {
  document.documentElement.classList.toggle(XMAS_CLASS, on);
  if (remember) {
    try {
      localStorage.setItem(XMAS_KEY, on ? "1" : "0");
    } catch {
      // Storage blocked: the choice lasts until the page is left.
    }
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === XMAS_KEY) setXmas(e.newValue === "1", false);
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const isXmas = () => document.documentElement.classList.contains(XMAS_CLASS);

/**
 * Light, dark or Christmas (the dark palette, decorated). The page cross-fades between them
 * unless motion is reduced. A radio group: arrow keys move the choice.
 */
export function ThemeSwitch({ className = "" }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const hydrated = useIsHydrated();
  const xmas = useSyncExternalStore(subscribe, isXmas, () => false);
  // Unknown until the stored choice is read, so the picker never flashes the wrong one.
  const current = hydrated ? modeOf(resolvedTheme, xmas) : null;

  const pick = (mode: Mode) => {
    const next = settingsFor(mode);
    const apply = () =>
      flushSync(() => {
        setXmas(next.xmas);
        setTheme(next.theme);
      });
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !document.startViewTransition) apply();
    else document.startViewTransition(apply);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = STEPS[e.key];
    if (!step || !current) return;
    e.preventDefault();
    const i = MODES.findIndex((m) => m.mode === current);
    const next = MODES[(i + step + MODES.length) % MODES.length];
    if (!next) return;
    pick(next.mode);
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-mode="${next.mode}"]`)?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      onKeyDown={onKeyDown}
      className={`items-center gap-0.5 rounded-full border border-line bg-wash p-0.5 ${
        hydrated ? "" : "invisible"
      } ${className}`}
    >
      {MODES.map(({ mode, label, Icon }) => {
        const on = current === mode;
        return (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label}
            title={label}
            data-mode={mode}
            tabIndex={on || (!current && mode === "light") ? 0 : -1}
            onClick={() => pick(mode)}
            className={`grid size-8 place-items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand ${
              on
                ? mode === "christmas"
                  ? "bg-[#D63A3A] text-white"
                  : "bg-brand text-accent-foreground"
                : "text-ink-3 hover:text-ink"
            }`}
          >
            <Icon className="size-4" />
          </button>
        );
      })}
    </div>
  );
}
