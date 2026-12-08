import { NextResponse, type NextRequest } from "next/server";
import { expectedToken, OWNER, sessionProfile } from "./lib/auth";

const PUBLIC = ["/login", "/api/login", "/api/logout", "/api/strava/callback", "/api/cron", "/strava-ok", "/manifest.webmanifest", "/sw.js", "/offline"];
/** Réservé à Matthieu : son Strava et ses notifications de pesée. */
const OWNER_ONLY = ["/api/strava", "/api/push"];

export async function proxy(request: NextRequest) {
  if (!(await expectedToken())) return NextResponse.next(); // pas de mot de passe défini : accès libre (dev)

  const { pathname } = request.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }
  const profile = await sessionProfile(request.cookies);
  if (profile) {
    if (profile !== OWNER && OWNER_ONLY.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
      return NextResponse.json({ error: "réservé au propriétaire" }, { status: 403 });
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "non autorisé" }, { status: 401 });
  }
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icons/|favicon).*)"],
};
