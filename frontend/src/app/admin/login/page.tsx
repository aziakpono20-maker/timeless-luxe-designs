"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api/client";

type LoginResponse = {
  authenticated: boolean;
  email: string;
};

type UserResponse = {
  is_admin: boolean;
};

type CsrfResponse = {
  csrfToken: string;
};

export default function AdminLogin() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      const csrf = await api<CsrfResponse>("/accounts/csrf/");

      await api<LoginResponse>("/accounts/login/", {
        method: "POST",
        headers: {
          "X-CSRFToken": csrf.csrfToken,
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      const user = await api<UserResponse>("/accounts/me/");

      if (!user.is_admin) {
        const logoutCsrf = await api<CsrfResponse>("/accounts/csrf/");

        await api<{ authenticated: boolean }>("/accounts/logout/", {
          method: "POST",
          headers: {
            "X-CSRFToken": logoutCsrf.csrfToken,
          },
        });

        setMessage(
          "This account does not have administrator access. Please use customer sign-in."
        );
        return;
      }

      const requestedPath = new URLSearchParams(
        window.location.search
      ).get("next");

      const safeNext =
        requestedPath &&
        (requestedPath === "/admin" ||
          requestedPath.startsWith("/admin/"))
          ? requestedPath
          : "/admin";

      router.replace(safeNext);
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to sign in. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container-luxe section-pad max-w-xl">
      <p className="eyebrow">Timeless Luxe Designs</p>

      <h1 className="display mt-4 text-5xl">
        Administrator sign in.
      </h1>

      <p className="mt-5 max-w-md text-sm leading-7 text-luxe-grey">
        Secure access to the Timeless Luxe Designs administration workspace.
        This area is restricted to authorized administrators.
      </p>

      <form className="mt-8 grid gap-6" onSubmit={handleSubmit}>
        <div>
          <label
            htmlFor="admin-email"
            className="mb-2 block text-xs uppercase tracking-widest"
          >
            Administrator email
          </label>

          <input
            id="admin-email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Email address"
            className="w-full border-b border-black/20 bg-transparent py-4 outline-none focus:border-luxe-gold"
          />
        </div>

        <div>
          <label
            htmlFor="admin-password"
            className="mb-2 block text-xs uppercase tracking-widest"
          >
            Password
          </label>

          <input
            id="admin-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Password"
            className="w-full border-b border-black/20 bg-transparent py-4 outline-none focus:border-luxe-gold"
          />
        </div>

        {message && (
          <p role="alert" className="text-sm text-red-700">
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="btn-gold disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Verifying access..." : "Administrator sign in"}
        </button>
      </form>

      <p className="mt-8 text-sm text-luxe-grey">
        <Link
          href="/account/login"
          className="underline underline-offset-4"
        >
          Return to customer sign in
        </Link>
      </p>
    </div>
  );
}
