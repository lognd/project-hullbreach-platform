/** The store currency's name, shown next to every balance and price. */
export const CURRENCY_UNIT = "credits";

/** Formats an amount with the currency name, e.g. `450 credits`. */
export function formatCredits(amount: number): string {
  return `${String(amount)} ${CURRENCY_UNIT}`;
}

/** Turns a category slug into a label a player can read: `cockpit-decal` -> `Cockpit decal`. */
export function categoryLabel(slug: string): string {
  const words = slug.replace(/[-_]+/g, " ").trim();
  if (words === "") {
    return slug;
  }
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Where the generated preview for an item lives: `web/public/items/<slug>.png`. */
export function previewPath(slug: string): string {
  return `/items/${encodeURIComponent(slug)}.png`;
}
