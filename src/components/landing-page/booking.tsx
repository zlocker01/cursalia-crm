'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AppointmentCalendar } from '@/components/calendar/AppointmentCalendar';
import { AppointmentDetails } from '@/components/calendar/AppointmentDetails';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import type { Appointment } from '@/interfaces/appointments/Appointment';
import type { Service } from '@/interfaces/services/Service';
import { TrialClassForm, type TrialClassFormValues } from './trial-class-form';
import { TrialClassConfirmation } from './trial-class-confirmation';

export default function Booking({ landingId = '' }: { landingId?: string }) {
  const [view, setView] = useState<'month' | 'week' | 'day'>('month');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedAppointment, setSelectedAppointment] =
    useState<Appointment | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [bookingStep, setBookingStep] = useState<
    'details' | 'form' | 'confirmation'
  >('details');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState<{
    appointment: Appointment;
    serviceName: string;
  } | null>(null);

  const { toast } = useToast();

  // Carga la agenda pública (clases futuras) y los servicios de la landing.
  const loadData = useCallback(async () => {
    if (!landingId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const [appointmentsResponse, servicesResponse] = await Promise.all([
        fetch(`/api/appointments?landingPageId=${landingId}`, {
          cache: 'no-store',
        }),
        fetch(`/api/services?landingPageId=${landingId}`, {
          cache: 'no-store',
        }),
      ]);

      const appointmentsJson = await appointmentsResponse.json().catch(() => null);
      const servicesJson = await servicesResponse.json().catch(() => null);

      if (!appointmentsResponse.ok) {
        throw new Error(
          appointmentsJson?.message ||
            appointmentsJson?.error ||
            'No se pudo cargar la agenda de clases.',
        );
      }

      const loadedServices: Service[] = Array.isArray(servicesJson?.services)
        ? servicesJson.services
        : [];
      const allAppointments: Appointment[] = Array.isArray(appointmentsJson?.data)
        ? (appointmentsJson.data as Appointment[])
        : [];

      setServices(loadedServices);

      const serviceIds = new Set(loadedServices.map((s) => s.id));
      const now = Date.now();

      // Solo clases futuras, vigentes y de servicios de esta landing.
      setAppointments(
        allAppointments.filter(
          (app) =>
            app.service_id != null &&
            serviceIds.has(app.service_id) &&
            app.status !== 'Cancelada' &&
            new Date(app.start_datetime).getTime() > now,
        ),
      );
    } catch (err) {
      console.error('Error cargando la agenda pública:', err);
      setError(
        err instanceof Error ? err.message : 'No se pudo cargar la agenda.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [landingId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAppointmentSelect = (appointment: Appointment) => {
    if (appointment.is_booked) {
      toast({
        title: 'Clase no disponible',
        description: 'Esa clase ya fue reservada. Elige otra.',
        variant: 'destructive',
      });
      return;
    }

    setSelectedAppointment(appointment);
    setConfirmed(null);
    setBookingStep('details');
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setSelectedAppointment(null);
    setConfirmed(null);
    setBookingStep('details');
  };

  const handleSubmit = async (data: TrialClassFormValues) => {
    if (!selectedAppointment) return;

    setIsSubmitting(true);

    try {
      const response = await fetch('/api/class-booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          landingId,
          appointmentId: selectedAppointment.id,
          ...data,
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok || !result?.success) {
        throw new Error(result?.error || 'No se pudo completar la reserva.');
      }

      const bookedAppointment = result.data?.appointment as Appointment;
      const serviceName =
        services.find((s) => s.id === bookedAppointment?.service_id)?.title ||
        'Clase';

      setConfirmed({ appointment: bookedAppointment, serviceName });
      setBookingStep('confirmation');

      toast({
        title: '¡Reserva confirmada!',
        description: 'Tu clase ha sido reservada correctamente.',
        variant: 'success',
      });

      // Refrescar la agenda para reflejar la nueva disponibilidad.
      loadData();
    } catch (err) {
      toast({
        title: 'No se pudo reservar',
        description:
          err instanceof Error
            ? err.message
            : 'No se pudo completar la reserva. Intenta de nuevo.',
        variant: 'destructive',
      });
      // La clase pudo haber sido tomada por otra persona: refrescar.
      loadData();
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedServiceName = selectedAppointment
    ? services.find((s) => s.id === selectedAppointment.service_id)?.title ||
      'Clase'
    : 'Clase';

  return (
    <section id="booking" className="py-16 md:py-24">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <h2 className="text-3xl md:text-4xl font-bold mb-4">
            Reserva tu clase
          </h2>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Consulta nuestra agenda, elige una clase disponible y reserva tu
            lugar.
          </p>
        </div>

        <div className="max-w-6xl mx-auto">
          <AppointmentCalendar
            view={view}
            onViewChange={setView}
            appointments={appointments}
            services={services}
            isLoading={isLoading}
            error={error}
            onAppointmentSelect={handleAppointmentSelect}
          />
        </div>

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="max-w-md p-0 overflow-hidden bg-transparent border-none shadow-none">
            <DialogTitle className="sr-only">
              {bookingStep === 'details'
                ? 'Detalles de la clase'
                : bookingStep === 'form'
                  ? 'Formulario de reserva'
                  : 'Confirmación'}
            </DialogTitle>
            <div className="bg-background rounded-lg shadow-lg w-full">
              {bookingStep === 'details' && (
                <AppointmentDetails
                  appointment={selectedAppointment}
                  clients={[]}
                  services={services}
                  onClose={handleCloseDialog}
                  readOnly={true}
                  customAction={
                    <Button
                      onClick={() => setBookingStep('form')}
                      className="w-full"
                    >
                      Reservar esta clase
                    </Button>
                  }
                />
              )}

              {bookingStep === 'form' && (
                <div className="p-4">
                  <div className="mb-4 flex items-center justify-between">
                    <Button
                      variant="ghost"
                      onClick={() => setBookingStep('details')}
                      className="text-sm"
                    >
                      ← Volver
                    </Button>
                    <h3 className="font-semibold text-lg">Confirmar reserva</h3>
                    <div className="w-16" />
                  </div>

                  <div className="bg-muted/30 p-3 rounded-md mb-4 text-sm">
                    <p>
                      <strong>Clase:</strong> {selectedServiceName}
                    </p>
                    <p>
                      <strong>Fecha:</strong>{' '}
                      {selectedAppointment &&
                        format(
                          new Date(selectedAppointment.start_datetime),
                          "EEEE d 'de' MMMM, HH:mm",
                          { locale: es },
                        )}
                    </p>
                  </div>

                  <TrialClassForm
                    onSubmit={handleSubmit}
                    isLoading={isSubmitting}
                  />
                </div>
              )}

              {bookingStep === 'confirmation' && confirmed && (
                <TrialClassConfirmation
                  appointment={confirmed.appointment}
                  serviceName={confirmed.serviceName}
                  onClose={handleCloseDialog}
                />
              )}
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </section>
  );
}
