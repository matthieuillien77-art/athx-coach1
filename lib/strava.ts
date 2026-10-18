import type { NextRequest, NextResponse } from "next/server";
import { deleteRow, getRow, putRow } from "./supabase";

// Les jetons Strava sont gardés à deux endroits :
// - un cookie (rapide, par navigateur) ;
// - Supabase (ligne "strava"), pour que l'app installée sur l'iPhone, Safari et l'ordinateur
//   partagent la même connexion, même si l'autorisation Strava s'est faite dans une autre fenêtre.
const ROW = "strava";

export const STRAVA_COOKIE = "athx_strava";

export interface StravaTokens {
  access_token: string;
  refresh_token: string;
  expires_at: number; // secondes epoch
  athlete?: string;
}

/**
 * Adresse publique de l'app pour le retour Strava : toujours le domaine principal,
 * même si l'app est ouverte depuis une adresse de déploiement Vercel (…-xxxx.vercel.app).
 * Priorité : APP_URL (si défini) > domaine de production Vercel > adresse de la requête.
 */
export function publicOrigin(requestOrigin: string): string {
  const explicit = process.env.APP_URL?.replace(/\/$/, "");
  if (explicit) return explicit.startsWith("http") ? explicit : `https://${explicit}`;
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (prod) return `https://${prod}`;
  return requestOrigin;
}

export function stravaConfigured(): boolean {
  return Boolean(process.env.STRAVA_CLIENT_ID && process.env.STRAVA_CLIENT_SECRET);
}

export async function readTokens(request: NextRequest): Promise<StravaTokens | null> {
  // Supabase d'abord : c'est la connexion partagée par tous tes appareils, et elle survit aux
  // redéploiements. Le cookie ne sert que de secours (et recopie la connexion dans Supabase).
  const saved = await getRow<StravaTokens>(ROW);
  if (saved?.refresh_token) return saved;
  const raw = request.cookies.get(STRAVA_COOKIE)?.value;
  if (!raw) return null;
  try {
    const t = JSON.parse(raw) as StravaTokens;
    if (t?.refresh_token) { await putRow(ROW, t); return t; }
  } catch {
    /* cookie illisible */
  }
  return null;
}

export async function clearTokens(res: NextResponse) {
  res.cookies.delete(STRAVA_COOKIE);
  await deleteRow(ROW);
}

export async function writeTokens(res: NextResponse, tokens: StravaTokens) {
  await putRow(ROW, tokens);
  res.cookies.set(STRAVA_COOKIE, JSON.stringify(tokens), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
}

async function tokenRequest(params: Record<string, string>): Promise<StravaTokens> {
  const res = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.STRAVA_CLIENT_ID,
      client_secret: process.env.STRAVA_CLIENT_SECRET,
      ...params,
    }),
  });
  if (!res.ok) throw new Error(`Strava ${res.status}: ${await res.text()}`);
  const j = await res.json();
  return {
    access_token: j.access_token,
    refresh_token: j.refresh_token,
    expires_at: j.expires_at,
    athlete: j.athlete ? `${j.athlete.firstname ?? ""} ${j.athlete.lastname ?? ""}`.trim() : undefined,
  };
}

export const exchangeCode = (code: string) => tokenRequest({ code, grant_type: "authorization_code" });

/** Renvoie des jetons valides, rafraîchis si besoin (changed = true si à réécrire). */
export async function freshTokens(t: StravaTokens): Promise<{ tokens: StravaTokens; changed: boolean }> {
  if (t.expires_at - 120 > Date.now() / 1000) return { tokens: t, changed: false };
  const next = await tokenRequest({ refresh_token: t.refresh_token, grant_type: "refresh_token" });
  return { tokens: { ...next, athlete: next.athlete ?? t.athlete }, changed: true };
}
