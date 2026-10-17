import { addDays, mondayOf } from "./dates";
import { BLOCKS, blockFor, weekSessions } from "./program";
import type { AppData } from "./types";

export type WeekMark = "held" | "joker" | "miss" | "now";

export interface WeekCheck {
  monday: string;
  planned: number;
  done: number;
  held: boolean;
}

export interface Streak {
  weeks: number;            // semaines d'affilée où le plan est tenu
  current: WeekCheck;       // semaine en cours
  jokerLeft: boolean;       // joker encore disponible dans le bloc en cours
  marks: { monday: string; mark: WeekMark }[]; // 8 dernières semaines, la plus récente à la fin
}

/** Une semaine est tenue quand chaque séance prévue (hors repos) a sa séance faite dans la semaine.
 *  Les jours de repos comptent comme tenus : ils font partie du plan. */
export function checkWeek(data: AppData, monday: string): WeekCheck {
  const planned = weekSessions(data, monday).filter((s) => s.kind !== "repos" && s.kind !== "competition").length;
  const sunday = addDays(monday, 6);
  // un jour compte s'il porte une séance validée ou une activité Strava
  const done = new Set(
    data.sessions.filter((s) => s.date >= monday && s.date <= sunday && s.kind !== "repos").map((s) => s.date),
  ).size;
  return { monday, planned, done: Math.min(done, planned), held: done >= planned };
}

/** Série de semaines tenues. Un joker par bloc : une semaine manquée ne casse pas la série. */
export function weeklyStreak(data: AppData, today: string): Streak {
  const start = BLOCKS[0].start;
  const thisMonday = mondayOf(today);
  const jokerUsed = new Set<string>();
  const marks: { monday: string; mark: WeekMark }[] = [];
  let weeks = 0;

  for (let m = mondayOf(start); m < thisMonday; m = addDays(m, 7)) {
    const w = checkWeek(data, m);
    const block = blockFor(m) ?? blockFor(addDays(m, 6));
    if (w.held) {
      weeks++;
      marks.push({ monday: m, mark: "held" });
    } else if (block && !jokerUsed.has(block.id)) {
      jokerUsed.add(block.id);
      weeks++;
      marks.push({ monday: m, mark: "joker" });
    } else {
      weeks = 0;
      marks.push({ monday: m, mark: "miss" });
    }
  }

  const current = checkWeek(data, thisMonday);
  if (current.held) weeks++;
  marks.push({ monday: thisMonday, mark: current.held ? "held" : "now" });

  const block = blockFor(today);
  return {
    weeks,
    current,
    jokerLeft: block ? !jokerUsed.has(block.id) : true,
    marks: marks.slice(-8),
  };
}
