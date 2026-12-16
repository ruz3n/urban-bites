import { MenuItem } from '../models/menu.models';

const IMAGE_DIR = 'assets/images/menu';

/** Image URLs for one menu photo (or the hero) in both generated widths. */
export function menuImage(name: string): { src: string; srcset: string } {
  const base = `${IMAGE_DIR}/${name}`;
  return {
    src: `${base}-400.webp`,
    srcset: `${base}-400.webp 400w, ${base}-800.webp 800w`,
  };
}

export function itemImage(item: Pick<MenuItem, 'image'>): { src: string; srcset: string } {
  return menuImage(item.image);
}
