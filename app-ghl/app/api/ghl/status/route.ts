import { NextRequest, NextResponse } from "next/server";
import { getValidAccessTokenForCompany } from "@/lib/ghl-tokens";
import { supabase } from "@/lib/supabase";
const GHL_API_BASE = "https://services.leadconnectorhq.com";
const GHL_API_VERSION = "2021-07-28";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const companyId = searchParams.get("companyId");

  try {
    const { data: anyAgency } = await supabase()
      .from("ghl_tokens")
      .select("company_id")
      .is("location_id", null)
      .limit(1)
      .maybeSingle();

    const targetCompany = companyId ?? anyAgency?.company_id;
    if (!targetCompany) {
      return NextResponse.json({ connected: false, reason: "no_tokens", message: "Instala la app Admin via OAuth." });
    }

    let accessToken: string;
    try { accessToken = await getValidAccessTokenForCompany(targetCompany); }
    catch { return NextResponse.json({ connected: false, reason: "token_refresh_failed", companyId: targetCompany }); }

    // Use /locations/search which is covered by locations.readonly scope
    const res = await fetch(`${GHL_API_BASE}/locations/search?companyId=${targetCompany}&limit=1`, {
      headers: { Authorization: `Bearer ${accessToken}`, Version: GHL_API_VERSION },
    });
    if (!res.ok) return NextResponse.json({ connected: false, reason: "api_error", status: res.status, companyId: targetCompany });

    let companyName: string | null = null;
    try {
      const companyRes = await fetch(`${GHL_API_BASE}/companies/${targetCompany}`, {
        headers: { Authorization: `Bearer ${accessToken}`, Version: GHL_API_VERSION },
      });
      if (companyRes.ok) {
        const cjson = await companyRes.json();
        companyName = cjson?.company?.name || cjson?.name || null;
      }
    } catch {}

    return NextResponse.json({ connected: true, companyId: targetCompany, companyName });
  } catch (err) {
    return NextResponse.json({ connected: false, reason: "exception", message: (err as Error).message }, { status: 500 });
  }
}
