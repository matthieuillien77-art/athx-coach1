"use client";

import { useEffect, useRef, useState } from "react";

// Dictée vocale via l'API Web Speech (Chrome, Edge, Safari).
// Si le navigateur ne la propose pas (ex. certaines PWA iPhone), le micro du clavier reste disponible.

type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

function getRecognition(): (new () => Rec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export default function DictationButton({
  onText,
  onInterim,
}: {
  onText: (finalText: string) => void;
  onInterim?: (text: string) => void;
}) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const rec = useRef<Rec | null>(null);

  useEffect(() => setSupported(Boolean(getRecognition())), []);

  function toggle() {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const R = getRecognition();
    if (!R) return;
    const r = new R();
    r.lang = "fr-FR";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) onText(res[0].transcript.trim());
        else interim += res[0].transcript;
      }
      onInterim?.(interim);
    };
    r.onerror = (e) => {
      setError(e.error === "not-allowed" ? "Autorise le micro pour dicter." : "Dictée interrompue.");
      setListening(false);
    };
    r.onend = () => {
      setListening(false);
      onInterim?.("");
    };
    rec.current = r;
    setError("");
    r.start();
    setListening(true);
  }

  if (!supported) {
    return (
      <p className="faint" style={{ fontSize: 12, margin: 0 }}>
        Astuce : utilise le micro 🎙 de ton clavier pour dicter.
      </p>
    );
  }

  return (
    <div className="row" style={{ gap: 10 }}>
      <button
        type="button"
        onClick={toggle}
        className={`btn ${listening ? "primary" : ""}`}
        aria-pressed={listening}
        style={{ height: 40 }}
      >
        <span className={`mic ${listening ? "on" : ""}`} aria-hidden />
        {listening ? "J'écoute… (stop)" : "Dicter"}
      </button>
      {error && <span style={{ fontSize: 12, color: "var(--danger)" }}>{error}</span>}
    </div>
  );
}
