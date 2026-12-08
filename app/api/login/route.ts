import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, COOKIE_OPTS, expectedToken, OWNER, sessionToken, WHO_COOKIE } from "@/lib/auth";
import { profileForPassword } from "@/lib/profiles-server";

// Un mot de passe par personne : APP_PASSWORD pour Matthieu, le code de chaque profil pour les autres.
export async function POST(request: NextRequest) {
  if (!(await expectedToken())) return NextResponse.json({ ok: true, profile: OWNER });

  const { password } = (await request.json().catch(() => ({}))) as { password?: string };
  if (!password) return NextResponse.json({ error: "Mot de passe incorrect" }, { status: 401 });
  const id = password === process.env.APP_PASSWORD ? OWNER : (await profileForPassword(password))?.id;
  if (!id) return NextResponse.json({ error: "Mot de passe incorrect" }, { status: 401 });

  const res = NextResponse.json({ ok: true, profile: id });
  res.cookies.set(AUTH_COOKIE, await sessionToken(id), { ...COOKIE_OPTS, httpOnly: true });
  res.cookies.set(WHO_COOKIE, id, { ...COOKIE_OPTS, httpOnly: false });
  return res;
}
