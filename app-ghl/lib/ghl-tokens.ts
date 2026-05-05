import { createClient, SupabaseClient } from "@supabase/supabase-js";

let _supabase: SupabaseClient | null = null;
function supabase() {
  if (_supabase) return _supabase;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL / SUPABASE_KEY not configured");
  _supabase = createClient(url, key);
  return _supabase;
}

export type TokenScope = "agency" | "subaccount";

export interface GHLTokens {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  company_id: string;
  location_id: string | null;
  scope: TokenScope;
}

function rowId(scope: TokenScope, location_id: string | null, company_id: string): string {
  if (scope === "subaccount" && location_id) return `subaccount_${location_id}`;
  return `agency_${company_id}`;
}

function clientCreds(scope: TokenScope): { id: string; secret: string } {
  if (scope === "agency") {
    return {
      id: process.env.GHL_AGENCY_CLIENT_ID!,
      secret: process.env.GHL_AGENCY_CLIENT_SECRET!,
    };
  }
  return {
    id: process.env.GHL_SUB_CLIENT_ID!,
    secret: process.env.GHL_SUB_CLIENT_SECRET!,
  };
}

export async function saveTokens(t: GHLTokens): Promise<void> {
  const id = rowId(t.scope, t.location_id, t.company_id);
  const { error } = await supabase().from("ghl_tokens").upsert(
    {
      id,
      access_token: t.access_token,
      refresh_token: t.refresh_token,
      expires_at: t.expires_at,
      company_id: t.company_id,
      location_id: t.location_id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );
  if (error) throw new Error(`Failed to save GHL tokens: ${error.message}`);
}

export async function getTokensByLocation(location_id: string): Promise<GHLTokens | null> {
  const { data, error } = await supabase()
    .from("ghl_tokens")
    .select("*")
    .eq("location_id", location_id)
    .maybeSingle();
  if (error) throw new Error(`Failed to read tokens: ${error.message}`);
  if (!data) return null;
  return mapRow(data, "subaccount");
}

export async function getTokensByCompany(company_id: string): Promise<GHLTokens | null> {
  const { data, error } = await supabase()
    .from("ghl_tokens")
    .select("*")
    .eq("company_id", company_id)
    .is("location_id", null)
    .maybeSingle();
  if (error) throw new Error(`Failed to read company tokens: ${error.message}`);
  if (!data) return null;
  return mapRow(data, "agency");
}

function mapRow(data: Record<string, unknown>, scope: TokenScope): GHLTokens {
  return {
    access_token: data.access_token as string,
    refresh_token: data.refresh_token as string,
    expires_at: Number(data.expires_at),
    company_id: data.company_id as string,
    location_id: (data.location_id as string | null) ?? null,
    scope,
  };
}

async function refresh(tokens: GHLTokens): Promise<GHLTokens> {
  const { id, secret } = clientCreds(tokens.scope);
  const res = await fetch("https://services.leadconnectorhq.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: id,
      client_secret: secret,
      grant_type: "refresh_token",
      refresh_token: tokens.refresh_token,
    }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`GHL refresh failed (${res.status}): ${err}`);
  }
  const r = await res.json();
  const updated: GHLTokens = {
    access_token: r.access_token,
    refresh_token: r.refresh_token ?? tokens.refresh_token,
    expires_at: Date.now() + (r.expires_in ?? 86400) * 1000,
    company_id: r.companyId ?? tokens.company_id,
    location_id: r.locationId ?? tokens.location_id,
    scope: tokens.scope,
  };
  await saveTokens(updated);
  return updated;
}

export async function getValidAccessTokenForLocation(location_id: string): Promise<string> {
  const t = await getTokensByLocation(location_id);
  if (t) {
    if (Date.now() < t.expires_at - 60_000) return t.access_token;
    const refreshed = await refresh(t);
    return refreshed.access_token;
  }
  // Fallback: mint a location token from an agency token
  return mintLocationTokenFromAgency(location_id);
}

async function mintLocationTokenFromAgency(location_id: string): Promise<string> {
  const { data, error } = await supabase()
    .from("ghl_tokens")
    .select("*")
    .is("location_id", null)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`Failed to list agency tokens: ${error.message}`);
  if (!data || data.length === 0) {
    throw new Error(`No GHL tokens for location ${location_id}. Install the app.`);
  }
  let lastErr: string | null = null;
  for (const row of data) {
    const agencyTokens = mapRow(row as Record<string, unknown>, "agency");
    try {
      const fresh = Date.now() < agencyTokens.expires_at - 60_000
        ? agencyTokens
        : await refresh(agencyTokens);
      const res = await fetch("https://services.leadconnectorhq.com/oauth/locationToken", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${fresh.access_token}`,
          Version: "2021-07-28",
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          companyId: fresh.company_id,
          locationId: location_id,
        }),
      });
      if (!res.ok) {
        lastErr = `${res.status}: ${await res.text()}`;
        continue;
      }
      const r = await res.json();
      const minted: GHLTokens = {
        access_token: r.access_token,
        refresh_token: "",
        expires_at: Date.now() + (r.expires_in ?? 86400) * 1000,
        company_id: fresh.company_id,
        location_id,
        scope: "subaccount",
      };
      await saveTokens(minted);
      return minted.access_token;
    } catch (e) {
      lastErr = (e as Error).message;
    }
  }
  throw new Error(`No GHL tokens for location ${location_id}. Install the app. (${lastErr ?? "agency fallback failed"})`);
}

export async function getValidAccessTokenForCompany(company_id: string): Promise<string> {
  const t = await getTokensByCompany(company_id);
  if (!t) throw new Error(`No GHL agency tokens for company ${company_id}. Install the app.`);
  if (Date.now() < t.expires_at - 60_000) return t.access_token;
  const refreshed = await refresh(t);
  return refreshed.access_token;
}
