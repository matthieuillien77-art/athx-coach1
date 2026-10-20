import Link from "next/link";
import { diffDays } from "@/lib/dates";
import { BLOCKS, blockFor, daysUntil, PROGRAM_START, progressInProgram, testComp } from "@/lib/program";
import type { AppData } from "@/lib/types";
import { IconChevron } from "./Icons";
import { KIND_LABEL, KIND_ORDER, kindColor } from "./SessionCard";

/** Avancement du programme Paris → Madrid : blocs, compte à rebours, légende des couleurs. */
export default function ProgramProgress({ data, today }: { data: AppData; today: string }) {
  const current = blockFor(today);
  const totalDays = diffDays(BLOCKS[0].start, BLOCKS[BLOCKS.length - 1].end) + 1;
  const t = testComp(data);
  const test = t ? daysUntil(today, t.date) : null;
  const madrid = daysUntil(today, data.settings.madridDate);
  const dm = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }).replace(".", "");
  return (
    <Link href="/programme" className="card prog-overview">
      <div className="between" style={{ gap: 10 }}>
        <span className="muted" style={{ fontSize: 14, minWidth: 0 }}>
          {current ? current.name : today < PROGRAM_START ? "Démarrage mercredi 21 octobre" : "Programme terminé"}
        </span>
        <span className="row" style={{ gap: 4, flex: "none" }}>
          <span className="num" style={{ fontSize: 22 }}>{Math.round(progressInProgram(today) * 100)} %</span>
          <IconChevron size={16} />
        </span>
      </div>
      <div className="timeline" aria-hidden>
        {BLOCKS.map((b) => {
          const w = ((diffDays(b.start, b.end) + 1) / totalDays) * 100;
          const cls = today > b.end ? "past" : b === current ? "now" : "";
          return <div key={b.id} className={cls} style={{ width: `${w}%` }} />;
        })}
      </div>
      <div className="between faint" style={{ fontSize: 12, marginTop: 6 }}>
        <span>21 oct</span>{t && <span>{t.name} {dm(t.date)}</span>}<span>Madrid {dm(data.settings.madridDate)}</span>
      </div>
      <div className="countdown">
        {t && test !== null && <div className={test <= 30 ? "hot" : ""}><b>J−{test}</b><span>{t.name}</span></div>}
        <div className={madrid <= 30 ? "hot" : ""} style={t ? undefined : { gridColumn: "1 / -1" }}><b>J−{madrid}</b><span>Madrid</span></div>
      </div>
      <div className="legend">
        {KIND_ORDER.map((k) => (
          <span key={k}><span className="kind-dot" style={{ background: kindColor(k) }} />{KIND_LABEL[k]}</span>
        ))}
      </div>
    </Link>
  );
}
