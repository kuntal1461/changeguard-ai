/** Lists collapse after 5 items with "Show N more" (T-0804). Pure; used by the panel UI. */
export const COLLAPSE_AFTER = 5;

export function collapse<T>(
  items: readonly T[],
  expanded: boolean,
  limit = COLLAPSE_AFTER,
): { shown: T[]; more: number } {
  if (expanded || items.length <= limit) return { shown: [...items], more: 0 };
  return { shown: items.slice(0, limit), more: items.length - limit };
}
