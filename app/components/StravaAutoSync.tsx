"use client";

import { useEffect } from "react";
import { getData } from "@/lib/store";
import { importStrava } from "@/lib/strava-client";

// Importe les nouvelles activités Strava à l'ouverture de l'app et quand elle revient au premier plan
// (au plus une fois toutes les 10 minutes). Silencieux si Strava n'est pas connecté.
export default function StravaAutoSync() {
  useEffect(() => {
    const run = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const last = getData().stravaLastSync ?? 0;
      if (Date.now() - last < 10 * 60 * 1000) return;
      void importStrava();
    };
    const t = setTimeout(run, 1500);
    document.addEventListener("visibilitychange", run);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", run);
    };
  }, []);
  return null;
}
