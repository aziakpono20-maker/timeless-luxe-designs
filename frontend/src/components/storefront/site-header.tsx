import Link from "next/link";
import { Logo } from "./logo";

const links = [
  ["Home", "/"],
  ["Shop", "/shop"],
  ["Our Projects", "/projects"],
  ["Services", "/services"],
  ["Book a Consultation", "/consultation"],
  ["Admin view", "/admin"],
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-[#2b2a27] bg-luxe-black text-luxe-ivory">
      <div className="container-luxe flex h-[60px] items-center gap-4">
        <Logo />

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

        <div className="ml-auto flex shrink-0 items-center gap-4 text-[10px] uppercase tracking-widest">
          <Link href="/account" className="hover:text-luxe-gold">
            Account
          </Link>
          <Link href="/cart" className="text-luxe-gold hover:text-luxe-ivory">
            Cart
          </Link>
        </div>
      </div>
    </header>
  );
}
