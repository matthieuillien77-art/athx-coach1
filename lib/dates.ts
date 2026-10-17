// Dates manipulées en chaînes "AAAA-MM-JJ" (heure locale), calculs à midi UTC
// pour éviter les décalages liés aux changements d'heure.

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function toDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

export function toISO(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number): string {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
}

export function diffDays(a: string, b: string): number {
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86_400_000);
}

/** 1 = lundi … 7 = dimanche */
export function weekday(iso: string): number {
  const d = toDate(iso).getUTCDay();
  return d === 0 ? 7 : d;
}

export function mondayOf(iso: string): string {
  return addDays(iso, 1 - weekday(iso));
}

const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const MOIS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

const MOIS_COURT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export function formatLong(iso: string): string {
  const d = toDate(iso);
  return `${JOURS[weekday(iso) - 1]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`;
}

export function formatShort(iso: string): string {
  const d = toDate(iso);
  return `${d.getUTCDate()} ${MOIS_COURT[d.getUTCMonth()]}`;
}

export function dayName(iso: string): string {
  return JOURS[weekday(iso) - 1];
}
