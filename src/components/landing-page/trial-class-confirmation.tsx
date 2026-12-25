'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import { CheckCircle2, Calendar, Clock } from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import type { Appointment } from '@/interfaces/appointments/Appointment';

interface TrialClassConfirmationProps {
  appointment: Appointment;
  serviceName: string;
  onClose: () => void;
}

export function TrialClassConfirmation({
  appointment,
  serviceName,
  onClose,
}: TrialClassConfirmationProps) {
  const startDate = new Date(appointment.start_datetime);
  const endDate = new Date(appointment.end_datetime);

  const dateStr = format(startDate, "EEEE d 'de' MMMM", { locale: es });
  const timeStr = `${format(startDate, 'HH:mm')} - ${format(endDate, 'HH:mm')}`;

  return (
    <div className="p-6 text-center space-y-6">
      <div className="flex justify-center">
        <CheckCircle2 className="h-16 w-16 text-green-500" />
      </div>

      <div className="space-y-2">
        <h3 className="text-2xl font-bold text-green-700">
          ¡Reserva confirmada!
        </h3>
        <p className="text-muted-foreground">
          Tu clase ha sido reservada exitosamente.
        </p>
      </div>

      <div className="bg-muted/30 p-4 rounded-lg space-y-3 text-left">
        <div className="flex items-center gap-3">
          <div className="bg-primary/10 p-2 rounded-full">
            <Calendar className="h-4 w-4 text-primary" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Clase</p>
            <p className="font-semibold">{serviceName}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-primary/10 p-2 rounded-full">
            <Calendar className="h-4 w-4 text-primary" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Fecha</p>
            <p className="font-semibold capitalize">{dateStr}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-primary/10 p-2 rounded-full">
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Hora</p>
            <p className="font-semibold">{timeStr}</p>
          </div>
        </div>
      </div>

      <Button onClick={onClose} className="w-full">
        Listo
      </Button>
    </div>
  );
}
