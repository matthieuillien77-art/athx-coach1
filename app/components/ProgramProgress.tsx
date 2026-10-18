import Link from "next/link";
import { diffDays } from "@/lib/dates";
import { BLOCKS, blockFor, daysUntil, progressInProgram } from "@/lib/program";
import type { AppData } from "@/lib/types";
import { IconChevron } from "./Icons";
import { KIND_LABEL, KIND_ORDER, kindColor } from "./SessionCard";

/** Avancement du programme Paris → Madrid : blocs, compte à rebours, légende des couleurs. */
export default function ProgramProgress({ data, today }: { data: AppData; today: string }) {
  const current = blockFor(today);
  const totalDays = diffDays(BLOCKS[0].start, BLOCKS[BLOCKS.length - 1].end) + 1;
  const paris = daysUntil(today, data.settings.parisDate);
  const madrid = daysUntil(today, data.settings.madridDate);
  return (
    <Link href="/programme" className="card prog-overview">
      <div className="between" style={{ gap: 10 }}>
        <span className="muted" style={{ fontSize: 14, minWidth: 0 }}>
          {current ? current.name : today < BLOCKS[0].start ? "Démarrage lundi 19 octobre" : "Programme terminé"}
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
        <span>19 oct</span><span>Paris 14 fév</span><span>Madrid mai</span>
      </div>
      <div className="countdown">
        <div className={paris <= 30 ? "hot" : ""}><b>J−{paris}</b><span>Paris</span></div>
        <div><b>J−{madrid}</b><span>Madrid</span></div>
      </div>
      <div className="legend">
        {KIND_ORDER.map((k) => (
          <span key={k}><span className="kind-dot" style={{ background: kindColor(k) }} />{KIND_LABEL[k]}</span>
        ))}
      </div>
    </Link>
  );
}
