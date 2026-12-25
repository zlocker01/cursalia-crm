import { z } from "zod";
import { categories } from "@/lib/categories";

const galleryItemSchema = z.object({
  title: z
    .string()
    .max(100, "El título no puede exceder los 100 caracteres")
    .optional(),
  description: z
    .string()
    .min(1, "La descripción es requerida")
    .max(500, "La descripción no puede exceder los 500 caracteres"),
  image: z
    .string()
    .min(1, "La imagen es requerida")
    .url("La imagen debe ser una URL válida"),
  category: z.enum(categories, {
    errorMap: () => ({ message: "Categoría inválida" }),
  }),
});

export const gallerySchema = z.object({
  items: z
    .array(galleryItemSchema)
    .min(1, "Debe agregar al menos una imagen a la galería"),
});
