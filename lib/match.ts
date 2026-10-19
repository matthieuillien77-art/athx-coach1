// Analyse d'un match de foot à partir des flux Strava seconde par seconde
// (temps, distance, vitesse lissée, FC, en mouvement).

export interface MatchHalf { min: number; km: number; avgHr?: number }

export interface MatchAnalysis {
  v: 1;
  km: number;
  activeMin: number;        // temps réellement en mouvement
  totalMin: number;         // du début à la fin de l'enregistrement
  halves: MatchHalf[];      // périodes de jeu séparées par une pause (mi-temps, sortie)
  topKmh: number;           // vitesse de pointe (filtrée des pics GPS)
  sprints: number;          // efforts au-dessus de 18 km/h
  hiKm: number;             // distance au-dessus de 14 km/h
  bands: { marche: number; trot: number; course: number; sprint: number }; // km par allure
  mPerMin: number;          // mètres par minute active
  avgHr?: number;
  maxHr?: number;
  zones?: number[];         // % du temps en Z1..Z5 (FC max)
}

export interface Streams { time: number[]; distance?: number[]; velocity?: number[]; hr?: number[]; moving?: boolean[] }

const SPRINT = 18 / 3.6, FAST = 14 / 3.6, TROT = 7 / 3.6;

export function analyzeMatch(s: Streams, fcMax: number): MatchAnalysis | null {
  const n = s.time.length;
  if (n < 30) return null;
  const t = s.time, d = s.distance ?? [], v = s.velocity ?? [], hr = s.hr ?? [], mv = s.moving ?? [];
  const bands = { marche: 0, trot: 0, course: 0, sprint: 0 };
  let active = 0, hrSum = 0, hrT = 0, maxHr = 0;
  const zoneT = [0, 0, 0, 0, 0];
  const segs: { start: number; end: number; m: number; hrSum: number; hrT: number }[] = [];
  let seg = { start: t[0], end: t[0], m: 0, hrSum: 0, hrT: 0 };
  let still = 0;
  for (let i = 1; i < n; i++) {
    const dt = t[i] - t[i - 1];
    const dd = d.length ? Math.max(0, d[i] - d[i - 1]) : 0;
    const speed = v[i] ?? (dt ? dd / dt : 0);
    // une coupure longue (montre en pause, mi-temps) ferme la période de jeu
    if (dt > 120) { segs.push(seg); seg = { start: t[i], end: t[i], m: 0, hrSum: 0, hrT: 0 }; still = 0; continue; }
    if (mv.length ? !mv[i] : speed < 0.3) still += dt; else still = 0;
    if (still > 180 && seg.m > 300) { segs.push(seg); seg = { start: t[i], end: t[i], m: 0, hrSum: 0, hrT: 0 }; still = 0; }
    const moving = mv.length ? mv[i] : speed >= 0.3;
    if (moving) active += dt;
    seg.end = t[i];
    seg.m += dd;
    if (speed >= SPRINT) bands.sprint += dd; else if (speed >= FAST) bands.course += dd; else if (speed >= TROT) bands.trot += dd; else bands.marche += dd;
    if (hr[i]) {
      hrSum += hr[i] * dt; hrT += dt; seg.hrSum += hr[i] * dt; seg.hrT += dt;
      maxHr = Math.max(maxHr, hr[i]);
      const r = hr[i] / fcMax;
      zoneT[r < 0.6 ? 0 : r < 0.7 ? 1 : r < 0.8 ? 2 : r < 0.9 ? 3 : 4] += dt;
    }
  }
  segs.push(seg);
  // vitesse de pointe : on ignore les pics isolés (le point voisin doit suivre)
  let top = 0;
  for (let i = 1; i < v.length - 1; i++) {
    const a = Math.min(v[i], Math.max(v[i - 1], v[i + 1]));
    if (a > top && a < 11) top = a;
  }
  // sprints : passage au-dessus de 18 km/h après au moins 3 s sous 14 km/h
  let sprints = 0, armed = true, slowSince = t[0];
  for (let i = 0; i < v.length; i++) {
    if (v[i] >= SPRINT && armed) { sprints++; armed = false; }
    if (v[i] < FAST) { if (!armed && t[i] - slowSince >= 3) armed = true; } else slowSince = t[i];
    if (v[i] >= FAST) slowSince = t[i];
  }
  const km = (d.length ? d[d.length - 1] : bands.marche + bands.trot + bands.course + bands.sprint) / 1000;
  const halves = segs.filter((g) => g.end - g.start >= 6 * 60)
    .map((g) => ({ min: Math.round((g.end - g.start) / 60), km: Math.round(g.m / 100) / 10, avgHr: g.hrT ? Math.round(g.hrSum / g.hrT) : undefined }));
  const r1 = (x: number) => Math.round(x * 10) / 10;
  return {
    v: 1,
    km: r1(km),
    activeMin: Math.round(active / 60),
    totalMin: Math.round((t[n - 1] - t[0]) / 60),
    halves,
    topKmh: r1(top * 3.6),
    sprints,
    hiKm: r1((bands.course + bands.sprint) / 1000),
    bands: { marche: r1(bands.marche / 1000), trot: r1(bands.trot / 1000), course: r1(bands.course / 1000), sprint: r1(bands.sprint / 1000) },
    mPerMin: active ? Math.round((km * 1000) / (active / 60)) : 0,
    avgHr: hrT ? Math.round(hrSum / hrT) : undefined,
    maxHr: maxHr || undefined,
    zones: hrT ? zoneT.map((z) => Math.round((z / hrT) * 100)) : undefined,
  };
}
