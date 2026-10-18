"use client";

import { useEffect, useRef, useState } from "react";
import { pull, push, replaceAll, update, useData, useSyncInfo } from "@/lib/store";
import type { AppData } from "@/lib/types";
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
  error: "Pas synchronisé",
  locked: "Reconnecte-toi",
};


export default function ReglagesPage() {
  const data = useData();
  const { status: sync, error: syncError, lastSyncAt } = useSyncInfo();
  const stravaParam = useQueryParam("strava");
  const [strava, setStrava] = useState<StravaStatus | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/strava/status").then((r) => (r.ok ? r.json() : null)).then(setStrava).catch(() => setStrava(null));
  }, [stravaParam]);


  async function disconnect() {
    await fetch("/api/strava/disconnect", { method: "POST" });
    setStrava((s) => (s ? { ...s, connected: false, athlete: null } : s));
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `sthenos-${new Date().toISOString().slice(0, 10)}.json`;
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
      <div className="eyebrow">Profil</div>
      <h1 className="display" style={{ marginTop: 6 }}>Toi &amp; tes données</h1>

      <ProfileCard data={data} />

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
          <span style={{ fontSize: 14, fontWeight: 600, color: sync === "ok" ? "var(--accent)" : sync === "error" ? "var(--danger)" : "var(--muted)" }}>
            {SYNC_LABEL[sync]}
          </span>
        </div>
        {sync === "ok" && lastSyncAt > 0 && (
          <p className="caption faint" style={{ margin: 0 }}>
            Dernière sauvegarde en ligne à {new Date(lastSyncAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}.
            Tes données restent sur ton téléphone et dans Supabase : un redéploiement de l&apos;app n&apos;efface rien.
          </p>
        )}
        {sync === "error" && (
          <div className="notice err">
            {syncError || "La sauvegarde en ligne a échoué."}
            <div className="caption" style={{ marginTop: 6 }}>Rien n&apos;est perdu : tout reste sur ce téléphone, et l&apos;app réessaie toute seule.</div>
          </div>
        )}
        {sync === "locked" && (
          <div className="notice warn">Ta session a expiré. <a href="/login">Reconnecte-toi</a> pour reprendre la sauvegarde.</div>
        )}
        {sync === "off" && (
          <div className="notice warn">Supabase n&apos;est pas branché : tes données ne sont que sur cet appareil. Exporte-les régulièrement.</div>
        )}
        {sync !== "off" && (
          <div className="grid2">
            <button className="btn small" onClick={() => void pull()}>Récupérer</button>
            <button className="btn small" onClick={() => void push()}>{sync === "error" ? "Réessayer" : "Envoyer"}</button>
          </div>
        )}
        {sync !== "off" && <Backups />}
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

/** Sauvegardes quotidiennes gardées 30 jours dans Supabase. */
function Backups() {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<{ id: string; updated_at: string }[] | null>(null);
  const [err, setErr] = useState("");
  const [armed, setArmed] = useState("");
  const [done, setDone] = useState("");

  async function load() {
    setOpen(true); setErr("");
    const r = await fetch("/api/sync?backups=1", { cache: "no-store" }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok) { setErr(j.error ?? "Impossible de lire les sauvegardes."); return; }
    setList(j.backups ?? []);
  }
  async function restore(id: string) {
    const r = await fetch(`/api/sync?backup=${id}`, { cache: "no-store" }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r?.ok || !j.data) { setErr(j.error ?? "Sauvegarde illisible."); return; }
    replaceAll(j.data);
    setArmed(""); setDone(`Données restaurées (sauvegarde du ${fmtDay(id)})`);
  }
  const fmtDay = (id: string) => new Date(`${id.slice(7)}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });

  if (!open) return <button className="btn small ghost block" onClick={() => void load()}>Voir les sauvegardes des 30 derniers jours</button>;
  return (
    <div className="stack" style={{ gap: 8 }}>
      {err && <div className="notice err">{err}</div>}
      {done && <div className="notice ok">{done}</div>}
      {list && list.length === 0 && <p className="caption faint" style={{ margin: 0 }}>Aucune sauvegarde pour l&apos;instant : la première se crée à la prochaine synchro réussie.</p>}
      {list?.map((b) => (
        <div key={b.id} className="between" style={{ gap: 10 }}>
          <span className="text-sm" style={{ minWidth: 0 }}>{fmtDay(b.id)}</span>
          {armed === b.id ? (
            <div className="row" style={{ gap: 6 }}>
              <button className="btn small ghost" onClick={() => setArmed("")}>Annuler</button>
              <button className="btn small primary" onClick={() => void restore(b.id)}>Confirmer</button>
            </div>
          ) : (
            <button className="btn small" onClick={() => setArmed(b.id)}>Restaurer</button>
          )}
        </div>
      ))}
    </div>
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
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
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

function ProfileCard({ data }: { data: AppData }) {
  const p = data.profile;
  const setP = (patch: Partial<AppData["profile"]>) => update((d) => ({ ...d, profile: { ...d.profile, ...patch } }));
  const num = (s: string) => { const n = Number(s.replace(",", ".")); return n > 0 ? n : undefined; };
  const bmi = p.heightCm && p.weightKg ? p.weightKg / (p.heightCm / 100) ** 2 : undefined;
  const lastWeigh = p.weightLog[p.weightLog.length - 1];

  return (
    <div className="card stack">
      <div className="row" style={{ gap: 14 }}>
        <div className="avatar" aria-hidden>{(p.firstName[0] ?? "") + (p.lastName[0] ?? "")}</div>
        <div>
          <div className="display" style={{ fontSize: 28 }}>{p.firstName} {p.lastName}</div>
          <div className="muted" style={{ fontSize: 14 }}>
            {p.heightCm ? `${(p.heightCm / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2 })} m` : ""}
            {p.heightCm && p.weightKg ? " · " : ""}
            {p.weightKg ? `${p.weightKg.toLocaleString("fr-FR")} kg` : ""}
          </div>
        </div>
      </div>
      <div className="grid2">
        <label className="field">
          <span>Prénom</span>
          <input className="input" defaultValue={p.firstName} key={`fn-${p.firstName}`}
            onBlur={(e) => e.target.value.trim() && setP({ firstName: e.target.value.trim() })} />
        </label>
        <label className="field">
          <span>Nom</span>
          <input className="input" defaultValue={p.lastName} key={`ln-${p.lastName}`}
            onBlur={(e) => setP({ lastName: e.target.value.trim() })} />
        </label>
      </div>
      <div className="grid2">
        <label className="field">
          <span>Taille (cm)</span>
          <input className="input" inputMode="numeric" defaultValue={p.heightCm ?? ""} key={`h-${p.heightCm}`}
            onBlur={(e) => setP({ heightCm: num(e.target.value) })} />
        </label>
        <label className="field">
          <span>Poids (kg)</span>
          <input className="input" inputMode="decimal" defaultValue={p.weightKg ?? ""} key={`w-${p.weightKg}`}
            onBlur={(e) => {
              const kg = num(e.target.value);
              if (!kg || kg === p.weightKg) return;
              const date = new Date().toISOString().slice(0, 10);
              update((d) => ({
                ...d,
                profile: {
                  ...d.profile,
                  weightKg: kg,
                  weightLog: [...d.profile.weightLog.filter((w) => w.date !== date), { date, kg }],
                },
              }));
            }} />
        </label>
      </div>
      <p className="faint" style={{ margin: 0, fontSize: 12 }}>
        {lastWeigh ? `Poids mis à jour le ${lastWeigh.date.split("-").reverse().join("/")}. ` : ""}
        {bmi ? `IMC ${bmi.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} (peu parlant chez un athlète de force). ` : ""}
        Le coach IA tient compte de ton poids, par exemple pour la force relative.
      </p>
    </div>
  );
}
