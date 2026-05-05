import { NextRequest, NextResponse } from "next/server";

const KEY = process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

type Comp = { long_name: string; short_name: string; types: string[] };

async function getDetails(placeId: string) {
  const detailsRes = await fetch(
    `https://maps.googleapis.com/maps/api/place/details/json?place_id=${placeId}&fields=address_component,formatted_address,geometry,name,url,international_phone_number,website,opening_hours&key=${KEY}`
  );
  const detailsJson = await detailsRes.json();
  const result = detailsJson?.result || {};
  const comps: Comp[] = result.address_components || [];
  const get = (type: string, short = false) => {
    const c = comps.find((ac) => ac.types.includes(type));
    return c ? (short ? c.short_name : c.long_name) : "";
  };
  const lat = result.geometry?.location?.lat;
  const lng = result.geometry?.location?.lng;
  let timezone = "";
  if (lat != null && lng != null) {
    try {
      const ts = Math.floor(Date.now() / 1000);
      const tzRes = await fetch(
        `https://maps.googleapis.com/maps/api/timezone/json?location=${lat},${lng}&timestamp=${ts}&key=${KEY}`
      );
      const tzJson = await tzRes.json();
      timezone = tzJson?.timeZoneId || "";
    } catch {}
  }
  return {
    placeId,
    name: result.name,
    formattedAddress: result.formatted_address,
    country: get("country", true),
    province: get("administrative_area_level_1"),
    city: get("locality") || get("administrative_area_level_2"),
    region: get("administrative_area_level_2") || get("sublocality"),
    postalCode: get("postal_code") || get("postal_code_prefix"),
    timezone,
    lat,
    lng,
    googleMapsUrl: result.url,
    phone: result.international_phone_number || "",
    website: result.website || "",
    openingHours: result.opening_hours?.weekday_text || [],
  };
}

export async function GET(req: NextRequest) {
  if (!KEY) {
    return NextResponse.json({ error: "GOOGLE_MAPS_API_KEY not configured" }, { status: 500 });
  }
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q");
  if (!q) return NextResponse.json({ error: "missing q" }, { status: 400 });

  // Text Search returns multiple fuzzy candidates
  const textRes = await fetch(
    `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(q)}&key=${KEY}`
  );
  const textJson = await textRes.json();
  const results = Array.isArray(textJson?.results) ? textJson.results : [];

  if (results.length === 0) {
    return NextResponse.json({ found: false, candidates: [], raw: textJson });
  }

  const topN = results.slice(0, 5);
  const candidates = topN.map((r: { place_id: string; name: string; formatted_address: string }) => ({
    placeId: r.place_id,
    name: r.name,
    formattedAddress: r.formatted_address,
    googleMapsUrl: `https://www.google.com/maps/place/?q=place_id:${r.place_id}`,
  }));

  // If only 1 result (or very first is exact), return full details for that one
  if (topN.length === 1) {
    const full = await getDetails(topN[0].place_id);
    return NextResponse.json({ found: true, ...full, candidates });
  }

  // Multiple candidates — client picks one and calls with place_id
  const placeIdParam = searchParams.get("place_id");
  if (placeIdParam) {
    const full = await getDetails(placeIdParam);
    return NextResponse.json({ found: true, ...full, candidates });
  }

  return NextResponse.json({ found: true, multiple: true, candidates });
}
