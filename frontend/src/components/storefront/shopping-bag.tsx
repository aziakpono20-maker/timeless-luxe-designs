
"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, api } from "@/lib/api/client";
import {
  clearGuestCart,
  getGuestCart,
  saveGuestCart,
} from "@/lib/cart/storage";
import type { Cart, CartItem, GuestCartItem } from "@/lib/api/types";

type UserResponse = {
  is_admin: boolean;
};

type CsrfResponse = {
  csrfToken: string;
};

type ShoppingItem = {
  key: string;
  backendId?: number;
  variantId: number;
  name: string;
  slug: string;
  image: string;
  imageAlt: string;
  colour: string;
  size: string;
  sku: string;
  price: number;
  quantity: number;
  fulfilment: string;
  leadTime: string;
};

function formatNaira(amount: number) {
  return `₦${amount.toLocaleString("en-NG")}`;
}

function guestItemsToShoppingItems(items: GuestCartItem[]): ShoppingItem[] {
  return items.map((item) => ({
    key: `guest-${item.variant_id}`,
    variantId: item.variant_id,
    name: item.product.name,
    slug: item.product.slug,
    image: item.product.images[0]?.image ?? "",
    imageAlt: item.product.images[0]?.alt_text || item.product.name,
    colour: item.variant.colour,
    size: item.variant.size,
    sku: item.variant.sku,
    price: item.variant.price_ngn,
    quantity: item.quantity,
    fulfilment: item.product.fulfilment_type,
    leadTime: item.product.lead_time_text,
  }));
}

function backendItemsToShoppingItems(items: CartItem[]): ShoppingItem[] {
  return items.map((item) => ({
    key: `account-${item.id}`,
    backendId: item.id,
    variantId: item.variant.id,
    name: item.variant.product.name,
    slug: item.variant.product.slug,
    image: item.variant.product.images[0]?.image ?? "",
    imageAlt: item.variant.product.images[0]?.alt_text || item.variant.product.name,
    colour: item.variant.colour,
    size: item.variant.size,
    sku: item.variant.sku,
    price: item.variant.price_ngn,
    quantity: item.quantity,
    fulfilment: item.variant.product.fulfilment_type,
    leadTime: item.variant.product.lead_time_text,
  }));
}

