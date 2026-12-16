
"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api/client";

type PaymentVerification = {
  reference: string;
  payment_status: string;
  order_status: string;
};

type CsrfResponse = {
  csrfToken: string;
};

type ViewState =
  | "verifying"
  | "success"
  | "pending"
  | "failed"
  | "review"
  | "error";

export default function PaymentReturnPage() {
  const [status, setStatus] = useState<ViewState>("verifying");
  const [reference, setReference] = useState("");
  const [message, setMessage] = useState(
    "Please wait while we confirm your payment."
  );

  const verifyPayment = useCallback(async (paymentReference: string) => {
    setStatus("verifying");
    setMessage("Please wait while we confirm your payment.");

    try {
      const csrf = await api<CsrfResponse>("/accounts/csrf/");

      const result = await api<PaymentVerification>(
        "/payments/verify/",
        {
          method: "POST",
          headers: {
            "X-CSRFToken": csrf.csrfToken,
          },
          body: JSON.stringify({
            reference: paymentReference,
          }),
        }
      );

      if (
        result.payment_status === "SUCCESS" &&
        result.order_status === "PAID"
      ) {
        setStatus("success");
        setMessage(
          "Your payment has been confirmed and your order is now being processed."
        );
        return;
      }

      if (result.payment_status === "LATE_SUCCESS") {
        setStatus("review");
        setMessage(
          "Your payment was received, but your order requires a manual review. Please contact our team with your payment reference."
        );
        return;
      }

      if (
        result.payment_status === "FAILED" ||
        result.payment_status === "REVERSED"
      ) {
        setStatus("failed");
        setMessage(
          "We could not confirm a successful payment for this transaction. Please contact our team if you believe you were charged."
        );
        return;
      }

      if (result.payment_status === "PENDING") {
        setStatus("pending");
        setMessage(
          "Your payment is still being processed. You can check again shortly."
        );
        return;
      }

      setStatus("error");
      setMessage(
        "We received an unexpected payment status. Please contact our team with your reference."
      );
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.status === 401 || error.status === 403)
      ) {
        const next = `/payment/return?reference=${encodeURIComponent(
          paymentReference
        )}`;

        window.location.assign(
          `/account/login?next=${encodeURIComponent(next)}`
        );
        return;
      }

      setStatus("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "We could not verify your payment. Please try again."
      );
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentReference =
      params.get("reference") || params.get("trxref") || "";

    if (!paymentReference.trim()) {
      setStatus("error");
      setMessage(
        "No payment reference was supplied. Please contact our team if you completed a payment."
      );
      return;
    }

    setReference(paymentReference);
    void verifyPayment(paymentReference);
  }, [verifyPayment]);

  const isChecking = status === "verifying";

  return (
    <main className="min-h-[65vh] px-5 py-20">
      <section className="mx-auto max-w-2xl border border-black/10 p-7 sm:p-12">
        <p className="eyebrow">Timeless Luxe Designs</p>

        <h1 className="display mt-5 text-3xl sm:text-4xl">
          {status === "success" && "Payment confirmed"}
          {status === "pending" && "Payment processing"}
          {status === "failed" && "Payment not confirmed"}
          {status === "review" && "Payment received"}
          {status === "error" && "Unable to verify payment"}
          {status === "verifying" && "Verifying your payment"}
        </h1>

        <p
          role="status"
          aria-live="polite"
          className="mt-5 text-sm leading-7 text-luxe-grey"
        >
          {message}
        </p>

        {reference && (
          <p className="mt-6 break-all border-t border-black/10 pt-5 text-xs text-luxe-grey">
            Payment reference: {reference}
          </p>
        )}

        {status === "pending" && (
          <button
            type="button"
            onClick={() => void verifyPayment(reference)}
            className="btn-gold mt-8"
          >
            Check payment again
          </button>
        )}

        {status === "error" && reference && (
          <button
            type="button"
            onClick={() => void verifyPayment(reference)}
            disabled={isChecking}
            className="btn-gold mt-8 disabled:opacity-50"
          >
            {isChecking ? "Checking..." : "Retry verification"}
          </button>
        )}

        <div className="mt-10 flex flex-wrap gap-5 text-sm">
          <Link
  href="/shop"
  className="underline underline-offset-4"
>
  Continue shopping
</Link>

<Link
  href="/account"
  className="underline underline-offset-4"
>
  My account
</Link>
        </div>
      </section>
    </main>
  );
}
