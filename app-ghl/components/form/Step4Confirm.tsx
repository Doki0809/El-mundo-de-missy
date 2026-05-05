"use client";

import { FormData, COUNTRIES } from "@/types/form";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { MapPin, Users, Building2 } from "lucide-react";

interface Props {
  data: FormData;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-right max-w-[60%] break-words">{value}</span>
    </div>
  );
}

export function Step4Confirm({ data }: Props) {
  const countryLabel =
    COUNTRIES.find((c) => c.value === data.country)?.label ?? data.country;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Confirmar datos</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Revisa toda la información antes de crear la cuenta
        </p>
      </div>

      {/* Basic info */}
      <div className="rounded-lg border border-border p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Building2 size={15} className="text-primary" />
          Concesionario
        </div>
        <Separator />
        <Row label="Nombre" value={data.dealerName} />
        <Row label="Dueño" value={data.ownerName} />
        <Row label="Email" value={data.ownerEmail} />
        <Row label="Teléfono" value={data.ownerPhone} />
      </div>

      {/* Team */}
      <div className="rounded-lg border border-border p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Users size={15} className="text-primary" />
          Equipo ({data.teamMembers.length} miembros)
        </div>
        <Separator />
        {data.teamMembers.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin miembros agregados</p>
        ) : (
          data.teamMembers.map((m, i) => (
            <div key={i} className="flex items-center justify-between text-sm">
              <span>
                {m.name} — <span className="text-muted-foreground">{m.email}</span>
              </span>
              <Badge variant="outline" className="text-xs">
                {m.role}
              </Badge>
            </div>
          ))
        )}
      </div>

      {/* Location */}
      <div className="rounded-lg border border-border p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <MapPin size={15} className="text-primary" />
          Ubicación
        </div>
        <Separator />
        <Row label="País" value={countryLabel} />
        <Row label="Provincia / Estado" value={data.province} />
        <Row label="Ciudad" value={data.city} />
        <Row label="Región" value={data.region} />
        <Row label="Código Postal" value={data.postalCode} />
        <Row label="Google Maps" value={data.googleMapsUrl} />
      </div>

      <p className="text-xs text-muted-foreground text-center">
        Al confirmar se creará la sub-cuenta en GHL, se asignarán los usuarios y se aplicará el snapshot Carbot.
      </p>
    </div>
  );
}
