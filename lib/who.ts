// Profil connecté sur cet appareil (cookie lisible posé à la connexion). Matthieu = « main ».
// Sert à garder les données de chaque profil séparées sur le téléphone ; le serveur, lui, vérifie la session signée.

export const OWNER = "main";

export function currentProfile(): string {
  if (typeof document === "undefined") return OWNER;
  const m = document.cookie.match(/(?:^|;\s*)athx_who=([a-z0-9]+)/);
  return m ? m[1] : OWNER;
}

export const isGuestDevice = () => currentProfile() !== OWNER;
