
"use client";

import { useEffect, useState, type FormEvent } from "react";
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

export default function Login() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const socialError = new URLSearchParams(
      window.location.search
    ).get("social_error");

    if (socialError === "existing_account") {
      setMessage(
        "An account already exists with this Google email. Please sign in using your existing password. Account linking will be available separately."
      );
    } else if (socialError === "admin_account") {
      setMessage(
        "Administrator accounts must use the administrator sign-in page."
      );
    }
  }, []);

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

      if (user.is_admin) {
        const logoutCsrf = await api<CsrfResponse>("/accounts/csrf/");

        await api<{ authenticated: boolean }>("/accounts/logout/", {
          method: "POST",
          headers: {
            "X-CSRFToken": logoutCsrf.csrfToken,
          },
        });

        setMessage(
          "This is an administrator account. Please use the administrator sign-in page."
        );
        return;
      }

      const requestedPath = new URLSearchParams(
        window.location.search
      ).get("next");

      const safeNext =
        requestedPath?.startsWith("/") &&
        !requestedPath.startsWith("//") &&
        requestedPath !== "/admin" &&
        !requestedPath.startsWith("/admin/")
          ? requestedPath
          : null;

      router.replace(safeNext || "/account");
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
    <main className="container-luxe section-pad mx-auto max-w-xl">
      <div className="text-center">
        <p className="eyebrow">Timeless Luxe Designs</p>

        <h1 className="display mt-5 text-5xl">
          Welcome back.
        </h1>

        <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-luxe-grey">
          Sign in to your account to continue your experience with
          Timeless Luxe Designs.
        </p>
      </div>

      <form className="mt-10 grid gap-5" onSubmit={handleSubmit}>
        <div>
          <label
            htmlFor="email"
            className="mb-2 block text-xs uppercase tracking-widest"
          >
            Phone number or email
          </label>

          <input
            id="email"
            name="email"
            type="text"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Enter your email address"
            className="w-full border border-black/20 bg-transparent px-4 py-4 outline-none transition focus:border-luxe-gold"
          />

          <p className="mt-2 text-xs text-luxe-grey">
            Email sign-in is currently supported. Phone-number
            sign-in is coming next.
          </p>
        </div>

        <div>
          <label
            htmlFor="password"
            className="mb-2 block text-xs uppercase tracking-widest"
          >
            Password
          </label>

          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            className="w-full border border-black/20 bg-transparent px-4 py-4 outline-none transition focus:border-luxe-gold"
          />
        </div>

        {message && (
          <div
            role="alert"
            className="border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-800"
          >
            <p>{message}</p>

            {message.includes("administrator account") && (
              <Link
                href="/admin/login"
                className="mt-2 inline-block underline underline-offset-4"
              >
                Go to administrator sign in
              </Link>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="btn-gold w-full disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Signing in..." : "Continue"}
        </button>
      </form>

      <div className="my-8 flex items-center gap-4">
        <div className="h-px flex-1 bg-black/15" />
        <span className="text-xs uppercase tracking-widest text-luxe-grey">
          Or
        </span>
        <div className="h-px flex-1 bg-black/15" />
      </div>

      <div className="grid gap-4">
        <a
          href="/api/v1/auth/social/google/login/"
          className="flex w-full items-center justify-center gap-3 border border-black/20 px-5 py-4 text-sm transition hover:border-luxe-gold hover:bg-black/[0.02]"
        >
          <svg
            viewBox="0 0 48 48"
            className="h-5 w-5"
            aria-hidden="true"
          >
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
              transform="translate(0 2)"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 37.98 46.98 31.8 46.98 24.55Z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.2a23.94 23.94 0 0 0 0 21.58l7.98-6.2Z"
              transform="translate(0 0)"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.94-2.13 15.91-5.8l-7.73-6c-2.14 1.44-4.89 2.3-8.18 2.3-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.2C6.51 42.62 14.62 48 24 48Z"
              transform="translate(0 -1)"
            />
          </svg>

          <span>Continue with Google</span>
        </a>

        <button
          type="button"
          disabled
          title="Apple sign-in will be enabled after Apple Developer configuration."
          className="flex w-full cursor-not-allowed items-center justify-center gap-3 border border-black/20 px-5 py-4 text-sm opacity-50"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5 fill-current"
            aria-hidden="true"
          >
            <path d="M16.37 12.2c.02 2.13 1.87 2.84 1.89 2.85-.02.05-.3 1.04-.98 2.06-.59.88-1.2 1.76-2.16 1.78-.94.02-1.24-.57-2.31-.57-1.08 0-1.42.55-2.3.59-.92.03-1.62-.95-2.22-1.83-1.2-1.73-2.12-4.88-.89-7.01.61-1.06 1.71-1.73 2.9-1.75.91-.02 1.77.62 2.31.62.55 0 1.57-.77 2.64-.66.45.02 1.72.18 2.53 1.38-.07.04-1.51.88-1.5 2.54ZM14.62 5.96c.48-.58.81-1.39.72-2.2-.7.03-1.55.47-2.05 1.05-.45.52-.85 1.34-.74 2.12.78.06 1.59-.4 2.07-.97Z" />
          </svg>

          <span>Continue with Apple</span>
        </button>

        <button
          type="button"
          disabled
          title="QR login is not configured yet."
          className="flex w-full cursor-not-allowed items-center justify-center gap-3 border border-black/20 px-5 py-4 text-sm opacity-50"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5 fill-none stroke-current"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM19 14h2v2h-2zM19 19h2v2h-2zM14 19h2v2h-2z" />
          </svg>

          <span>Log in with QR code</span>
        </button>
      </div>

      <p className="mt-6 text-center text-xs leading-6 text-luxe-grey">
        By continuing, you agree to receive account-related
        communications. Phone verification by text or WhatsApp
        will be introduced with phone sign-in.
      </p>

      <p className="mt-9 text-center text-sm text-luxe-grey">
        Don&apos;t have an account?{" "}
        <Link
          href="/account/register"
          className="text-black underline underline-offset-4"
        >
          Create an account
        </Link>
      </p>
    </main>
  );
}
