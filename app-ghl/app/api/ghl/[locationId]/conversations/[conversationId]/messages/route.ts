import { NextRequest, NextResponse } from "next/server";
import { ghlLocation, GhlApiError } from "@/lib/ghl-client";
import { requireBotAuth } from "@/lib/bot-auth";

type Ctx = { params: Promise<{ locationId: string; conversationId: string }> };

async function run<T>(fn: () => Promise<T>) {
  try { return NextResponse.json(await fn()); }
  catch (e) {
    if (e instanceof GhlApiError) return NextResponse.json({ error: e.body }, { status: e.status });
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function GET(req: NextRequest, ctx: Ctx) {
  const fail = requireBotAuth(req); if (fail) return fail;
  const { locationId, conversationId } = await ctx.params;
  const { searchParams } = new URL(req.url);
  return run(() => ghlLocation(locationId, `/conversations/${conversationId}/messages`, {
    query: { limit: searchParams.get("limit") ?? "20", lastMessageId: searchParams.get("lastMessageId") ?? undefined },
  }));
}

export async function POST(req: NextRequest, ctx: Ctx) {
  const fail = requireBotAuth(req); if (fail) return fail;
  const { locationId, conversationId } = await ctx.params;
  const body = await req.json();
  return run(() => ghlLocation(locationId, `/conversations/messages`, {
    method: "POST",
    body: { ...body, conversationId, locationId },
  }));
}
