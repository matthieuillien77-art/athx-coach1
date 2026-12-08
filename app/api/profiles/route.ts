import { NextResponse, type NextRequest } from "next/server";
import { OWNER, sessionProfile } from "@/lib/auth";
import { createProfile, findProfile, listProfiles, profileForPassword, removeProfile, setProfilePassword } from "@/lib/profiles-server";

// Profils : Matthieu crée, renomme le code ou retire les profils ; chacun peut lire le sien (prénom).

const supabaseReady = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

async function checkCode(password: unknown): Promise<string | null> {
  if (typeof password !== "string" || password.trim().length < 6) return "Le code doit faire au moins 6 caractères.";
  if (password === process.env.APP_PASSWORD) return "Ce code est déjà le tien : choisis-en un autre.";
  if (await profileForPassword(password)) return "Ce code est déjà pris par un autre profil.";
  return null;
}

export async function GET(request: NextRequest) {
  const me = await sessionProfile(request.cookies);
  if (!me) return NextResponse.json({ error: "non autorisé" }, { status: 401 });
  if (me !== OWNER) {
    const p = await findProfile(me);
    return NextResponse.json({ me: p ? { id: p.id, name: p.name } : null, owner: false });
  }
  const list = await listProfiles();
  return NextResponse.json({
    owner: true, storage: supabaseReady(),
    profiles: list.map((p) => ({ id: p.id, name: p.name, createdAt: p.createdAt })),
  });
}

export async function POST(request: NextRequest) {
  if ((await sessionProfile(request.cookies)) !== OWNER) return NextResponse.json({ error: "réservé au propriétaire" }, { status: 403 });
  if (!supabaseReady()) return NextResponse.json({ error: "Supabase n'est pas configuré : les profils ont besoin du stockage en ligne." }, { status: 501 });
  const body = (await request.json().catch(() => null)) as
    | { action: "create"; name?: string; password?: string }
    | { action: "password"; id?: string; password?: string }
    | { action: "remove"; id?: string }
    | null;
  if (!body) return NextResponse.json({ error: "requête vide" }, { status: 400 });

  if (body.action === "create") {
    const name = body.name?.trim().slice(0, 40);
    if (!name) return NextResponse.json({ error: "Donne un prénom au profil." }, { status: 400 });
    const err = await checkCode(body.password);
    if (err) return NextResponse.json({ error: err }, { status: 400 });
    const p = await createProfile(name, body.password!);
    if (!(await findProfile(p.id))) return NextResponse.json({ error: "Supabase n'a pas enregistré le profil, réessaie." }, { status: 502 });
    return NextResponse.json({ ok: true, profile: { id: p.id, name: p.name, createdAt: p.createdAt } });
  }
  if (body.action === "password") {
    const err = await checkCode(body.password);
    if (err) return NextResponse.json({ error: err }, { status: 400 });
    if (!body.id || !(await setProfilePassword(body.id, body.password!))) return NextResponse.json({ error: "Profil introuvable." }, { status: 404 });
    return NextResponse.json({ ok: true });
  }
  if (body.action === "remove") {
    if (!body.id) return NextResponse.json({ error: "Profil introuvable." }, { status: 404 });
    await removeProfile(body.id);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "action inconnue" }, { status: 400 });
}
