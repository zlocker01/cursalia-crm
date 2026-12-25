export const categories = [
  'Técnicas culinarias y cocina básica',
  'Cocina de vanguardia y molecular',
  'Cocina saludable y dietas especiales',
  'Cocina mexicana',
  'Cocina europea',
  'Cocina asiática',
  'Cocina de Medio Oriente y otras regiones',
  'Panadería artesanal',
  'Pastelería y repostería',
  'Chocolatería y confitería',
  'Coctelería y mixología',
  'Sommelier y enología',
  'Barismo y café de especialidad',
  'Cerveza artesanal y destilados',
  'Administración de restaurantes',
  'Diseño de menús y operaciones',
  'Seguridad e higiene alimentaria',
] as const;

export type Category = (typeof categories)[number];

export const defaultCategory: Category = categories[0];
