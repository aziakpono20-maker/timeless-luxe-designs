import type { Metadata } from "next";
import "@/styles/globals.css";
import { SiteHeader } from "@/components/storefront/site-header";
import { SiteFooter } from "@/components/storefront/site-footer";
export const metadata: Metadata = { title: "Timeless Luxe Designs | Interior Design & Curated Living", description: "Interior design, considered spaces and a curated collection from Timeless Luxe Designs." };
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="en"><body><SiteHeader/><main>{children}</main><SiteFooter/></body></html>; }
