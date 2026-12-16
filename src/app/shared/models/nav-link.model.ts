/** A single navigation destination rendered by the header or footer. */
export interface NavLink {
  /** Visible link text. */
  label: string;
  /** Router path, e.g. '/' or '/menu'. */
  path: string;
  /** Match the route exactly when deciding the active state (use for '/'). */
  exact?: boolean;
}
