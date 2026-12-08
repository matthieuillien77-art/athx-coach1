// Connexion : un mot de passe par personne.
// - Matthieu (propriétaire, profil « main ») : APP_PASSWORD, comme avant.
// - Autres profils : code créé par Matthieu dans Réglages › Profils (empreinte PBKDF2 dans Supabase, voir profiles-server).
// Le cookie de session contient l'identifiant du profil et une signature HMAC : jamais de mot de passe.
// L'ancien cookie (empreinte SHA-256 d'APP_PASSWORD) reste valable pour Matthieu : pas de déconnexion à la mise à jour.

export const AUTH_COOKIE = "athx_auth";
/** Profil connecté, lisible par l'app (choix des données sur l'appareil). Ce n'est pas une preuve : le serveur lit AUTH_COOKIE. */
export const WHO_COOKIE = "athx_who";
export const OWNER = "main";
export const PROFILE_ID = /^[a-z0-9]{6,32}$/;

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");

/** Jeton « state » pour Strava : prouve que la connexion a été lancée depuis l'app. */
export async function oauthState(): Promise<string> {
  const bytes = new TextEncoder().encode(`athx-strava-state:${process.env.APP_PASSWORD ?? ""}:${process.env.STRAVA_CLIENT_SECRET ?? ""}`);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return hex(hash).slice(0, 32);
}

/** Ancien jeton de Matthieu (toujours accepté). */
export async function expectedToken(): Promise<string | null> {
  const pwd = process.env.APP_PASSWORD;
  if (!pwd) return null;
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`athx-coach:${pwd}`));
  return hex(hash);
}

async function sign(msg: string): Promise<string> {
  const secret = `athx-session:${process.env.APP_PASSWORD ?? ""}:${process.env.SESSION_SECRET ?? ""}`;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg)));
}

export async function sessionToken(profileId: string): Promise<string> {
  return `v2.${profileId}.${await sign(`profile:${profileId}`)}`;
}

type CookieJar = { get(name: string): { value: string } | undefined };

/**
 * Profil de la requête : OWNER, l'identifiant d'un autre profil, ou null si personne n'est connecté.
 * Sans APP_PASSWORD (développement), l'accès est libre et le profil vient du cookie lisible.
 */
export async function sessionProfile(cookies: CookieJar): Promise<string | null> {
  const legacy = await expectedToken();
  if (!legacy) {
    const who = cookies.get(WHO_COOKIE)?.value;
    return who && PROFILE_ID.test(who) ? who : OWNER;
  }
  const v = cookies.get(AUTH_COOKIE)?.value;
  if (!v) return null;
  if (v === legacy) return OWNER;
  const m = v.match(/^v2\.([a-z0-9]+)\.([0-9a-f]{64})$/);
  if (!m || (m[1] !== OWNER && !PROFILE_ID.test(m[1]))) return null;
  return (await sign(`profile:${m[1]}`)) === m[2] ? m[1] : null;
}

/** Cookies posés à la connexion. */
export const COOKIE_OPTS = {
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
};
