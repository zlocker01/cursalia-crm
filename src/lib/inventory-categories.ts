import type { InventoryItemType } from '@/interfaces/inventory/InventoryItem';

export const inventoryCategories = [
  'Ingredientes frescos',
  'Despensa y abarrotes',
  'Lácteos y huevos',
  'Carnes y pescados',
  'Frutas y verduras',
  'Congelados',
  'Bebidas',
  'Utensilios de cocina',
  'Menaje y vajilla',
  'Equipos de cocina',
  'Productos de limpieza',
  'Desechables y empaques',
  'Uniformes y textiles',
  'Material didáctico',
] as const;

export const inventoryItemTypes: InventoryItemType[] = [
  'ingredient',
  'utensil',
  'equipment',
  'cleaning',
];

export const inventoryItemTypeLabels: Record<InventoryItemType, string> = {
  ingredient: 'Ingrediente / consumible',
  utensil: 'Utensilio',
  equipment: 'Equipo',
  cleaning: 'Producto de limpieza',
};
