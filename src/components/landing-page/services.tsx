'use client';

import { useState } from 'react';
import useSWR from 'swr';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';
import { Button } from '@/components/ui/button';
import {
  AlertCircle,
  Beer,
  CakeSlice,
  CalendarPlus,
  Candy,
  ChefHat,
  ClipboardList,
  Clock,
  Coffee,
  CookingPot,
  Croissant,
  FlaskConical,
  Globe,
  ListChecks,
  Loader2,
  Martini,
  Salad,
  ShieldCheck,
  Soup,
  Utensils,
  Wine,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '../ui/badge';
import type { Service } from '@/interfaces/services/Service';
import { categories } from '@/lib/categories';
import type { Category } from '@/lib/categories';
import { formatDurationHours } from '@/lib/duration';

const categoryIcons: Record<Category, LucideIcon> = {
  'Técnicas culinarias y cocina básica': ChefHat,
  'Cocina de vanguardia y molecular': FlaskConical,
  'Cocina saludable y dietas especiales': Salad,
  'Cocina mexicana': CookingPot,
  'Cocina europea': Utensils,
  'Cocina asiática': Soup,
  'Cocina de Medio Oriente y otras regiones': Globe,
  'Panadería artesanal': Croissant,
  'Pastelería y repostería': CakeSlice,
  'Chocolatería y confitería': Candy,
  'Coctelería y mixología': Martini,
  'Sommelier y enología': Wine,
  'Barismo y café de especialidad': Coffee,
  'Cerveza artesanal y destilados': Beer,
  'Administración de restaurantes': ClipboardList,
  'Diseño de menús y operaciones': ListChecks,
  'Seguridad e higiene alimentaria': ShieldCheck,
};

const serviceCategories: Array<{
  id: string;
  label: string;
  Icon?: LucideIcon;
}> = [
  { id: 'all', label: 'Todos' },
  ...categories.map((category) => ({
    id: category,
    label: category,
    Icon: categoryIcons[category],
  })),
];

const fetcher = (url: string) =>
  fetch(url).then((res) => {
    if (!res.ok) {
      throw new Error('Failed to fetch services');
    }
    return res.json();
  });

export default function Services({ landingId }: { landingId: string }) {
  const [category, setCategory] = useState('all');

  const { data, error, isLoading } = useSWR<{ services: Service[] }>(
    `/api/services?landingPageId=${landingId}`,
    fetcher
  );

  const filteredServices =
    category === 'all'
      ? data?.services || []
      : data?.services.filter((service) => service.category === category) || [];

  if (isLoading) {
    return (
      <section id="services" className="py-16 md:py-24 bg-muted/30">
        <div className="container mx-auto px-4 text-center">
          <Loader2 className="h-12 w-12 animate-spin mx-auto text-primary" />
          <p className="mt-4">Cargando servicios...</p>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      // eslint-disable-next-line biomelint/nursery/useUniqueElementIds
      <section id="services" className="py-16 md:py-24 bg-muted/30">
        <div className="container mx-auto px-4 text-center">
          <AlertCircle className="h-12 w-12 mx-auto text-destructive" />
          <p className="mt-4 text-destructive">
            Error al cargar los servicios. Intente nuevamente.
          </p>
        </div>
      </section>
    );
  }

  return (
    // eslint-disable-next-line biomelint/nursery/useUniqueElementIds
    <section id="services" className="py-16 md:py-24 bg-muted/30">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <h2 className="text-3xl md:text-4xl font-bold mb-4">
            Servicios
          </h2>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Cursalia Experiencias Gastronómicas ofrece experiencias
            gastronómicas personalizadas para disfrutar, aprender y compartir
            alrededor de la cocina.
          </p>
        </div>

        <div className="w-full">
          <div className="flex justify-center mb-8 md:mb-14">
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger
                className="w-full max-w-md h-12 text-sm sm:text-base"
                aria-label="Filtrar servicios por categoría"
              >
                <SelectValue placeholder="Selecciona una categoría" />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                {serviceCategories.map((cat) => (
                  <SelectItem
                    key={cat.id}
                    value={cat.id}
                    className="flex items-center gap-2"
                  >
                    <span className="flex items-center gap-2">
                      {cat.Icon && <cat.Icon className="h-4 w-4 shrink-0" />}
                      <span>{cat.label}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="mt-6">
            {filteredServices.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-muted-foreground">
                  No hay servicios disponibles en esta categoría.
                </p>
              </div>
            ) : (
              <Carousel
                opts={{
                  align: 'start',
                  loop: filteredServices.length > 3, // Loop only if there are enough items
                }}
                className="w-full max-w-sm md:max-w-xl lg:max-w-6xl mx-auto"
              >
                <CarouselContent>
                  {filteredServices.map((service) => {
                    return (
                      <CarouselItem
                        key={service.id}
                        className="md:basis-1/2 lg:basis-1/3 mt-10"
                      >
                        <div className="p-1 h-full">
                          <div className="p-1 min-h-96">
                            <Card className="overflow-hidden transition-all hover:shadow-lg flex flex-col relative h-[500px] gap-3">
                              {/* Imagen de fondo */}
                              <img
                                src={service.image || '/placeholder.svg'}
                                alt={service.title}
                                className="object-cover absolute inset-0 z-0 w-full h-full"
                                loading="lazy"
                              />
                              {/* Overlay de gradiente para legibilidad */}
                              <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/35 to-transparent z-10" />
                              
                              {/* Category Badge */}
                              <div className="absolute top-4 right-4 z-20">
                                <Badge 
                                  variant="secondary" 
                                  className="text-sm px-3 py-1 bg-primary/90 text-primary-foreground hover:bg-primary/100 border-none capitalize"
                                >
                                  {service.category.toLowerCase()}
                                </Badge>
                              </div>

                              {/* Contenido encima de la imagen */}
                              <div className="relative z-20 flex flex-col h-full justify-end p-6">
                                <div className="space-y-2">
                                  <CardHeader className="p-0">
                                    <CardTitle className="text-white drop-shadow-lg font-bold text-lg md:text-xl lg:text-2xl">
                                      {service.title}
                                    </CardTitle>
                                    <CardDescription className="text-white/90 drop-shadow-md mb-2">
                                      {service.description}
                                    </CardDescription>
                                  </CardHeader>
                                  <CardContent className="space-y-2 p-0">
                                    <p className="text-xl font-bold text-primary drop-shadow-md">
                                      ${service.price.toFixed(2)}
                                    </p>
                                    {service.duration_minutes && (
                                      <div className="flex items-center gap-2 text-sm text-white/80 drop-shadow-sm">
                                        <Clock className="h-4 w-4" />
                                        <span>
                                          {formatDurationHours(
                                            service.duration_minutes
                                          )}
                                        </span>
                                      </div>
                                    )}
                                    <Badge
                                      variant="gold"
                                      className="capitalize"
                                    >
                                      {service.category.toLowerCase()}
                                    </Badge>
                                  </CardContent>
                                  <CardFooter className="p-0 pt-4">
                                    <Button asChild className="w-full">
                                      <Link
                                        href="/citas"
                                        className="flex items-center gap-2"
                                      >
                                        <CalendarPlus className="h-4 w-4" />
                                        <span>Agendar Clase</span>
                                      </Link>
                                    </Button>
                                  </CardFooter>
                                </div>
                              </div>
                            </Card>
                          </div>
                        </div>
                      </CarouselItem>
                    );
                  })}
                </CarouselContent>
                <CarouselPrevious className="left-0 -translate-x-4" />
                <CarouselNext className="right-0 translate-x-4" />
              </Carousel>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
