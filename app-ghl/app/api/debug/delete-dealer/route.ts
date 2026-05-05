import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function POST(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const locationId = searchParams.get("locationId");
  if (!locationId) {
    return NextResponse.json({ error: "locationId required" }, { status: 400 });
  }

  const db = supabase();

  const { error: tErr, count: tCount } = await db
    .from("ghl_tokens")
    .delete({ count: "exact" })
    .eq("location_id", locationId);

  const { error: dErr, count: dCount } = await db
    .from("dealers")
    .delete({ count: "exact" })
    .eq("ghl_location_id", locationId);

  return NextResponse.json({
    locationId,
    tokensDeleted: tCount ?? 0,
    dealersDeleted: dCount ?? 0,
    tokenError: tErr?.message || null,
    dealerError: dErr?.message || null,
  });
}
