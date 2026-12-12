import type { GuestCartItem, Product, ProductVariant } from "@/lib/api/types";

const CART_STORAGE_KEY = "timeless-luxe-guest-cart";

export function getGuestCart(): GuestCartItem[] {
  if (typeof window === "undefined") return [];

  try {
    const stored = localStorage.getItem(CART_STORAGE_KEY);
    if (!stored) return [];

    const parsed: unknown = JSON.parse(stored);

    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      (item): item is GuestCartItem =>
        item &&
        typeof item.variant_id === "number" &&
        typeof item.quantity === "number" &&
        item.quantity > 0 &&
        item.variant &&
        item.product
    );
  } catch {
    return [];
  }
}

export function saveGuestCart(items: GuestCartItem[]): void {
  if (typeof window === "undefined") return;

  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
}

export function clearGuestCart(): void {
  if (typeof window === "undefined") return;

  localStorage.removeItem(CART_STORAGE_KEY);
}

export function addGuestCartItem(
  product: Product,
  variant: ProductVariant,
  quantity: number
): GuestCartItem[] {
  const items = getGuestCart();

  const existing = items.find(
    (item) => item.variant_id === variant.id
  );

  let updated: GuestCartItem[];

  if (existing) {
    updated = items.map((item) =>
      item.variant_id === variant.id
        ? {
            ...item,
            quantity: item.quantity + quantity,
            variant,
            product,
          }
        : item
    );
  } else {
    updated = [
      ...items,
      {
        variant_id: variant.id,
        quantity,
        variant,
        product: {
          id: product.id,
          name: product.name,
          slug: product.slug,
          fulfilment_type: product.fulfilment_type,
          lead_time_text: product.lead_time_text,
          images: product.images,
        },
      },
    ];
  }

  saveGuestCart(updated);
  return updated;
}
