"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormData } from "@/types/form";

interface Props {
  data: FormData;
  onChange: (field: keyof FormData, value: string) => void;
  errors: Partial<Record<keyof FormData, string>>;
}

export function Step1Basic({ data, onChange, errors }: Props) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Información del Concesionario</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Datos principales de la cuenta
        </p>
      </div>

      <div className="grid gap-4">
        <div className="space-y-2">
          <Label htmlFor="dealerName">Nombre del Concesionario *</Label>
          <Input
            id="dealerName"
            placeholder="Ej: Automotora El Sur"
            value={data.dealerName}
            onChange={(e) => onChange("dealerName", e.target.value)}
          />
          {errors.dealerName && (
            <p className="text-xs text-destructive">{errors.dealerName}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="ownerName">Nombre del Dueño *</Label>
          <Input
            id="ownerName"
            placeholder="Nombre completo"
            value={data.ownerName}
            onChange={(e) => onChange("ownerName", e.target.value)}
          />
          {errors.ownerName && (
            <p className="text-xs text-destructive">{errors.ownerName}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="ownerEmail">Email del Dueño *</Label>
          <Input
            id="ownerEmail"
            type="email"
            placeholder="correo@ejemplo.com"
            value={data.ownerEmail}
            onChange={(e) => onChange("ownerEmail", e.target.value)}
          />
          {errors.ownerEmail && (
            <p className="text-xs text-destructive">{errors.ownerEmail}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="ownerPhone">Teléfono del Dueño *</Label>
          <Input
            id="ownerPhone"
            type="tel"
            placeholder="+54 9 11 1234-5678"
            value={data.ownerPhone}
            onChange={(e) => onChange("ownerPhone", e.target.value)}
          />
          {errors.ownerPhone && (
            <p className="text-xs text-destructive">{errors.ownerPhone}</p>
          )}
        </div>
      </div>
    </div>
  );
}