export function ShoppingBag() {
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState("");
  const [error, setError] = useState("");

  const subtotal = useMemo(
    () => items.reduce((total, item) => total + item.price * item.quantity, 0),
    [items]
  );

  const loadCart = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const guestItems = getGuestCart();
      let user: UserResponse;

      try {
        user = await api<UserResponse>("/accounts/me/");
      } catch (authError) {
        if (
          authError instanceof ApiError &&
          (authError.status === 401 || authError.status === 403)
        ) {
          setAuthenticated(false);
          setItems(guestItemsToShoppingItems(guestItems));
          return;
        }
        throw authError;
      }

      if (user.is_admin) {
        setError(
          "Administrator accounts cannot use the customer shopping bag. Please use your customer account."
        );
        setItems([]);
        return;
      }

      setAuthenticated(true);

      if (guestItems.length > 0) {
        const csrf = await api<CsrfResponse>("/accounts/csrf/");

        await api<Cart>("/cart/merge/", {
          method: "POST",
          headers: { "X-CSRFToken": csrf.csrfToken },
          body: JSON.stringify({
            items: guestItems.map((item) => ({
              variant_id: item.variant_id,
              quantity: item.quantity,
            })),
          }),
        });

        clearGuestCart();
      }

      const cart = await api<Cart>("/cart/");
      setItems(backendItemsToShoppingItems(cart.items));
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load your shopping bag."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCart();
  }, [loadCart]);

  async function updateQuantity(item: ShoppingItem, quantity: number) {
    if (quantity < 1 || quantity > 99) return;

    setBusyKey(item.key);
    setError("");

    try {
      if (authenticated && item.backendId) {
        const csrf = await api<CsrfResponse>("/accounts/csrf/");
        const cart = await api<Cart>(`/cart/items/${item.backendId}/`, {
          method: "PATCH",
          headers: { "X-CSRFToken": csrf.csrfToken },
          body: JSON.stringify({ quantity }),
        });
        setItems(backendItemsToShoppingItems(cart.items));
      } else {
        const guestItems = getGuestCart().map((guestItem) =>
          guestItem.variant_id === item.variantId
            ? { ...guestItem, quantity }
            : guestItem
        );
        saveGuestCart(guestItems);
        setItems(guestItemsToShoppingItems(guestItems));
      }
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Unable to update this quantity."
      );
    } finally {
      setBusyKey("");
    }
  }

  async function removeItem(item: ShoppingItem) {
    setBusyKey(item.key);
    setError("");

    try {
      if (authenticated && item.backendId) {
        const csrf = await api<CsrfResponse>("/accounts/csrf/");
        const cart = await api<Cart>(`/cart/items/${item.backendId}/`, {
          method: "DELETE",
          headers: { "X-CSRFToken": csrf.csrfToken },
        });
        setItems(backendItemsToShoppingItems(cart.items));
      } else {
        const guestItems = getGuestCart().filter(
          (guestItem) => guestItem.variant_id !== item.variantId
        );
        saveGuestCart(guestItems);
        setItems(guestItemsToShoppingItems(guestItems));
      }
    } catch (removeError) {
      setError(
        removeError instanceof Error
          ? removeError.message
          : "Unable to remove this item."
      );
    } finally {
      setBusyKey("");
    }
  }

  if (loading) {
    return (
      <div className="container-luxe section-pad">
        <p className="text-sm text-luxe-grey">Loading your shopping bag...</p>
      </div>
    );
  }

  return (
    <div className="container-luxe section-pad">
      <p className="eyebrow">Your selection</p>
      <h1 className="display mt-4 text-5xl md:text-6xl">Shopping bag</h1>
      <p className="mt-4 text-sm text-luxe-grey">
        Review your selected pieces before completing your order.
      </p>

      {error && (
        <p
          role="alert"
          className="mt-6 border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
        </p>
      )}

      {items.length === 0 ? (
        <div className="mt-10 border-y border-black/10 py-16 text-center">
          <p className="display text-3xl">Your bag is waiting.</p>
          <p className="mt-3 text-sm text-luxe-grey">
            Add a piece from the collection to begin.
          </p>
          <Link className="btn-gold mt-7" href="/shop">
            Explore the collection
          </Link>
        </div>
      ) : (
        <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_340px]">
          <div className="space-y-0">
            {items.map((item) => (
              <article
                key={item.key}
                className="grid grid-cols-[104px_1fr] gap-5 border-b border-black/10 py-7 sm:grid-cols-[140px_1fr]"
              >
                <Link
                  href={`/shop/${item.slug}`}
                  className="relative aspect-[4/5] overflow-hidden bg-[#f3f0e9]"
                >
                  {item.image ? (
                    <Image
                      src={
                        item.image.startsWith("http")
                          ? item.image
                          : `/media/${item.image.replace(/^\/+/, "")}`
                      }
                      alt={item.imageAlt}
                      fill
                      sizes="(max-width: 640px) 104px, 140px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center px-2 text-center text-xs text-luxe-grey">
                      Image coming soon
                    </div>
                  )}
                </Link>

                <div className="flex min-w-0 flex-col">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <Link
                        href={`/shop/${item.slug}`}
                        className="display text-xl hover:text-[#8b7657]"
                      >
                        {item.name}
                      </Link>
                      <p className="mt-2 text-xs text-luxe-grey">
                        {item.colour || "Standard"}
                        {item.size ? ` · ${item.size}` : ""}
                      </p>
                      <p className="mt-1 text-xs text-luxe-grey">
                        Product code: {item.sku}
                      </p>
                    </div>
                    <p className="text-sm font-medium">
                      {formatNaira(item.price * item.quantity)}
                    </p>
                  </div>

                  <p className="mt-3 text-xs text-luxe-grey">
                    {item.fulfilment.replaceAll("_", " ")}
                    {item.leadTime ? ` · ${item.leadTime}` : ""}
                  </p>

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-4 pt-5">
                    <div className="flex items-center border border-black/15">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.name}`}
                        disabled={busyKey === item.key || item.quantity <= 1}
                        onClick={() => void updateQuantity(item, item.quantity - 1)}
                        className="px-3 py-2 text-sm disabled:opacity-40"
                      >
                        −
                      </button>
                      <span className="min-w-9 text-center text-sm">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.name}`}
                        disabled={busyKey === item.key || item.quantity >= 99}
                        onClick={() => void updateQuantity(item, item.quantity + 1)}
                        className="px-3 py-2 text-sm disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={busyKey === item.key}
                      onClick={() => void removeItem(item)}
                      className="text-xs text-luxe-grey underline underline-offset-4 hover:text-black disabled:opacity-40"
                    >
                      {busyKey === item.key ? "Updating..." : "Remove"}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>

          <aside className="h-fit border border-black/10 p-6 lg:sticky lg:top-8">
            <p className="eyebrow">Order summary</p>
            <div className="mt-6 flex items-center justify-between border-b border-black/10 pb-5">
              <span className="text-sm">Subtotal</span>
              <span className="text-lg font-medium">
                {formatNaira(subtotal)}
              </span>
            </div>
            <p className="mt-5 text-xs leading-6 text-luxe-grey">
              Delivery fees and final order totals are calculated at checkout.
              Product availability and prices are confirmed by our server.
            </p>
            <Link
              href="/checkout"
              className="btn-gold mt-7 flex w-full justify-center"
            >
              Proceed to Checkout
            </Link>
            {!authenticated && (
              <p className="mt-4 text-center text-xs text-luxe-grey">
                You can continue as a guest. Sign-in is required at checkout.
              </p>
            )}
            <Link
              href="/shop"
              className="mt-5 block text-center text-xs underline underline-offset-4"
            >
              Continue shopping
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
