import { NextResponse } from "next/server";
import { clearTokens } from "@/lib/strava";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  await clearTokens(res);
  return res;
}
