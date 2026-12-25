'use client';

export const dynamic = 'force-dynamic';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useToast } from '@/components/ui/use-toast';
import { useCalendarData } from '@/hooks/calendar/useCalendarData';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { AppointmentCalendar } from '@/components/calendar/AppointmentCalendar';
import { AppointmentDetails } from '@/components/calendar/AppointmentDetails';
import { AppointmentForm } from '@/components/calendar/AppointmentForm';
import { CalendarSkeleton } from '@/components/skeletons/calendar/calendar-skeleton';
import type { Appointment } from '@/interfaces/appointments/Appointment';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

export default function CalendarPage() {
  const params = useParams();
  const { toast } = useToast();
  const landingId = params.landingId as string;
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [selectedAppointment, setSelectedAppointment] =
    useState<Appointment | null>(null);
  const [view, setView] = useState('month');

  // Nueva función para manejar la selección de clase
  const handleAppointmentSelect = (appointment: Appointment) => {
    setSelectedAppointment(appointment);
  };

  const handleDateChange = (date: Date) => {
    console.log(date);
  };

  const {
    appointments = [],
    clients = [],
    services = [],
    isLoading,
    error,
    mutate,
  } = useCalendarData(landingId);

  const handleFormSubmit = async (data: any) => {
    try {
      const isEditing = !!selectedAppointment;

      if (isEditing && selectedAppointment) {
        let updatePayload: any = { ...data };

        if (data.applyTo !== 'series') {
          const {
            is_recurring,
            recurring_days,
            recurring_end_date,
            ...singleUpdateData
          } = data;
          updatePayload = singleUpdateData;
        } else {
          updatePayload.is_recurring = true;
        }

        const res = await fetch(`/api/appointments/${selectedAppointment.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatePayload),
        });

        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          throw new Error(
            errorData.message ||
              errorData.details ||
              errorData.error ||
              'Error al actualizar la cita',
          );
        }
      } else {
        const res = await fetch(`/api/appointments`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });

        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          throw new Error(
            errorData.message ||
              errorData.details ||
              errorData.error ||
              'Error al crear la cita',
          );
        }
      }

      toast({
        title: isEditing ? 'Clase actualizada' : 'Clase(s) creada(s)',
        description: 'Se han procesado correctamente.',
        variant: 'success',
      });

      setIsFormOpen(false);
      setSelectedAppointment(null);
      mutate();
    } catch (error) {
      console.error('Error saving appointment:', error);
      toast({
        title: 'Error',
        description:
          error instanceof Error
            ? `No se pudo guardar la clase: ${error.message}`
            : 'No se pudo guardar la clase. Por favor, inténtalo de nuevo.',
        variant: 'destructive',
      });
    }
  };

  if (isLoading) {
    return <CalendarSkeleton />;
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-screen">
        Error al cargar los datos: {error}
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4">
      {/* Encabezado y botón */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
            Horario de Clases
          </h1>
          <p className="text-muted-foreground">
            Administra tus clases en tiempo real desde aquí
          </p>
          <p className="text-goldAccent font-bold" suppressHydrationWarning>
            {format(new Date(), "EEEE d 'de' MMMM 'de' yyyy, hh:mm a", {
              locale: es,
            })}
          </p>
        </div>
        <Button
          onClick={() => setIsFormOpen(true)}
          className="self-end md:self-auto"
        >
          <Plus className="mr-2 h-4 w-4" />
          Nueva Clase
        </Button>
      </div>

      {/* Grid responsive */}
      <div className="w-full grid grid-cols-1 lg:grid-cols-10 gap-4">
        <div className="col-span-1 lg:col-span-7">
          <AppointmentCalendar
            view={view as 'month' | 'week' | 'day'}
            onViewChange={setView}
            appointments={appointments}
            services={services}
            isLoading={isLoading}
            error={error}
            onDateChange={handleDateChange}
            onAppointmentSelect={handleAppointmentSelect}
          />
        </div>
        <div className="col-span-1 lg:col-span-3">
          <AppointmentDetails
            appointment={selectedAppointment}
            clients={clients}
            services={services}
            onEdit={() => {
              if (selectedAppointment) {
                setIsFormOpen(true);
              }
            }}
            onClose={() => setSelectedAppointment(null)}
            customAction={
              <button
                type="button"
                onClick={() => {
                  setSelectedAppointment(null);
                  setIsFormOpen(true);
                }}
                className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground h-8 px-3"
              >
                Nueva clase
              </button>
            }
            onAppointmentCancelled={() => mutate()}
          />
        </div>
      </div>

      {/* Formulario en modal */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-[800px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {selectedAppointment ? 'Editar Clase' : 'Nueva Clase'}
            </DialogTitle>
            <DialogDescription>
              {selectedAppointment
                ? 'Modifica los datos de la clase'
                : 'Completa los datos para crear una nueva clase'}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <AppointmentForm
              appointment={selectedAppointment || undefined}
              services={services}
              onSubmit={handleFormSubmit}
              onCancel={() => setIsFormOpen(false)}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
