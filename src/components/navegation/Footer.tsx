import Link from "next/link";

export const Footer = () => {
  return (
    <footer className="bg-card text-foreground border-t border-border">
      <div className="w-full max-w-screen-xl mx-auto p-4 md:py-8">
        <div className="sm:flex sm:items-center sm:justify-between">
          <Link
            href="/"
            className="flex items-center mb-4 sm:mb-0 space-x-3 rtl:space-x-reverse"
          >
            <div className="flex flex-col leading-tight">
              <span className="self-center text-2xl font-semibold whitespace-nowrap text-primary font-serif">
                Carla Ruiz
              </span>
              <span className="text-xs text-muted-foreground">
                Odontología Integral y Estética
              </span>
            </div>
          </Link>
          <ul className="flex flex-wrap items-center mb-6 text-sm font-medium text-muted-foreground">
            <li>
              <Link
                href="/nosotros"
                className="hover:text-primary transition-colors me-4 md:me-6"
              >
                Nosotros
              </Link>
            </li>
            <li>
              <Link
                href="/privacidad"
                className="hover:text-primary transition-colors me-4 md:me-6"
              >
                Politica de Privacidad
              </Link>
            </li>
            <li>
              <Link
                href="/contacto"
                className="hover:text-primary transition-colors"
              >
                Contacto
              </Link>
            </li>
          </ul>
        </div>
        <hr className="my-6 border-border sm:mx-auto lg:my-8" />
        <span className="block text-sm sm:text-center text-muted-foreground">
          © 2026{" "}
          <Link href="/" className="hover:text-primary transition-colors">
            Carla Ruiz Odontología Integral y Estética
          </Link>
          . Todos los derechos reservados.
        </span>
      </div>
    </footer>
  );
};
