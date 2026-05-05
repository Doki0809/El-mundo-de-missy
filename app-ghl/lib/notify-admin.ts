const BOT_URL = process.env.BOT_MISSY_URL || "https://bot-missy-production.up.railway.app";
const BOT_SECRET = process.env.BOT_SHARED_SECRET;

export async function notifyAdmin(text: string): Promise<void> {
  if (!BOT_SECRET) {
    console.warn("[notifyAdmin] BOT_SHARED_SECRET not set; skipping");
    return;
  }
  try {
    await fetch(`${BOT_URL}/api/internal/notify-admin`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Bot-Secret": BOT_SECRET,
      },
      body: JSON.stringify({ text }),
    });
  } catch (err) {
    console.warn("[notifyAdmin] Error:", (err as Error).message);
  }
}
