// Protection simple par mot de passe pour une app perso (variable APP_PASSWORD).
// Le cookie contient une empreinte SHA-256 du mot de passe, jamais le mot de passe.

export const AUTH_COOKIE = "athx_auth";

export async function expectedToken(): Promise<string | null> {
  const pwd = process.env.APP_PASSWORD;
  if (!pwd) return null;
  const bytes = new TextEncoder().encode(`athx-coach:${pwd}`);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
