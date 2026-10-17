"use client";

import { useEffect, useRef, useState } from "react";
import { pull, push, replaceAll, update, useData, useSyncStatus } from "@/lib/store";
import type { AppData, Category, MaxKey } from "@/lib/types";
import { useQueryParam } from "@/lib/useToday";
import TopBar from "../components/TopBar";
import { importStravaHistory } from "@/lib/strava-client";
import { getData } from "@/lib/store";

type StravaStatus = { configured: boolean; connected: boolean; athlete: string | null; callbackDomain?: string };

const STRAVA_MSG: Record<string, { text: string; tone?: "warn" | "err" }> = {
  ok: { text: "Strava est connecté." },
  refused: { text: "Connexion Strava annulée.", tone: "warn" },
  error: { text: "La connexion Strava a échoué. Vérifie le Client ID, le secret et le domaine de callback.", tone: "err" },
  missing: { text: "Ajoute STRAVA_CLIENT_ID et STRAVA_CLIENT_SECRET dans les variables d'environnement.", tone: "warn" },
};

const SYNC_LABEL = {
  off: "Non configurée (données sur cet appareil uniquement)",
  idle: "En attente",
  syncing: "Synchronisation…",
  ok: "À jour",
  error: "Erreur — réessaie plus tard",
  locked: "Accès refusé",
};

const DEFAULTS: Record<Category, { dbKg: number; sandbagKg: number }> = {
  ATHX: { dbKg: 20, sandbagKg: 50 },
  PRO: { dbKg: 22.5, sandbagKg: 70 },
};

