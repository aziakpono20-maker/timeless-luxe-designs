
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { api } from "@/lib/api/client";
import type { Product } from "@/lib/api/types";

import { ProductOptions } from "@/components/storefront/product-options";

function formatSpecValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => formatSpecValue(item)).join(", ");
  }

  return JSON.stringify(value);
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let product: Product;

  try {
    product = await api<Product>(`/catalog/products/${slug}/`);
  } catch {
    notFound();
  }

  const specifications = Object.entries(product.specs ?? {}).filter(
    ([, value]) => value !== null && value !== undefined && value !== "",
  );

  const fulfilmentLabels: Record<Product["fulfilment_type"], string> = {
    IN_STOCK: "In stock",
    MADE_TO_ORDER: "Made to order",
    SPECIAL_ORDER: "Special order",
    PRE_ORDER: "Pre-order",
  };

  return (
    <div className="container-luxe section-pad">
      <div className="mb-8">
        <Link
          href="/shop"
          className="text-xs uppercase tracking-widest text-luxe-grey transition-colors hover:text-black"
        >
          ← Back to the collection
        </Link>
      </div>

      <div className="grid gap-12 md:grid-cols-2 md:gap-16">
        <div>
          {product.images.length > 0 ? (
            <div className="grid grid-cols-2 gap-3">
              {product.images.map((image, index) => (
                <div
                  key={image.id}
                  className={`relative overflow-hidden bg-[#e8e1d5] ${
                    index === 0
                      ? "col-span-2 aspect-[4/5]"
                      : "aspect-square"
                  }`}
                >
                  <Image
                    src={`/media/${image.image}`}
                    alt={image.alt_text || product.name}
                    fill
                    unoptimized
                    sizes={
                      index === 0
                        ? "(max-width: 768px) 100vw, 50vw"
                        : "(max-width: 768px) 50vw, 25vw"
                    }
                    className="object-cover"
                    priority={index === 0}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="flex aspect-[4/5] items-center justify-center bg-[#e8e1d5]">
              <div className="text-center">
                <p className="display text-3xl">Timeless Luxe</p>
                <p className="mt-3 text-xs text-luxe-grey">
                  Product photography coming soon
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="pt-2 md:pt-6">
          <p className="eyebrow">Timeless Luxe collection</p>

          <h1 className="display mt-5 text-5xl leading-tight md:text-6xl">
            {product.name}
          </h1>

          <p className="mt-6 text-sm leading-7 text-luxe-grey">
            {product.description}
          </p>

          <div className="mt-8">
           <ProductOptions product={product} />
          </div>

          <div className="mt-8 border-b border-black/10 pb-6">
            <p className="text-xs uppercase tracking-widest">
              Fulfilment
            </p>

            <p className="mt-3 text-sm">
              {fulfilmentLabels[product.fulfilment_type]}
            </p>

            <p className="mt-2 text-sm text-luxe-grey">
              {product.fulfilment_type === "IN_STOCK"
                ? "Availability is subject to final confirmation."
                : "Our team will confirm production or fulfilment timing before your order is processed."}
            </p>

            {product.lead_time_text && (
              <p className="mt-3 text-sm text-luxe-grey">
                {product.lead_time_text}
              </p>
            )}
          </div>

          {specifications.length > 0 && (
            <div className="mt-8">
              <h2 className="display text-2xl">
                Product specifications
              </h2>

              <dl className="mt-5 divide-y divide-black/10">
                {specifications.map(([key, value]) => (
                  <div
                    key={key}
                    className="flex justify-between gap-6 py-4"
                  >
                    <dt className="text-xs uppercase tracking-widest text-luxe-grey">
                      {key.replaceAll("_", " ")}
                    </dt>

                    <dd className="max-w-[60%] text-right text-sm">
                      {formatSpecValue(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <div className="mt-10">
            <p className="text-sm leading-7 text-luxe-grey">
              Need help choosing the right finish, size or configuration?
              Our team can assist with product enquiries and bespoke
              requirements.
            </p>

            <Link href="/contact" className="btn-gold mt-5 inline-block">
              Enquire about this piece
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
