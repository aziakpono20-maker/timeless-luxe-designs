"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api/client";

type ProfileResponse = {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
};

type CsrfResponse = {
  csrfToken: string;
};

export default function CustomerProfile() {
  const router = useRouter();

  const [profile, setProfile] = useState<ProfileResponse>({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const data = await api<ProfileResponse>("/accounts/profile/");

        if (active) {
          setProfile(data);
        }
      } catch (err) {
        if (!active) return;

        if (err instanceof ApiError && err.status === 403) {
          router.replace("/account/login");
          return;
        }

        setError(true);
        setMessage("Unable to load your profile. Please try again.");
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadProfile();

    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError(false);

    try {
      const csrf = await api<CsrfResponse>("/accounts/csrf/");

      const updated = await api<ProfileResponse>("/accounts/profile/", {
        method: "PATCH",
        headers: {
          "X-CSRFToken": csrf.csrfToken,
        },
        body: JSON.stringify({
          first_name: profile.first_name.trim(),
          last_name: profile.last_name.trim(),
          phone: profile.phone.trim(),
        }),
      });

      setProfile(updated);
      setMessage("Your profile has been updated successfully.");
    } catch (err) {
      setError(true);
      setMessage(
        err instanceof Error
          ? err.message
          : "Unable to save your changes. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "w-full border-b border-black/20 bg-transparent py-4 outline-none transition-colors focus:border-luxe-gold";

  const labelClass = "mb-2 block text-xs uppercase tracking-widest";

  if (loading) {
    return (
      <div className="container-luxe section-pad min-h-[50vh]">
        <p className="eyebrow">Your account</p>
        <h1 className="display mt-4 text-5xl">Loading your profile.</h1>
      </div>
    );
  }

  return (
    <div className="container-luxe section-pad min-h-[60vh]">
      <Link
        href="/account"
        className="text-xs uppercase tracking-widest text-luxe-grey underline underline-offset-4"
      >
        Back to your account
      </Link>

      <p className="eyebrow mt-10">Personal details</p>

      <h1 className="display mt-4 text-5xl">
        Your profile.
      </h1>

      <p className="mt-5 max-w-lg text-sm leading-7 text-luxe-grey">
        Keep your personal details up to date for a more seamless
        experience with Timeless Luxe Designs.
      </p>

      <form
        onSubmit={handleSubmit}
        className="mt-10 grid max-w-xl gap-7"
      >
        <div>
          <label htmlFor="firstName" className={labelClass}>
            First name
          </label>
          <input
            id="firstName"
            type="text"
            autoComplete="given-name"
            required
            maxLength={150}
            value={profile.first_name}
            onChange={(event) =>
              setProfile((current) => ({
                ...current,
                first_name: event.target.value,
              }))
            }
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="lastName" className={labelClass}>
            Last name
          </label>
          <input
            id="lastName"
            type="text"
            autoComplete="family-name"
            required
            maxLength={150}
            value={profile.last_name}
            onChange={(event) =>
              setProfile((current) => ({
                ...current,
                last_name: event.target.value,
              }))
            }
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="email" className={labelClass}>
            Email address
          </label>
          <input
            id="email"
            type="email"
            value={profile.email}
            readOnly
            className={`${inputClass} cursor-not-allowed text-luxe-grey`}
          />
          <p className="mt-2 text-xs text-luxe-grey">
            Your email address cannot currently be changed here.
          </p>
        </div>

        <div>
          <label htmlFor="phone" className={labelClass}>
            Phone number
          </label>
          <input
            id="phone"
            type="tel"
            autoComplete="tel"
            maxLength={30}
            value={profile.phone}
            onChange={(event) =>
              setProfile((current) => ({
                ...current,
                phone: event.target.value,
              }))
            }
            placeholder="Enter your phone number"
            className={inputClass}
          />
        </div>

        {message && (
          <p
            role={error ? "alert" : "status"}
            className={`text-sm leading-6 ${
              error ? "text-red-700" : "text-green-700"
            }`}
          >
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="btn-gold disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? "Saving changes..." : "Save changes"}
        </button>
      </form>
    </div>
  );
}