export default function ReglagesPage() {
  const data = useData();
  const sync = useSyncStatus();
  const stravaParam = useQueryParam("strava");
  const [strava, setStrava] = useState<StravaStatus | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/strava/status").then((r) => (r.ok ? r.json() : null)).then(setStrava).catch(() => setStrava(null));
  }, [stravaParam]);

  const setMax = (k: MaxKey, v: string) => {
    const n = Number(v.replace(",", "."));
    update((d) => {
      if (n > 0 && n === d.maxes[k]) return d;
      const date = new Date().toISOString().slice(0, 10);
      return {
        ...d,
        maxes: { ...d.maxes, [k]: n > 0 ? n : undefined },
        maxHistory: n > 0 ? [...d.maxHistory, { date, key: k, value: n }] : d.maxHistory,
      };
    });
  };
  const setSetting = <K extends keyof AppData["settings"]>(k: K, v: AppData["settings"][K]) =>
    update((d) => ({ ...d, settings: { ...d.settings, [k]: v } }));

  async function disconnect() {
    await fetch("/api/strava/disconnect", { method: "POST" });
    setStrava((s) => (s ? { ...s, connected: false, athlete: null } : s));
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `athx-coach-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importJson(file: File) {
    try {
      const parsed = JSON.parse(await file.text()) as Partial<AppData>;
      if (!parsed || typeof parsed !== "object" || !("settings" in parsed)) throw new Error();
      if (confirm("Remplacer toutes les données de l'app par ce fichier ?")) replaceAll(parsed);
    } catch {
      alert("Fichier invalide.");
    }
  }

  const msg = stravaParam ? STRAVA_MSG[stravaParam] : undefined;

  return (
    <>
      <TopBar />
      <div className="eyebrow">Réglages</div>
      <h1 className="display" style={{ marginTop: 6 }}>Ton profil</h1>

      <h2 className="display section-title">Catégorie</h2>
      <div className="card stack">
        <div className="seg" role="tablist">
          {(["ATHX", "PRO"] as Category[]).map((c) => (
            <button
              key={c}
              className={data.settings.category === c ? "on" : ""}
              onClick={() => update((d) => ({ ...d, settings: { ...d.settings, category: c, ...DEFAULTS[c] } }))}
            >
              Individual {c}
            </button>
          ))}
        </div>
        <div className="grid2">
          <label className="field">
            <span>Haltères Metcon X (kg)</span>
            <input className="input" inputMode="decimal" value={data.settings.dbKg}
              onChange={(e) => setSetting("dbKg", Number(e.target.value.replace(",", ".")) || 0)} />
          </label>
          <label className="field">
            <span>Sandbag (kg)</span>
            <input className="input" inputMode="decimal" value={data.settings.sandbagKg}
              onChange={(e) => setSetting("sandbagKg", Number(e.target.value.replace(",", ".")) || 0)} />
          </label>
        </div>
      </div>

      <h2 className="display section-title">Maxima (1RM estimés)</h2>
      <div className="card stack">
        <div className="grid3">
          {([["s2oh", "S2OH"], ["squat", "Squat"], ["deadlift", "Deadlift"]] as [MaxKey, string][]).map(([k, label]) => (
            <label key={k} className="field">
              <span>{label} (kg)</span>
              <input className="input" inputMode="decimal" defaultValue={data.maxes[k] ?? ""}
                key={`${k}-${data.maxes[k]}`} onBlur={(e) => setMax(k, e.target.value)} />
            </label>
          ))}
        </div>
        <p className="faint" style={{ margin: 0, fontSize: 12 }}>
          Mis à jour automatiquement par les tests. Tu peux les corriger à la main.
        </p>
      </div>

      <h2 className="display section-title">Cardio</h2>
      <div className="card stack">
        <label className="field">
          <span>FC max (bpm) — laisse vide pour la déduire de tes activités Strava</span>
          <input className="input" inputMode="numeric" placeholder="ex. 192" defaultValue={data.settings.fcMax ?? ""}
            key={`fc-${data.settings.fcMax}`}
            onBlur={(e) => { const n = Number(e.target.value); setSetting("fcMax", n >= 140 && n <= 230 ? n : undefined); }} />
        </label>
        <p className="faint" style={{ margin: 0, fontSize: 12 }}>
          Sert aux zones cardio, aux pics d'effort et au ressenti suggéré quand tu valides une séance avec Strava.
        </p>
      </div>

      <h2 className="display section-title">Compétitions</h2>
      <div className="card grid2">
        <label className="field">
          <span>ATHX Paris</span>
          <input className="input" type="date" value={data.settings.parisDate}
            onChange={(e) => e.target.value && setSetting("parisDate", e.target.value)} />
        </label>
        <label className="field">
          <span>ATHX Madrid</span>
          <input className="input" type="date" value={data.settings.madridDate}
            onChange={(e) => e.target.value && setSetting("madridDate", e.target.value)} />
        </label>
      </div>

      <h2 className="display section-title">Strava</h2>
      <div className="card stack">
        {msg && <div className={`notice ${msg.tone ?? ""}`}>{msg.text}</div>}
        {!strava ? (
          <p className="muted" style={{ margin: 0 }}>Vérification…</p>
        ) : strava.connected ? (
          <>
            <div className="between">
              <span>Connecté{strava.athlete ? ` · ${strava.athlete}` : ""}</span>
              <button className="btn small ghost" onClick={disconnect}>Déconnecter</button>
            </div>
            <HistoryImport auto />
          </>
        ) : strava.configured ? (
          <>
            <a className="btn primary block" href="/api/strava/connect">Connecter Strava</a>
            <StravaDomain domain={strava.callbackDomain} />
          </>
        ) : (
          <div className="notice warn">
            Strava n'est pas encore configuré sur le serveur : ajoute STRAVA_CLIENT_ID et STRAVA_CLIENT_SECRET (voir README).
          </div>
        )}
      </div>

      <h2 className="display section-title">Sauvegarde</h2>
      <div className="card stack">
        <div className="between">
          <span className="muted" style={{ fontSize: 14 }}>Synchro Supabase</span>
          <span style={{ fontSize: 13, fontWeight: 600, color: sync === "ok" ? "var(--accent)" : sync === "error" ? "var(--danger)" : "var(--muted)" }}>
            {SYNC_LABEL[sync]}
          </span>
        </div>
        {sync !== "off" && (
          <div className="grid2">
            <button className="btn small" onClick={() => void pull()}>Récupérer</button>
            <button className="btn small" onClick={() => void push()}>Envoyer</button>
          </div>
        )}
        <div className="grid2">
          <button className="btn small" onClick={exportJson}>Exporter (JSON)</button>
          <button className="btn small" onClick={() => fileRef.current?.click()}>Importer</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json" hidden
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = ""; }} />
      </div>

      <p className="faint" style={{ fontSize: 12, marginTop: 20 }}>
        {data.sessions.length} séances · {data.tests.length} résultats de tests
      </p>
    </>
  );
}

function HistoryImport({ auto }: { auto: boolean }) {
  const data = useData();
  const [state, setState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [read, setRead] = useState(0);
  const [added, setAdded] = useState(0);
  const runs = data.sessions.filter((s) => s.strava && ["Run", "TrailRun", "VirtualRun"].includes(s.strava.sport)).length;

  async function run() {
    setState("running");
    setRead(0);
    const r = await importStravaHistory(setRead);
    if (r.ok) { setAdded(r.added); setState("done"); }
    else setState("error");
  }

  useEffect(() => {
    // juste après la connexion : on récupère tout l'historique une fois
    if (auto && !getData().stravaHistoryAt) void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  return (
    <div className="stack">
      {state === "running" ? (
        <div className="notice">Import de ton historique… {read} activités lues. Laisse l'app ouverte.</div>
      ) : state === "done" ? (
        <div className="notice">Historique importé : {read} activités lues, {added} nouvelles. Tes allures et tes zones sont dans Progrès.</div>
      ) : state === "error" ? (
        <div className="notice err">Import interrompu ({read} activités lues). Strava limite les requêtes : réessaie dans 15 minutes, l'import reprendra sans doublons.</div>
      ) : (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {data.stravaHistoryAt
            ? `Historique importé (${runs} courses). Les nouvelles activités arrivent toutes seules.`
            : "Importe tout ton historique pour calculer tes allures de course et tes zones cardio."}
        </p>
      )}
      <button className="btn small" onClick={run} disabled={state === "running"}>
        {data.stravaHistoryAt ? "Réimporter tout l'historique" : "Importer tout mon historique Strava"}
      </button>
    </div>
  );
}

/** Domaine exact à déclarer dans Strava (Authorization Callback Domain). */
function StravaDomain({ domain }: { domain?: string }) {
  const [here, setHere] = useState("");
  useEffect(() => setHere(window.location.host), []);
  const host = domain || here;
  if (!host) return null;
  return (
    <p className="faint" style={{ margin: 0, fontSize: 12 }}>
      Dans strava.com/settings/api, le champ « Authorization Callback Domain » doit contenir exactement :{" "}
      <b style={{ color: "var(--text)", userSelect: "all" }}>{host}</b>
      {here && here !== host && (
        <>
          <br />
          Tu utilises une ancienne adresse ({here}). Ouvre plutôt https://{host} et réinstalle l'app depuis là.
        </>
      )}
    </p>
  );
}
