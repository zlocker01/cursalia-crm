import { z } from "zod";

const optionalHeroText = (max: number, message: string) =>
  z.string().max(max, message).nullable().optional();

export const heroSchema = z.object({
  id: z.string().optional(),
  title: optionalHeroText(
    100,
    "El título no puede exceder los 100 caracteres",
  ),
  subtitle: optionalHeroText(
    200,
    "El subtítulo no puede exceder los 200 caracteres",
  ),
  text: optionalHeroText(
    500,
    "El texto descriptivo no puede exceder los 500 caracteres",
  ),
  user_id: z.string().optional(),
});

export type HeroFormData = z.infer<typeof heroSchema>;
