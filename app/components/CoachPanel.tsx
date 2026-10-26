"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { buildCoachContext } from "@/lib/coach-context";
import type { IdeeResult, QuestionResult, SeanceResult } from "@/lib/coach-schemas";
import { formatLong, formatShort } from "@/lib/dates";
import { sessionFor } from "@/lib/program";
import { uid, update, useData } from "@/lib/store";
import type { CoachEntry, CoachMode, SessionLog } from "@/lib/types";
import { useQueryParam, useToday } from "@/lib/useToday";
import DictationButton from "./DictationButton";
import PhotoPicker, { type Photo } from "./PhotoPicker";
import { IconCheck } from "./Icons";
import TopBar from "./TopBar";
import { autoLinkStrava } from "@/lib/strava-link";

const MODES: { id: CoachMode; label: string; hint: string; placeholder: string }[] = [
  {
    id: "seance",
    label: "Ma séance",
    hint: "Raconte ce que tu as fait : le coach la structure et la compare au plan.",
    placeholder: "Ex. : squat 5 séries de 3 à 135, j'ai raté la dernière. Puis 3 fois 20 sandbag squats, pas de gainage. Une heure, assez dur, petite gêne au genou droit.",
  },
  {
    id: "idee",
    label: "Mon idée",
    hint: "Propose la séance que tu aimerais faire : le coach dit si elle est pertinente et l'ajuste.",
    placeholder: "Ex. : demain j'aimerais faire un gros Hyrox complet à fond plutôt que les intervalles prévus.",
  },
  {
    id: "question",
    label: "Question",
    hint: "Une question sur ta prépa, ta récup, la stratégie le jour J…",
    placeholder: "Ex. : comment je gère mon allure sur le 3 km pour garder du jus au ski ?",
  },
];

/** Une couleur par mode : séance (rouge force), idée (violet), question (bleu). */
const MODE_COLOR = { seance: "var(--k-force)", idee: "var(--k-test)", question: "var(--k-endurance)" } as const;

const VERDICT = {
  conforme: { label: "Conforme au plan", color: "var(--accent)" },
  proche: { label: "Proche du plan", color: "var(--test)" },
  ecart: { label: "Écart au plan", color: "var(--danger)" },
  oui: { label: "Bonne idée", color: "var(--accent)" },
  oui_avec_ajustements: { label: "Oui, avec ajustements", color: "var(--test)" },
  non: { label: "Pas maintenant", color: "var(--danger)" },
} as const;

/**
 * Le coach : raconter sa séance, proposer une autre séance, poser une question.
 * Page à part (/coach) ou intégré dans l'onglet Séance (`embedded`).
 */
