// Accès serveur à la table athx_state de Supabase (une ligne par clé, contenu JSON).
// La clé secrète ne quitte jamais le serveur.

/** Adresse et en-têtes, tolérants aux copier-coller (espaces, retour à la ligne, « /rest/v1 » en trop). */
export function supabaseConfig() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return {
    key,
    endpoint: `${url.replace(/\/+$/, "").replace(/\/rest\/v1$/, "")}/rest/v1/athx_state`,
    // Nouvelles clés « secret » (sb_secret_…) : en-tête apikey seul. Anciennes clés JWT service_role : aussi en Bearer.
    headers: {
      apikey: key,
      ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}),
      "Content-Type": "application/json",
    } as Record<string, string>,
  };
}

/** Traduit une erreur Supabase en cause + solution lisibles dans l'app. */
export function explainSupabase(status: number, raw: string, key: string): string {
  const t = raw.toLowerCase();
  if (key.startsWith("sb_publishable_") || /anon/.test(t))
    return "La clé mise dans SUPABASE_SERVICE_ROLE_KEY est la clé publique. Mets la clé secrète (sb_secret_… ou service_role) puis redéploie.";
  if (t.includes("athx_state") && (t.includes("does not exist") || t.includes("could not find") || t.includes("pgrst205") || t.includes("42p01")))
    return "La table athx_state n'existe pas dans Supabase. Va dans Supabase › SQL Editor, colle le contenu de supabase/schema.sql et clique Run.";
  if (status === 401 || status === 403 || t.includes("invalid api key") || t.includes("jwt"))
    return "Clé Supabase refusée. Recopie la clé secrète dans Vercel (SUPABASE_SERVICE_ROLE_KEY), sans espace, puis redéploie.";
  if (t.includes("row-level security") || t.includes("42501"))
    return "Supabase bloque l'écriture (sécurité RLS) : la clé utilisée n'est pas la clé secrète.";
  if (status === 404) return "Adresse Supabase introuvable. Vérifie SUPABASE_URL (https://xxxx.supabase.co) dans Vercel.";
  if (status === 540 || status === 503 || t.includes("paused")) return "Ton projet Supabase est en pause (inactif). Ouvre supabase.com › ton projet › Restore project.";
  if (status === 413) return "Données trop volumineuses pour un envoi.";
  return `Supabase a répondu ${status}${raw ? ` : ${raw.slice(0, 160)}` : ""}.`;
}

const UNREACHABLE = "Impossible de joindre Supabase : projet en pause ou SUPABASE_URL erronée. Ouvre supabase.com › ton projet › Restore project.";

/** Lecture qui dit pourquoi elle échoue (au lieu de renvoyer « rien »). */
export async function readRow<T>(id: string): Promise<{ ok: true; data: T | null } | { ok: false; error: string }> {
  const c = supabaseConfig();
  if (!c) return { ok: false, error: "Supabase n'est pas configuré (SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY dans Vercel)." };
  let res: Response;
  try {
    res = await fetch(`${c.endpoint}?id=eq.${encodeURIComponent(id)}&select=data`, { headers: c.headers, cache: "no-store" });
  } catch {
    return { ok: false, error: UNREACHABLE };
  }
  if (!res.ok) return { ok: false, error: explainSupabase(res.status, await res.text().catch(() => ""), c.key) };
  const rows = (await res.json().catch(() => [])) as { data: T }[];
  return { ok: true, data: rows[0]?.data ?? null };
}

/** Écriture : null si c'est enregistré, sinon la raison. */
export async function writeRow(id: string, data: unknown): Promise<string | null> {
  const c = supabaseConfig();
  if (!c) return "Supabase n'est pas configuré (SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY dans Vercel).";
  try {
    const res = await fetch(c.endpoint, {
      method: "POST",
      headers: { ...c.headers, Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ id, data, updated_at: new Date().toISOString() }),
      cache: "no-store",
    });
    return res.ok ? null : explainSupabase(res.status, await res.text().catch(() => ""), c.key);
  } catch {
    return UNREACHABLE;
  }
}

export async function getRow<T>(id: string): Promise<T | null> {
  const r = await readRow<T>(id);
  return r.ok ? r.data : null;
}

export async function putRow(id: string, data: unknown): Promise<void> {
  await writeRow(id, data); // au mieux
}

export async function deleteRow(id: string): Promise<void> {
  const c = supabaseConfig();
  if (!c) return;
  try {
    await fetch(`${c.endpoint}?id=eq.${encodeURIComponent(id)}`, { method: "DELETE", headers: c.headers });
  } catch {
    /* au mieux */
  }
}
