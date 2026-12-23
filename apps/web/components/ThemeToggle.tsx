"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { cx } from "@/lib/api";

export type ThemePreference = "light" | "dark" | "system";

const KEY = "prorouter-theme";
const THEME_EVENT = "prorouter-theme-change";

function readPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark" || saved === "system") return saved;
  } catch {
    /* private mode */
  }
  return "system";
}

function resolveEffectiveTheme(pref: ThemePreference): "light" | "dark" {
  if (pref === "light" || pref === "dark") return pref;
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "light";
}

function applyTheme(pref: ThemePreference) {
  const effective = resolveEffectiveTheme(pref);
  const root = document.documentElement;
  root.classList.toggle("light", effective === "light");
  root.classList.toggle("dark", effective === "dark");
}

/**
 * Accessible Light / Dark / System theme switcher with cross-instance sync
 * and pre-paint consistency.
 */
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [pref, setPref] = useState<ThemePreference>("system");

  useLayoutEffect(() => {
    const initial = readPreference();
    setPref(initial);
    applyTheme(initial);
  }, []);

  useEffect(() => {
    function onChange(e: Event) {
      const next = (e as CustomEvent<ThemePreference>).detail;
      if (next === "light" || next === "dark" || next === "system") {
        setPref(next);
        applyTheme(next);
      }
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => {
      if (readPreference() === "system") {
        applyTheme("system");
      }
    };
    window.addEventListener(THEME_EVENT, onChange);
    mq.addEventListener("change", onSystemChange);
    return () => {
      window.removeEventListener(THEME_EVENT, onChange);
      mq.removeEventListener("change", onSystemChange);
    };
  }, []);

  function selectPref(next: ThemePreference) {
    setPref(next);
    applyTheme(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* private mode */
    }
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: next }));
  }

  if (compact) {
    const cycle: Record<ThemePreference, ThemePreference> = {
      light: "dark",
      dark: "system",
      system: "light",
    };
    const next = cycle[pref];
    return (
      <button
        type="button"
        onClick={() => selectPref(next)}
        aria-label={`Theme: ${pref}. Switch to ${next} mode`}
        title={`Theme: ${pref} (click for ${next})`}
        className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md border border-line text-mut transition-colors duration-150 hover:bg-panel2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {pref === "dark" ? (
          <Moon className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        ) : pref === "light" ? (
          <Sun className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Monitor className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        )}
      </button>
    );
  }

  const options: Array<{ id: ThemePreference; label: string; icon: typeof Sun }> = [
    { id: "light", label: "Light", icon: Sun },
    { id: "dark", label: "Dark", icon: Moon },
    { id: "system", label: "System", icon: Monitor },
  ];

  return (
    <div
      role="group"
      aria-label="Color theme"
      className="inline-flex items-center rounded-md border border-line bg-ink2 p-0.5"
    >
      {options.map(({ id, label, icon: Icon }) => {
        const active = pref === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => selectPref(id)}
            aria-pressed={active}
            aria-label={`${label} theme`}
            title={`${label} theme`}
            className={cx(
              "inline-flex size-7 cursor-pointer items-center justify-center rounded-[5px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent",
              active ? "bg-panel text-fg shadow-xs border border-line" : "text-mut2 hover:text-fg",
            )}
          >
            <Icon className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
