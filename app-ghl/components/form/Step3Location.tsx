"use client";

import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormData } from "@/types/form";

type StringFields = {
  [K in keyof FormData]: FormData[K] extends string ? K : never;
}[keyof FormData];

interface Props {
  data: FormData;
  onChange: (field: StringFields, value: string) => void;
  onBulkChange?: (values: Partial<Record<StringFields, string>>) => void;
  errors: Partial<Record<keyof FormData, string>>;
}

type AddressComponent = { long_name: string; short_name: string; types: string[] };
type PlaceResult = {
  address_components?: AddressComponent[];
  formatted_address?: string;
  geometry?: { location?: { lat: () => number; lng: () => number } };
  name?: string;
  place_id?: string;
  url?: string;
};
type Autocomplete = {
  getPlace: () => PlaceResult;
  addListener: (ev: string, cb: () => void) => void;
};
type GoogleMaps = {
  maps: {
    places: {
      Autocomplete: new (
        input: HTMLInputElement,
        opts: { fields: string[]; types: string[] }
      ) => Autocomplete;
    };
  };
};
declare global {
  interface Window {
    google?: GoogleMaps;
    __carbotGmapsLoading?: Promise<void>;
  }
}

function loadGoogleMaps(apiKey: string): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.google?.maps?.places) return Promise.resolve();
  if (window.__carbotGmapsLoading) return window.__carbotGmapsLoading;
  window.__carbotGmapsLoading = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places&v=weekly`;
    s.async = true;
    s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Google Maps failed to load"));
    document.head.appendChild(s);
  });
  return window.__carbotGmapsLoading;
}

function getComponent(
  components: AddressComponent[],
  types: string[]
): string {
  for (const t of types) {
    const c = components.find((ac) => ac.types.includes(t));
    if (c) return c.long_name;
  }
  return "";
}

function getComponentShort(
  components: AddressComponent[],
  type: string
): string {
  const c = components.find((ac) => ac.types.includes(type));
  return c?.short_name || "";
}

export function Step3Location({ data, onChange, onBulkChange, errors }: Props) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";
  const inputRef = useRef<HTMLInputElement | null>(null);
  const autocompleteRef = useRef<Autocomplete | null>(null);
  const [loading, setLoading] = useState(false);
  const [tzLoading, setTzLoading] = useState(false);

  const applyBulk = (values: Partial<Record<StringFields, string>>) => {
    if (onBulkChange) onBulkChange(values);
    else {
      for (const [k, v] of Object.entries(values)) {
        if (v !== undefined) onChange(k as StringFields, v);
      }
    }
  };

  useEffect(() => {
    if (!apiKey || !inputRef.current) return;
    let cancelled = false;

    loadGoogleMaps(apiKey)
      .then(() => {
        if (cancelled || !inputRef.current || !window.google) return;
        const ac = new window.google.maps.places.Autocomplete(inputRef.current, {
          fields: [
            "address_components",
            "formatted_address",
            "geometry",
            "name",
            "place_id",
            "url",
          ],
          types: ["establishment", "geocode"],
        });
        autocompleteRef.current = ac;

        ac.addListener("place_changed", async () => {
          const place = ac.getPlace();
          if (!place || !place.address_components) return;
          const comps = place.address_components;

          const countryCode = getComponentShort(comps, "country");
          const province = getComponent(comps, [
            "administrative_area_level_1",
          ]);
          const city = getComponent(comps, [
            "locality",
            "administrative_area_level_2",
            "sublocality",
          ]);
          const region = getComponent(comps, [
            "administrative_area_level_2",
            "sublocality",
            "neighborhood",
          ]);
          const postalCode = getComponent(comps, ["postal_code", "postal_code_prefix"]);
          const streetNumber = getComponent(comps, ["street_number"]);
          const route = getComponent(comps, ["route"]);
          const address = [route, streetNumber].filter(Boolean).join(" ").trim();
          const placeUrl =
            place.url ||
            (place.place_id
              ? `https://www.google.com/maps/place/?q=place_id:${place.place_id}`
              : place.formatted_address
              ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  place.formatted_address
                )}`
              : "");

          const bulk: Partial<Record<StringFields, string>> = {
            country: countryCode,
            province,
            city,
            region: region || city,
            postalCode,
            googleMapsUrl: placeUrl,
          };
          void address;
          applyBulk(bulk);

          const lat = place.geometry?.location?.lat?.();
          const lng = place.geometry?.location?.lng?.();
          if (lat != null && lng != null) {
            setTzLoading(true);
            try {
              const ts = Math.floor(Date.now() / 1000);
              const r = await fetch(
                `https://maps.googleapis.com/maps/api/timezone/json?location=${lat},${lng}&timestamp=${ts}&key=${apiKey}`
              );
              const j = await r.json();
              if (j?.timeZoneId) applyBulk({ timezone: j.timeZoneId });
            } catch {
            } finally {
              setTzLoading(false);
            }
          }
        });
      })
      .catch(() => setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [apiKey]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Ubicación</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Busca el negocio en Google Maps y se completa todo automáticamente
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="place-search">Buscar en Google Maps *</Label>
        <Input
          id="place-search"
          ref={inputRef}
          placeholder="Ej: Trebol Auto Import, Santiago"
          autoComplete="off"
          onFocus={() => setLoading(true)}
        />
        {!apiKey && (
          <p className="text-xs text-destructive">
            Google Maps no configurado (falta NEXT_PUBLIC_GOOGLE_MAPS_API_KEY)
          </p>
        )}
        {tzLoading && (
          <p className="text-xs text-muted-foreground">Obteniendo zona horaria…</p>
        )}
      </div>

      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="country">País (ISO2) *</Label>
            <Input
              id="country"
              maxLength={2}
              value={data.country}
              onChange={(e) => onChange("country", e.target.value.toUpperCase())}
            />
            {errors.country && (
              <p className="text-xs text-destructive">{errors.country}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="timezone">Zona Horaria *</Label>
            <Input
              id="timezone"
              value={data.timezone}
              onChange={(e) => onChange("timezone", e.target.value)}
              placeholder="America/Santo_Domingo"
            />
            {errors.timezone && (
              <p className="text-xs text-destructive">{errors.timezone}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="province">Provincia / Estado *</Label>
            <Input
              id="province"
              value={data.province}
              onChange={(e) => onChange("province", e.target.value)}
            />
            {errors.province && (
              <p className="text-xs text-destructive">{errors.province}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="city">Ciudad *</Label>
            <Input
              id="city"
              value={data.city}
              onChange={(e) => onChange("city", e.target.value)}
            />
            {errors.city && (
              <p className="text-xs text-destructive">{errors.city}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="region">Región</Label>
            <Input
              id="region"
              value={data.region}
              onChange={(e) => onChange("region", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="postalCode">Código Postal</Label>
            <Input
              id="postalCode"
              value={data.postalCode}
              onChange={(e) => onChange("postalCode", e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="googleMapsUrl">Link Google Maps</Label>
          <Input
            id="googleMapsUrl"
            type="url"
            value={data.googleMapsUrl}
            onChange={(e) => onChange("googleMapsUrl", e.target.value)}
          />
        </div>

      </div>
    </div>
  );
}