export default function CoachPanel({ embedded, initialMode, initialDate }: { embedded?: boolean; initialMode?: CoachMode; initialDate?: string } = {}) {
  const data = useData();
  const today = useToday();
  const qModeParam = useQueryParam("mode") as CoachMode | null;
  const qDateParam = useQueryParam("date");
  const qMode = embedded ? initialMode ?? null : qModeParam;
  const qDate = embedded ? initialDate ?? null : qDateParam;
  const qPhoto = useQueryParam("photo");
  const qText = useQueryParam("text");
  const [mode, setMode] = useState<CoachMode>("seance");
  const [date, setDate] = useState("");
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [current, setCurrent] = useState<CoachEntry | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/coach").then((r) => (r.ok ? r.json() : { configured: false }))
      .then((j) => setConfigured(Boolean(j.configured))).catch(() => setConfigured(false));
  }, []);
  useEffect(() => { if (qMode && MODES.some((m) => m.id === qMode)) setMode(qMode); }, [qMode]);
  // depuis « Modifier la séance » : la demande est déjà écrite, il reste à compléter
  useEffect(() => {
    if (!qText) return;
    setText(qText);
    const t = setTimeout(() => {
      const el = document.querySelector<HTMLTextAreaElement>("#coach-text");
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus();
      el?.setSelectionRange(el.value.length, el.value.length);
    }, 300);
    return () => clearTimeout(t);
  }, [qText]);
  // depuis la tuile « Photo » de l'accueil : on amène directement au bouton Photos
  useEffect(() => {
    if (qPhoto !== "1") return;
    const t = setTimeout(() => {
      const b = document.querySelector<HTMLElement>(".btn.photo-add");
      b?.scrollIntoView({ behavior: "smooth", block: "center" });
      b?.focus();
      b?.classList.add("pulse-once");
    }, 300);
    return () => clearTimeout(t);
  }, [qPhoto, date]);
  useEffect(() => { if (today && !date) setDate(qDate ?? today); }, [today, qDate, date]);

  if (!today || !date) return <TopBar />;
  const m = MODES.find((x) => x.id === mode)!;
  const plan = sessionFor(data, date);

  async function ask() {
    if (!today) return;
    setBusy(true);
    setError("");
    setCurrent(null);
    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          text: text.trim() || "Voici les photos de ma séance (écrans d'ergomètres, montre, tableau).",
          images: photos.map((p) => ({ mediaType: p.mediaType, data: p.data })),
          context: buildCoachContext(data, today, date),
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(res.status === 401 && j.error === "non autorisé" ? "Session expirée : reconnecte-toi avec ton mot de passe." : (j.error ?? "Le coach n'a pas pu répondre."));
      const entry: CoachEntry = { id: uid(), at: Date.now(), date, mode, input: `${text}${photos.length ? `${text ? " · " : ""}${photos.length} photo${photos.length > 1 ? "s" : ""}` : ""}`, output: j.result };
      update((d) => ({ ...d, coach: [entry, ...d.coach].slice(0, 40) }));
      // la séance racontée est enregistrée tout de suite : elle apparaît sur l'accueil
      if (mode === "seance") saveCoachSeance(entry);
      setCurrent(entry);
      setText("");
      setPhotos([]);
      setTimeout(() => document.getElementById("coach-answer")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    } catch (e) {
      setError((e as Error).message || "Pas de réseau ? Ton texte est conservé, réessaie.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`coach ${embedded ? "embedded" : ""}`} style={{ ["--m" as string]: MODE_COLOR[mode] }}>
      {!embedded && <TopBar />}
      {!embedded && <div className="eyebrow coach-eyebrow">Coach IA</div>}
      {!embedded && <h1 className="display" style={{ marginTop: 6 }}>Parle au coach</h1>}

      <div className="seg" style={{ marginTop: 16 }} role="tablist">
        {MODES.map((x) => (
          <button key={x.id} className={mode === x.id ? "on" : ""} style={{ ["--m" as string]: MODE_COLOR[x.id] }} onClick={() => { setMode(x.id); setCurrent(null); }}>
            {x.label}
          </button>
        ))}
      </div>

      <CoachCheck configured={configured} />

      <div className="card stack coach-form">
        {mode !== "question" && !embedded && (
          <label className="field">
            <span>Séance du</span>
            <input className="input" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
            <span style={{ marginTop: 6, marginBottom: 0 }}>
              Prévu : <b style={{ color: "var(--text)" }}>{plan.title}</b>
              {plan.custom ? " (modifiée)" : ""}
            </span>
          </label>
        )}
        <label className="field">
          <span>{mode === "seance" ? "Ce que tu as fait" : mode === "idee" ? "Ton idée" : "Ta question"}</span>
          <textarea
            className="input"
            style={{ minHeight: 130 }}
            placeholder={m.placeholder}
            id="coach-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <div className="row coach-tools" style={{ flexWrap: "wrap", gap: 8, alignItems: "flex-start" }}>
          <DictationButton value={text} onChange={setText} focusTarget="#coach-text" />
          <PhotoPicker photos={photos} onChange={setPhotos} />
        </div>
        {error && <div className="notice err">{error}</div>}
        <button className="btn primary block coach-send" onClick={ask} disabled={busy || (!text.trim() && !photos.length) || configured === false}>
          {busy ? "Le coach réfléchit…" : mode === "seance" ? "Analyser ma séance" : mode === "idee" ? "Avoir l'avis du coach" : "Envoyer"}
        </button>
      </div>

      {current && <EntryView entry={current} fresh />}

      {data.coach.length > 0 && (
        <>
          <h2 className="display section-title">Historique</h2>
          <div className="stack">
            {data.coach.filter((e) => e.id !== current?.id).slice(0, 15).map((e) => (
              <details key={e.id} className="card coach-hist" style={{ ["--m" as string]: MODE_COLOR[e.mode as keyof typeof MODE_COLOR] ?? "var(--accent)" }}>
                <summary style={{ cursor: "pointer", listStyle: "none" }}>
                  <div className="between">
                    <span className="item-name">{MODES.find((x) => x.id === e.mode)?.label}</span>
                    <span className="faint" style={{ fontSize: 12 }}>{formatShort(e.date)}</span>
                  </div>
                  <div className="item-detail" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.input}</div>
                </summary>
                <EntryView entry={e} />
              </details>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Bandeau d'état du coach + test réel de la clé (appel minuscule à l'API). */
function CoachCheck({ configured }: { configured: boolean | null }) {
  const [state, setState] = useState<"idle" | "busy" | "ok" | "err">("idle");
  const [msg, setMsg] = useState("");
  async function check() {
    setState("busy"); setMsg("");
    try {
      const r = await fetch("/api/coach?check=1", { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) { setState("ok"); setMsg(`Coach branché et opérationnel (modèle ${j.model}).`); }
      else { setState("err"); setMsg(r.status === 401 && j.error === "non autorisé" ? "Session expirée : reconnecte-toi." : j.error ?? `Erreur ${r.status}`); }
    } catch {
      setState("err"); setMsg("Pas de réseau.");
    }
  }
  return (
    <div className={`notice ${configured === false || state === "err" ? "err" : state === "ok" ? "ok" : ""}`} style={{ marginBottom: 12 }}>
      <div className="between" style={{ gap: 10, flexWrap: "wrap" }}>
        <span style={{ minWidth: 0, flex: "1 1 180px" }}>
          {configured === false
            ? "Clé ANTHROPIC_API_KEY absente sur le serveur : ajoute-la dans Vercel puis redéploie."
            : msg || (configured ? "Clé détectée. Teste-la pour être sûr qu'elle marche." : "Vérification du coach…")}
        </span>
        <button type="button" className="btn small" onClick={check} disabled={state === "busy"}>
          {state === "busy" ? "Test…" : "Tester le coach"}
        </button>
      </div>
    </div>
  );
}

function Verdict({ v, score }: { v: keyof typeof VERDICT; score: number }) {
  const meta = VERDICT[v];
  return (
    <div className="between" style={{ marginBottom: 10 }}>
      <span className="pill" style={{ borderColor: meta.color, color: meta.color }}>{meta.label}</span>
      <span className="num" style={{ fontSize: 28, color: meta.color }}>{score}<small className="muted" style={{ fontSize: 14 }}>/100</small></span>
    </div>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div style={{ marginTop: 12 }}>
      <div className="eyebrow">{title}</div>
      <ul style={{ margin: "6px 0 0", paddingLeft: 18, color: "var(--muted)", fontSize: 14 }}>
        {items.map((x, i) => <li key={i} style={{ marginTop: 4 }}>{x}</li>)}
      </ul>
    </div>
  );
}

/** Enregistre la séance racontée au coach dans le journal (elle apparaît sur l'accueil). */
function saveCoachSeance(entry: CoachEntry) {
  const r = entry.output as SeanceResult;
  update((d) => {
    const prev = d.sessions.find((s) => s.date === entry.date && s.source === "plan");
    const log: SessionLog = {
      id: `coach-${entry.id}`,
      date: entry.date,
      title: r.titre,
      kind: r.type,
      source: "plan",
      durationMin: r.duree_min,
      rpe: r.rpe,
      notes: entry.input,
      items: r.exercices.map((x) => ({ name: x.nom, done: x.realise })),
      coach: { score: r.adequation.score, verdict: r.adequation.verdict, resume: r.adequation.resume },
      stravaId: prev?.stravaId,
    };
    return {
      ...d,
      sessions: [...d.sessions.filter((s) => !(s.date === log.date && s.source === "plan") && s.id !== log.id), log]
        .sort((a, b) => b.date.localeCompare(a.date)),
    };
  });
  autoLinkStrava();
}

function EntryView({ entry, fresh }: { entry: CoachEntry; fresh?: boolean }) {
  const data = useData();
  const [done, setDone] = useState<string | null>(null);
  const wrap = (children: React.ReactNode) =>
    fresh ? <div id="coach-answer" className="card" style={{ marginTop: 12, borderColor: "var(--accent)", scrollMarginTop: 16 }}>{children}</div> : <div style={{ marginTop: 12 }}>{children}</div>;

  if (entry.mode === "seance") {
    const r = entry.output as SeanceResult;
    const already = data.sessions.some((s) => s.id === `coach-${entry.id}`);
    const save = () => { saveCoachSeance(entry); setDone("Enregistrée dans le journal."); };
    return wrap(
      <>
        <Verdict v={r.adequation.verdict} score={r.adequation.score} />
        <p style={{ margin: 0 }}>{r.adequation.resume}</p>
        <List title="Écarts" items={r.adequation.ecarts} />
        <div className="notice" style={{ marginTop: 12 }}><b style={{ color: "var(--text)" }}>Conseil :</b> {r.adequation.conseil}</div>
        <div style={{ marginTop: 14 }}>
          <div className="eyebrow">{r.titre} · {r.duree_min} min · RPE {r.rpe}</div>
          {r.exercices.map((x, i) => (
            <div key={i} className="item">
              <div className="item-name">{x.nom}</div>
              <div className="muted" style={{ fontSize: 14, textAlign: "right" }}>{x.realise}</div>
            </div>
          ))}
        </div>
        {done || already ? (
          <div className="row" style={{ marginTop: 12, color: "var(--accent)", fontWeight: 600 }}><IconCheck size={18} /> {done ?? "Dans le journal"}</div>
        ) : (
          <button className="btn primary block" style={{ marginTop: 12 }} onClick={save}>
            Enregistrer dans le journal ({formatShort(entry.date)})
          </button>
        )}
      </>,
    );
  }

  if (entry.mode === "idee") {
    const r = entry.output as IdeeResult;
    const s = r.seance_ajustee;
    const target = /^\d{4}-\d{2}-\d{2}$/.test(r.quand) ? r.quand : entry.date;
    const applied = data.overrides[target]?.title === s.titre;
    const apply = (d: string) => {
      update((x) => ({
        ...x,
        overrides: {
          ...x.overrides,
          [d]: {
            title: s.titre, focus: s.focus, kind: s.type, durationMin: s.duree_min,
            items: s.exercices.map((e) => ({ name: e.nom, detail: e.detail })), reason: r.resume,
          },
        },
      }));
      setDone(`Séance placée le ${formatLong(d)}.`);
    };
    return wrap(
      <>
        <Verdict v={r.verdict} score={r.score} />
        <p style={{ margin: 0 }}>{r.resume}</p>
        <List title="Points forts" items={r.points_forts} />
        <List title="Risques" items={r.risques} />
        {r.verdict !== "non" || s.exercices.length > 0 ? (
          <div className="card" style={{ marginTop: 14, background: "var(--bg)" }}>
            <div className="eyebrow">Version du coach · {s.duree_min} min</div>
            <h3 className="display" style={{ marginTop: 6 }}>{s.titre}</h3>
            <p className="muted" style={{ fontSize: 14, margin: "6px 0 4px" }}>{s.focus}</p>
            {s.exercices.map((x, i) => (
              <div key={i} className="item">
                <div><div className="item-name">{x.nom}</div><div className="item-detail">{x.detail}</div></div>
              </div>
            ))}
          </div>
        ) : null}
        {done || applied ? (
          <div className="row" style={{ marginTop: 12, color: "var(--accent)", fontWeight: 600 }}>
            <IconCheck size={18} /> {done ?? `Placée le ${formatLong(target)}`} <Link href="/programme" style={{ textDecoration: "underline", marginLeft: 6 }}>Voir</Link>
          </div>
        ) : r.verdict !== "non" ? (
          <div className="stack" style={{ marginTop: 12 }}>
            <button className="btn primary block" onClick={() => apply(target)}>
              La placer le {formatLong(target)} (conseillé)
            </button>
            {target !== entry.date && (
              <button className="btn block" onClick={() => apply(entry.date)}>La placer le {formatLong(entry.date)}</button>
            )}
          </div>
        ) : null}
      </>,
    );
  }

  const r = entry.output as QuestionResult;
  return wrap(
    <>
      <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{r.reponse}</p>
      <List title="À retenir" items={r.a_retenir} />
    </>,
  );
}
