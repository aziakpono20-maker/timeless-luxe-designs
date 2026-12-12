"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api/client";
import { Logo } from "./logo";

type CurrentUser = {
  first_name: string;
  is_admin: boolean;
};

const links = [
  ["Home", "/"],
  ["Shop", "/shop"],
  ["Our Projects", "/projects"],
  ["Services", "/services"],
  ["Book a Consultation", "/consultation"],
];

function NavIcon({ name }: { name: "home" | "shop" | "heart" | "cart" | "account" }) {
  const paths = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9" /><path d="M9 20v-6h6v6" /></>,
    shop: <><path d="M3 8h18l-1.5 12h-15L3 8Z" /><path d="M7 8a5 5 0 0 1 10 0" /><path d="M9 13v3m6-3v3" /></>,
    heart: <path d="M20.8 8.8c0 5.2-8.8 11-8.8 11s-8.8-5.8-8.8-11A4.8 4.8 0 0 1 12 6.2a4.8 4.8 0 0 1 8.8 2.6Z" />,
    cart: <><path d="M3 3h2l2.2 11.5a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L21 8H6" /><circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></>,
    account: <><circle cx="12" cy="8" r="3.5" /><path d="M4.5 21a7.5 7.5 0 0 1 15 0" /></>,
  };

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      {paths[name]}
    </svg>
  );
}

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const pathname = usePathname();
  const isAccountArea = pathname.startsWith("/account") || pathname.startsWith("/admin");
  const accountHref = currentUser ? (currentUser.is_admin ? "/admin" : "/account") : "/account/login";

  useEffect(() => {
    let active = true;

    async function loadSession() {
      try {
        const user = await api<CurrentUser>("/accounts/me/");
        if (active && !user.is_admin) setCurrentUser(user);
        else if (active && user.is_admin) setCurrentUser(user);
      } catch {
        if (active) setCurrentUser(null);
      }
    }

    loadSession();
    return () => { active = false; };
  }, [pathname]);

  useEffect(() => {
    document.body.classList.toggle("has-mobile-bottom-nav", !isAccountArea);
    return () => document.body.classList.remove("has-mobile-bottom-nav");
  }, [isAccountArea]);

  function closeMenu() {
    setMenuOpen(false);
  }

  const mobileItems = [
    { label: "Home", href: "/", icon: "home" as const },
    { label: "Shop", href: "/shop", icon: "shop" as const },
    { label: "Wishlist", href: "/account#wishlist", icon: "heart" as const },
    { label: "Cart", href: "/cart", icon: "cart" as const },
    { label: "Account", href: accountHref, icon: "account" as const },
  ];

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-[#2b2a27] bg-luxe-black text-luxe-ivory">
        <div className="container-luxe flex h-[68px] items-center gap-4">
          <div onClick={closeMenu}><Logo /></div>

          <nav aria-label="Main navigation" className="hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto md:flex">
            {links.map(([label, href]) => (
              <Link key={href} href={href}
                className="whitespace-nowrap border-b-2 border-transparent px-2 py-2 text-[10px] text-[#cfc8b8] transition-colors hover:border-luxe-gold hover:text-luxe-ivory lg:px-3">
                {label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto hidden shrink-0 items-center gap-4 text-[10px] uppercase tracking-widest md:flex">
            <Link href={accountHref} className="hover:text-luxe-gold">
              {currentUser ? "My Account" : "Sign in"}
            </Link>
            <Link href="/cart" className="text-luxe-gold hover:text-luxe-ivory">Cart</Link>
          </div>

          <button type="button" onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen} aria-controls="mobile-navigation"
            className="ml-auto flex h-11 w-11 flex-col items-center justify-center gap-[6px] border border-white/20 transition-colors hover:border-[#CD9A31] md:hidden">
            <span className={`h-px w-5 bg-[#CD9A31] transition-transform duration-300 ${menuOpen ? "translate-y-[7px] rotate-45" : ""}`} />
            <span className={`h-px w-5 bg-[#CD9A31] transition-opacity duration-300 ${menuOpen ? "opacity-0" : ""}`} />
            <span className={`h-px w-5 bg-[#CD9A31] transition-transform duration-300 ${menuOpen ? "-translate-y-[7px] -rotate-45" : ""}`} />
          </button>
        </div>

        {menuOpen && (
          <nav id="mobile-navigation" aria-label="Mobile navigation"
            className="border-t border-white/10 bg-[#090909] px-7 pb-8 pt-5 shadow-2xl md:hidden">
            <p className="mb-4 text-[9px] uppercase tracking-[0.25em] text-[#CD9A31]">Explore Timeless Luxe</p>
            <div className="flex flex-col">
              {links.map(([label, href], index) => (
                <Link key={href} href={href} onClick={closeMenu}
                  className={`border-b border-white/10 py-4 text-sm tracking-wide text-[#F6F2E9] transition-colors hover:text-[#CD9A31] ${index === 0 ? "border-t border-white/10" : ""}`}>
                  {label}
                </Link>
              ))}
            </div>
            <div className="mt-6 flex items-center gap-7">
              <Link href={accountHref} onClick={closeMenu}
                className="text-[10px] uppercase tracking-[0.2em] text-[#cfc8b8] hover:text-[#CD9A31]">
                {currentUser ? "My Account" : "Sign in / Register"}
              </Link>
              <Link href="/cart" onClick={closeMenu}
                className="text-[10px] uppercase tracking-[0.2em] text-[#CD9A31] hover:text-[#F6F2E9]">Cart</Link>
            </div>
          </nav>
        )}
      </header>

      {!isAccountArea && (
        <nav aria-label="Quick navigation" className="mobile-bottom-nav md:hidden">
          {mobileItems.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href.split("#")[0]);
            return (
              <Link key={item.label} href={item.href} aria-current={active ? "page" : undefined}
                className={`mobile-bottom-nav__item ${active ? "is-active" : ""}`}>
                <NavIcon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      )}
    </>
  );
}
