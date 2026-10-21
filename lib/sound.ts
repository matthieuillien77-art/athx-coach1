"use client";

// Bips du chrono (Web Audio, aucun fichier son). Sur iPhone, le son n'est autorisé qu'après un tap :
// on « déverrouille » l'audio au premier bouton touché (Démarrer, Fait…).
// Astuce iPhone : si le bouton silencieux est activé, les bips restent muets ; la vibration ne marche pas sur iPhone.

let ctx: AudioContext | null = null;

/** iPhone (iOS 17+) : sons courts « transitoires » → les bips passent par-dessus ta musique (Spotify continue, baissée un instant). */
function playbackSession() {
  try {
    const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (s && s.type !== "transient") s.type = "transient";
  } catch { /* navigateur sans audioSession */ }
}

export function unlockAudio() {
  playbackSession();
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === "suspended") void ctx.resume();
    // un son inaudible pour débloquer iOS
    const o = ctx.createOscillator(), g = ctx.createGain();
    g.gain.value = 0.0001;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.01);
  } catch { /* pas de son, tant pis */ }
}

function tone(freq: number, dur: number, vol = 0.35) {
  try {
    if (!ctx || ctx.state !== "running") unlockAudio(); // l'iPhone suspend l'audio après une pause ou un écran verrouillé
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch { /* ignore */ }
}

const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* ignore */ } };

/** Bip court du décompte (3, 2, 1). */
export function tick() { tone(880, 0.12); buzz(60); }
/** Bip long de départ / de fin. */
export function go() { tone(1320, 0.45, 0.45); buzz([200, 80, 200]); }
/** Fin d'un effort (avant une récup) : deux bips descendants. */
export function stop() { tone(1320, 0.18, 0.45); setTimeout(() => tone(990, 0.35, 0.45), 220); buzz([200, 80, 200]); }
/** Double bip de fin d'effort. */
export function finish() { tone(1320, 0.25, 0.45); setTimeout(() => tone(1760, 0.5, 0.45), 280); buzz([300, 100, 300]); }
