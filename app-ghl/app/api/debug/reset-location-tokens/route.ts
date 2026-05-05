import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function POST(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const locationId = searchParams.get("locationId");

  const q = supabase().from("ghl_tokens").delete({ count: "exact" }).not("location_id", "is", null);
  if (locationId) q.eq("location_id", locationId);

  const { error, count } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ deleted: count ?? 0, scope: locationId || "all-subaccounts" });
}
