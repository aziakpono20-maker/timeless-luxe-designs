import Link from "next/link";
import { Logo } from "./logo";

export function SiteFooter() {
  return (
    <footer className="bg-luxe-black py-12 text-luxe-ivory">
      <div className="container-luxe grid gap-10 md:grid-cols-3">
        <div>
          <Logo light />
          <p className="mt-5 max-w-xs text-sm leading-7 text-white/65">
            Designing Space That Inspires.
            <br />
            Warri, Delta State, Nigeria.
          </p>
        </div>

        <div>
          <p className="eyebrow">Explore</p>
          <div className="mt-5 grid gap-3 text-sm text-white/70">
            <Link href="/">Home</Link>
            <Link href="/shop">Shop</Link>
            <Link href="/projects">Our Projects</Link>
            <Link href="/services">Services</Link>
            <Link href="/consultation">Book a Consultation</Link>
          </div>
        </div>

        <div>
          <p className="eyebrow">Connect</p>
          <p className="mt-5 text-sm leading-7 text-white/70">
            Furniture, lighting, curtains, décor, bedding, SPC flooring, rugs,
            kitchen and bathroom fittings, and outdoor pieces.
          </p>
          <p className="mt-6 text-xs text-white/40">
            © {new Date().getFullYear()} Timeless Luxe Designs.
          </p>
        </div>
      </div>
    </footer>
  );
}
