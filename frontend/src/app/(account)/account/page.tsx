
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api/client";

type UserResponse = {
  id: number;
  email: string;
  is_admin: boolean;
};

type CsrfResponse = {
  csrfToken: string;
};

const accountSections = [
  {
    title: "Personal Profile",
    description: "Manage your personal information and contact details.",
    href: "/account/profile",
    icon: "01",
    available: true,
  },
  {
    title: "My Orders",
    description: "View your purchases and order history.",
    icon: "02",
    available: false,
  },
  {
    title: "Track Orders",
    description: "Follow the progress of your deliveries.",
    icon: "03",
    available: false,
  },
  {
    title: "Saved Addresses",
    description: "Manage your delivery addresses.",
    icon: "04",
    available: false,
  },
  {
    title: "My Wishlist",
    description: "Keep your favourite designs in one place.",
    icon: "05",
    available: false,
  },
  {
    title: "Account Security",
    description: "Manage your sign-in methods and account access.",
    icon: "06",
    available: true,
  },
];

export default function Account() {
  const router = useRouter();

  const [user, setUser] = useState<UserResponse | null>(null);
  const [checking, setChecking] = useState(true);
  const [redirecting, setRedirecting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [message, setMessage] = useState("");
  const [socialMessage, setSocialMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const socialError = params.get("social_error");

    const messages: Record<string, string> = {
      already_linked:
        "This Google account is already connected to a different customer account.",
      existing_account:
        "An account with this Google email already exists. Please sign in using your existing email and password, then connect Google from your account.",
      email_mismatch:
        "The Google email must be verified and match the email on your customer account.",
      connect_required:
        "Please use the Connect Google button from your signed-in account.",
    };

    if (socialError && messages[socialError]) {
      setSocialMessage(messages[socialError]);
      window.history.replaceState({}, "", "/account");
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function checkSession() {
      try {
        const currentUser = await api<UserResponse>("/accounts/me/");

        if (!active) return;

        if (currentUser.is_admin) {
          setRedirecting(true);
          router.replace("/admin");
          return;
        }

        setUser(currentUser);
      } catch (error) {
        if (!active) return;

        if (error instanceof ApiError && error.status === 403) {
          setRedirecting(true);
          router.replace("/account/login");
          return;
        }

        setMessage("Unable to load your account. Please try again.");
      } finally {
        if (active) setChecking(false);
      }
    }

    checkSession();

    return () => {
      active = false;
    };
  }, [router]);

  async function handleConnectGoogle() {
    setConnectingGoogle(true);
    setMessage("");

    try {
      const csrf = await api<CsrfResponse>("/accounts/csrf/");

      const form = document.createElement("form");
      form.method = "POST";
      form.action =
        "/api/v1/auth/social/google/login/?process=connect";

      const csrfInput = document.createElement("input");
      csrfInput.type = "hidden";
      csrfInput.name = "csrfmiddlewaretoken";
      csrfInput.value = csrf.csrfToken;

      form.appendChild(csrfInput);
      document.body.appendChild(form);
      form.submit();
    } catch {
      setMessage("Unable to start Google connection. Please try again.");
      setConnectingGoogle(false);
    }
  }

  async function handleLogout() {
    setSigningOut(true);
    setMessage("");

    try {
      const csrf = await api<CsrfResponse>("/accounts/csrf/");

      await api<{ authenticated: boolean }>("/accounts/logout/", {
        method: "POST",
        headers: {
          "X-CSRFToken": csrf.csrfToken,
        },
      });

      router.replace("/account/login");
      router.refresh();
    } catch {
      setMessage("Unable to sign out. Please try again.");
      setSigningOut(false);
    }
  }

  if (checking || redirecting) {
    return <main className="min-h-[60vh]" aria-busy="true" />;
  }

  if (!user) {
    return (
      <div className="container-luxe section-pad min-h-[50vh]">
        <p role="alert" className="text-sm text-red-700">
          {message || "Unable to load your account. Please try again."}
        </p>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="btn-gold mt-6"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <main className="container-luxe section-pad">
      <section className="border-b border-black/10 pb-10">
        <p className="eyebrow">Your personal space</p>

        <h1 className="display mt-4 text-5xl md:text-6xl">
          Welcome back.
        </h1>

        <p className="mt-5 text-sm text-luxe-grey">
          Your Timeless Luxe Designs account.
        </p>

        <p className="mt-2 text-base">{user.email}</p>
      </section>

      {socialMessage && (
        <div
          role="alert"
          className="mt-8 border border-black/15 bg-black/[0.02] p-5 text-sm leading-7"
        >
          {socialMessage}
        </div>
      )}

      {message && (
        <p role="alert" className="mt-5 text-sm text-red-700">
          {message}
        </p>
      )}

      <section className="py-12">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="eyebrow">Account management</p>
            <h2 className="display mt-3 text-3xl md:text-4xl">
              Your account overview
            </h2>
          </div>

          <p className="max-w-sm text-sm leading-7 text-luxe-grey">
            Everything you need to manage your shopping experience in one place.
          </p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {accountSections.map((section) => (
            <div
              key={section.title}
              className="flex min-h-[190px] flex-col border border-black/10 p-6 transition-colors hover:border-black/30"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs tracking-[0.2em] text-luxe-grey">
                  {section.icon}
                </span>

                {section.available ? (
                  <span className="text-xs uppercase tracking-widest">
                    Available
                  </span>
                ) : (
                  <span className="text-xs uppercase tracking-widest text-luxe-grey">
                    Coming soon
                  </span>
                )}
              </div>

              <h3 className="display mt-8 text-2xl">
                {section.title}
              </h3>

              <p className="mt-3 text-sm leading-7 text-luxe-grey">
                {section.description}
              </p>

              {section.title === "Personal Profile" && (
                <Link
                  href={section.href!}
                  className="mt-6 inline-flex text-xs uppercase tracking-widest underline underline-offset-4"
                >
                  Manage profile
                </Link>
              )}

              {section.title === "Account Security" && (
                <button
                  type="button"
                  onClick={() =>
                    document.getElementById("sign-in-methods")?.scrollIntoView({
                      behavior: "smooth",
                    })
                  }
                  className="mt-6 self-start text-xs uppercase tracking-widest underline underline-offset-4"
                >
                  Manage sign-in methods
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section
        id="sign-in-methods"
        className="border-t border-black/10 py-12"
      >
        <p className="eyebrow">Account security</p>

        <h2 className="display mt-4 text-3xl">
          Sign-in methods
        </h2>

        <p className="mt-4 max-w-xl text-sm leading-7 text-luxe-grey">
          Connect your Google account to use it as another way to sign in.
          Your existing email and password sign-in will remain available.
        </p>

        <button
          type="button"
          onClick={handleConnectGoogle}
          disabled={connectingGoogle}
          className="mt-6 border border-black/20 px-6 py-4 text-xs uppercase tracking-widest transition-colors hover:bg-black hover:text-white disabled:opacity-60"
        >
          {connectingGoogle
            ? "Connecting..."
            : "Connect Google account"}
        </button>
      </section>

      <section className="border-t border-black/10 py-10">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="display text-2xl">Leaving so soon?</h2>
            <p className="mt-2 text-sm text-luxe-grey">
              Sign out securely from your customer account.
            </p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={signingOut}
            className="self-start border border-black/20 px-6 py-4 text-xs uppercase tracking-widest transition-colors hover:bg-black hover:text-white disabled:opacity-60"
          >
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </section>
    </main>
  );
}
