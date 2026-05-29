import type { Category } from "../landingPages/Category";

export interface GalleryItem {
  id: number;
  user_id?: string;
  landing_page_id?: string;
  title?: string | null;
  description?: string | null;
  image: string;
  category: Category | string;
  is_before_after: boolean;
}
