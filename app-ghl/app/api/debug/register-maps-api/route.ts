import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function POST() {
  const row = {
    name: "Google Maps Search",
    description:
      "Busca un lugar/negocio en Google Maps por nombre o direccion. Devuelve nombre oficial, direccion formateada, pais (ISO2), provincia, ciudad, codigo postal, zona horaria, telefono, website y URL de Google Maps. Usar cuando Jean pida buscar un lugar o necesite datos geograficos de un negocio para crear un dealer.",
    base_url: "https://express.carbotsystem.com",
    endpoint: "/api/maps/search",
    method: "GET",
    auth_type: "none",
    auth_value: null,
    auth_header: "Authorization",
    auth_param: "api_key",
    headers: [],
    body_template: null,
    response_path: null,
    enabled: true,
  };

  const { data: existing } = await supabase()
    .from("apis")
    .select("id")
    .eq("name", row.name)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase().from("apis").update(row).eq("id", existing.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ updated: existing.id });
  }

  const { data, error } = await supabase().from("apis").insert([row]).select("id").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ created: data.id });
}
