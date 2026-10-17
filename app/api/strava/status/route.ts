import { NextResponse, type NextRequest } from "next/server";
import { readTokens, stravaConfigured } from "@/lib/strava";

export async function GET(request: NextRequest) {
  const tokens = await readTokens(request);
  return NextResponse.json({
    configured: stravaConfigured(),
    connected: Boolean(tokens),
    athlete: tokens?.athlete ?? null,
  });
}
