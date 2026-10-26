import { NextResponse, type NextRequest } from "next/server";
import { oauthState } from "@/lib/auth";
import { publicOrigin, stravaConfigured } from "@/lib/strava";

export async function GET(request: NextRequest) {
  if (!stravaConfigured()) {
    return NextResponse.redirect(new URL("/reglages?strava=missing", request.url));
  }
  const url = new URL("https://www.strava.com/oauth/authorize");
  url.searchParams.set("client_id", process.env.STRAVA_CLIENT_ID!);
  url.searchParams.set("redirect_uri", `${publicOrigin(request.nextUrl.origin)}/api/strava/callback`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("approval_prompt", "auto");
  url.searchParams.set("scope", "read,activity:read_all,activity:write");
  url.searchParams.set("state", await oauthState());
  return NextResponse.redirect(url);
}
