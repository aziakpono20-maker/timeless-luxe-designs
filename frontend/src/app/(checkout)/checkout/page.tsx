"use client";

export default function Checkout() {
  const status =
    "Sign in and add items to your bag before checkout.";

  return (
    <div className="container-luxe section-pad max-w-2xl">
      <p className="eyebrow">Secure checkout</p>

      <h1 className="display mt-4 text-6xl">
        Complete your order.
      </h1>

      <div className="mt-8 border border-black/10 p-6">
        <p className="text-sm leading-7">
          Checkout requires an authenticated customer and a server-created order.
          Delivery fees and product prices must be calculated and validated by
          the backend. Paystack confirmation is only accepted after a verified
          server-side webhook.
        </p>

        <p role="status" aria-live="polite" className="mt-5 text-sm">
          {status}
        </p>
      </div>
    </div>
  );
}
