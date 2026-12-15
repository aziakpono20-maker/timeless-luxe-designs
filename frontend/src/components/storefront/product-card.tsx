
import Image from "next/image";
import Link from "next/link";

import type { Product } from "@/lib/api/types";

const fulfilmentLabels: Record<Product["fulfilment_type"], string> = {
  IN_STOCK: "Ready to ship",
  MADE_TO_ORDER: "Made to order",
  SPECIAL_ORDER: "Special order",
  PRE_ORDER: "Pre-order",
};

export function ProductCard({ product }: { product: Product }) {
  const firstImage = product.images?.[0];

  const prices = (product.variants ?? [])
    .map((variant) => variant.price_ngn)
    .filter((price) => Number.isFinite(price) && price >= 0);

  const lowestPrice =
    prices.length > 0 ? Math.min(...prices) : undefined;

  const hasMultiplePrices = new Set(prices).size > 1;

  return (
    <article className="group min-w-0">
      <Link
        href={`/shop/${product.slug}`}
        className="block"
        aria-label={`View ${product.name}`}
      >
        <div className="relative aspect-[4/5] overflow-hidden bg-[#e9e2d6]">
          {firstImage?.image ? (
            <Image
              src={`/media/${firstImage.image}`}
              alt={firstImage.alt_text || product.name}
              fill
              unoptimized
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="object-cover transition-transform duration-700 group-hover:scale-105"
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_50%_40%,rgba(205,154,49,0.19),transparent_60%),linear-gradient(145deg,#eee8dd,#dcd2c1)] p-5 text-center">
              <span className="mb-5 h-px w-10 bg-[#CD9A31]" />
              <p className="display text-2xl tracking-wide text-[#40382d] sm:text-3xl">
                Timeless Luxe
              </p>
              <p className="mt-3 text-[9px] uppercase tracking-[0.24em] text-[#766b5c]">
                Designs that inspire
              </p>
              <span className="mt-5 h-px w-10 bg-[#CD9A31]" />
            </div>
          )}

          <div className="absolute left-3 top-3 bg-[#F6F2E9]/95 px-3 py-2">
            <span className="text-[9px] font-medium uppercase tracking-[0.14em] text-[#40382d]">
              {fulfilmentLabels[product.fulfilment_type]}
            </span>
          </div>

          <div className="absolute bottom-0 left-0 right-0 flex items-center justify-between bg-gradient-to-t from-black/55 to-transparent px-4 pb-4 pt-12 text-[#F6F2E9]">
            <span className="text-[10px] uppercase tracking-[0.16em]">
              Timeless Luxe
            </span>
            <span className="text-xs">View piece ↗</span>
          </div>
        </div>

        <div className="flex items-start justify-between gap-3 pt-4">
          <div className="min-w-0">
            <h3 className="display text-lg leading-snug text-[#171512] transition-colors group-hover:text-[#9b7021] sm:text-xl">
              {product.name}
            </h3>

            <p className="mt-2 text-[10px] uppercase tracking-[0.13em] text-luxe-grey">
              {fulfilmentLabels[product.fulfilment_type]}
            </p>
          </div>

          <div className="shrink-0 text-right">
            {lowestPrice !== undefined ? (
              <>
                {hasMultiplePrices && (
                  <span className="block text-[9px] uppercase tracking-wider text-luxe-grey">
                    From
                  </span>
                )}
                <span className="text-xs font-medium sm:text-sm">
                  ₦{lowestPrice.toLocaleString("en-NG")}
                </span>
              </>
            ) : (
              <span className="text-xs text-luxe-grey">
                Price on request
              </span>
            )}
          </div>
        </div>

        {product.lead_time_text && (
          <p className="mt-2 text-xs leading-5 text-luxe-grey">
            {product.lead_time_text}
          </p>
        )}
      </Link>
    </article>
  );
}
