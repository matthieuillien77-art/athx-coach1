"use client";

import { useEffect } from "react";
import { getData } from "@/lib/store";
import { FULL_IMPORT, importStrava, importStravaHistory } from "@/lib/strava-client";
import { isGuestDevice } from "@/lib/who";

// Importe les nouvelles activités Strava à l'ouverture de l'app et quand elle revient au premier plan
// (au plus une fois toutes les 10 minutes). Silencieux si Strava n'est pas connecté.
// La première fois, on récupère TOUT l'historique (muscu, vélo, ski, marche… pas seulement course et foot).
let fullRunning = false;

export default function StravaAutoSync() {
  useEffect(() => {
    // Strava est branché sur le compte de Matthieu : les autres profils n'y ont pas accès.
    if (isGuestDevice()) return;
    const run = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const d = getData();
      if ((d.stravaFullImport ?? 0) < FULL_IMPORT) {
        if (fullRunning) return;
        fullRunning = true;
        void importStravaHistory().finally(() => { fullRunning = false; });
        return;
      }
      if (Date.now() - (d.stravaLastSync ?? 0) < 10 * 60 * 1000) return;
      void importStrava();
    };
    const t = setTimeout(run, 2500);
    document.addEventListener("visibilitychange", run);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", run);
    };
  }, []);
  return null;
}
