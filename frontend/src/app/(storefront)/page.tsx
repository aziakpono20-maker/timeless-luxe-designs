
import Link from "next/link";
import Image from "next/image";

import { api } from "@/lib/api/client";
import { Intro } from "@/components/storefront/intro";
import { CustomerWelcome } from "@/components/storefront/customer-welcome";
import { Hero } from "@/components/storefront/hero";
import { SectionHeading } from "@/components/ui/section-heading";
import { ProductCard } from "@/components/storefront/product-card";
import type { Product, Page } from "@/lib/api/types";
import type { ProductCardData } from "@/components/storefront/product-card";

type ProjectImage = {
  image: string;
  alt_text: string;
  position: number;
};

type Project = {
  id: number;
  title: string;
  slug: string;
  category: string;
  location: string;
  concept: string;
  related_services: string[];
  gallery: ProjectImage[];
};

function getPublicImageUrl(image: string) {
  const apiUrl =
    process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

  const publicOrigin = new URL(apiUrl).origin;
  const imagePath = new URL(image, publicOrigin).pathname;

  return `${publicOrigin}${imagePath}`;
}

function ProjectImagePanel({
  project,
  className = "",
}: {
  project?: Project;
  className?: string;
}) {
  const firstImage = project?.gallery?.[0];

  return (
    <div
      className={`relative min-h-[260px] overflow-hidden bg-[linear-gradient(145deg,#4b3b28,#171512_70%)] ${className}`}
    >
      {firstImage?.image ? (
        <Image
          src={getPublicImageUrl(firstImage.image)}
          alt={firstImage.alt_text || project?.title || "Timeless Luxe project"}
          fill
          unoptimized
          className="object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(ellipse_at_70%_35%,rgba(205,154,49,0.25),transparent_55%)]">
          <span className="display text-3xl text-[#CD9A31]/70">
            Timeless Luxe
          </span>
        </div>
      )}
    </div>
  );
}

