// Accès serveur à la table athx_state de Supabase (une ligne par clé, contenu JSON).
// La clé secrète ne quitte jamais le serveur.

function config() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return {
    endpoint: `${url.replace(/\/$/, "")}/rest/v1/athx_state`,
    headers: {
      apikey: key,
      ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}),
      "Content-Type": "application/json",
    } as Record<string, string>,
  };
}

export async function getRow<T>(id: string): Promise<T | null> {
  const c = config();
  if (!c) return null;
  try {
    const res = await fetch(`${c.endpoint}?id=eq.${encodeURIComponent(id)}&select=data`, { headers: c.headers, cache: "no-store" });
    if (!res.ok) return null;
    const rows = (await res.json()) as { data: T }[];
    return rows[0]?.data ?? null;
  } catch {
    return null;
  }
}

export async function putRow(id: string, data: unknown): Promise<void> {
  const c = config();
  if (!c) return;
  try {
    await fetch(c.endpoint, {
      method: "POST",
      headers: { ...c.headers, Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ id, data, updated_at: new Date().toISOString() }),
    });
  } catch {
    /* best effort */
  }
}

export async function deleteRow(id: string): Promise<void> {
  const c = config();
  if (!c) return;
  try {
    await fetch(`${c.endpoint}?id=eq.${encodeURIComponent(id)}`, { method: "DELETE", headers: c.headers });
  } catch {
    /* best effort */
  }
}
