"use client";

import { Switch, useIsHydrated } from "@heroui/react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { flushSync } from "react-dom";

/** Dark mode on or off. The page cross-fades between themes unless motion is reduced. */
export function ThemeSwitch() {
  const { resolvedTheme, setTheme } = useTheme();
  const hydrated = useIsHydrated();
  const isDark = hydrated && resolvedTheme === "dark";

  const change = (on: boolean) => {
    const apply = () => flushSync(() => setTheme(on ? "dark" : "light"));
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !document.startViewTransition) apply();
    else document.startViewTransition(apply);
  };

  return (
    <Switch
      // Hidden until the stored theme is known, so it never flashes the wrong state.
      className={`min-h-11 justify-center ${hydrated ? "" : "invisible"}`}
      isSelected={isDark}
      onChange={change}
      aria-label="Dark mode"
    >
      <Switch.Content>
        <Switch.Control>
          <Switch.Thumb>
            <Switch.Icon>
              {isDark ? (
                <Moon aria-hidden className="size-3" />
              ) : (
                <Sun aria-hidden className="size-3" />
              )}
            </Switch.Icon>
          </Switch.Thumb>
        </Switch.Control>
      </Switch.Content>
    </Switch>
  );
}
