import { NextRequest, NextResponse } from "next/server";
import { createVerify } from "crypto";
import { supabase } from "@/lib/supabase";

// GHL Marketplace public key — used to verify webhook signatures.
// Ref: https://highlevel.stoplight.io/docs/integrations/webhook-verification
const GHL_PUBLIC_KEY = process.env.GHL_WEBHOOK_PUBLIC_KEY ?? "";

function verifySignature(raw: string, signatureB64: string | null): boolean {
  if (!GHL_PUBLIC_KEY || !signatureB64) return false;
  try {
    const v = createVerify("SHA256");
    v.update(raw);
    v.end();
    return v.verify(GHL_PUBLIC_KEY, signatureB64, "base64");
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const signature = req.headers.get("x-wh-signature");
  const valid = verifySignature(raw, signature);

  let payload: Record<string, unknown>;
  try { payload = JSON.parse(raw); }
  catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const type = (payload.type as string) ?? (payload.event as string) ?? "unknown";
  const locationId = (payload.locationId as string) ?? null;
  const companyId = (payload.companyId as string) ?? null;

  let dealerId: string | null = null;
  if (locationId) {
    const { data } = await supabase()
      .from("dealers")
      .select("id")
      .eq("ghl_location_id", locationId)
      .maybeSingle();
    dealerId = data?.id ?? null;
  }

  const { error } = await supabase().from("ghl_events").insert({
    dealer_id: dealerId,
    location_id: locationId,
    company_id: companyId,
    type,
    payload,
    signature_valid: valid,
  });

  if (error) {
    console.error("[GHL webhook] insert failed", error);
    return NextResponse.json({ error: "DB insert failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, signature_valid: valid });
}
