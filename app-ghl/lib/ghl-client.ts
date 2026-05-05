import { getValidAccessTokenForLocation, getValidAccessTokenForCompany } from "./ghl-tokens";

const GHL_BASE = "https://services.leadconnectorhq.com";
const GHL_API_VERSION = "2021-07-28";

export interface GhlFetchOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Record<string, string | number | undefined>;
  body?: unknown;
  headers?: Record<string, string>;
}

export class GhlApiError extends Error {
  constructor(public status: number, public body: string, public path: string) {
    super(`GHL API ${status} on ${path}: ${body}`);
  }
}

async function call(token: string, path: string, opts: GhlFetchOptions = {}): Promise<unknown> {
  const url = new URL(path.startsWith("http") ? path : `${GHL_BASE}${path}`);
  if (opts.query) {
    for (const [k, v] of Object.entries(opts.query)) {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    }
  }
  const res = await fetch(url.toString(), {
    method: opts.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Version: GHL_API_VERSION,
      Accept: "application/json",
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
      ...opts.headers,
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) throw new GhlApiError(res.status, text, path);
  return text ? JSON.parse(text) : null;
}

export async function ghlLocation(location_id: string, path: string, opts?: GhlFetchOptions) {
  const token = await getValidAccessTokenForLocation(location_id);
  return call(token, path, opts);
}

export async function ghlCompany(company_id: string, path: string, opts?: GhlFetchOptions) {
  const token = await getValidAccessTokenForCompany(company_id);
  return call(token, path, opts);
}
