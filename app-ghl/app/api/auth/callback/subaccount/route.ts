import { NextRequest, NextResponse } from "next/server";
import { saveTokens } from "@/lib/ghl-tokens";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  if (!code) return NextResponse.json({ error: "Missing code" }, { status: 400 });

  const redirect_uri = `${new URL(req.url).origin}/api/auth/callback/subaccount`;

  const res = await fetch("https://services.leadconnectorhq.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GHL_SUB_CLIENT_ID!,
      client_secret: process.env.GHL_SUB_CLIENT_SECRET!,
      grant_type: "authorization_code",
      code,
      redirect_uri,
      user_type: "Location",
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error("[OAuth subaccount] token exchange failed", err);
    return NextResponse.json({ error: "Token exchange failed", detail: err }, { status: 500 });
  }

  const t = await res.json();
  await saveTokens({
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    expires_at: Date.now() + (t.expires_in ?? 86400) * 1000,
    company_id: t.companyId,
    location_id: t.locationId ?? null,
    scope: "subaccount",
  });

  return NextResponse.redirect(new URL("/?oauth=subaccount_success", req.url));
}
