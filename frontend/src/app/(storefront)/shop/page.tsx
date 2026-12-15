
import Link from "next/link";
import { api } from "@/lib/api/client";
import type { Page, Product } from "@/lib/api/types";
import { ProductCard } from "@/components/storefront/product-card";
import { SectionHeading } from "@/components/ui/section-heading";

type Category = {
  id: number;
  name: string;
  slug: string;
  parent: number | null;
};

type ShopSearchParams = {
  search?: string | string[];
  ["category__slug"]?: string | string[];
  min_price?: string | string[];
  max_price?: string | string[];
  ordering?: string | string[];
};

type ShopProps = {
  searchParams: Promise<ShopSearchParams>;
};

function getParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function formatPrice(value: string): string {
  if (!value.trim()) return "";

  const amount = Number(value);

  // Zero means no price limit.
  if (!Number.isFinite(amount) || amount <= 0) return "";

  return String(Math.floor(amount));
}

export default async function Shop({ searchParams }: ShopProps) {
  const filters = await searchParams;

  const search = getParam(filters.search);
  const categorySlug = getParam(filters["category__slug"]);
  const minPrice = formatPrice(getParam(filters.min_price));
  const maxPrice = formatPrice(getParam(filters.max_price));
  const ordering = getParam(filters.ordering) || "-created_at";

  const query = new URLSearchParams();

  if (search) query.set("search", search);
  if (categorySlug) query.set("category__slug", categorySlug);
  if (minPrice) query.set("min_price", minPrice);
  if (maxPrice) query.set("max_price", maxPrice);

  const allowedOrdering = [
    "-created_at",
    "name",
    "-name",
    "lowest_price_ngn",
    "-lowest_price_ngn",
  ];

  query.set(
    "ordering",
    allowedOrdering.includes(ordering) ? ordering : "-created_at"
  );

  let products: Product[] = [];
  let categories: Category[] = [];
  let error = false;

  const [productResult, categoryResult] = await Promise.allSettled([
    api<Page<Product>>(
      `/catalog/products/?${query.toString()}`,
      { cache: "no-store" }
    ),
    api<Page<Category> | Category[]>(
      "/catalog/categories/",
      { cache: "no-store" }
    ),
  ]);

  if (productResult.status === "fulfilled") {
    products = productResult.value.results;
  } else {
    error = true;
  }

  if (categoryResult.status === "fulfilled") {
    const data = categoryResult.value;
    categories = Array.isArray(data) ? data : data.results;
  }

  const selectedCategory = categories.find(
    (category) => category.slug === categorySlug
  );

  const hasFilters = Boolean(
    search || categorySlug || minPrice || maxPrice
  );

  return (
    <div className="container-luxe section-pad">
      <SectionHeading
        eyebrow="The collection"
        title="Considered pieces for living."
        description="Discover furniture, lighting and carefully selected pieces for your home."
      />

      {/* Catalogue filters */}
      <section className="mt-10 border border-black/10 bg-[#F6F2E9] p-5 md:p-7">
        <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em]">
              Find your piece
            </p>
            <p className="mt-1 text-xs text-luxe-grey">
              Refine the collection using the filters below.
            </p>
          </div>

          {hasFilters && (
            <Link
              href="/shop"
              className="text-xs uppercase tracking-wider underline underline-offset-4 hover:text-[#9b7021]"
            >
              Clear all filters
            </Link>
          )}
        </div>

        <form action="/shop" method="GET">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="mb-2 block text-xs font-medium">
                Search products
              </span>
              <input
                type="search"
                name="search"
                defaultValue={search}
                placeholder="What are you looking for?"
                className="w-full border border-black/15 bg-white px-3 py-3 text-sm outline-none focus:border-[#CD9A31]"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-medium">
                Category
              </span>
              <select
                name="category__slug"
                defaultValue={categorySlug}
                className="w-full border border-black/15 bg-white px-3 py-3 text-sm outline-none focus:border-[#CD9A31]"
              >
                <option value="">All categories</option>
                {categories
                  .filter((category) => category.parent === null)
                  .map((parent) => (
                    <optgroup key={parent.id} label={parent.name}>
                      <option value={parent.slug}>
                        All {parent.name}
                      </option>
                      {categories
                        .filter((child) => child.parent === parent.id)
                        .map((child) => (
                          <option key={child.id} value={child.slug}>
                            {child.name}
                          </option>
                        ))}
                    </optgroup>
                  ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-medium">
                Minimum price (₦)
              </span>
              <input
                type="number"
                name="min_price"
                min="0"
                defaultValue={minPrice}
                placeholder="No minimum"
                className="w-full border border-black/15 bg-white px-3 py-3 text-sm outline-none focus:border-[#CD9A31]"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-medium">
                Maximum price (₦)
              </span>
              <input
                type="number"
                name="max_price"
                min="0"
                defaultValue={maxPrice}
                placeholder="No maximum"
                className="w-full border border-black/15 bg-white px-3 py-3 text-sm outline-none focus:border-[#CD9A31]"
              />
            </label>
          </div>

          <div className="mt-5 flex flex-col justify-between gap-4 border-t border-black/10 pt-5 sm:flex-row sm:items-center">
            <label className="flex items-center gap-3">
              <span className="whitespace-nowrap text-xs font-medium">
                Sort by
              </span>
              <select
                name="ordering"
                defaultValue={ordering}
                className="min-w-0 border border-black/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#CD9A31]"
              >
                <option value="-created_at">Newest arrivals</option>
                <option value="name">Name: A to Z</option>
                <option value="-name">Name: Z to A</option>
                <option value="lowest_price_ngn">Price: Low to high</option>
                <option value="-lowest_price_ngn">Price: High to low</option>
              </select>
            </label>

            <button
              type="submit"
              className="bg-[#090909] px-8 py-3 text-xs font-semibold uppercase tracking-[0.15em] text-[#F6F2E9] transition-colors hover:bg-[#CD9A31] hover:text-[#090909]"
            >
              Apply filters
            </button>
          </div>
        </form>
      </section>

      {/* Results heading */}
      <div className="mt-10 flex flex-col justify-between gap-3 border-b border-black/10 pb-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-luxe-grey">
            Shopping collection
          </p>
          <h2 className="display mt-2 text-2xl">
            {selectedCategory?.name ||
              (search ? `Results for "${search}"` : "All products")}
          </h2>
        </div>

        <Link
          href="/shop"
          className="text-xs uppercase tracking-wider underline underline-offset-4"
        >
          Browse everything
        </Link>
      </div>

      {/* Products */}
      <div className="mt-8">
        {error ? (
          <div className="border border-black/10 p-8 text-center">
            <p className="display text-2xl">
              The catalogue is temporarily unavailable.
            </p>
            <p className="mt-3 text-sm text-luxe-grey">
              Please try again shortly.
            </p>
            <Link
              href="/shop"
              className="mt-5 inline-block text-xs uppercase tracking-wider underline underline-offset-4"
            >
              Try again
            </Link>
          </div>
        ) : products.length > 0 ? (
          <>
            <p className="mb-6 text-xs text-luxe-grey">
              Showing {products.length} products
            </p>

            <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </>
        ) : (
          <div className="border border-black/10 px-6 py-14 text-center">
            <p className="display text-3xl">
              {hasFilters
                ? "No matching pieces found."
                : "The collection is being prepared."}
            </p>

            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-luxe-grey">
              {hasFilters
                ? "Try changing your search or adjusting your category and price filters."
                : "Approved products will appear here as they become available."}
            </p>

            {hasFilters && (
              <Link
                href="/shop"
                className="mt-6 inline-block bg-[#090909] px-7 py-3 text-xs uppercase tracking-wider text-white hover:bg-[#CD9A31] hover:text-black"
              >
                View all products
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
