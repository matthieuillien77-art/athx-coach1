"use client";

import { useEffect, useRef, useState } from "react";

// Dictée vocale via l'API Web Speech (Chrome, Edge, Safari).
// Le texte s'écrit en direct dans le champ pendant que tu parles, et tout ce qui a été entendu
// est gardé même si Safari coupe la dictée sans « finaliser » la phrase (fréquent sur iPhone).

type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onstart: (() => void) | null;
};

function getRecognition(): (new () => Rec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Micro refusé. Réglages iPhone › Confidentialité › Micro, ou Réglages › σθένος › Micro.",
  "service-not-allowed": "Dictée désactivée sur l'iPhone : Réglages › Général › Clavier › Activer la dictée. En attendant, micro du clavier.",
  "audio-capture": "Aucun micro détecté.",
  "no-speech": "Je n'ai rien entendu. Rapproche-toi du micro et réessaie.",
  network: "La dictée a besoin d'internet. Vérifie ta connexion.",
  "language-not-supported": "Le français n'est pas disponible pour la dictée sur cet appareil.",
};

/** Assemble tous les résultats (iOS renvoie parfois des résultats cumulés : on évite les doublons). */
function joinResults(results: ArrayLike<{ 0: { transcript: string } }>) {
  let acc = "";
  for (let i = 0; i < results.length; i++) {
    const t = results[i][0].transcript.trim();
    if (!t) continue;
    if (acc && t.toLowerCase().startsWith(acc.toLowerCase())) acc = t;
    else if (!acc.toLowerCase().endsWith(t.toLowerCase())) acc = acc ? `${acc} ${t}` : t;
  }
  return acc;
}

export default function DictationButton({
  value,
  onChange,
  focusTarget,
}: {
  value: string;
  onChange: (text: string) => void;
  /** sélecteur du champ à focaliser quand on bascule sur le micro du clavier */
  focusTarget?: string;
}) {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState(false);
  const [error, setError] = useState("");
  const [secs, setSecs] = useState(0);
  const rec = useRef<Rec | null>(null);
  const base = useRef("");
  const latest = useRef(value);
  latest.current = value;

  useEffect(() => setSupported(Boolean(getRecognition())), []);
  useEffect(() => {
    if (!listening) return;
    setSecs(0);
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [listening]);
  useEffect(() => () => rec.current?.abort(), []);

  function focusField() {
    const el = focusTarget ? document.querySelector<HTMLElement>(focusTarget) : null;
    el?.focus();
  }

  /** Refus du micro : on demande l'accès explicitement (fait apparaître la fenêtre d'autorisation de l'iPhone). */
  async function askMic(code: string) {
    try {
      const stream = await navigator.mediaDevices?.getUserMedia?.({ audio: true });
      if (!stream) throw new Error();
      stream.getTracks().forEach((t) => t.stop());
      setError(code === "service-not-allowed" ? ERRORS["service-not-allowed"] : "Micro autorisé : touche à nouveau Dicter.");
    } catch {
      setError(ERRORS["not-allowed"]);
    }
  }

  function toggle() {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const R = getRecognition();
    if (!R) return;
    let r: Rec;
    try {
      r = new R();
    } catch {
      setError(ERRORS["service-not-allowed"]);
      return;
    }
    r.lang = "fr-FR";
    r.continuous = true;
    r.interimResults = true;
    base.current = latest.current.trim();
    let got = false;
    r.onresult = (e) => {
      const said = joinResults(e.results);
      if (!said) return;
      got = true;
      setHeard(true);
      onChange(base.current ? `${base.current} ${said}` : said);
    };
    r.onerror = (e) => {
      if (e.error === "aborted") return;
      if (e.error === "no-speech" && got) return;
      if (e.error === "not-allowed" || e.error === "service-not-allowed") { void askMic(e.error); return; }
      setError(ERRORS[e.error] ?? `Dictée interrompue (${e.error}).`);
    };
    r.onend = () => {
      setListening(false);
      rec.current = null;
    };
    rec.current = r;
    setError("");
    setHeard(false);
    try {
      r.start();
      setListening(true);
    } catch {
      setError(ERRORS["service-not-allowed"]);
    }
  }

  if (supported === null) return null;

  if (!supported) {
    return (
      <div className="dictate">
        <button type="button" className="btn" onClick={focusField}>
          <span className="mic" aria-hidden />Dicter
        </button>

      </div>
    );
  }

  return (
    <div className="dictate">
      <button
        type="button"
        onClick={toggle}
        className={`btn ${listening ? "listening" : ""}`}
        aria-pressed={listening}
      >
        <span className={`mic ${listening ? "on" : ""}`} aria-hidden />
        {listening ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}` : "Dicter"}
      </button>
      {listening && (
        <p className="caption dictate-status" role="status">
          <span className="eq" aria-hidden><i /><i /><i /></span>
          {heard ? "J'écris…" : "Je t'écoute"}
        </p>
      )}
      {error && (
        <div className="notice err" style={{ width: "100%" }}>
          {error}
          {focusTarget && (
            <button type="button" className="btn small" style={{ marginTop: 8 }} onClick={focusField}>
              Utiliser le micro du clavier
            </button>
          )}
        </div>
      )}
    </div>
  );
}
