
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, ApiError } from "@/lib/api/client";

const sections = [
  "Products & categories",
  "Inventory",
  "Suppliers & procurement",
  "Orders & payments",
  "Delivery & pickup",
  "Customers",
  "Consultations",
  "Portfolio projects",
  "Enquiries & promotions",
  "Reports",
  "Staff & permissions",
  "Settings",
];

type AdminUser = {
  id: number;
  email: string;
  staff_role: string;
  is_staff: boolean;
  is_superuser: boolean;
  is_admin: boolean;
};

type CsrfResponse = {
  csrfToken: string;
};

export default function Admin() {
  const router = useRouter();

  const [user, setUser] = useState<AdminUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function verifyAdminAccess() {
      try {
        const currentUser = await api<AdminUser>("/accounts/me/");

        if (!active) return;

        if (!currentUser.is_admin) {
          router.replace("/account");
          return;
        }

        setUser(currentUser);
      } catch (err) {
        if (!active) return;

        if (
          err instanceof ApiError &&
          (err.status === 401 || err.status === 403)
        ) {
          router.replace("/admin/login?next=%2Fadmin");
          return;
        }

        setError(
          "We could not verify your administrator access. Please check your connection and try again."
        );
      } finally {
        if (active) {
          setChecking(false);
        }
      }
    }

    verifyAdminAccess();

    return () => {
      active = false;
    };
  }, [router]);

  const handleLogout = useCallback(async () => {
    setSigningOut(true);
    setError("");

    try {
      const csrf = await api<CsrfResponse>("/accounts/csrf/");

      await api<{ authenticated: boolean }>("/accounts/logout/", {
        method: "POST",
        headers: {
          "X-CSRFToken": csrf.csrfToken,
        },
      });

      router.replace("/admin/login");
      router.refresh();
    } catch {
      setError("Unable to sign out. Please try again.");
      setSigningOut(false);
    }
  }, [router]);

  if (checking) {
    return (
      <div className="container-luxe section-pad">
        <p className="eyebrow">Administration</p>

        <h1 className="display mt-4 text-4xl">
          Verifying access.
        </h1>

        <p className="mt-4 text-sm text-luxe-grey">
          Please wait while we verify your administrator account.
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container-luxe section-pad">
        <p className="eyebrow">Administration</p>

        <h1 className="display mt-4 text-4xl">
          Access unavailable.
        </h1>

        <p className="mt-5 max-w-xl text-sm leading-7 text-luxe-grey">
          {error ||
            "Administrator access could not be verified."}
        </p>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="btn-gold mt-8"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="container-luxe section-pad">
      <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
        <div>
          <p className="eyebrow">Administration</p>

          <h1 className="display mt-4 text-6xl">
            Control room.
          </h1>

          <p className="mt-5 max-w-xl text-sm leading-7 text-luxe-grey">
            Operational workspace for authorized Timeless
            Luxe staff. Access to each function must be
            restricted by staff role on the server.
          </p>

          <p className="mt-4 text-xs text-luxe-grey">
            Signed in as: {user.email}
          </p>

          {user.staff_role && (
            <p className="mt-1 text-xs text-luxe-grey">
              Staff role: {user.staff_role}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={signingOut}
          className="border border-black/20 px-6 py-3 text-xs uppercase tracking-widest transition hover:border-luxe-gold disabled:opacity-50"
        >
          {signingOut ? "Signing out..." : "Sign out"}
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-6 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      <div className="mt-10 grid gap-px bg-black/10 sm:grid-cols-2 lg:grid-cols-3">
        {sections.map((section, index) => {
          const content = (
            <>
              <span className="eyebrow">
                {String(index + 1).padStart(2, "0")}
              </span>

              <h2 className="display mt-3 text-2xl">
                {section}
              </h2>

              <p className="mt-3 text-xs text-luxe-grey">
                {section === "Products & categories"
                  ? "Manage products, placeholder content, images, variants and categories."
                  : "Admin module foundation"}
              </p>

              {section === "Products & categories" && (
                <span className="mt-5 inline-block text-xs uppercase tracking-widest underline underline-offset-4">
                  Open catalogue →
                </span>
              )}
            </>
          );

          return section === "Products & categories" ? (
            <Link
              key={section}
              href="/admin/products"
              className="bg-white p-7 transition-colors hover:bg-[#F6F2E9]"
            >
              {content}
            </Link>
          ) : (
            <div
              key={section}
              className="bg-white p-7"
            >
              {content}
            </div>
          );
        })}
      </div>

      <div className="mt-10">
        <Link
          href="/"
          className="text-xs uppercase tracking-widest underline underline-offset-4"
        >
          Return to storefront
        </Link>
      </div>
    </div>
  );
}
