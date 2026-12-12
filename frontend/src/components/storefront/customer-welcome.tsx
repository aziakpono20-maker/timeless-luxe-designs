"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api/client";

type CurrentUser = {
  first_name: string;
  is_admin: boolean;
};

export function CustomerWelcome() {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;

    api<CurrentUser>("/accounts/me/")
      .then((currentUser) => {
        if (active && !currentUser.is_admin) setUser(currentUser);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setChecked(true);
      });

    return () => { active = false; };
  }, []);

  if (!checked || user?.is_admin) return null;

  if (user) {
    return (
      <section className="customer-welcome" aria-label="Personalized welcome">
        <div className="container-luxe flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="eyebrow">Your Timeless Luxe experience</p>
            <h2 className="display mt-1 text-3xl sm:text-4xl">
              Welcome back{user.first_name ? `, ${user.first_name}` : ""}.
            </h2>
            <p className="mt-1 text-xs text-[#6a645d]">
              Your collection is waiting. Pick up where you left off.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/shop" className="btn-gold">Continue shopping</Link>
            <Link href="/account" className="inline-flex items-center border border-black/20 px-5 py-3 text-[10px] uppercase tracking-widest hover:border-[#CD9A31]">
              My account
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="border-b border-[#d9d0bd] bg-[#eee5d6]">
      <div className="container-luxe flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-[#51483b]">
          New to Timeless Luxe? Create an account for a more personal shopping experience.
        </p>
        <div className="flex items-center gap-4 text-[10px] uppercase tracking-widest">
          <Link href="/account/login" className="hover:text-[#9a762c]">Sign in</Link>
          <Link href="/account/register" className="font-semibold text-[#9a762c]">Create account ↗</Link>
        </div>
      </div>
    </section>
  );
}
