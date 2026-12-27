"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

export type ThemePreference = "system" | "light" | "dark";
type ResolvedTheme = "light" | "dark";

interface ThemeContextValue {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setPreference: (next: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  preference: "dark",
  resolved: "dark",
  setPreference: () => {},
});

function resolveTheme(pref: ThemePreference): ResolvedTheme {
  if (pref === "light" || pref === "dark") return pref;
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPrefState] = useState<ThemePreference>("dark");
  const [resolved, setResolved] = useState<ResolvedTheme>("dark");

  useEffect(() => {
    const stored = (localStorage.getItem("tracerail-theme") as ThemePreference | null) || "dark";
    const valid: ThemePreference =
      stored === "light" || stored === "dark" || stored === "system" ? stored : "dark";
    const res = resolveTheme(valid);
    document.documentElement.setAttribute("data-theme", res);
    const id = setTimeout(() => {
      setPrefState(valid);
      setResolved(res);
    }, 0);

    const media = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => {
      const current = (localStorage.getItem("tracerail-theme") as ThemePreference | null) || "dark";
      if (current === "system") {
        const nextRes = resolveTheme("system");
        setResolved(nextRes);
        document.documentElement.setAttribute("data-theme", nextRes);
      }
    };
    media.addEventListener("change", onChange);
    return () => {
      clearTimeout(id);
      media.removeEventListener("change", onChange);
    };
  }, []);

  const setPreference = (next: ThemePreference) => {
    localStorage.setItem("tracerail-theme", next);
    const res = resolveTheme(next);
    setPrefState(next);
    setResolved(res);
    document.documentElement.setAttribute("data-theme", res);
  };

  return (
    <ThemeContext.Provider value={{ preference, resolved, setPreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeSwitcher({ className }: { className?: string }) {
  const { preference, setPreference } = useTheme();
  const options: { id: ThemePreference; label: string; icon: React.ReactNode }[] = [
    { id: "system", label: "System", icon: <Monitor className="h-3.5 w-3.5" /> },
    { id: "light", label: "Light", icon: <Sun className="h-3.5 w-3.5" /> },
    { id: "dark", label: "Dark", icon: <Moon className="h-3.5 w-3.5" /> },
  ];

  return (
    <div
      role="radiogroup"
      aria-label="Color theme"
      className={cn(
        "inline-flex items-center rounded-full border border-[var(--border-100)] bg-[var(--bg-200)] p-1",
        className
      )}
    >
      {options.map((opt) => {
        const active = preference === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`${opt.label} theme`}
            onClick={() => setPreference(opt.id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              active
                ? "bg-[var(--bg-300)] text-[var(--fg-200)] border border-[var(--border-100)]"
                : "text-[var(--fg-300)] hover:text-[var(--fg-100)] border border-transparent"
            )}
          >
            {opt.icon}
            <span className="hidden sm:inline">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
