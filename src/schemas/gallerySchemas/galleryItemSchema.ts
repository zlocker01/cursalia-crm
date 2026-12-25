import * as z from "zod";
import { categories } from "@/lib/categories";

export const galleryItemFormSchema = z.object({
  title: z.string().optional().default(""),
  description: z.string().optional(),
  category: z.enum(categories),
  is_before_after: z.boolean().default(false),
  image: z.string().min(1, "La imagen es requerida").optional(),
  landing_page_id: z
    .string()
    .min(1, "El ID de la página es requerido")
    .optional(),
});

export type GalleryFormData = z.infer<typeof galleryItemFormSchema>;
