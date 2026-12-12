
"use client";

import { useState } from "react";
import Link from "next/link";
import { Logo } from "./logo";

const links = [
  ["Home", "/"],
  ["Shop", "/shop"],
  ["Our Projects", "/projects"],
  ["Services", "/services"],
  ["Book a Consultation", "/consultation"],
];

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <header className="sticky top-0 z-50 border-b border-[#2b2a27] bg-luxe-black text-luxe-ivory">
      <div className="container-luxe flex h-[68px] items-center gap-4">
        <div onClick={closeMenu}>
          <Logo />
        </div>

        {/* Desktop navigation */}
        <nav
          aria-label="Main navigation"
          className="hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto md:flex"
        >
          {links.map(([label, href]) => (
            <Link
              key={href}
              href={href}
              className="whitespace-nowrap border-b-2 border-transparent px-2 py-2 text-[10px] text-[#cfc8b8] transition-colors hover:border-luxe-gold hover:text-luxe-ivory lg:px-3"
            >
              {label}
            </Link>
          ))}
        </nav>

        {/* Desktop account and cart */}
        <div className="ml-auto hidden shrink-0 items-center gap-4 text-[10px] uppercase tracking-widest md:flex">
          <Link href="/account/login" className="hover:text-luxe-gold">
            Account
          </Link>
          <Link href="/cart" className="text-luxe-gold hover:text-luxe-ivory">
            Cart
          </Link>
        </div>

        {/* Mobile hamburger button */}
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          className="ml-auto flex h-11 w-11 flex-col items-center justify-center gap-[6px] border border-white/20 transition-colors hover:border-[#CD9A31] md:hidden"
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

      {/* Mobile navigation panel */}
      {menuOpen && (
        <nav
          id="mobile-navigation"
          aria-label="Mobile navigation"
          className="border-t border-white/10 bg-[#090909] px-7 pb-8 pt-5 shadow-2xl md:hidden"
        >
          <p className="mb-4 text-[9px] uppercase tracking-[0.25em] text-[#CD9A31]">
            Explore Timeless Luxe
          </p>

          <div className="flex flex-col">
            {links.map(([label, href], index) => (
              <Link
                key={href}
                href={href}
                onClick={closeMenu}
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
              href="/account/login"
              onClick={closeMenu}
              className="text-[10px] uppercase tracking-[0.2em] text-[#cfc8b8] hover:text-[#CD9A31]"
            >
              Account
            </Link>

            <Link
              href="/cart"
              onClick={closeMenu}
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
