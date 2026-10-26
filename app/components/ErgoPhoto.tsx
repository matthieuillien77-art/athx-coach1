"use client";

import { useRef, useState } from "react";
import type { ErgoResult } from "@/lib/coach-schemas";
import type { PlanItem } from "@/lib/program";
import { IconCamera } from "./Icons";
import { shrink } from "./PhotoPicker";

const secs = (t: string) => {
  const m = t.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,]\d)?$/) ?? t.trim().match(/^()(\d+)$/);
  if (!m) return undefined;
  const h = Number(m[1] || 0), mn = Number(m[2] || 0), s = Number(m[3] ?? 0);
  return m[3] === undefined ? mn * 60 : h * 3600 + mn * 60 + s;
};

/** Résultat d'un ergo (rameur, SkiErg, BikeErg) : photo de l'écran lue par le coach, ou saisie à la main. */
export default function ErgoPhoto({ item, onResult, block }: {
  item: PlanItem; onResult: (resume: string, timeS?: number) => void; block?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const [f, setF] = useState({ dist: "", time: "", split: "", watts: "", cal: "", spm: "" });

  async function send(file: File) {
    setBusy(true); setMsg(null);
    try {
      const p = await shrink(file);
      const r = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "ergo",
          text: `Photo de l'écran après : ${item.name} (${item.detail}).`,
          images: [{ mediaType: p.mediaType, data: p.data }],
          context: { exercice: item.name, prevu: item.detail },
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "Photo illisible.");
      const res = j.result as ErgoResult;
      if (!res.lisible) { setMsg({ text: res.resume || "Écran illisible.", err: true }); return; }
      onResult(res.resume);
      setMsg({ text: res.resume });
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Erreur", err: true });
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const parts = [
      f.dist && `${f.dist} m`,
      f.time && f.time,
      f.split && `${f.split}/500 m`,
      f.watts && `${f.watts} W`,
      f.cal && `${f.cal} cal`,
      f.spm && `${f.spm} cps/min`,
    ].filter(Boolean) as string[];
    if (!parts.length) return;
    const text = parts.join(" · ");
    onResult(text, f.time ? secs(f.time) : undefined);
    setMsg({ text });
    setManual(false);
  }

  const field = (k: keyof typeof f, label: string, mode: "numeric" | "decimal" | "text", ph: string) => (
    <label className="field">
      <span>{label}</span>
      <input className="input" inputMode={mode} placeholder={ph} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );

  return (
    <div className="stack" style={{ gap: 6, flex: block ? undefined : "1 1 auto" }}>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <button type="button" className={`btn small ${block ? "" : ""}`} style={block ? { flex: 1 } : undefined} onClick={() => input.current?.click()} disabled={busy}>
          <IconCamera size={18} /> {busy ? "Lecture…" : "Photo de l'écran"}
        </button>
        <button type="button" className={`btn small ${manual ? "primary" : ""}`} style={block ? { flex: 1 } : undefined} onClick={() => setManual((v) => !v)}>
          Saisir
        </button>
      </div>
      <input ref={input} type="file" accept="image/*" capture="environment" hidden
        onChange={(e) => { const file = e.target.files?.[0]; if (file) void send(file); e.target.value = ""; }} />
      {manual && (
        <div className="ergo-form">
          <div className="grid2">
            {field("dist", "Distance (m)", "numeric", "2500")}
            {field("time", "Temps", "text", "12:00")}
            {field("split", "Moy. /500 m", "text", "2:05")}
            {field("watts", "Watts moy.", "numeric", "220")}
            {field("cal", "Calories", "numeric", "180")}
            {field("spm", "Cadence", "numeric", "30")}
          </div>
          <button type="button" className="btn small primary block" style={{ marginTop: 8 }} onClick={save}>Enregistrer</button>
        </div>
      )}
      {msg && <div className={`caption ${msg.err ? "" : "muted"}`} style={msg.err ? { color: "var(--danger)" } : undefined}>{msg.text}</div>}
    </div>
  );
}
