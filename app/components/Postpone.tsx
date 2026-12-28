"use client";

import { useState } from "react";
import { addDays, toDate } from "@/lib/dates";
import { canPostpone, previewPostpone, sessionFor } from "@/lib/program";
import { update } from "@/lib/store";
import type { AppData } from "@/lib/types";
import { kindColor } from "./SessionCard";

const WD = ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"];
const day = (iso: string) => { const d = toDate(iso); return `${WD[d.getUTCDay()]} ${d.getUTCDate()}`; };

/** « Pas en forme ? » : décale la séance du jour à demain, la semaine se recale. */
export default function Postpone({ data, date, today, startOpen, onCancel }: {
  data: AppData; date: string; today: string; startOpen?: boolean; onCancel?: () => void;
}) {
  const [open, setOpenRaw] = useState(!!startOpen);
  const setOpen = (v: boolean) => { setOpenRaw(v); if (!v) onCancel?.(); };
  const plan = sessionFor(data, date);

  if (plan.postponed) {
    return (
      <button className="btn small ghost block postpone-btn" onClick={() => update((d) => ({ ...d, postponed: (d.postponed ?? []).filter((x) => x !== date) }))}>
        Finalement je la fais : annuler le décalage
      </button>
    );
  }
  if (!canPostpone(data, date, today)) return null;
  const logged = data.sessions.some((s) => s.date === date && s.source !== "strava");
  if (logged) return null;

  if (!open) {
    return (
      <button className="btn small ghost block postpone-btn" onClick={() => setOpen(true)}>
        Pas en forme ? Décaler à demain
      </button>
    );
  }
  const prev = previewPostpone(data, date);
  const changed = prev ? prev.sessions.filter((s) => s.date >= date) : [];
  return (
    <div className="postpone">
      <div className="item-name">Décaler « {plan.title} » à demain ?</div>
      <p className="caption muted" style={{ margin: "4px 0 10px" }}>
        Aujourd&apos;hui devient un jour de récup. La suite de la semaine glisse d&apos;un jour ; les compétitions ne bougent pas.
      </p>
      <div className="postpone-list">
        {changed.map((s) => (
          <div key={s.date} className="postpone-row" style={{ ["--k" as string]: kindColor(s.kind) }}>
            <span className="postpone-day">{day(s.date)}</span>
            <span className="pday-bar" aria-hidden />
            <span style={{ minWidth: 0 }}>{s.postponed ? "Récup (séance décalée)" : s.title}</span>
          </div>
        ))}
      </div>
      {prev && prev.dropped.length > 0 && (
        <div className="notice warn" style={{ marginTop: 10 }}>
          La semaine est pleine : « {prev.dropped.map((x) => x.title).join(" », « ")} » saute pour garder de la récup.
        </div>
      )}
      <div className="grid2" style={{ marginTop: 12 }}>
        <button className="btn small ghost" onClick={() => setOpen(false)}>Annuler</button>
        <button className="btn small primary" onClick={() => { update((d) => ({ ...d, postponed: [...(d.postponed ?? []).filter((x) => x !== date), date] })); setOpen(false); }}>
          Décaler à {day(addDays(date, 1))}
        </button>
      </div>
    </div>
  );
}
