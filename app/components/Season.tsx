"use client";

import Link from "next/link";
import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { diffDays } from "@/lib/dates";
import { BLOCKS, blockFor, daysUntil, PROGRAM_START, progressInProgram, testComp } from "@/lib/program";
import type { AppData } from "@/lib/types";

gsap.registerPlugin(useGSAP);

const W = 400;
const GAP = 2;
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const fmtDay = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`);
  return `${JOURS[d.getDay()]} ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`;
};
const fmtShort = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }).replace(".", "");

/**
 * Le moment fort de l'accueil : les jours avant la prochaine compétition, en très grand,
 * puis la règle de la saison qui se remplit jusqu'à aujourd'hui (une seule fois, quand elle entre à l'écran).
 */
export default function Season({ data, today, hideCount }: { data: AppData; today: string; hideCount?: boolean }) {
  const root = useRef<HTMLElement>(null);
  const start = BLOCKS[0].start;
  const total = diffDays(start, BLOCKS[BLOCKS.length - 1].end) + 1;
  const elapsed = Math.max(0, Math.min(total, diffDays(start, today)));
  const t = testComp(data);
  const madridDate = data.settings.madridDate;
  const next = t && today <= t.date ? { name: t.name, date: t.date } : { name: "Madrid", date: madridDate };
  const days = daysUntil(today, next.date);
  const madridIn = daysUntil(today, madridDate);
  const current = blockFor(today);
  const nextBlock = current ? BLOCKS[BLOCKS.indexOf(current) + 1] : undefined;
  const pct = Math.round(progressInProgram(today) * 100);

  // segments de la règle
  let x = 0, day = 0;
  const segs = BLOCKS.map((b) => {
    const d = diffDays(b.start, b.end) + 1;
    const w = (d / total) * W;
    const done = Math.max(0, Math.min(d, elapsed - day)) / d * (w - GAP);
    const s = { id: b.id, x, w: w - GAP, done, comp: b.type === "affutage" ? b.end : null };
    x += w; day += d;
    return s;
  });
  const nowX = (elapsed / total) * W;
  const compLabel = (iso: string) => (t && iso >= t.date && diffDays(t.date, iso) < 7 ? `${t.name}, ${fmtShort(t.date)}` : iso >= madridDate || diffDays(iso, madridDate) < 7 ? `Madrid, ${fmtShort(madridDate)}` : fmtShort(iso));

  useGSAP(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const fills = gsap.utils.toArray<SVGRectElement>(".seg.done", root.current);
      const now = root.current?.querySelector(".now");
      gsap.set(fills, { attr: { width: 0 } });
      gsap.set(now ?? [], { autoAlpha: 0 });
      const io = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const tl = gsap.timeline({ defaults: { ease: "power2.out" } });
        fills.forEach((r) => tl.to(r, { attr: { width: Number(r.dataset.w) }, duration: 0.45 }, ">-0.05"));
        if (now) tl.to(now, { autoAlpha: 1, duration: 0.3 });
      }, { threshold: 0.5 });
      if (root.current) io.observe(root.current);
      return () => io.disconnect();
    });
  }, { scope: root });

  if (today < PROGRAM_START) return null;

  return (
    <section ref={root} className="season2" aria-labelledby="season-title">
      <h2 id="season-title" className="sr-only">Où tu en es dans la saison</h2>
      {!hideCount && (
        <div className="count2">
          <span className="big" aria-hidden>{days}</span>
          <p><strong>{days === 1 ? "jour" : "jours"} avant {next.name}</strong>le {fmtDay(next.date)}</p>
        </div>
      )}
      <p className="sr-only">Il reste {days} jours avant {next.name}{next.name !== "Madrid" ? ` et ${madridIn} jours avant Madrid` : ""}.</p>
      <div className="ruler2" aria-hidden>
        <svg viewBox={`0 0 ${W} 74`}>
          {segs.map((s) => (
            <g key={s.id}>
              <rect className="seg" x={s.x} y={26} width={s.w} height={10} rx={1} />
              {s.done > 0 && <rect className="seg done" x={s.x} y={26} width={s.done} height={10} rx={1} data-w={s.done} />}
              {s.comp && <>
                <rect className="comp" x={s.x + s.w - 1} y={18} width={2} height={26} />
                <text className="strong" x={s.x + s.w} y={60} textAnchor="end">{compLabel(s.comp)}</text>
              </>}
            </g>
          ))}
          <g className="now">
            <line x1={nowX} x2={nowX} y1={12} y2={44} />
            <text x={Math.max(30, Math.min(W - 30, nowX))} y={8} textAnchor="middle">aujourd&apos;hui</text>
          </g>
          <text x={0} y={60}>{fmtShort(start)}</text>
        </svg>
      </div>
      <p className="note">
        Tu as fait {pct} % de la saison.
        {current && <> {current.name} jusqu&apos;au {fmtShort(current.end)}{nextBlock ? <>, puis {nextBlock.name.toLowerCase()}.</> : "."}</>}
        {next.name !== "Madrid" && <> Madrid est dans {madridIn} jours.</>}
        {" "}<Link href="/programme">Voir le programme</Link>
      </p>
    </section>
  );
}
