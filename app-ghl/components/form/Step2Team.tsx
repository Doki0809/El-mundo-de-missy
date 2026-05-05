"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Plus, Trash2, Users } from "lucide-react";
import { FormData, TeamMember } from "@/types/form";
import { useState } from "react";

interface Props {
  data: FormData;
  onChange: (field: keyof FormData, value: TeamMember[]) => void;
}

const EMPTY_MEMBER: TeamMember = {
  name: "",
  email: "",
  phone: "",
  role: "Vendedor",
};

export function Step2Team({ data, onChange }: Props) {
  const [newMember, setNewMember] = useState<TeamMember>({ ...EMPTY_MEMBER });
  const [memberError, setMemberError] = useState("");

  const addMember = () => {
    if (!newMember.name.trim() || !newMember.email.trim()) {
      setMemberError("Nombre y email son obligatorios");
      return;
    }
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRe.test(newMember.email)) {
      setMemberError("Email inválido");
      return;
    }
    setMemberError("");
    onChange("teamMembers", [...data.teamMembers, { ...newMember }]);
    setNewMember({ ...EMPTY_MEMBER });
  };

  const removeMember = (index: number) => {
    onChange(
      "teamMembers",
      data.teamMembers.filter((_, i) => i !== index)
    );
  };

  const roleColor: Record<TeamMember["role"], string> = {
    Admin: "bg-blue-500/20 text-blue-400 border-blue-500/30",
    Vendedor: "bg-green-500/20 text-green-400 border-green-500/30",
    Otro: "bg-zinc-500/20 text-zinc-400 border-zinc-500/30",
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Equipo</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Agrega los miembros del equipo del concesionario (opcional)
        </p>
      </div>

      {/* Existing members */}
      {data.teamMembers.length > 0 && (
        <div className="space-y-2">
          {data.teamMembers.map((member, i) => (
            <div
              key={i}
              className="flex items-center justify-between p-3 rounded-lg bg-muted/40 border border-border"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-xs font-medium text-primary">
                  {member.name[0]?.toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-medium">{member.name}</p>
                  <p className="text-xs text-muted-foreground">{member.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`text-xs px-2 py-0.5 rounded-full border ${roleColor[member.role]}`}
                >
                  {member.role}
                </span>
                <button
                  type="button"
                  onClick={() => removeMember(i)}
                  className="text-muted-foreground hover:text-destructive transition-colors"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {data.teamMembers.length === 0 && (
        <div className="flex flex-col items-center justify-center py-8 text-muted-foreground border border-dashed border-border rounded-lg">
          <Users size={32} className="mb-2 opacity-40" />
          <p className="text-sm">Sin miembros de equipo aún</p>
        </div>
      )}

      <Separator />

      {/* Add new member */}
      <div className="space-y-3">
        <p className="text-sm font-medium">Agregar miembro</p>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor="mName" className="text-xs">
              Nombre *
            </Label>
            <Input
              id="mName"
              placeholder="Juan García"
              value={newMember.name}
              onChange={(e) =>
                setNewMember((m) => ({ ...m, name: e.target.value }))
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="mEmail" className="text-xs">
              Email *
            </Label>
            <Input
              id="mEmail"
              type="email"
              placeholder="juan@ejemplo.com"
              value={newMember.email}
              onChange={(e) =>
                setNewMember((m) => ({ ...m, email: e.target.value }))
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="mPhone" className="text-xs">
              Teléfono
            </Label>
            <Input
              id="mPhone"
              placeholder="+54 9 11 0000-0000"
              value={newMember.phone}
              onChange={(e) =>
                setNewMember((m) => ({ ...m, phone: e.target.value }))
              }
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Rol *</Label>
            <Select
              value={newMember.role}
              onValueChange={(v) =>
                setNewMember((m) => ({
                  ...m,
                  role: v as TeamMember["role"],
                }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Vendedor">Vendedor</SelectItem>
                <SelectItem value="Admin">Admin</SelectItem>
                <SelectItem value="Otro">Otro</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {memberError && (
          <p className="text-xs text-destructive">{memberError}</p>
        )}

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addMember}
          className="gap-2"
        >
          <Plus size={14} />
          Agregar al equipo
        </Button>
      </div>
    </div>
  );
}
