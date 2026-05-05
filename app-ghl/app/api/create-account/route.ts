import { NextRequest, NextResponse } from "next/server";
import { FormData } from "@/types/form";
import { getValidAccessTokenForCompany, getValidAccessTokenForLocation } from "@/lib/ghl-tokens";
import { supabase } from "@/lib/supabase";
import { notifyAdmin } from "@/lib/notify-admin";

const GHL_API_BASE = "https://services.leadconnectorhq.com";
const GHL_API_VERSION = "2021-07-28";
const SNAPSHOT_ID = "I3yPkxoJWEbgZ9YjL2JJ";

function ghlHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    Version: GHL_API_VERSION,
  };
}

async function ghlPost<T>(path: string, body: unknown, token: string): Promise<T> {
  const res = await fetch(`${GHL_API_BASE}${path}`, {
    method: "POST",
    headers: ghlHeaders(token),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GHL ${path} failed (${res.status}): ${text}`);
  }
  return res.json() as Promise<T>;
}

async function ghlPut<T>(path: string, body: unknown, token: string): Promise<T> {
  const res = await fetch(`${GHL_API_BASE}${path}`, {
    method: "PUT",
    headers: ghlHeaders(token),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GHL ${path} failed (${res.status}): ${text}`);
  }
  return res.json() as Promise<T>;
}

function ghlRoleMap(role: string): string {
  switch (role) {
    case "Admin": return "admin";
    case "Vendedor": return "user";
    default: return "user";
  }
}

