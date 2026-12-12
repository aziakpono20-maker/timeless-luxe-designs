
"use client";

import { useMemo, useState } from "react";
import { ApiError, api } from "@/lib/api/client";
import { addGuestCartItem } from "@/lib/cart/storage";
import type { Cart, Product } from "@/lib/api/types";;

type UserResponse = {
  is_admin: boolean;
};

type CsrfResponse = {
  csrfToken: string;
};

export function ProductOptions({ product }: { product: Product }) {
  const activeVariants = useMemo(
    () => product.variants.filter((variant) => variant),
    [product.variants]
  );

  const initialVariant = activeVariants[0];

  const [selectedColour, setSelectedColour] = useState(
    initialVariant?.colour ?? ""
  );
  const [selectedSize, setSelectedSize] = useState(
    initialVariant?.size ?? ""
  );
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  const availableColours = Array.from(
    new Set(activeVariants.map((variant) => variant.colour))
  );

  const variantsForColour = activeVariants.filter(
    (variant) => variant.colour === selectedColour
  );

  const availableSizes = Array.from(
    new Set(variantsForColour.map((variant) => variant.size))
  );

  const selectedVariant = activeVariants.find(
    (variant) =>
      variant.colour === selectedColour &&
      variant.size === selectedSize
  );

  function handleColourChange(colour: string) {
    setSelectedColour(colour);

    const matchingVariants = activeVariants.filter(
      (variant) => variant.colour === colour
    );

    const matchingSize = matchingVariants.some(
      (variant) => variant.size === selectedSize
    );

    if (!matchingSize) {
      setSelectedSize(matchingVariants[0]?.size ?? "");
    }
  }

  async function handleAddToCart() {
    if (!selectedVariant) {
      setMessage("Please select an available product option.");
      setSuccess(false);
      return;
    }

    setLoading(true);
    setMessage("");
    setSuccess(false);

    try {
      let user: UserResponse;

      try {
        user = await api<UserResponse>("/accounts/me/");
      } catch (error) {
        if (
          error instanceof ApiError &&
          (error.status === 401 || error.status === 403)
        ) {
          addGuestCartItem(product, selectedVariant, quantity);
          setMessage("Added to your shopping bag.");
          setSuccess(true);
          return;
        }

        throw error;
      }

      if (user.is_admin) {
        setMessage("Administrator accounts cannot use the customer shopping cart.");
        return;
      }

      const csrf = await api<CsrfResponse>("/accounts/csrf/");

      await api<Cart>("/cart/items/", {
        method: "POST",
        headers: {
          "X-CSRFToken": csrf.csrfToken,
        },
        body: JSON.stringify({
          variant_id: selectedVariant.id,
          quantity,
        }),
      });

      setMessage("Added to your shopping bag.");
      setSuccess(true);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to add this item. Please try again."
      );
      setSuccess(false);
    } finally {
      setLoading(false);
    }
  }

  if (activeVariants.length === 0) {
    return (
      <div className="border-t border-[#ded7cc] py-5">
        <p className="text-sm text-luxe-grey">
          Please contact us for pricing and available options.
        </p>
      </div>
    );
  }

  return (
    <section className="border-y border-[#ded7cc] py-6">
      <div className="space-y-5">
        {availableColours.length > 1 && (
          <div>
            <label
              htmlFor="product-colour"
              className="mb-2 block text-xs uppercase tracking-[0.16em]"
            >
              Colour:{" "}
              <span className="font-semibold">
                {selectedColour || "Standard"}
              </span>
            </label>

            <select
              id="product-colour"
              value={selectedColour}
              onChange={(event) => handleColourChange(event.target.value)}
              className="w-full border border-[#ded7cc] bg-transparent px-4 py-3 text-sm outline-none focus:border-[#8b7657]"
            >
              {availableColours.map((colour) => (
                <option key={colour} value={colour}>
                  {colour || "Standard"}
                </option>
              ))}
            </select>
          </div>
        )}

        {availableSizes.length > 1 && (
          <div>
            <label
              htmlFor="product-size"
              className="mb-2 block text-xs uppercase tracking-[0.16em]"
            >
              Size:{" "}
              <span className="font-semibold">
                {selectedSize || "Standard"}
              </span>
            </label>

            <select
              id="product-size"
              value={selectedSize}
              onChange={(event) => setSelectedSize(event.target.value)}
              className="w-full border border-[#ded7cc] bg-transparent px-4 py-3 text-sm outline-none focus:border-[#8b7657]"
            >
              {availableSizes.map((size) => (
                <option key={size} value={size}>
                  {size || "Standard"}
                </option>
              ))}
            </select>
          </div>
        )}

        {selectedVariant ? (
          <div aria-live="polite">
            <p className="text-xs uppercase tracking-[0.16em] text-luxe-grey">
              Selected price
            </p>

            <p className="mt-2 text-2xl">
              ₦{selectedVariant.price_ngn.toLocaleString("en-NG")}
            </p>

            <p className="mt-2 text-xs text-luxe-grey">
              Product code: {selectedVariant.sku}
            </p>
          </div>
        ) : (
          <p className="text-sm text-red-700">
            This combination is unavailable. Please select another option.
          </p>
        )}

        <div>
          <label
            htmlFor="product-quantity"
            className="mb-2 block text-xs uppercase tracking-[0.16em]"
          >
            Quantity
          </label>

          <input
            id="product-quantity"
            type="number"
            min={1}
            max={99}
            value={quantity}
            onChange={(event) => {
              const next = Number(event.target.value);
              setQuantity(
                Number.isFinite(next)
                  ? Math.min(99, Math.max(1, Math.floor(next)))
                  : 1
              );
            }}
            className="w-24 border border-[#ded7cc] bg-transparent px-4 py-3 text-sm outline-none focus:border-[#8b7657]"
          />
        </div>

        <button
          type="button"
          onClick={handleAddToCart}
          disabled={loading || !selectedVariant}
          className="btn-gold w-full disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? "Adding..." : "Add to Cart"}
        </button>

        {message && (
          <p
            role="status"
            aria-live="polite"
            className={`text-sm ${
              success ? "text-green-700" : "text-red-700"
            }`}
          >
            {message}
          </p>
        )}
      </div>
    </section>
  );
}
