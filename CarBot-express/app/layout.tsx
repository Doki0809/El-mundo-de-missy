import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CarBot — Autos Que Se Venden Solos',
  description: 'La plataforma de inteligencia artificial más avanzada para la industria automotriz. CRM, agentes IA, automatización y más para dealers.',
  keywords: ['CarBot', 'IA', 'dealers', 'CRM', 'automotriz', 'inteligencia artificial', 'concesionario'],
  metadataBase: new URL('https://carbot.online'),
  openGraph: {
    title: 'CarBot — Autos Que Se Venden Solos',
    description: 'Inteligencia artificial para dealers automotrices. Más leads, más citas, más ventas.',
    siteName: 'CarBot',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
