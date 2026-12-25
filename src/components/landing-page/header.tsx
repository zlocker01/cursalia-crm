'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme-toggle';
import { cn } from '@/lib/utils';

export default function Header() {
  const pathname = usePathname();
  const isHome = pathname === '/';
  const [isOpen, setIsOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  // En la home, arriba del todo es transparente (se ve el hero); al bajar o en otras páginas, sólido con el color del tema
  const solid = !isHome || isScrolled;

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const toggleMenu = () => setIsOpen(!isOpen);
  const closeMenu = () => setIsOpen(false);

  const navLinks = [
    { name: 'Inicio', href: '/#hero' },
    { name: 'Servicios', href: '/#services' },
    { name: 'Nosotros', href: '/#about' },
    { name: 'Galería', href: '/#gallery' },
    { name: 'Promociones', href: '/#promotions' },
    { name: 'Contacto', href: '/#location' },
    { name: 'FAQ', href: '/#faq' },
  ];

  return (
    <header
      className={cn(
        'fixed top-0 left-0 right-0 z-50 transition-all duration-300',
        solid
          ? 'bg-background/95 dark:bg-card/95 backdrop-blur-md shadow-lg'
          : 'bg-transparent'
      )}
    >
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-2xl font-bold">
            {solid ? (
              <>
                <img
                  src="/landing-page/logo.webp"
                  alt="Cursalia - Experiencias Gastronómicas"
                  className="h-14 md:h-20 w-auto hidden dark:block"
                />
                <img
                  src="/landing-page/logoDark.webp"
                  alt="Cursalia - Experiencias Gastronómicas"
                  className="h-14 md:h-20 w-auto dark:hidden"
                />
              </>
            ) : (
              <img
                src="/landing-page/logo.webp"
                alt="Cursalia - Experiencias Gastronómicas"
                className="h-14 md:h-20 w-auto"
              />
            )}
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center space-x-6">
            {navLinks.map((link) => (
              <Link
                key={link.name}
                href={link.href}
                className={cn(
                  'text-sm font-medium hover:text-primary transition-colors',
                  solid ? 'text-foreground' : 'text-white/90'
                )}
              >
                {link.name}
              </Link>
            ))}
            <ThemeToggle />
            <Button asChild>
              <Link href="/citas">Agendar Clase</Link>
            </Button>
          </nav>

          {/* Mobile Navigation */}
          <div className="flex items-center space-x-4 md:hidden">
            <ThemeToggle />
            <Button
              variant="outline"
              size="icon"
              onClick={toggleMenu}
              className={cn(
                !solid &&
                  'border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white'
              )}
            >
              <Menu className="h-6 w-6" />
              <span className="sr-only">Menú</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {isOpen && (
        <div className="fixed inset-0 bg-background z-50 md:hidden h-screen w-full overflow-y-auto">
          <div className="container mx-auto px-4 py-6">
            <div className="flex justify-between items-center mb-8">
              <Link href="/" className="flex items-center" onClick={closeMenu}>
                <img
                  src="/landing-page/logo.webp"
                  alt="Cursalia - Experiencias Gastronómicas"
                  className="h-16 w-auto hidden dark:block"
                />
                <img
                  src="/landing-page/logoDark.webp"
                  alt="Cursalia - Experiencias Gastronómicas"
                  className="h-16 w-auto dark:hidden"
                />
              </Link>
              <Button
                variant="outline"
                size="icon"
                onClick={closeMenu}
                className="rounded-full"
              >
                <X className="h-5 w-5" />
                <span className="sr-only">Cerrar menú</span>
              </Button>
            </div>
            <nav className="flex flex-col space-y-4 py-4 border-t border-border">
              {navLinks.map((link) => (
                <Link
                  key={link.name}
                  href={link.href}
                  className="py-3 px-4 rounded-lg text-foreground hover:bg-accent hover:text-accent-foreground transition-colors text-base font-medium"
                  onClick={closeMenu}
                >
                  {link.name}
                </Link>
              ))}
              <Button asChild size="lg" className="mt-6 w-full">
                <Link href="/citas" onClick={closeMenu}>
                  Agendar Clase
                </Link>
              </Button>
            </nav>
          </div>
        </div>
      )}
    </header>
  );

}
