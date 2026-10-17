import { NextResponse, type NextRequest } from "next/server";
import { oauthState } from "@/lib/auth";
import { exchangeCode, writeTokens } from "@/lib/strava";

// Route publique (Strava y renvoie après l'autorisation, parfois dans une fenêtre sans cookie de l'app).
// Le paramètre state vérifie que la connexion a bien été lancée depuis l'app.
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const code = sp.get("code");
  if (sp.get("error") || !code) {
    return NextResponse.redirect(new URL("/reglages?strava=refused", request.url));
  }
  if (sp.get("state") !== (await oauthState())) {
    return NextResponse.redirect(new URL("/reglages?strava=error", request.url));
  }
  try {
    const tokens = await exchangeCode(code);
    const res = NextResponse.redirect(new URL("/strava-ok", request.url));
    await writeTokens(res, tokens);
    return res;
  } catch {
    return NextResponse.redirect(new URL("/reglages?strava=error", request.url));
  }
}
