
"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { fadeUp, stagger } from "@/lib/motion/variants";
import { useReducedMotionSafe } from "@/lib/motion/use-reduced-motion-safe";

export function Hero() {
  const reduced = useReducedMotionSafe();

  return (
    <section className="relative flex min-h-[86vh] min-h-[86svh] overflow-hidden bg-[#090909] text-[#F6F2E9]">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_72%_38%,rgba(112,88,54,0.42)_0%,rgba(48,39,29,0.22)_32%,transparent_68%)]" />

      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(9,9,9,0.94)_0%,rgba(9,9,9,0.70)_48%,rgba(9,9,9,0.35)_100%),linear-gradient(0deg,rgba(9,9,9,0.78)_0%,transparent_55%)]" />

      <div
        aria-hidden="true"
        className="absolute inset-y-0 right-[12%] hidden w-px bg-white/[0.06] md:block"
      />

      <div
        aria-hidden="true"
        className="absolute right-[12%] top-0 hidden h-full w-[28%] border-x border-white/[0.04] md:block"
      />

      <motion.div
        className="container-luxe relative z-10 flex flex-1 flex-col justify-end px-7 pb-24 pt-36 sm:px-10 sm:pb-28 md:px-16 md:pb-32 md:pt-40 lg:px-20 xl:px-24"
        initial="hidden"
        animate="visible"
        variants={stagger}
      >
        <motion.div
          variants={fadeUp}
          transition={reduced ? { duration: 0 } : undefined}
          className="max-w-[680px]"
        >
          <p className="eyebrow text-[#CD9A31]">
            Interior design · Curated living
          </p>

          <motion.h1
            variants={fadeUp}
            className="display mt-7 max-w-[650px] text-5xl font-medium leading-[1.04] tracking-[-0.025em] sm:text-6xl md:text-7xl lg:text-8xl"
          >
            Interiors made to last beyond the season.
          </motion.h1>

          <motion.p
            variants={fadeUp}
            className="mt-8 max-w-[510px] text-sm leading-7 text-white/70 md:text-base md:leading-8"
          >
            Timeless Luxe is a Nigerian interior design house with a
            curated furniture and furnishings range. Shop pieces for
            your home, or talk to us about your whole project.
          </motion.p>

          <motion.div
            variants={fadeUp}
            className="mt-10 flex flex-wrap items-center gap-4"
          >
            <Link href="/shop" className="btn-gold">
              Explore collection
            </Link>

            <Link
              href="/consultation"
              className="inline-flex items-center justify-center border border-white/40 px-6 py-[14px] text-[11px] font-medium uppercase tracking-[0.1em] text-[#F6F2E9] transition-colors hover:border-[#CD9A31] hover:text-[#CD9A31]"
            >
              Book a consultation
            </Link>
          </motion.div>
        </motion.div>

        <div className="mt-16 flex items-center justify-between gap-6 border-t border-white/15 pt-6 text-[9px] uppercase tracking-[0.22em] text-white/45">
          <span>Designed with intention</span>
          <span>Warri, Nigeria</span>
        </div>
      </motion.div>
    </section>
  );
}
