"use client";

import { useEffect, useState } from "react";

const THEMES = [
  { id: "claro", label: "☀ Claro", sample: "#16a34a" },
  { id: "oscuro", label: "🌙 Oscuro", sample: "#22c55e" },
  { id: "oceano", label: "🌊 Océano", sample: "#0284c7" },
  { id: "violeta", label: "🟣 Violeta", sample: "#7c3aed" },
] as const;

type ThemeId = (typeof THEMES)[number]["id"];

export default function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeId>("claro");

  useEffect(() => {
    const saved = (localStorage.getItem("rehoapp-theme") as ThemeId | null) ?? "claro";
    const valid = THEMES.some((t) => t.id === saved) ? saved : "claro";
    setTheme(valid);
    document.documentElement.dataset.theme = valid;
  }, []);

  function cycle() {
    const idx = THEMES.findIndex((t) => t.id === theme);
    const next = THEMES[(idx + 1) % THEMES.length];
    setTheme(next.id);
    document.documentElement.dataset.theme = next.id;
    localStorage.setItem("rehoapp-theme", next.id);
  }

  const current = THEMES.find((t) => t.id === theme) ?? THEMES[0];

  return (
    <button
      onClick={cycle}
      title="Cambiar color del tema"
      className="btn3d mx-4 mb-3 flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
    >
      <span>{current.label}</span>
      <span className="flex items-center gap-1.5">
        <span className="h-3.5 w-3.5 rounded-full border border-white/40" style={{ background: current.sample }} />
        <span className="text-[10px] uppercase tracking-wider text-slate-300">Tema ↻</span>
      </span>
    </button>
  );
}
