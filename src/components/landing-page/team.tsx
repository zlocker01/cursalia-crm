import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CalendarClock } from 'lucide-react';
import type { Employee } from '@/interfaces/employees/Employee';

export function Team({ data }: { data: Employee[] }) {
  const isSingle = data.length === 1;

  return (
    <section id="team" className="py-16">
      <div className="container mx-auto px-4">
        <div className="text-center mb-10">
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight">
            Personal
          </h2>
          {/*
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight">
            Nuestro equipo
          </h2>
          <p className="text-muted-foreground max-w-2xl mx-auto mt-3">
            Un equipo cercano, profesional y enfocado en que tu experiencia sea
            cómoda y de alta calidad.
          </p>
          */}
        </div>
        <div
          className={
            isSingle
              ? 'grid grid-cols-1 gap-6 justify-items-center'
              : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6'
          }
        >
          {data.map((member) => {
            let skillsArray: string[] = [];

            if (Array.isArray(member.skills)) {
              skillsArray = member.skills;
            } else if (typeof member.skills === 'string') {
              const skillsString = String(member.skills).trim();
              try {
                // Intenta parsear como JSON si parece un array serializado
                if (
                  skillsString.startsWith('[') &&
                  skillsString.endsWith(']')
                ) {
                  skillsArray = JSON.parse(skillsString);
                } else {
                  skillsArray = skillsString.split(',').map((s) => s.trim());
                }
              } catch (err) {
                console.warn('Error al parsear skills:', err);
                skillsArray = [];
              }
            }

            return (
              <Card
                key={member.id}
                className={
                  isSingle
                    ? "group relative overflow-hidden flex flex-col h-full w-full max-w-md lg:max-w-lg mx-auto rounded-2xl border-border/60 bg-gradient-to-b from-card to-muted/20 shadow-sm ring-1 ring-border/30 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-2xl hover:ring-primary/20 after:content-[''] after:absolute after:inset-0 after:rounded-2xl after:pointer-events-none after:ring-1 after:ring-inset after:ring-white/10"
                    : "group relative overflow-hidden flex flex-col h-full w-full max-w-sm mx-auto rounded-2xl border-border/60 bg-gradient-to-b from-card to-muted/20 shadow-sm ring-1 ring-border/30 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-2xl hover:ring-primary/20 after:content-[''] after:absolute after:inset-0 after:rounded-2xl after:pointer-events-none after:ring-1 after:ring-inset after:ring-white/10"
                }
              >
                <div className="relative w-full aspect-[4/3] overflow-hidden bg-muted">
                  <img
                    src={member.image}
                    alt={member.name}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 z-10 flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-white font-semibold text-lg md:text-xl leading-tight drop-shadow-sm truncate">
                        {member.name}
                      </p>
                      <p className="text-white/85 text-sm drop-shadow-sm truncate">
                        {member.position}
                      </p>
                    </div>
                    <Badge

variant="secondary"
                      className="bg-pink-500/25 text-white border border-pink-200/25 hover:bg-pink-500/35 backdrop-blur"
                    >
                      Especialista
                    </Badge>
                  </div>
                </div>
                <CardContent className="space-y-4 p-6">
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {member.experience}
                  </p>
                  <div className="h-px bg-border/60" />
                  <div className="flex flex-wrap gap-2">
                    {skillsArray.map((skill) => (
                      <Badge
                        key={`${member.id}-${skill}`}
                        variant="gold-outline"
                        className="bg-background/60"
                      >
                        {skill}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
                <CardFooter className="px-6 pb-6 pt-0">
                  <Button
                    asChild
                    variant="gold"
                    className="w-full md:max-w-none rounded-xl"
                  >
                    <Link href="#booking" className="flex items-center gap-2">
                      <CalendarClock className="h-4 w-4" />
                      Agendar clase
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}
