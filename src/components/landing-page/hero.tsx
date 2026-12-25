import Link from 'next/link';
import { Button } from '@/components/ui/button';
import type { HeroSection } from '@/interfaces/heroSection/Interface';
import { useId } from 'react';

export default function Hero({ data }: { data: HeroSection }) {
  const heroId = useId();

  return (
    <section
      id={heroId}
      className="relative overflow-hidden pt-28 md:pt-32 bg-hero-gradient"
    >
      <div className="container mx-auto px-4 pb-12 md:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6 text-center lg:text-left">
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-medium tracking-tight">
              {data.title && (
                <span className="block text-white">{data.title}</span>
              )}
              {data.subtitle && (
                <span className="block mt-2 text-white/70">{data.subtitle}</span>
              )}
            </h1>
            {data.text && (
              <p className="text-lg md:text-xl text-white/80 max-w-xl mx-auto lg:mx-0">
                {data.text}
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
              <Button
                size="lg"
                asChild
                className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-luxury"
              >
                <Link href="/citas">Agenda tu clase</Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="bg-darkCard text-white border border-white/20 hover:bg-darkNude"
              >
                <Link href="#services">Ver servicios</Link>
              </Button>
            </div>
          </div>
          <div className="relative w-full h-[340px] sm:h-[420px] md:h-[420px] lg:h-[540px] rounded-2xl overflow-hidden ">
            <img
              src={data.image || '/placeholder.svg'}
              alt={data.title || 'Imagen principal'}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
