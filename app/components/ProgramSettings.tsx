"use client";

import { update } from "@/lib/store";
import type { AppData, Category } from "@/lib/types";
import { TEST_COMP_DATE, TEST_COMP_NAME } from "@/lib/program";

const DEFAULTS: Record<Category, { dbKg: number; sandbagKg: number }> = {
  ATHX: { dbKg: 20, sandbagKg: 50 },
  PRO: { dbKg: 22.5, sandbagKg: 70 },
};

/** Réglages qui pilotent le programme : catégorie, charges imposées, dates des compétitions. */
export default function ProgramSettings({ data }: { data: AppData }) {
  const set = <K extends keyof AppData["settings"]>(k: K, v: AppData["settings"][K]) =>
    update((d) => ({ ...d, settings: { ...d.settings, [k]: v } }));

  return (
    <div className="card stack">
      <div className="seg" role="tablist" aria-label="Catégorie">
        {(["ATHX", "PRO"] as Category[]).map((c) => (
          <button key={c} className={data.settings.category === c ? "on" : ""}
            onClick={() => update((d) => ({ ...d, settings: { ...d.settings, category: c, ...DEFAULTS[c] } }))}>
            Individual {c}
          </button>
        ))}
      </div>
      <div className="grid2">
        <label className="field">
          <span>Haltères Metcon X (kg)</span>
          <input className="input" inputMode="decimal" value={data.settings.dbKg}
            onChange={(e) => set("dbKg", Number(e.target.value.replace(",", ".")) || 0)} />
        </label>
        <label className="field">
          <span>Sandbag (kg)</span>
          <input className="input" inputMode="decimal" value={data.settings.sandbagKg}
            onChange={(e) => set("sandbagKg", Number(e.target.value.replace(",", ".")) || 0)} />
        </label>
      </div>
      <div className="field">
        <span>Compétition test avant Madrid</span>
        <div className="seg" role="tablist" aria-label="Compétition test">
          {([
            { k: "bruxelles", l: "Bruxelles", d: TEST_COMP_DATE.bruxelles },
            { k: "paris", l: "Paris", d: TEST_COMP_DATE.paris },
            { k: "aucune", l: "Aucune" },
          ] as const).map((o) => (
            <button key={o.k} className={(data.settings.testComp ?? "bruxelles") === o.k ? "on" : ""}
              onClick={() => update((d) => ({ ...d, settings: { ...d.settings, testComp: o.k, testDate: "d" in o ? o.d : d.settings.testDate } }))}>
              {o.l}
            </button>
          ))}
        </div>
        <span className="caption faint" style={{ marginTop: 6 }}>
          {(data.settings.testComp ?? "bruxelles") === "aucune"
            ? "Programme construit uniquement vers Madrid : un bloc de volume en plus, pas d'affûtage intermédiaire."
            : "Les blocs se recalent tout seuls : spécifique et affûtage avant la compétition test, récup, puis Madrid."}
        </span>
      </div>
      <div className="grid2">
        {(data.settings.testComp ?? "bruxelles") !== "aucune" && (
          <label className="field">
            <span>ATHX {TEST_COMP_NAME[(data.settings.testComp ?? "bruxelles") as "bruxelles" | "paris"]}</span>
            <input className="input" type="date" value={data.settings.testDate ?? ""}
              onChange={(e) => e.target.value && set("testDate", e.target.value)} />
          </label>
        )}
        <label className="field">
          <span>ATHX Madrid</span>
          <input className="input" type="date" value={data.settings.madridDate}
            onChange={(e) => e.target.value && set("madridDate", e.target.value)} />
        </label>
      </div>
    </div>
  );
}
