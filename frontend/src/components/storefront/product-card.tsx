"use client";

import Link from "next/link";

import { useState } from "react";
import type { ProductVariant } from "@/lib/api/types";

export function ProductOptions({
  variants,
}: {
  variants: ProductVariant[];
}) {
  const [selectedId, setSelectedId] = useState(
    variants[0]?.id.toString() ?? "",
  );

  const selectedVariant = variants.find(
    (variant) => variant.id.toString() === selectedId,
  );

  if (variants.length === 0) {
    return (
      <div className="border-y border-black/10 py-5">
        <p className="text-sm text-luxe-grey">
          Please contact our team for pricing and availability.
        </p>
      </div>
    );
  }

  return (
    <div className="border-y border-black/10 py-6">
      <p className="eyebrow">Select your preferred option</p>

      <label
        htmlFor="product-variant"
        className="mt-4 block text-xs uppercase tracking-widest"
      >
        Product variant
      </label>

      <select
        id="product-variant"
        value={selectedId}
        onChange={(event) => setSelectedId(event.target.value)}
        className="mt-2 w-full border border-black/15 bg-transparent px-4 py-3 text-sm outline-none focus:border-black"
      >
        {variants.map((variant) => {
          const details = [
            variant.colour,
            variant.size,
            `SKU: ${variant.sku}`,
          ].filter(Boolean);

          return (
            <option key={variant.id} value={variant.id.toString()}>
              {details.join(" / ")}
            </option>
          );
        })}
      </select>

      {selectedVariant && (
        <div className="mt-6">
          <p className="text-xs uppercase tracking-widest text-luxe-grey">
            Selected price
          </p>

          <p className="display mt-2 text-3xl">
            ₦{selectedVariant.price_ngn.toLocaleString("en-NG")}
          </p>

          {(selectedVariant.colour || selectedVariant.size) && (
            <p className="mt-2 text-sm text-luxe-grey">
              {[selectedVariant.colour, selectedVariant.size]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export type ProductCardData = {
  name: string;
  slug: string;
  description: string;
  fulfilment_type: string;
  lead_time_text: string;
  price_ngn?: number;
};

export function ProductCard({
  product,
}: {
  product: ProductCardData;
}) {
  return (
    <article className="group">
      <Link href={`/shop/${product.slug}`}>
        <div className="aspect-[4/5] overflow-hidden bg-[#e8e1d5] transition-transform duration-500 group-hover:scale-[.99]">
          <div className="flex h-full items-end justify-between p-5">
            <span className="eyebrow">Timeless Luxe</span>
            <span className="text-xs text-luxe-grey">
              View piece ↗
            </span>
          </div>
        </div>

        <div className="flex items-start justify-between gap-3 pt-4">
          <div>
            <h3 className="display text-2xl">
              {product.name}
            </h3>

            <p className="mt-1 text-xs text-luxe-grey">
              {product.fulfilment_type.replaceAll("_", " ")}
            </p>
          </div>

          {product.price_ngn !== undefined ? (
            <span className="text-sm">
              ₦{product.price_ngn.toLocaleString("en-NG")}
            </span>
          ) : (
            <span className="text-xs text-luxe-grey">
              Price on request
            </span>
          )}
        </div>

        {product.lead_time_text && (
          <p className="mt-2 text-xs text-luxe-grey">
            {product.lead_time_text}
          </p>
        )}
      </Link>
    </article>
  );
}
