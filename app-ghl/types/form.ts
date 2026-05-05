export interface TeamMember {
  name: string;
  email: string;
  phone: string;
  role: "Vendedor" | "Admin" | "Otro";
}

export interface FormData {
  // Step 1 - Basic info
  dealerName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;

  // Step 2 - Team
  teamMembers: TeamMember[];

  // Step 3 - Location
  country: string;
  province: string;
  city: string;
  region: string;
  postalCode: string;
  googleMapsUrl: string;
  businessHours: string;
  timezone: string;
}

export const INITIAL_FORM_DATA: FormData = {
  dealerName: "",
  ownerName: "",
  ownerEmail: "",
  ownerPhone: "",
  teamMembers: [],
  country: "",
  province: "",
  city: "",
  region: "",
  postalCode: "",
  googleMapsUrl: "",
  businessHours: "",
  timezone: "",
};

export const TIMEZONES = [
  "America/Argentina/Buenos_Aires",
  "America/Bogota",
  "America/Caracas",
  "America/Costa_Rica",
  "America/Chicago",
  "America/Denver",
  "America/El_Salvador",
  "America/Guatemala",
  "America/Guayaquil",
  "America/Havana",
  "America/La_Paz",
  "America/Lima",
  "America/Los_Angeles",
  "America/Managua",
  "America/Mazatlan",
  "America/Mexico_City",
  "America/Montevideo",
  "America/Monterrey",
  "America/New_York",
  "America/Panama",
  "America/Phoenix",
  "America/Puerto_Rico",
  "America/Santiago",
  "America/Santo_Domingo",
  "America/Sao_Paulo",
  "America/Tegucigalpa",
  "America/Tijuana",
  "America/Asuncion",
  "Atlantic/Canary",
  "Europe/Madrid",
];

export const COUNTRIES = [
  { value: "AR", label: "Argentina" },
  { value: "BO", label: "Bolivia" },
  { value: "BR", label: "Brasil" },
  { value: "CL", label: "Chile" },
  { value: "CO", label: "Colombia" },
  { value: "CR", label: "Costa Rica" },
  { value: "EC", label: "Ecuador" },
  { value: "SV", label: "El Salvador" },
  { value: "GT", label: "Guatemala" },
  { value: "HN", label: "Honduras" },
  { value: "MX", label: "México" },
  { value: "NI", label: "Nicaragua" },
  { value: "PA", label: "Panamá" },
  { value: "PY", label: "Paraguay" },
  { value: "PE", label: "Perú" },
  { value: "DO", label: "República Dominicana" },
  { value: "UY", label: "Uruguay" },
  { value: "VE", label: "Venezuela" },
  { value: "US", label: "Estados Unidos" },
  { value: "ES", label: "España" },
];
