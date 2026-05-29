import Link from 'next/link';
import { Button } from '@/components/ui/button';
import type { HeroSection } from '@/interfaces/heroSection/Interface';
import { useId } from 'react';

export default function Hero({ data }: { data: HeroSection }) {
  const heroId = useId();

  return (
    <section id={heroId} className="relative overflow-hidden mt-24 md:mt-20">
      {/* Fondo de mármol */}
      <div
        className="absolute inset-0 -z-10 bg-cover bg-center"
        style={{
          backgroundImage: 'url(/landing-page/marmol-bg.avif)',
        }}
      />
      {/* Overlay de rosa para modo claro */}
      <div className="absolute inset-0 -z-10 bg-primary/20 dark:bg-darkNude/40" />
      {/* Overlay oscuro para modo dark */}
      <div className="absolute inset-0 -z-10 bg-cream/15 dark:bg-darkBackground/70" />

      <div className="container mx-auto px-4 py-12 md:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6 text-center lg:text-left">
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-medium tracking-tight">
              <span className="block text-foreground">{data.title}</span>
              <span className="block mt-2 text-muted">{data.subtitle}</span>
            </h1>
            <p className="text-lg md:text-xl text-mutedText max-w-xl mx-auto lg:mx-0">
              {data.text}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
              <Button
                size="lg"
                asChild
                className="bg-primary hover:bg-primary/90 text-white shadow-luxury"
              >
                <Link href="/citas">Agenda tu cita</Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="border-blush text-text hover:bg-blush/30"
              >
                <Link href="#services">Ver servicios</Link>
              </Button>
            </div>
          </div>
          <div className="relative w-full h-[340px] sm:h-[420px] md:h-[420px] lg:h-[540px] rounded-2xl overflow-hidden ">
            <img
              src={data.image}
              alt={data.title}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
