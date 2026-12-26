'use client';

import React, { useId } from 'react';
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Trash, Upload } from 'lucide-react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  landingPromotionEditorFormSchema,
  PromotionItemData,
  serviceCategories,
  type LandingPromotionEditorFormData,
} from '@/schemas/promotionSchemas/promotionSchema';
import {
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from '@/components/ui/form';

interface LandingPromotionEditorProps {
  promotionContent: LandingPromotionEditorFormData;
  onChange: (data: LandingPromotionEditorFormData) => void;
  handleFileUpload: (file: File, callback: (value: string) => void) => void;
}

export default function LandingPromotionEditor({
  promotionContent,
  onChange,
  handleFileUpload,
}: LandingPromotionEditorProps) {
  const baseId = useId();
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LandingPromotionEditorFormData>({
    resolver: zodResolver(landingPromotionEditorFormSchema),
    defaultValues: {
      title: promotionContent.title || '',
      description: promotionContent.description || '',
      items: promotionContent.items || [],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'items',
  });

  const onSubmit = (data: LandingPromotionEditorFormData) => {
    onChange(data);
  };

  const handleImageUpload = (file: File, index: number) => {
    handleFileUpload(file, (url) => {
      setValue(`items.${index}.image`, url, { shouldValidate: true });
    });
  };

  const addPromotion = () => {
    const newItem: PromotionItemData = {
      title: 'Nueva Promoción',
      description: 'Descripción de la nueva promoción',
      image: '',
      category: serviceCategories[0], // Default category
      price: 0,
      discount_price: 0,
      valid_until: new Date().toISOString().split('T')[0], // Today's date
      duration_hours: 1,
      sessions_count: 1,
      target_audience: 'Para todos',
    };
    append(newItem);
  };

  return (
    <AccordionItem
      value="promotion"
      className="rounded-lg overflow-hidden border border-border bg-card shadow-luxury"
    >
      <AccordionTrigger className="px-4 py-3 transition-colors font-medium hover:bg-muted/40">
        Sección de Promociones
      </AccordionTrigger>
      <AccordionContent className="space-y-4 p-4 bg-background">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label
              htmlFor={`${baseId}-promotion-title`}
              className="text-sm font-medium"
            >
              Título Principal
            </Label>
            <Input
              id={`${baseId}-promotion-title`}
              {...register('title')}
              className={errors.title ? 'border-destructive' : undefined}
            />
            {errors.title && (
              <p className="text-sm font-medium text-destructive">
                {errors.title.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label
              htmlFor={`${baseId}-promotion-description`}
              className="text-sm font-medium"
            >
              Descripción Principal
            </Label>
            <Textarea
              id={`${baseId}-promotion-description`}
              {...register('description')}
              className={errors.description ? 'border-destructive' : undefined}
            />
            {errors.description && (
              <p className="text-sm font-medium text-destructive">
                {errors.description.message}
              </p>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-medium">Promociones</h3>
              <Button
                type="button"
                onClick={addPromotion}
                variant="gold"
                className="font-medium"
              >
                <Plus className="h-4 w-4 mr-2" />
                Agregar Promoción
              </Button>
            </div>

            {fields.map((field, index) => (
              <div
                key={field.id}
                className="rounded-md border border-border p-4 space-y-3 bg-card shadow-luxury"
              >
                <div className="flex justify-between items-center">
                  <h4 className="font-medium text-primary font-serif">
                    Promoción {index + 1}
                  </h4>
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon"
                    onClick={() => remove(index)}
                    className="h-8 w-8 rounded-full"
                  >
                    <Trash className="h-4 w-4" />
                  </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Title */}
                  <div>
                    <Label htmlFor={`${baseId}-${field.id}-title`}>
                      Título
                    </Label>
                    <Input
                      id={`${baseId}-${field.id}-title`}
                      {...register(`items.${index}.title`)}
                      className={
                        errors.items?.[index]?.title ? 'border-destructive' : undefined
                      }
                    />
                    {errors.items?.[index]?.title && (
                      <p className="text-sm font-medium text-destructive">
                        {errors.items[index]?.title?.message}
                      </p>
                    )}
                  </div>

                  {/* Category */}
                  <div>
                    <Label htmlFor={`${baseId}-${field.id}-category`}>
                      Categoría
                    </Label>
                    <Input
                      id={`${baseId}-${field.id}-category`}
                      {...register(`items.${index}.category`)}
                      className={
                        errors.items?.[index]?.category ? 'border-destructive' : undefined
                      }
                    />
                    {errors.items?.[index]?.category && (
                      <p className="text-sm font-medium text-destructive">
                        {errors.items[index]?.category?.message}
                      </p>
                    )}
                  </div>
                </div>

                {/* Description */}
                <div>
                  <Label htmlFor={`${baseId}-${field.id}-description`}>
                    Descripción
                  </Label>
                  <Textarea
                    id={`${baseId}-${field.id}-description`}
                    {...register(`items.${index}.description`)}
                    className={
                      errors.items?.[index]?.description
                        ? 'border-destructive'
                        : undefined
                    }
                  />
                  {errors.items?.[index]?.description && (
                    <p className="text-sm font-medium text-destructive">
                      {errors.items[index]?.description?.message}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Price */}
                  <div>
                    <Label htmlFor={`${baseId}-${field.id}-price`}>
                      Precio
                    </Label>
                    <Input
                      id={`${baseId}-${field.id}-price`}
                      type="number"
                      {...register(`items.${index}.price`)}
                      className={
                        errors.items?.[index]?.price ? 'border-destructive' : undefined
                      }
                    />
                    {errors.items?.[index]?.price && (
                      <p className="text-sm font-medium text-destructive">
                        {errors.items[index]?.price?.message}
                      </p>
                    )}
                  </div>

                  {/* Discount Price */}
                  <div>
                    <Label htmlFor={`${baseId}-${field.id}-discount_price`}>
                      Precio de Descuento
                    </Label>
                    <Input
                      id={`${baseId}-${field.id}-discount_price`}
                      type="number"
                      {...register(`items.${index}.discount_price`)}
                      className={
                        errors.items?.[index]?.discount_price
                          ? 'border-destructive'
                          : undefined
                      }
                    />
                    {errors.items?.[index]?.discount_price && (
                      <p className="text-sm font-medium text-destructive">
                        {errors.items[index]?.discount_price?.message}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Valid Until */}
                  <div>
                    <Label htmlFor={`${baseId}-${field.id}-valid_until`}>
                      Válido Hasta
                    </Label>
                    <Input
                      id={`${baseId}-${field.id}-valid_until`}
                      type="date"
                      {...register(`items.${index}.valid_until`)}
                      className={
                        errors.items?.[index]?.valid_until
                          ? 'border-destructive'
                          : undefined
                      }
                    />
                    {errors.items?.[index]?.valid_until && (
                      <p className="text-sm font-medium text-destructive">
                        {errors.items[index]?.valid_until?.message}
                      </p>
                    )}
                  </div>

                  {/* Duration */}
                  <div>
                    <Label htmlFor={`${baseId}-${field.id}-duration_hours`}>
                      Duración (horas)
                    </Label>
                    <Input
                      id={`${baseId}-${field.id}-duration_hours`}
                      type="number"
                      min="0.25"
                      step="0.25"
                      {...register(`items.${index}.duration_hours`)}
                      className={
                        errors.items?.[index]?.duration_hours
                          ? 'border-destructive'
                          : undefined
                      }
                    />
                    {errors.items?.[index]?.duration_hours && (
                      <p className="text-sm font-medium text-destructive">
                        {errors.items[index]?.duration_hours?.message}
                      </p>
                    )}
                  </div>
                </div>

                {/* Image Upload */}
                <FormField
                  control={control}
                  name={`items.${index}.image`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Imagen</FormLabel>
                      <FormControl>
                        <div className="flex items-center gap-4">
                          <div className="relative w-full">
                            <Input
                              type="file"
                              accept="image/*"
                              onChange={(e) => {
                                if (e.target.files?.[0]) {
                                  const file = e.target.files[0];
                                  // You might want to upload the file here and get a URL
                                  // For now, we'll use a data URL for preview
                                  const reader = new FileReader();
                                  reader.onloadend = () => {
                                    field.onChange(reader.result as string);
                                  };
                                  reader.readAsDataURL(file);
                                }
                              }}
                              className="cursor-pointer"
                            />
                            <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                              <Upload className="h-4 w-4 text-muted-foreground" />
                            </div>
                          </div>
                          {field.value && (
                            <div className="relative h-16 w-16 overflow-hidden rounded-md border border-border shadow-sm">
                              <img
                                src={field.value}
                                alt={`Promoción ${index + 1}`}
                                className="h-full w-full object-cover"
                              />
                            </div>
                          )}
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            ))}
          </div>

          <div className="mt-4 flex justify-end">
            <Button
              type="submit"
              disabled={isSubmitting}
              className={`${isSubmitting ? 'opacity-50' : ''} font-medium`}
            >
              {isSubmitting ? 'Actualizando...' : 'Actualizar Sección'}
            </Button>
          </div>
        </form>
      </AccordionContent>
    </AccordionItem>
  );
}
