import { NextRequest, NextResponse } from "next/server";

export function requireBotAuth(req: NextRequest): NextResponse | null {
  const secret = process.env.BOT_SHARED_SECRET;
  if (!secret) return NextResponse.json({ error: "Server misconfigured: BOT_SHARED_SECRET not set" }, { status: 500 });
  const provided = req.headers.get("x-bot-secret");
  if (!provided || provided !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}