export async function POST(req: NextRequest) {
  let body: FormData;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const {
    dealerName, ownerName, ownerEmail, ownerPhone,
    teamMembers, country, province, city, region,
    postalCode, googleMapsUrl, businessHours, timezone,
  } = body as FormData & { timezone?: string };

  if (!dealerName || !ownerEmail) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }
  if (!country || country.length !== 2) {
    return NextResponse.json(
      { error: "country must be a 2-letter ISO code (e.g. DO, AR, MX)" },
      { status: 400 }
    );
  }
  const locationTimezone = timezone?.trim() || "America/Argentina/Buenos_Aires";

  try {
    const { data: agencyRow } = await supabase()
      .from("ghl_tokens")
      .select("company_id")
      .is("location_id", null)
      .limit(1)
      .maybeSingle();
    const companyId = agencyRow?.company_id;
    if (!companyId) {
      return NextResponse.json(
        { error: "GHL not connected. Install the Admin app via OAuth first." },
        { status: 503 }
      );
    }
    const token = await getValidAccessTokenForCompany(companyId);

    // 1. Create Location (sub-account).
    // GHL responds with the location object at the top level: { id, name, ... }
    const locationRes = await ghlPost<{ id?: string; location?: { id: string } }>(
      "/locations/",
      {
        name: dealerName,
        companyId,
        address: city,
        city,
        state: province,
        postalCode,
        country,
        email: ownerEmail,
        phone: ownerPhone,
        website: googleMapsUrl,
        timezone: locationTimezone,
        snapshotId: SNAPSHOT_ID,
      },
      token
    );
    const locationId = locationRes.id ?? locationRes.location?.id;
    if (!locationId) {
      console.error("[Carbot Xpress] Unexpected GHL response", locationRes);
      return NextResponse.json(
        { error: "GHL returned unexpected response (missing location id)" },
        { status: 502 }
      );
    }
    console.log(`[Carbot Xpress] Location created: ${locationId}`);

    // Mint location-scoped token for sub-account operations (users, custom values)
    let locationToken: string | null = null;
    try {
      locationToken = await getValidAccessTokenForLocation(locationId);
      console.log(`[Carbot Xpress] Location token minted for ${locationId}`);
    } catch (e) {
      console.warn(`[Carbot Xpress] Location token mint failed, will fall back to agency token:`, (e as Error).message);
    }
    const subToken = locationToken ?? token;

    // 2. Set Custom Values (best-effort — one POST per value, non-fatal)
    const customValues = [
      { name: "dealer_name", value: dealerName },
      { name: "owner_name", value: ownerName },
      { name: "owner_email", value: ownerEmail },
      { name: "owner_phone", value: ownerPhone },
      { name: "country", value: country },
      { name: "province", value: province },
      { name: "city", value: city },
      { name: "region", value: region },
      { name: "postal_code", value: postalCode },
      { name: "google_maps_url", value: googleMapsUrl },
      { name: "business_hours", value: businessHours },
      { name: "team_count", value: String(teamMembers.length) },
    ];
    for (const cv of customValues) {
      try {
        await ghlPost(`/locations/${locationId}/customValues`, cv, subToken);
      } catch (e) {
        console.warn(`[Carbot Xpress] customValue ${cv.name} skipped:`, (e as Error).message);
      }
    }
    console.log(`[Carbot Xpress] Custom values processed for ${locationId}`);

    // 3. Create owner user — try subToken first, then agency token
    const userWarnings: string[] = [];
    const tryCreateUser = async (payload: Record<string, unknown>, label: string) => {
      try {
        await ghlPost("/users/", payload, subToken);
        console.log(`[Carbot Xpress] ${label} created (subToken)`);
        return true;
      } catch (e1) {
        const msg1 = (e1 as Error).message;
        console.warn(`[Carbot Xpress] ${label} subToken failed:`, msg1);
        try {
          await ghlPost("/users/", payload, token);
          console.log(`[Carbot Xpress] ${label} created (agency token)`);
          return true;
        } catch (e2) {
          const msg2 = (e2 as Error).message;
          console.warn(`[Carbot Xpress] ${label} agency failed:`, msg2);
          userWarnings.push(`${label}: ${msg2}`);
          return false;
        }
      }
    };

    await tryCreateUser(
      {
        companyId,
        locationIds: [locationId],
        firstName: ownerName.split(" ")[0] ?? ownerName,
        lastName: ownerName.split(" ").slice(1).join(" ") || "-",
        email: ownerEmail,
        phone: ownerPhone,
        type: "account",
        role: "admin",
      },
      `Owner ${ownerEmail}`
    );

    // 4. Create team members (best-effort)
    for (const member of teamMembers) {
      await tryCreateUser(
        {
          companyId,
          locationIds: [locationId],
          firstName: member.name.split(" ")[0] ?? member.name,
          lastName: member.name.split(" ").slice(1).join(" ") || "-",
          email: member.email,
          phone: member.phone || undefined,
          type: "account",
          role: ghlRoleMap(member.role),
        },
        `Member ${member.email}`
      );
    }

    // 5. Apply snapshot (best-effort)
    try {
      await ghlPost(
        `/snapshots/share/link`,
        {
          snapshot_id: SNAPSHOT_ID,
          companyId,
          relationship_type: "location",
          location_id: locationId,
          share_type: "permanent_link",
        },
        token
      );
      console.log(`[Carbot Xpress] Snapshot applied: ${SNAPSHOT_ID}`);
    } catch (e) {
      console.warn(`[Carbot Xpress] Snapshot skipped:`, (e as Error).message);
    }

    // 6. Save dealer to Supabase with full metadata
    const { data: dealer, error: dealerError } = await supabase()
      .from("dealers")
      .insert({
        group_id: `ghl_${locationId}`,
        group_name: dealerName,
        dealer_name: dealerName,
        ghl_location_id: locationId,
        ghl_api_key: "oauth",
        ghl_installed: true,
        owner_name: ownerName,
        owner_email: ownerEmail,
        owner_phone: ownerPhone,
        address: city, // Temporary fallback if full address not in form
        city,
        state: province,
        country,
        postal_code: postalCode,
        google_maps_url: googleMapsUrl,
        business_hours: businessHours,
        status: "active",
        metadata: {
          hp_link: `https://app.gohighlevel.com/v2/location/${locationId}/settings/custom_values`,
          onboarded_at: new Date().toISOString()
        }
      })
      .select("id")
      .single();

    if (dealerError) {
      console.error(`[Carbot Xpress] Supabase dealer save error:`, dealerError.message);
    } else {
      console.log(`[Carbot Xpress] Dealer saved to Supabase: ${dealer.id}`);

      // 7. Save all members to the usuarios table
      const members = [
        {
          dealer_id: dealer.id,
          name: ownerName,
          email: ownerEmail,
          phone: ownerPhone,
          role: "admin",
          status: "active",
        },
        ...teamMembers.map((m) => ({
          dealer_id: dealer.id,
          name: m.name,
          email: m.email,
          phone: m.phone || null,
          role: m.role === "Admin" ? "admin" : "user",
          status: "active",
        })),
      ];

      const { error: membersError } = await supabase()
        .from("usuarios")
        .insert(members);

      if (membersError) {
        console.error(`[Carbot Xpress] Supabase members save error:`, membersError.message);
      } else {
        console.log(`[Carbot Xpress] ${members.length} members saved to Supabase`);
      }
    }

    notifyAdmin(
      `🆕 Nuevo dealer creado en la app\n\n` +
      `• Nombre: ${dealerName}\n` +
      `• Dueño: ${ownerName} (${ownerEmail})\n` +
      `• País: ${country} — ${city || "—"}\n` +
      `• Location ID: ${locationId}\n` +
      `• Miembros: ${teamMembers.length}` +
      (userWarnings.length ? `\n⚠️ Warnings: ${userWarnings.length}` : "")
    ).catch(() => {});

    return NextResponse.json({
      success: true,
      accountId: locationId,
      userWarnings: userWarnings.length ? userWarnings : undefined,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[Carbot Xpress] create-account error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
