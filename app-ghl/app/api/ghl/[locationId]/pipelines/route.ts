import { NextRequest, NextResponse } from "next/server";
import { ghlLocation, GhlApiError } from "@/lib/ghl-client";
import { requireBotAuth } from "@/lib/bot-auth";

export async function GET(req: NextRequest, ctx: { params: Promise<{ locationId: string }> }) {
  const fail = requireBotAuth(req); if (fail) return fail;
  const { locationId } = await ctx.params;
  try {
    const data = await ghlLocation(locationId, "/opportunities/pipelines", { query: { locationId } });
    return NextResponse.json(data);
  } catch (e) {
    if (e instanceof GhlApiError) return NextResponse.json({ error: e.body }, { status: e.status });
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
