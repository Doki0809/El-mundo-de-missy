import { NextRequest, NextResponse } from "next/server";
import { ghlLocation, GhlApiError } from "@/lib/ghl-client";
import { requireBotAuth } from "@/lib/bot-auth";

type Ctx = { params: Promise<{ locationId: string; contactId: string }> };

async function run<T>(fn: () => Promise<T>) {
  try {
    return NextResponse.json(await fn());
  } catch (e) {
    if (e instanceof GhlApiError) return NextResponse.json({ error: e.body }, { status: e.status });
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function GET(req: NextRequest, ctx: Ctx) {
  const fail = requireBotAuth(req); if (fail) return fail;
  const { locationId, contactId } = await ctx.params;
  return run(() => ghlLocation(locationId, `/contacts/${contactId}`));
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  const fail = requireBotAuth(req); if (fail) return fail;
  const { locationId, contactId } = await ctx.params;
  const body = await req.json();
  return run(() => ghlLocation(locationId, `/contacts/${contactId}`, { method: "PUT", body }));
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const fail = requireBotAuth(req); if (fail) return fail;
  const { locationId, contactId } = await ctx.params;
  return run(() => ghlLocation(locationId, `/contacts/${contactId}`, { method: "DELETE" }));
}
