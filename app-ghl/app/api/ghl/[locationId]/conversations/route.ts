import { NextRequest, NextResponse } from "next/server";
import { ghlLocation, GhlApiError } from "@/lib/ghl-client";
import { requireBotAuth } from "@/lib/bot-auth";

export async function GET(req: NextRequest, ctx: { params: Promise<{ locationId: string }> }) {
  const fail = requireBotAuth(req); if (fail) return fail;
  const { locationId } = await ctx.params;
  const { searchParams } = new URL(req.url);
  try {
    const data = await ghlLocation(locationId, "/conversations/search", {
      query: {
        locationId,
        contactId: searchParams.get("contactId") ?? undefined,
        limit: searchParams.get("limit") ?? "20",
        startAfter: searchParams.get("startAfter") ?? undefined,
      },
    });
    return NextResponse.json(data);
  } catch (e) {
    if (e instanceof GhlApiError) return NextResponse.json({ error: e.body }, { status: e.status });
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
