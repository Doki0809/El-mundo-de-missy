import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[rgb(var(--background))]">
      <h1 className="text-8xl font-extrabold tracking-tighter text-brand-red">404</h1>
      <p className="mt-4 text-xl text-[rgb(var(--text-secondary))]">
        Página no encontrada
      </p>
      <Link
        href="/"
        className="btn-primary mt-8"
      >
        Volver al Inicio
      </Link>
    </div>
  );
}
