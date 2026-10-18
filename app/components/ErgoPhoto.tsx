"use client";

import { useRef, useState } from "react";
import type { ErgoResult } from "@/lib/coach-schemas";
import type { PlanItem } from "@/lib/program";
import { IconCamera } from "./Icons";
import { shrink } from "./PhotoPicker";

/** Photo de l'écran de l'ergo juste après l'effort : le coach lit les chiffres et les note dans la séance. */
export default function ErgoPhoto({ item, onResult, block }: { item: PlanItem; onResult: (resume: string) => void; block?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);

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
      if (!r.ok) throw new Error(j.error ?? "Le coach n'a pas pu lire la photo.");
      const res = j.result as ErgoResult;
      if (!res.lisible) { setMsg({ text: res.resume || "Écran illisible, reprends la photo de plus près.", err: true }); return; }
      onResult(res.resume);
      setMsg({ text: `Noté : ${res.resume}` });
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Erreur", err: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 6 }}>
      <button type="button" className={`btn small ${block ? "block" : ""}`} onClick={() => input.current?.click()} disabled={busy}>
        <IconCamera size={18} /> {busy ? "Lecture de l'écran…" : "Photo de l'écran"}
      </button>
      <input ref={input} type="file" accept="image/*" capture="environment" hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void send(f); e.target.value = ""; }} />
      {msg && <div className={`caption ${msg.err ? "" : "muted"}`} style={msg.err ? { color: "var(--danger)" } : undefined}>{msg.text}</div>}
    </div>
  );
}
