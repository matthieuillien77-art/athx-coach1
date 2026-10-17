import { NextResponse, type NextRequest } from "next/server";
import { exchangeCode, writeTokens } from "@/lib/strava";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const error = request.nextUrl.searchParams.get("error");
  if (error || !code) {
    return NextResponse.redirect(new URL("/reglages?strava=refused", request.url));
  }
  try {
    const tokens = await exchangeCode(code);
    const res = NextResponse.redirect(new URL("/reglages?strava=ok", request.url));
    writeTokens(res, tokens);
    return res;
  } catch {
    return NextResponse.redirect(new URL("/reglages?strava=error", request.url));
  }
}
