import { NextRequest, NextResponse } from "next/server";
import { ghlLocation, GhlApiError } from "@/lib/ghl-client";
import { requireBotAuth } from "@/lib/bot-auth";

export async function GET(req: NextRequest, ctx: { params: Promise<{ locationId: string }> }) {
  const authFail = requireBotAuth(req);
  if (authFail) return authFail;
  const { locationId } = await ctx.params;
  const { searchParams } = new URL(req.url);

  try {
    const data = await ghlLocation(locationId, "/contacts/", {
      query: {
        locationId,
        query: searchParams.get("query") ?? undefined,
        limit: searchParams.get("limit") ?? "20",
        startAfter: searchParams.get("startAfter") ?? undefined,
        startAfterId: searchParams.get("startAfterId") ?? undefined,
      },
    });
    return NextResponse.json(data);
  } catch (e) {
    if (e instanceof GhlApiError) return NextResponse.json({ error: e.body }, { status: e.status });
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ locationId: string }> }) {
  const authFail = requireBotAuth(req);
  if (authFail) return authFail;
  const { locationId } = await ctx.params;
  const body = await req.json();

  try {
    const data = await ghlLocation(locationId, "/contacts/", {
      method: "POST",
      body: { ...body, locationId },
    });
    return NextResponse.json(data);
  } catch (e) {
    if (e instanceof GhlApiError) return NextResponse.json({ error: e.body }, { status: e.status });
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
