"use client";

import { useEffect } from "react";

/**
 * iPhone : secouer le téléphone (le jeter sur un pull…) propose « Annuler la saisie ».
 * On bloque l'annulation elle-même (rien n'est effacé) et on retire le clavier dès qu'on touche ailleurs
 * qu'un champ, pour qu'aucune saisie ne reste « annulable » pendant la séance.
 */
export default function NoShakeUndo() {
  useEffect(() => {
    const block = (e: InputEvent) => {
      if (e.inputType === "historyUndo" || e.inputType === "historyRedo") e.preventDefault();
    };
    const blurOutside = (e: PointerEvent) => {
      const a = document.activeElement as HTMLElement | null;
      if (!a || !/^(INPUT|TEXTAREA)$/.test(a.tagName)) return;
      if ((e.target as HTMLElement).closest("input, textarea, label, button[type=submit]")) return;
      a.blur();
    };
    document.addEventListener("beforeinput", block as EventListener, true);
    document.addEventListener("pointerdown", blurOutside, true);
    return () => {
      document.removeEventListener("beforeinput", block as EventListener, true);
      document.removeEventListener("pointerdown", blurOutside, true);
    };
  }, []);
  return null;
}
