"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createProgramme, programmeStart } from "@/lib/guest-coach";
import { DAYS, missing, STEPS, visible, type Answers, type Question } from "@/lib/questionnaire";
import { getData, update, useData } from "@/lib/store";
import { useToday } from "@/lib/useToday";
import GuestProgramme from "../components/GuestProgramme";
import TopBar from "../components/TopBar";

/**
 * Nouveau profil : le questionnaire, étape par étape (réponses gardées au fil de l'eau),
 * puis le coach écrit le programme. Revenir ici plus tard permet de le refaire.
 */
export default function Bienvenue() {
  const data = useData();
  const today = useToday();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answers | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [redo, setRedo] = useState(false);
  const head = useRef<HTMLHeadingElement>(null);

  // reprend les réponses déjà données (brouillon ou questionnaire précédent)
  useEffect(() => {
    if (answers === null) setAnswers(getData().questionnaire?.answers ?? {});
  }, [answers]);
  useEffect(() => { head.current?.focus(); }, [step]);

  if (!today || answers === null) return <TopBar />;

  if (!data.settings.guest) {
    return (
      <>
        <TopBar />
        <h1 className="display" style={{ marginTop: 20 }}>Questionnaire</h1>
        <p className="muted">Le questionnaire sert aux autres profils. Crée-en un dans Réglages › Profils.</p>
        <Link className="btn" href="/reglages">Aller aux Réglages</Link>
      </>
    );
  }

  // programme déjà écrit : on le montre (et on propose de refaire le questionnaire)
  if (data.coachPlan && !redo) {
    const start = data.coachPlan.blocs[0]?.start ?? today;
    return (
      <>
        <TopBar />
        <h1 className="display bv-title">Ton programme</h1>
        <GuestProgramme plan={data.coachPlan} />
        <div className="stack bv-actions">
          <Link className="btn primary block" href={start <= today ? "/seance" : `/seance?date=${start}`}>
            {start <= today ? "Voir la séance du jour" : "Voir ma première séance"}
          </Link>
          <button type="button" className="btn ghost block" onClick={() => { setRedo(true); setStep(0); }}>Refaire le questionnaire</button>
        </div>
      </>
    );
  }

  const last = STEPS.length; // étape « récap »
  const s = STEPS[step];
  const todo = s ? missing(s, answers) : [];

  const set = (id: string, v: string | string[]) => {
    const next = { ...answers, [id]: v };
    setAnswers(next);
    update((d) => ({ ...d, questionnaire: { at: Date.now(), answers: next } }));
  };
  const go = (n: number) => { setTried(false); setStep(n); window.scrollTo({ top: 0 }); };
  const next = () => { if (todo.length) { setTried(true); return; } go(step + 1); };

  async function generate() {
    setBusy(true);
    setError("");
    try {
      await createProgramme(answers!, today!);
      setRedo(false);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <TopBar />
      <div className="bv-progress" aria-hidden><span style={{ width: `${(Math.min(step, last) / last) * 100}%` }} /></div>
      <p className="bv-count">{step < last ? `Étape ${step + 1} sur ${last}` : "Dernière étape"}</p>

      {s ? (
        <>
          <h1 ref={head} tabIndex={-1} className="display bv-title">{s.title}</h1>
          <p className="muted bv-intro">{s.intro}</p>
          <div className="bv-questions">
            {s.questions.filter((q) => visible(q, answers)).map((q) => (
              <Field key={q.id} q={q} value={answers[q.id]} onChange={(v) => set(q.id, v)} invalid={tried && todo.includes(q)} />
            ))}
          </div>
          {tried && todo.length > 0 && (
            <p className="bv-missing" role="alert">Il manque : {todo.map((q) => q.label.toLowerCase()).join(", ")}.</p>
          )}
          <div className="bv-nav">
            {step > 0 && <button type="button" className="btn ghost" onClick={() => go(step - 1)}>Retour</button>}
            <button type="button" className="btn primary" onClick={next}>Continuer</button>
          </div>
        </>
      ) : (
        <>
          <h1 ref={head} tabIndex={-1} className="display bv-title">Le coach écrit ton programme</h1>
          <p className="muted bv-intro">
            À partir de tes réponses : objectif, étapes, et un premier bloc de 4 semaines qui commence le{" "}
            {new Date(`${programmeStart(today)}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}.
            Ensuite, chaque séance notée sert à ajuster tes charges, et à la fin du bloc le coach écrit le suivant.
          </p>
          {error && <div className="notice err" role="alert">{error}</div>}
          <div className="bv-nav">
            <button type="button" className="btn ghost" onClick={() => go(step - 1)} disabled={busy}>Retour</button>
            <button type="button" className="btn primary" onClick={() => void generate()} disabled={busy} aria-busy={busy}>
              {busy ? "Le coach écrit… (1 à 2 min)" : error ? "Réessayer" : "Écrire mon programme"}
            </button>
          </div>
          {busy && <p className="muted bv-wait" aria-live="polite">Garde l&apos;appli ouverte : le coach lit tes réponses, choisit tes jours et dose chaque séance.</p>}
        </>
      )}
    </>
  );
}

function Field({ q, value, onChange, invalid }: { q: Question; value: string | string[] | undefined; onChange: (v: string | string[]) => void; invalid: boolean }) {
  const id = `q-${q.id}`;
  const str = typeof value === "string" ? value : "";
  const list = Array.isArray(value) ? value : [];
  const label = <>{q.label}{q.optional ? <span className="bv-opt"> · facultatif</span> : null}</>;

  if (q.type === "choice" || q.type === "multi" || q.type === "days") {
    const opts = q.type === "days" ? DAYS : q.options ?? [];
    const multi = q.type !== "choice";
    return (
      <fieldset className={`bv-field ${invalid ? "invalid" : ""}`}>
        <legend>{label}</legend>
        {q.help && <p className="bv-help">{q.help}</p>}
        <div className={q.type === "days" ? "bv-days" : "bv-opts"} role={multi ? "group" : "radiogroup"}>
          {opts.map((o) => {
            const on = multi ? list.includes(o) : str === o;
            return (
              <button key={o} type="button" role={multi ? undefined : "radio"} aria-checked={multi ? undefined : on} aria-pressed={multi ? on : undefined}
                aria-label={q.type === "days" ? o : undefined} className={`bv-opt-btn ${on ? "on" : ""}`}
                onClick={() => onChange(multi ? (on ? list.filter((x) => x !== o) : [...list, o]) : o)}>
                {q.type === "days" ? o.slice(0, 3) : o}
              </button>
            );
          })}
        </div>
      </fieldset>
    );
  }
  return (
    <div className={`bv-field ${invalid ? "invalid" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {q.help && <p className="bv-help">{q.help}</p>}
      {q.type === "long" ? (
        <textarea id={id} className="input" rows={3} placeholder={q.placeholder} value={str} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <div className="bv-input">
          <input id={id} className="input" value={str} placeholder={q.placeholder}
            type={q.type === "date" ? "date" : "text"} inputMode={q.type === "number" ? "decimal" : undefined}
            autoComplete={q.id === "prenom" ? "given-name" : "off"}
            onChange={(e) => onChange(e.target.value)} />
          {q.unit && <span className="bv-unit">{q.unit}</span>}
        </div>
      )}
    </div>
  );
}
