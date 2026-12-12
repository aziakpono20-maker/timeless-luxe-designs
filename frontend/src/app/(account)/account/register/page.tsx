"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api/client";

type CsrfResponse = {
  csrfToken: string;
};

type RegisterResponse = {
  authenticated: boolean;
  email: string;
};

export default function Register() {
  const router = useRouter();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (password !== passwordConfirm) {
      setMessage("Your passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const csrf = await api<CsrfResponse>("/accounts/csrf/");

      const result = await api<RegisterResponse>("/accounts/register/", {
        method: "POST",
        headers: {
          "X-CSRFToken": csrf.csrfToken,
        },
        body: JSON.stringify({
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          password,
          password_confirm: passwordConfirm,
        }),
      });

      if (!result.authenticated) {
        throw new Error("Your account was created, but automatic sign-in failed. Please sign in.");
      }

      router.replace("/account");
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to create your account. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full border-b border-black/20 bg-transparent py-4 outline-none transition-colors focus:border-luxe-gold";

  const labelClass =
    "mb-2 block text-xs uppercase tracking-widest";

  return (
    <div className="container-luxe section-pad max-w-xl">
      <p className="eyebrow">Join Timeless Luxe Designs</p>

      <h1 className="display mt-4 text-5xl">
        Create your account.
      </h1>

      <p className="mt-5 max-w-md text-sm leading-7 text-luxe-grey">
        Create an account to enjoy a more personal shopping experience,
        manage your orders and stay connected with Timeless Luxe Designs.
      </p>

      <form className="mt-8 grid gap-6" onSubmit={handleSubmit}>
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
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            placeholder="First name"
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
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            placeholder="Last name"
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
            autoComplete="email"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Email address"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="phone" className={labelClass}>
            Phone number <span className="normal-case tracking-normal text-luxe-grey">(optional)</span>
          </label>

          <input
            id="phone"
            type="tel"
            autoComplete="tel"
            maxLength={30}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="Phone number"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="password" className={labelClass}>
            Password
          </label>

          <div className="flex items-center border-b border-black/20 focus-within:border-luxe-gold">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Create a password"
              className="w-full bg-transparent py-4 outline-none"
            />

            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              className="ml-3 text-xs text-luxe-grey underline underline-offset-4"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="passwordConfirm" className={labelClass}>
            Confirm password
          </label>

          <div className="flex items-center border-b border-black/20 focus-within:border-luxe-gold">
            <input
              id="passwordConfirm"
              type={showPasswordConfirm ? "text" : "password"}
              autoComplete="new-password"
              required
              value={passwordConfirm}
              onChange={(event) => setPasswordConfirm(event.target.value)}
              placeholder="Confirm your password"
              className="w-full bg-transparent py-4 outline-none"
            />

            <button
              type="button"
              onClick={() =>
                setShowPasswordConfirm((current) => !current)
              }
              className="ml-3 text-xs text-luxe-grey underline underline-offset-4"
              aria-label={
                showPasswordConfirm
                  ? "Hide password confirmation"
                  : "Show password confirmation"
              }
            >
              {showPasswordConfirm ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        {message && (
          <div role="alert" className="text-sm leading-6 text-red-700">
            {message}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="btn-gold disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Creating your account..." : "Create account"}
        </button>

        <p className="text-xs leading-6 text-luxe-grey">
          By creating an account, you agree to use the Timeless Luxe Designs
          website in accordance with its applicable terms and privacy policy.
        </p>
      </form>

      <p className="mt-8 text-sm text-luxe-grey">
        Already have an account?{" "}
        <Link
          href="/account/login"
          className="underline underline-offset-4"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
