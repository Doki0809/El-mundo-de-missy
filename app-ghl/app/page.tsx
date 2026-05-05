"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Step1Basic } from "@/components/form/Step1Basic";
import { Step2Team } from "@/components/form/Step2Team";
import { Step3Location } from "@/components/form/Step3Location";
import { Step4Confirm } from "@/components/form/Step4Confirm";
import { FormData, INITIAL_FORM_DATA, TeamMember } from "@/types/form";
import { CheckCircle2, Loader2, ChevronLeft, ChevronRight, Wifi, WifiOff, RefreshCw } from "lucide-react";

type GHLStatus = "loading" | "connected" | "disconnected";

function GHLStatusBadge() {
  const [status, setStatus] = useState<GHLStatus>("loading");
  const [companyName, setCompanyName] = useState<string | null>(null);

  async function check() {
    setStatus("loading");
    try {
      const res = await fetch("/api/ghl/status");
      const json = await res.json();
      if (json.connected) {
        setStatus("connected");
        setCompanyName(json.companyName ?? null);
      } else {
        setStatus("disconnected");
      }
    } catch {
      setStatus("disconnected");
    }
  }

  useEffect(() => { check(); }, []);

  if (status === "loading") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
        <RefreshCw size={11} className="animate-spin" />
        GoHighLevel...
      </span>
    );
  }

  if (status === "connected") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-green-500/10 px-3 py-1 text-xs font-medium text-green-600 dark:text-green-400">
        <Wifi size={11} />
        GoHighLevel{companyName ? ` · ${companyName}` : ""}
      </span>
    );
  }

  return (
    <button
      onClick={check}
      className="inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-3 py-1 text-xs font-medium text-destructive hover:bg-destructive/20 transition-colors"
    >
      <WifiOff size={11} />
      GoHighLevel desconectado — reintentar
    </button>
  );
}

const STEPS = ["Datos básicos", "Equipo", "Ubicación", "Confirmar"];

function validateStep1(data: FormData): Partial<Record<keyof FormData, string>> {
  const errors: Partial<Record<keyof FormData, string>> = {};
  if (!data.dealerName.trim()) errors.dealerName = "Campo obligatorio";
  if (!data.ownerName.trim()) errors.ownerName = "Campo obligatorio";
  if (!data.ownerEmail.trim()) {
    errors.ownerEmail = "Campo obligatorio";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.ownerEmail)) {
    errors.ownerEmail = "Email inválido";
  }
  if (!data.ownerPhone.trim()) errors.ownerPhone = "Campo obligatorio";
  return errors;
}

function validateStep3(data: FormData): Partial<Record<keyof FormData, string>> {
  const errors: Partial<Record<keyof FormData, string>> = {};
  if (!data.country) errors.country = "Selecciona un país";
  if (!data.province.trim()) errors.province = "Campo obligatorio";
  if (!data.city.trim()) errors.city = "Campo obligatorio";
  if (!data.region.trim()) errors.region = "Campo obligatorio";
  if (!data.postalCode.trim()) errors.postalCode = "Campo obligatorio";
  if (!data.googleMapsUrl.trim()) {
    errors.googleMapsUrl = "Campo obligatorio";
  } else if (!/^https?:\/\//.test(data.googleMapsUrl)) {
    errors.googleMapsUrl = "URL inválida";
  }
  if (!data.timezone.trim()) errors.timezone = "Campo obligatorio";
  return errors;
}

export default function Home() {
  const [step, setStep] = useState(0);
  const [formData, setFormData] = useState<FormData>(INITIAL_FORM_DATA);
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<{ accountId: string } | null>(null);

  const handleChange = (field: keyof FormData, value: string | TeamMember[]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const next = () => {
    if (step === 0) {
      const errs = validateStep1(formData);
      if (Object.keys(errs).length > 0) { setErrors(errs); return; }
    }
    if (step === 2) {
      const errs = validateStep3(formData);
      if (Object.keys(errs).length > 0) { setErrors(errs); return; }
    }
    setErrors({});
    setStep((s) => s + 1);
  };

  const back = () => setStep((s) => s - 1);

  const submit = async () => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/create-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Error al crear la cuenta");
      setSuccess({ accountId: json.accountId });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error inesperado";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const progress = ((step + 1) / STEPS.length) * 100;

  if (success) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6 bg-gradient-to-b from-background to-muted/30">
        <Card className="w-full max-w-md text-center">
          <CardContent className="pt-10 pb-8 space-y-4">
            <div className="flex justify-center">
              <CheckCircle2 size={56} className="text-green-500" />
            </div>
            <h1 className="text-2xl font-bold">¡Cuenta creada!</h1>
            <p className="text-muted-foreground text-sm">
              La sub-cuenta de <strong>{formData.dealerName}</strong> fue configurada exitosamente en GHL con el snapshot Carbot aplicado.
            </p>
            <div className="bg-muted rounded-lg px-4 py-3 text-xs font-mono text-muted-foreground break-all">
              ID: {success.accountId}
            </div>
            <p className="text-xs text-muted-foreground">
              El dueño recibirá un email de bienvenida en {formData.ownerEmail}
            </p>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-gradient-to-b from-background to-muted/30">
      <div className="w-full max-w-lg space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">
            Carbot <span className="text-primary">Xpress</span>
          </h1>
          <p className="text-sm text-muted-foreground">
            Configura una nueva cuenta en minutos
          </p>
          <div className="flex justify-center">
            <GHLStatusBadge />
          </div>
        </div>

        {/* Step indicators */}
        <div className="space-y-2">
          <div className="flex justify-between text-xs text-muted-foreground">
            {STEPS.map((label, i) => (
              <span
                key={i}
                className={
                  i === step
                    ? "text-foreground font-medium"
                    : i < step
                    ? "text-primary"
                    : ""
                }
              >
                {label}
              </span>
            ))}
          </div>
          <Progress value={progress} className="h-1.5" />
        </div>

        {/* Form card */}
        <Card>
          <CardContent className="pt-6 pb-6">
            {step === 0 && (
              <Step1Basic
                data={formData}
                onChange={handleChange as (f: keyof FormData, v: string) => void}
                errors={errors}
              />
            )}
            {step === 1 && (
              <Step2Team
                data={formData}
                onChange={handleChange as (f: keyof FormData, v: TeamMember[]) => void}
              />
            )}
            {step === 2 && (
              <Step3Location
                data={formData}
                onChange={handleChange as (f: keyof FormData, v: string) => void}
                onBulkChange={(values) =>
                  setFormData((prev) => ({ ...prev, ...values }))
                }
                errors={errors}
              />
            )}
            {step === 3 && <Step4Confirm data={formData} />}
          </CardContent>
        </Card>

        {/* Navigation */}
        <div className="flex gap-3">
          {step > 0 && (
            <Button
              variant="outline"
              onClick={back}
              disabled={submitting}
              className="gap-1"
            >
              <ChevronLeft size={16} />
              Atrás
            </Button>
          )}
          <div className="flex-1" />
          {step < STEPS.length - 1 ? (
            <Button onClick={next} className="gap-1">
              Siguiente
              <ChevronRight size={16} />
            </Button>
          ) : (
            <Button onClick={submit} disabled={submitting} className="gap-2 min-w-32">
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Creando...
                </>
              ) : (
                "Crear cuenta"
              )}
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
