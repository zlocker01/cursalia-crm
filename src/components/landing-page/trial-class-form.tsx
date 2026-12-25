'use client';

import React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';

export const trialClassFormSchema = z.object({
  name: z.string().trim().min(2, {
    message: 'El nombre debe tener al menos 2 caracteres',
  }),
  email: z
    .string()
    .trim()
    .email({ message: 'Por favor ingresa un correo electrónico válido' }),
  phone: z
    .string()
    .trim()
    .min(8, { message: 'Por favor ingresa un número de teléfono válido' })
    .max(25, { message: 'El número de teléfono es demasiado largo' }),
  notes: z.string().optional(),
});

export type TrialClassFormValues = z.infer<typeof trialClassFormSchema>;

interface TrialClassFormProps {
  onSubmit: (data: TrialClassFormValues) => Promise<void> | void;
  isLoading: boolean;
}

export function TrialClassForm({ onSubmit, isLoading }: TrialClassFormProps) {
  const form = useForm<TrialClassFormValues>({
    resolver: zodResolver(trialClassFormSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      notes: '',
    },
  });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nombre completo</FormLabel>
              <FormControl>
                <Input placeholder="Tu nombre" disabled={isLoading} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Correo electrónico</FormLabel>
              <FormControl>
                <Input
                  type="email"
                  placeholder="tucorreo@ejemplo.com"
                  disabled={isLoading}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="phone"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Teléfono</FormLabel>
              <FormControl>
                <Input
                  type="tel"
                  placeholder="+56 9 1234 5678"
                  disabled={isLoading}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="notes"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Comentarios (opcional)</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="¿Algo que debamos saber?"
                  disabled={isLoading}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button
          type="submit"
          className="w-full"
          disabled={isLoading}
        >
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Reservando...
            </>
          ) : (
            'Confirmar reserva'
          )}
        </Button>
      </form>
    </Form>
  );
}
