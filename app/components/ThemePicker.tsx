"use client";

import { useEffect, useState } from "react";
import { PALETTES, readTheme, saveTheme, type Mode, type PaletteId } from "@/lib/theme";
import { IconCheck } from "./Icons";

const MODES: { id: Mode; label: string }[] = [
  { id: "auto", label: "Comme le téléphone" },
  { id: "light", label: "Clair" },
  { id: "dark", label: "Sombre" },
];

/** Réglages › Couleurs : le thème change tout de suite, pour essayer avant de garder. */
export default function ThemePicker() {
  const [palette, setPalette] = useState<PaletteId | null>(null);
  const [mode, setMode] = useState<Mode>("auto");

  useEffect(() => {
    const t = readTheme();
    setPalette(t.palette);
    setMode(t.mode);
  }, []);

  const choose = (p: PaletteId, m: Mode) => { setPalette(p); setMode(m); saveTheme(p, m); };

  return (
    <div className="theme-pick">
      <p className="muted theme-roles">
        Trois couleurs par thème, en clair et en sombre. Touche un thème : l&apos;appli change tout de suite, tu peux en essayer plusieurs avant de garder.
      </p>
      <div role="radiogroup" aria-label="Thème de couleurs" className="theme-list">
        {PALETTES.map((p) => {
          const on = palette === p.id;
          return (
            <button key={p.id} type="button" role="radio" aria-checked={on} className={`theme-row ${on ? "on" : ""}`}
              onClick={() => choose(p.id, mode)}>
              <span className="theme-sw" aria-hidden>
                {p.swatch.map((c) => <i key={c} style={{ background: c }} />)}
              </span>
              <span className="theme-name">{p.name}{p.id === "saphir" ? " · d'origine" : ""}</span>
              <span className="theme-on" aria-hidden>{on && <IconCheck size={18} />}</span>
            </button>
          );
        })}
      </div>
      <div className="theme-mode" role="radiogroup" aria-label="Apparence">
        {MODES.map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} className={mode === m.id ? "on" : ""}
            onClick={() => choose(palette ?? "saphir", m.id)}>
            {m.label}
          </button>
        ))}
      </div>
    </div>
  );
}
