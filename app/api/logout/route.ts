import { NextResponse } from "next/server";
import { AUTH_COOKIE, WHO_COOKIE } from "@/lib/auth";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(AUTH_COOKIE);
  res.cookies.delete(WHO_COOKIE);
  return res;
}
