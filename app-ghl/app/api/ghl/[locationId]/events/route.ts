import { NextRequest, NextResponse } from "next/server";
import { requireBotAuth } from "@/lib/bot-auth";
import { supabase } from "@/lib/supabase";

export async function GET(req: NextRequest, ctx: { params: Promise<{ locationId: string }> }) {
  const fail = requireBotAuth(req); if (fail) return fail;
  const { locationId } = await ctx.params;
  const { searchParams } = new URL(req.url);
  const limit = Math.min(Number(searchParams.get("limit") ?? "50"), 200);
  const type = searchParams.get("type");

  let q = supabase()
    .from("ghl_events")
    .select("id, type, payload, received_at, processed_at, signature_valid")
    .eq("location_id", locationId)
    .order("received_at", { ascending: false })
    .limit(limit);
  if (type) q = q.eq("type", type);

  const { data, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ events: data });
}
