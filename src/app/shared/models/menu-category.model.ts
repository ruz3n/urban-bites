/** A selectable category shown by the category navigation. */
export interface MenuCategory {
  /** Stable identifier, used for selection and tracking. */
  id: string;
  /** Visible label. */
  label: string;
  /** Optional number of items in the category, shown as a small count. */
  count?: number;
}