export default async function Home() {
  let products: Product[] = [];
  let projects: Project[] = [];

  let productsUnavailable = false;
  let projectsUnavailable = false;

  try {
    const response = await api<Page<Product>>("/catalog/products/", {
      cache: "no-store",
    });
    products = response.results;
  } catch {
    productsUnavailable = true;
  }

  try {
    const response = await api<{ count: number; results: Project[] }>(
      "/portfolio/projects/",
      { cache: "no-store" }
    );
    projects = response.results;
  } catch {
    projectsUnavailable = true;
  }

  const featuredProducts = products.slice(0, 4);
  const featuredProject = projects[0];
  const otherProjects = projects.slice(1, 3);

  const productCards: ProductCardData[] = featuredProducts.map((product) => ({
    name: product.name,
    slug: product.slug,
    description: product.description,
    fulfilment_type: product.fulfilment_type,
    lead_time_text: product.lead_time_text,
    price_ngn: product.variants[0]?.price_ngn,
  }));

  return (
    <>
      <Intro />
      <CustomerWelcome />

      {/* HERO */}
      <Hero />

      {/* COLLECTIONS */}
      <section className="section-pad">
        <div className="container-luxe">
          <div className="mb-7 flex items-end justify-between gap-4">
            <SectionHeading eyebrow="Explore" title="Collections" />
            <Link
              href="/shop"
              className="border-b border-luxe-gold pb-2 text-xs uppercase tracking-widest"
            >
              Shop all ↗
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {[
              {
                name: "Furniture",
                description: "Considered pieces",
                style: "from-[#51402c] to-[#171512]",
              },
              {
                name: "Lighting",
                description: "Light and atmosphere",
                style: "from-[#6a542e] to-[#211b12]",
              },
              {
                name: "Soft furnishings",
                description: "Comfort and texture",
                style: "from-[#76634b] to-[#30271d]",
              },
              {
                name: "Home décor",
                description: "Finishing touches",
                style: "from-[#5a4934] to-[#211b15]",
              },
              {
                name: "Flooring and fittings",
                description: "Foundations for living",
                style: "from-[#71604b] to-[#29231c]",
              },
            ].map((collection) => (
              <Link
                key={collection.name}
                href="/shop"
                className={`group relative flex aspect-[4/5] flex-col justify-end overflow-hidden bg-gradient-to-br ${collection.style} p-5 text-[#F6F2E9]`}
              >
                <div className="absolute inset-0 bg-black/10 transition-colors group-hover:bg-black/0" />
                <div className="relative z-10">
                  <h3 className="display text-2xl">
                    {collection.name}
                  </h3>
                  <span className="mt-2 block text-[10px] uppercase tracking-[0.15em] text-[#CD9A31]">
                    {collection.description} →
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURED PIECES */}
      <section className="section-pad bg-[#F4EAD4]">
        <div className="container-luxe">
          <div className="mb-9 flex flex-wrap items-end justify-between gap-5">
            <SectionHeading
              eyebrow="A considered collection"
              title="Featured pieces"
              description="A curated selection for considered living."
            />

            <Link
              href="/shop"
              className="border-b border-luxe-gold pb-2 text-xs uppercase tracking-widest"
            >
              View all products ↗
            </Link>
          </div>

          {featuredProducts.length > 0 ? (
            <div className="grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-4">
              {productCards.map((product) => (
                <ProductCard key={product.slug} product={product} />
              ))}
            </div>
          ) : (
            <div className="border-t border-[#d9d0bd] py-10">
              <p className="max-w-xl text-sm leading-7 text-luxe-grey">
                Our featured collection is being prepared. Explore the shop
                to discover products as they become available.
              </p>
              <Link href="/shop" className="btn-gold mt-6 inline-flex">
                Explore the shop
              </Link>
              {productsUnavailable && (
                <p className="mt-4 text-xs text-luxe-grey" role="status">
                  The product collection is temporarily unavailable.
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* OUR STORY */}
      <section className="section-pad">
        <div className="container-luxe grid gap-10 md:grid-cols-2 md:items-center md:gap-16">
          <div className="relative min-h-[340px] overflow-hidden bg-gradient-to-br from-[#57432d] via-[#30271d] to-[#15130f]">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_65%_35%,rgba(205,154,49,0.3),transparent_60%)]" />
            <div className="absolute bottom-6 left-6">
              <p className="eyebrow gold">Timeless Luxe Designs</p>
              <p className="display text-3xl text-[#F6F2E9]">
                Designing Space That Inspires
              </p>
            </div>
          </div>

          <div>
            <p className="eyebrow">Our story</p>
            <h2 className="display text-5xl leading-[1.05] md:text-6xl">
              Designed in Warri. Made to last.
            </h2>

            <p className="mt-6 text-sm leading-8 text-luxe-grey">
              Timeless Luxe Designs is an interior design house in Warri,
              Delta State, with a curated range of furniture, lighting,
              soft furnishings, décor and flooring. We design the room
              and supply the pieces, so the finished space feels
              considered from the first sketch to the last cushion.
            </p>

            <div className="mt-8 grid gap-5">
              <div className="border-t border-luxe-gold pt-3">
                <h3 className="display text-2xl">Design led</h3>
                <p className="mt-1 text-sm text-luxe-grey">
                  Every piece fits a plan for the whole room.
                </p>
              </div>

              <div className="border-t border-luxe-gold pt-3">
                <h3 className="display text-2xl">Curated range</h3>
                <p className="mt-1 text-sm text-luxe-grey">
                  A focused collection, not endless catalogue pages.
                </p>
              </div>

              <div className="border-t border-luxe-gold pt-3">
                <h3 className="display text-2xl">One team</h3>
                <p className="mt-1 text-sm text-luxe-grey">
                  From consultation to delivery, we stay with you.
                </p>
              </div>
            </div>

            <Link href="/about" className="btn-gold mt-8 inline-flex">
              Discover our story
            </Link>
          </div>
        </div>
      </section>

      {/* FEATURED PROJECT */}
      <section className="section-pad bg-[#090909] text-[#F6F2E9]">
        <div className="container-luxe">
          <div className="grid gap-9 md:grid-cols-2 md:items-center">
            <ProjectImagePanel
              project={featuredProject}
              className="min-h-[350px] md:min-h-[430px]"
            />

            <div>
              <p className="eyebrow gold">Featured project</p>

              {featuredProject ? (
                <>
                  <h2 className="display text-5xl md:text-6xl">
                    {featuredProject.title}
                  </h2>

                  <p className="mt-3 text-xs uppercase tracking-widest text-white/50">
                    {featuredProject.category}
                    {featuredProject.location
                      ? ` · ${featuredProject.location}`
                      : ""}
                  </p>

                  <p className="mt-6 text-sm leading-8 text-white/65">
                    {featuredProject.concept}
                  </p>
                </>
              ) : (
                <>
                  <h2 className="display text-5xl md:text-6xl">
                    Spaces designed with intention.
                  </h2>
                  <p className="mt-6 text-sm leading-8 text-white/65">
                    Our project portfolio is being prepared. We look
                    forward to sharing completed interiors and the
                    details behind each design.
                  </p>
                </>
              )}

              <div className="mt-9 flex flex-wrap gap-3">
                <Link href="/projects" className="btn-gold">
                  View project
                </Link>
                <Link
                  href="/consultation"
                  className="inline-flex items-center border border-white/40 px-6 py-[14px] text-[11px] uppercase tracking-widest transition-colors hover:border-[#CD9A31] hover:text-[#CD9A31]"
                >
                  Plan something similar
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* MORE PROJECTS */}
      <section className="section-pad">
        <div className="container-luxe">
          <div className="mb-9 flex items-end justify-between gap-5">
            <SectionHeading
              eyebrow="Our portfolio"
              title="More projects"
              description="Explore the spaces and ideas behind our work."
            />

            <Link
              href="/projects"
              className="border-b border-luxe-gold pb-2 text-xs uppercase tracking-widest"
            >
              All projects ↗
            </Link>
          </div>

          {otherProjects.length > 0 ? (
            <div className="grid gap-8 md:grid-cols-2">
              {otherProjects.map((project) => (
                <Link key={project.id} href="/projects" className="group">
                  <ProjectImagePanel
                    project={project}
                    className="aspect-[4/3] transition-transform duration-500 group-hover:opacity-90"
                  />
                  <p className="eyebrow mt-5">{project.category}</p>
                  <h3 className="display text-3xl">{project.title}</h3>
                  <p className="mt-2 text-sm leading-7 text-luxe-grey">
                    {project.concept}
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <div className="border-t border-black/10 py-8">
              <p className="text-sm leading-7 text-luxe-grey">
                Our projects are coming soon. We look forward to sharing
                our completed interiors with you.
              </p>
              {projectsUnavailable && (
                <p className="mt-3 text-xs text-luxe-grey" role="status">
                  The project collection is temporarily unavailable.
                </p>
              )}
              <Link href="/consultation" className="btn-gold mt-5 inline-flex">
                Discuss your project
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* SHOP THE LOOK */}
      <section className="section-pad bg-[#F4EAD4]">
        <div className="container-luxe grid gap-9 md:grid-cols-2 md:items-center">
          <div>
            <p className="eyebrow">Curated living</p>
            <h2 className="display text-5xl md:text-6xl">
              Shop the look
            </h2>
            <p className="mt-5 max-w-lg text-sm leading-8 text-luxe-grey">
              Discover considered pieces for your home. Explore our
              collection and find the details that bring a room together.
            </p>
            <Link href="/shop" className="btn-gold mt-7 inline-flex">
              Explore the collection
            </Link>
          </div>

          <div className="relative flex min-h-[300px] items-center justify-center overflow-hidden bg-gradient-to-br from-[#493725] to-[#17130f]">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_65%_35%,rgba(205,154,49,0.35),transparent_60%)]" />
            {featuredProducts[0] ? (
              <div className="relative z-10 text-center text-[#F6F2E9]">
                <p className="eyebrow gold">From our collection</p>
                <h3 className="display text-3xl">
                  {featuredProducts[0].name}
                </h3>
                <Link
                  href={`/shop/${featuredProducts[0].slug}`}
                  className="mt-5 inline-block border-b border-[#CD9A31] pb-2 text-xs uppercase tracking-widest text-[#CD9A31]"
                >
                  View this piece ↗
                </Link>
              </div>
            ) : (
              <p className="relative z-10 display text-3xl text-[#CD9A31]/80">
                Timeless Luxe
              </p>
            )}
          </div>
        </div>
      </section>

      {/* CONSULTATION CTA */}
      <section className="bg-[#090909] py-20 text-[#F6F2E9] md:py-24">
        <div className="container-luxe">
          <p className="eyebrow gold">Your next chapter</p>
          <h2 className="display max-w-3xl text-5xl leading-[1.05] md:text-7xl">
            Talk to us about your project.
          </h2>
          <p className="mt-6 max-w-xl text-sm leading-8 text-white/65">
            Start with a free discovery call. We review every request
            and confirm a time with you.
          </p>
          <Link href="/consultation" className="btn-gold mt-8 inline-flex">
            Request a consultation
          </Link>
        </div>
      </section>
    </>
  );
}
