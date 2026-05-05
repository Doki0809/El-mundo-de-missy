import { NextRequest, NextResponse } from "next/server";
import { ghlLocation, GhlApiError } from "@/lib/ghl-client";
import { requireBotAuth } from "@/lib/bot-auth";

type Ctx = { params: Promise<{ locationId: string }> };

async function run<T>(fn: () => Promise<T>) {
  try { return NextResponse.json(await fn()); }
  catch (e) {
    if (e instanceof GhlApiError) return NextResponse.json({ error: e.body }, { status: e.status });
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function GET(req: NextRequest, ctx: Ctx) {
  const fail = requireBotAuth(req); if (fail) return fail;
  const { locationId } = await ctx.params;
  const { searchParams } = new URL(req.url);
  return run(() => ghlLocation(locationId, "/calendars/events", {
    query: {
      locationId,
      calendarId: searchParams.get("calendarId") ?? undefined,
      userId: searchParams.get("userId") ?? undefined,
      startTime: searchParams.get("startTime") ?? undefined,
      endTime: searchParams.get("endTime") ?? undefined,
    },
  }));
}

export async function POST(req: NextRequest, ctx: Ctx) {
  const fail = requireBotAuth(req); if (fail) return fail;
  const { locationId } = await ctx.params;
  const body = await req.json();
  return run(() => ghlLocation(locationId, "/calendars/events/appointments", {
    method: "POST",
    body: { ...body, locationId },
  }));
}
