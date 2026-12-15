"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Logo } from "./logo";
import { api } from "@/lib/api/client";
import type { Page } from "@/lib/api/types";

type CurrentUser = {
  first_name: string;
  is_admin: boolean;
};

type Category = {
  id: number;
  name: string;
  slug: string;
  parent: number | null;
};

const guestLinks = [
  ["Home", "/"],
  ["Shop", "/shop"],
  ["Our Projects", "/projects"],
  ["Services", "/services"],
  ["Book a Consultation", "/consultation"],
];

const mainCategoryNames = [
  "Bedroom",
  "Living Room",
  "Dining Room",
  "Home Décor and Accessories",
  "Home Office",
  "Kitchen and Storage",
];

const helpLinks = [
  { label: "Contact Us", href: "/contact" },
  { label: "Our Services", href: "/services" },
  { label: "Book a Consultation", href: "/consultation" },
];

export function SiteHeader() {
  const router = useRouter();
  const pathname = usePathname();

  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [otherOpen, setOtherOpen] = useState(false);
  const [mobileOtherOpen, setMobileOtherOpen] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  // Check the actual customer session.
  useEffect(() => {
    let active = true;

    async function loadSession() {
      setSessionChecked(false);

      try {
        const user = await api<CurrentUser>("/accounts/me/");

        if (active) {
          setCurrentUser(user);
        }
      } catch {
        if (active) {
          setCurrentUser(null);
        }
      } finally {
        if (active) {
          setSessionChecked(true);
        }
      }
    }

    loadSession();

    return () => {
      active = false;
    };
  }, [pathname]);

  // Load product categories for the signed-in shopping header.
  useEffect(() => {
    let active = true;

    async function loadCategories() {
      try {
        const firstPage = await api<Page<Category> | Category[]>(
          "/catalog/categories/"
        );

        let allCategories: Category[];

        if (Array.isArray(firstPage)) {
          allCategories = firstPage;
        } else {
          allCategories = [...firstPage.results];

          let page = 2;
          let hasNext = Boolean(firstPage.next);

          while (hasNext && active && page <= 10) {
            const nextPage = await api<Page<Category>>(
              `/catalog/categories/?page=${page}`
            );

            allCategories.push(...nextPage.results);
            hasNext = Boolean(nextPage.next);
            page += 1;
          }
        }

        if (active) {
          setCategories(allCategories);
        }
      } catch {
        // Keep navigation usable if categories cannot be loaded.
      }
    }

    loadCategories();

    return () => {
      active = false;
    };
  }, []);

  function closeMenus() {
    setMenuOpen(false);
    setAccountOpen(false);
    setHelpOpen(false);
    setOtherOpen(false);
    setMobileOtherOpen(false);
  }

  function categoryHref(slug: string) {
    return `/shop?category__slug=${encodeURIComponent(slug)}`;
  }

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const query = search.trim();

    if (!query) return;

    closeMenus();
    router.push(`/shop?search=${encodeURIComponent(query)}`);
  }

  async function handleLogout() {
    setSigningOut(true);

    try {
      const csrf = await api<{ csrfToken: string }>("/accounts/csrf/");

      await api<{ authenticated: boolean }>("/accounts/logout/", {
        method: "POST",
        headers: {
          "X-CSRFToken": csrf.csrfToken,
        },
      });

      setCurrentUser(null);
      closeMenus();
      router.replace("/");
      router.refresh();
    } catch {
      setSigningOut(false);
      window.location.href = "/account";
    }
  }

  const mainCategories = categories.filter(
    (category) =>
      category.parent === null &&
      mainCategoryNames.includes(category.name)
  );

  const otherCategories = categories.filter(
    (category) =>
      category.parent !== null &&
      !mainCategories.some((main) => main.id === category.id)
  );

  const groupedOtherCategories = mainCategories
    .map((parent) => ({
      parent,
      children: otherCategories.filter(
        (category) => category.parent === parent.id
      ),
    }))
    .filter((group) => group.children.length > 0);

  const isCustomer = currentUser !== null && !currentUser.is_admin;
  const isAdmin = currentUser?.is_admin === true;

  // Avoid briefly showing the guest header while checking a customer session.
  if (!sessionChecked) {
    return (
      <header className="sticky top-0 z-50 border-b border-[#2b2a27] bg-[#090909] text-[#F6F2E9]">
        <div className="container-luxe flex min-h-[68px] items-center">
          <Logo />
        </div>
      </header>
    );
  }

  // GUEST HEADER — original minimal luxury navigation.
  if (!isCustomer) {
    const accountHref = isAdmin ? "/admin" : "/account/login";

    return (
      <header className="sticky top-0 z-50 border-b border-[#2b2a27] bg-[#090909] text-[#F6F2E9] shadow-lg">
        <div className="container-luxe flex min-h-[68px] items-center gap-4">
          <Logo onClick={closeMenus} />

          <nav
            aria-label="Main navigation"
            className="hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto md:flex"
          >
            {guestLinks.map(([label, href]) => (
              <Link
                key={href}
                href={href}
                className="whitespace-nowrap border-b-2 border-transparent px-2 py-2 text-[10px] text-[#cfc8b8] transition-colors hover:border-[#CD9A31] hover:text-[#F6F2E9] lg:px-3"
              >
                {label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto hidden shrink-0 items-center gap-5 text-[10px] uppercase tracking-widest md:flex">
            <Link
              href={accountHref}
              className="transition-colors hover:text-[#CD9A31]"
            >
              {isAdmin ? "Admin" : "Sign in"}
            </Link>

            <Link
              href="/cart"
              className="text-[#CD9A31] transition-colors hover:text-[#F6F2E9]"
            >
              Cart
            </Link>
          </div>

          <div className="ml-auto flex items-center gap-3 md:hidden">
            <Link
              href="/cart"
              onClick={closeMenus}
              aria-label="Shopping cart"
              className="text-xs uppercase tracking-widest text-[#CD9A31]"
            >
              Cart
            </Link>

            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={menuOpen}
              aria-controls="guest-mobile-navigation"
              className="flex h-11 w-11 flex-col items-center justify-center gap-[6px] border border-white/20 transition-colors hover:border-[#CD9A31]"
            >
              <span
                className={`h-px w-5 bg-[#CD9A31] transition-transform duration-300 ${
                  menuOpen ? "translate-y-[7px] rotate-45" : ""
                }`}
              />
              <span
                className={`h-px w-5 bg-[#CD9A31] transition-opacity duration-300 ${
                  menuOpen ? "opacity-0" : ""
                }`}
              />
              <span
                className={`h-px w-5 bg-[#CD9A31] transition-transform duration-300 ${
                  menuOpen ? "-translate-y-[7px] -rotate-45" : ""
                }`}
              />
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav
            id="guest-mobile-navigation"
            aria-label="Mobile navigation"
            className="border-t border-white/10 bg-[#090909] px-7 pb-8 pt-5 shadow-2xl md:hidden"
          >
            <p className="mb-4 text-[9px] uppercase tracking-[0.25em] text-[#CD9A31]">
              Explore Timeless Luxe
            </p>

            <div className="flex flex-col">
              {guestLinks.map(([label, href], index) => (
                <Link
                  key={href}
                  href={href}
                  onClick={closeMenus}
                  className={`border-b border-white/10 py-4 text-sm tracking-wide text-[#F6F2E9] transition-colors hover:text-[#CD9A31] ${
                    index === 0 ? "border-t border-white/10" : ""
                  }`}
                >
                  {label}
                </Link>
              ))}
            </div>

            <div className="mt-6 flex items-center gap-7">
              <Link
                href={accountHref}
                onClick={closeMenus}
                className="text-[10px] uppercase tracking-[0.2em] text-[#cfc8b8] hover:text-[#CD9A31]"
              >
                {isAdmin ? "Admin" : "Sign in / Register"}
              </Link>

              <Link
                href="/cart"
                onClick={closeMenus}
                className="text-[10px] uppercase tracking-[0.2em] text-[#CD9A31] hover:text-[#F6F2E9]"
              >
                Cart
              </Link>
            </div>
          </nav>
        )}
      </header>
    );
  }

  // SIGNED-IN CUSTOMER HEADER — shopping-focused navigation.
  return (
    <header className="sticky top-0 z-50 bg-[#090909] text-[#F6F2E9] shadow-lg">
      <div className="border-b border-white/10">
        <div className="container-luxe flex min-h-[82px] flex-wrap items-center gap-4 py-3 lg:flex-nowrap">
          <Logo onClick={closeMenus} />

          <form
            onSubmit={submitSearch}
            role="search"
            className="order-3 flex w-full overflow-hidden rounded-sm border border-white/20 bg-white lg:order-none lg:ml-8 lg:max-w-xl lg:flex-1"
          >
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search furniture, lighting, décor..."
              aria-label="Search products"
              className="min-w-0 flex-1 bg-transparent px-4 py-3 text-sm text-[#090909] outline-none placeholder:text-gray-500"
            />

            <button
              type="submit"
              className="bg-[#CD9A31] px-6 text-xs font-semibold uppercase tracking-wider text-[#090909] transition-colors hover:bg-[#b98524]"
            >
              Search
            </button>
          </form>

          <div className="ml-auto hidden shrink-0 items-center gap-5 lg:flex">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setAccountOpen(!accountOpen);
                  setHelpOpen(false);
                }}
                aria-expanded={accountOpen}
                className="flex flex-col text-left transition-colors hover:text-[#CD9A31]"
              >
                <span className="text-[10px] text-[#cfc8b8]">
                  Welcome{currentUser.first_name ? `, ${currentUser.first_name}` : ""}
                </span>
                <span className="text-xs font-semibold">My Account⌄</span>
              </button>

              {accountOpen && (
                <div className="absolute right-0 top-full mt-5 w-64 border border-black/10 bg-white py-2 text-[#090909] shadow-2xl">
                  <div className="border-b border-black/10 px-5 py-4">
                    <p className="text-sm font-semibold">My Account</p>
                    <p className="mt-1 text-xs text-gray-500">
                      Manage your shopping account
                    </p>
                  </div>

                  <Link
                    href="/account"
                    onClick={closeMenus}
                    className="block px-5 py-3 text-sm hover:bg-[#F6F2E9]"
                  >
                    My Account
                  </Link>

                  <Link
                    href="/account/profile"
                    onClick={closeMenus}
                    className="block px-5 py-3 text-sm hover:bg-[#F6F2E9]"
                  >
                    Personal Profile
                  </Link>

                  <Link
                    href="/account"
                    onClick={closeMenus}
                    className="block px-5 py-3 text-sm hover:bg-[#F6F2E9]"
                  >
                    Orders
                  </Link>

                  <div className="border-t border-black/10 px-5 py-3">
                    <button
                      type="button"
                      onClick={handleLogout}
                      disabled={signingOut}
                      className="text-sm font-medium text-red-700 hover:text-red-900 disabled:opacity-50"
                    >
                      {signingOut ? "Signing out..." : "Sign out"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setHelpOpen(!helpOpen);
                  setAccountOpen(false);
                }}
                aria-expanded={helpOpen}
                className="flex flex-col text-left transition-colors hover:text-[#CD9A31]"
              >
                <span className="text-[10px] text-[#cfc8b8]">
                  Need assistance?
                </span>
                <span className="text-xs font-semibold">Help⌄</span>
              </button>

              {helpOpen && (
                <div className="absolute right-0 top-full mt-5 w-60 border border-black/10 bg-white py-2 text-[#090909] shadow-2xl">
                  {helpLinks.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={closeMenus}
                      className="block px-5 py-3 text-sm hover:bg-[#F6F2E9]"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <Link
              href="/cart"
              className="flex items-center gap-2 text-xs font-semibold transition-colors hover:text-[#CD9A31]"
            >
              <span className="text-xl">🛒</span>
              Cart
            </Link>
          </div>

          <div className="ml-auto flex items-center gap-3 lg:hidden">
            <Link
              href="/cart"
              onClick={closeMenus}
              aria-label="Shopping cart"
              className="text-lg text-[#CD9A31]"
            >
              🛒
            </Link>

            <button
              type="button"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-controls="customer-mobile-navigation"
              className="flex h-10 w-10 flex-col items-center justify-center gap-[6px] border border-white/20 hover:border-[#CD9A31]"
            >
              <span
                className={`h-px w-5 bg-[#CD9A31] transition-transform ${
                  menuOpen ? "translate-y-[7px] rotate-45" : ""
                }`}
              />
              <span
                className={`h-px w-5 bg-[#CD9A31] transition-opacity ${
                  menuOpen ? "opacity-0" : ""
                }`}
              />
              <span
                className={`h-px w-5 bg-[#CD9A31] transition-transform ${
                  menuOpen ? "-translate-y-[7px] -rotate-45" : ""
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      <div className="hidden border-b border-white/10 lg:block">
        <nav
          aria-label="Shopping categories"
          className="container-luxe flex items-center gap-7 overflow-visible"
        >
          <Link
            href="/shop"
            className="py-4 text-[11px] font-semibold uppercase tracking-wider text-[#CD9A31] hover:text-white"
          >
            All Products
          </Link>

          {mainCategories.map((category) => (
            <Link
              key={category.id}
              href={categoryHref(category.slug)}
              className="whitespace-nowrap py-4 text-[11px] text-[#e2ddcf] transition-colors hover:text-[#CD9A31]"
            >
              {category.name === "Home Décor and Accessories"
                ? "Home Décor"
                : category.name === "Kitchen and Storage"
                  ? "Kitchen & Storage"
                  : category.name}
            </Link>
          ))}

          <div className="relative ml-auto shrink-0">
            <button
              type="button"
              onClick={() => setOtherOpen(!otherOpen)}
              aria-expanded={otherOpen}
              className="whitespace-nowrap py-4 text-[11px] font-semibold uppercase tracking-wider text-[#CD9A31] hover:text-white"
            >
              Other Categories⌄
            </button>

            {otherOpen && (
              <div className="absolute right-0 top-full z-50 grid w-[520px] grid-cols-2 gap-6 border border-black/10 bg-white p-6 text-[#090909] shadow-2xl">
                {groupedOtherCategories.map((group) => (
                  <div key={group.parent.id}>
                    <Link
                      href={categoryHref(group.parent.slug)}
                      onClick={closeMenus}
                      className="mb-2 block text-xs font-bold uppercase tracking-wider text-[#9b7021] hover:text-black"
                    >
                      {group.parent.name}
                    </Link>

                    <div className="flex flex-col gap-2">
                      {group.children.map((category) => (
                        <Link
                          key={category.id}
                          href={categoryHref(category.slug)}
                          onClick={closeMenus}
                          className="text-sm text-gray-600 hover:text-[#9b7021]"
                        >
                          {category.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}

                <Link
                  href="/shop"
                  onClick={closeMenus}
                  className="col-span-2 border-t border-black/10 pt-4 text-xs font-semibold uppercase tracking-wider text-[#9b7021]"
                >
                  Explore all categories →
                </Link>
              </div>
            )}
          </div>
        </nav>
      </div>

      {menuOpen && (
        <nav
          id="customer-mobile-navigation"
          aria-label="Mobile navigation"
          className="max-h-[75vh] overflow-y-auto border-t border-white/10 bg-[#090909] px-6 pb-7 pt-5 shadow-2xl lg:hidden"
        >
          <p className="mb-4 text-[10px] uppercase tracking-[0.25em] text-[#CD9A31]">
            Explore Timeless Luxe
          </p>

          <Link
            href="/shop"
            onClick={closeMenus}
            className="block border-b border-white/10 py-4 text-sm font-semibold text-[#CD9A31]"
          >
            All Products
          </Link>

          {mainCategories.map((category) => (
            <Link
              key={category.id}
              href={categoryHref(category.slug)}
              onClick={closeMenus}
              className="block border-b border-white/10 py-4 text-sm text-[#F6F2E9] hover:text-[#CD9A31]"
            >
              {category.name}
            </Link>
          ))}

          <button
            type="button"
            onClick={() => setMobileOtherOpen(!mobileOtherOpen)}
            aria-expanded={mobileOtherOpen}
            className="flex w-full items-center justify-between border-b border-white/10 py-4 text-sm font-semibold text-[#CD9A31]"
          >
            Other Categories
            <span>{mobileOtherOpen ? "−" : "+"}</span>
          </button>

          {mobileOtherOpen && (
            <div className="bg-white/[0.04] px-4 py-3">
              {groupedOtherCategories.map((group) => (
                <div key={group.parent.id} className="mb-5">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[#CD9A31]">
                    {group.parent.name}
                  </p>

                  {group.children.map((category) => (
                    <Link
                      key={category.id}
                      href={categoryHref(category.slug)}
                      onClick={closeMenus}
                      className="block py-2 text-sm text-[#e2ddcf] hover:text-[#CD9A31]"
                    >
                      {category.name}
                    </Link>
                  ))}
                </div>
              ))}

              <Link
                href="/shop"
                onClick={closeMenus}
                className="block border-t border-white/10 py-3 text-xs uppercase tracking-wider text-[#CD9A31]"
              >
                Explore all categories
              </Link>
            </div>
          )}

          <div className="mt-5 border-t border-white/10 pt-4">
            <Link
              href="/account"
              onClick={closeMenus}
              className="block py-3 text-sm text-[#F6F2E9]"
            >
              My Account
            </Link>

            <Link
              href="/account/profile"
              onClick={closeMenus}
              className="block py-3 text-sm text-[#F6F2E9]"
            >
              Personal Profile
            </Link>

            <Link
              href="/account"
              onClick={closeMenus}
              className="block py-3 text-sm text-[#F6F2E9]"
            >
              Orders
            </Link>

            <div className="my-3 border-t border-white/10" />

            {helpLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeMenus}
                className="block py-3 text-sm text-[#cfc8b8] hover:text-[#CD9A31]"
              >
                {item.label}
              </Link>
            ))}

            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              className="mt-3 py-3 text-sm text-red-400 disabled:opacity-50"
            >
              {signingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
