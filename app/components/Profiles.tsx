"use client";

import { useEffect, useState } from "react";

type Profile = { id: string; name: string; createdAt: string };
type Info = { owner: true; storage: boolean; profiles: Profile[] };

async function call(body: Record<string, string>): Promise<{ ok?: boolean; error?: string; profile?: Profile }> {
  const r = await fetch("/api/profiles", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) return { error: "Pas de réseau." };
  return r.json().catch(() => ({ error: `Erreur ${r.status}.` }));
}

const since = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** Réglages du propriétaire : les autres profils de l'appli. */
export default function Profiles() {
  const [info, setInfo] = useState<Info | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [edit, setEdit] = useState<{ id: string; mode: "code" | "remove"; code: string } | null>(null);

  async function load() {
    const r = await fetch("/api/profiles", { cache: "no-store" }).catch(() => null);
    const j = r ? await r.json().catch(() => null) : null;
    if (!r?.ok || !j?.owner) { setLoadErr(j?.error ?? "Impossible de lire les profils."); return; }
    setInfo(j);
  }
  useEffect(() => { void load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const j = await call({ action: "create", name, password: code });
    setBusy(false);
    if (!j.ok) { setMsg({ tone: "err", text: j.error ?? "Création impossible." }); return; }
    setMsg({ tone: "ok", text: `Profil de ${name.trim()} créé. Donne-lui le code : il se connecte avec, sur son téléphone.` });
    setName(""); setCode("");
    void load();
  }

  async function apply() {
    if (!edit) return;
    setBusy(true); setMsg(null);
    const who = info?.profiles.find((p) => p.id === edit.id)?.name ?? "";
    const j = edit.mode === "code"
      ? await call({ action: "password", id: edit.id, password: edit.code })
      : await call({ action: "remove", id: edit.id });
    setBusy(false);
    if (!j.ok) { setMsg({ tone: "err", text: j.error ?? "Modification impossible." }); return; }
    setMsg({ tone: "ok", text: edit.mode === "code" ? `Nouveau code enregistré pour ${who}. L'ancien ne marche plus.` : `Accès de ${who} retiré. Ses données restent dans la sauvegarde en ligne.` });
    setEdit(null);
    void load();
  }

  if (loadErr) return <div className="card"><div className="notice err">{loadErr}</div></div>;
  if (!info) return <div className="card"><p className="muted" style={{ margin: 0 }}>Chargement des profils…</p></div>;

  return (
    <div className="card stack">
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>
        Chaque profil a son code, ses séances et son programme, écrit par le coach après un questionnaire.
        La personne ouvre l&apos;appli sur son téléphone et entre son code à la place de ton mot de passe. Elle ne voit pas tes données, et tu ne vois pas les siennes.
      </p>
      {!info.storage && <div className="notice warn">La sauvegarde en ligne (Supabase) n&apos;est pas branchée : les profils en ont besoin.</div>}
      {msg && <div className={`notice ${msg.tone}`} role="status">{msg.text}</div>}

      {info.profiles.length > 0 && (
        <ul className="pf-list">
          {info.profiles.map((p) => (
            <li key={p.id}>
              <div className="between" style={{ gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <div className="item-name">{p.name}</div>
                  <div className="item-detail">Créé le {since(p.createdAt)}</div>
                </div>
                {edit?.id !== p.id && (
                  <div className="row" style={{ gap: 6 }}>
                    <button className="btn small" onClick={() => setEdit({ id: p.id, mode: "code", code: "" })}>Changer le code</button>
                    <button className="btn small ghost" onClick={() => setEdit({ id: p.id, mode: "remove", code: "" })}>Retirer</button>
                  </div>
                )}
              </div>
              {edit?.id === p.id && edit.mode === "code" && (
                <div className="stack" style={{ gap: 8, marginTop: 10 }}>
                  <label className="field">
                    <span>Nouveau code pour {p.name} (6 caractères minimum)</span>
                    <input className="input" value={edit.code} autoComplete="off" onChange={(e) => setEdit({ ...edit, code: e.target.value })} />
                  </label>
                  <div className="grid2">
                    <button className="btn small ghost" onClick={() => setEdit(null)}>Annuler</button>
                    <button className="btn small primary" disabled={busy || edit.code.trim().length < 6} onClick={() => void apply()}>Enregistrer le code</button>
                  </div>
                </div>
              )}
              {edit?.id === p.id && edit.mode === "remove" && (
                <div className="stack" style={{ gap: 8, marginTop: 10 }}>
                  <p className="text-sm" style={{ margin: 0 }}>{p.name} ne pourra plus se connecter. Ses données restent dans la sauvegarde en ligne.</p>
                  <div className="grid2">
                    <button className="btn small ghost" onClick={() => setEdit(null)}>Annuler</button>
                    <button className="btn small primary" disabled={busy} onClick={() => void apply()}>Retirer {p.name}</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <form className="stack" style={{ gap: 10 }} onSubmit={(e) => void create(e)}>
        <div className="grid2">
          <label className="field">
            <span>Prénom</span>
            <input className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>Son code (6 min.)</span>
            <input className="input" value={code} autoComplete="off" onChange={(e) => setCode(e.target.value)} />
          </label>
        </div>
        <button className="btn primary block" type="submit" disabled={busy || !info.storage || !name.trim() || code.trim().length < 6}>
          {busy ? "Création…" : name.trim() ? `Créer le profil de ${name.trim()}` : "Créer le profil"}
        </button>
      </form>
    </div>
  );
}

/** Se déconnecter de cet appareil (les données restent sauvegardées en ligne). */
export function Logout() {
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    await fetch("/api/logout", { method: "POST" }).catch(() => null);
    window.location.href = "/login";
  }
  return <button className="btn ghost block" disabled={busy} onClick={() => void go()}>{busy ? "Déconnexion…" : "Me déconnecter de ce téléphone"}</button>;
}
