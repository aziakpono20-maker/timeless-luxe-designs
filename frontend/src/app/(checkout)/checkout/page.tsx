
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api/client";
import type { Cart } from "@/lib/api/types";

type UserResponse = {
  is_admin: boolean;
};

type CsrfResponse = {
  csrfToken: string;
};

type Address = {
  id: number;
  label: string;
  recipient: string;
  phone: string;
  address_line: string;
  city: string;
  state: string;
  is_default: boolean;
};

type AddressResponse = Address[] | {
  results: Address[];
};

type CheckoutOrder = {
  id: number;
  status: string;
  fulfilment: "DELIVERY" | "PICKUP";
  subtotal_ngn: number;
  delivery_fee_ngn: number;
  total_ngn: number;
};

type PaymentResponse = {
  reference: string;
  authorization_url: string;
};

type DeliveryAddress = {
  label: string;
  recipient: string;
  phone: string;
  address_line: string;
  city: string;
  state: string;
};

function formatNaira(amount: number) {
  return `₦${amount.toLocaleString("en-NG")}`;
}

export default function Checkout() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [cart, setCart] = useState<Cart | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);

  const [fulfilment, setFulfilment] = useState<"DELIVERY" | "PICKUP">(
    "DELIVERY"
  );
  const [selectedAddress, setSelectedAddress] = useState("new");

  const [recipient, setRecipient] = useState("");
  const [phone, setPhone] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [addressLabel, setAddressLabel] = useState("Home");
  const [saveAddress, setSaveAddress] = useState(false);

  const [pendingOrderId, setPendingOrderId] = useState<number | null>(null);

  const loadCheckout = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      let user: UserResponse;

      try {
        user = await api<UserResponse>("/accounts/me/");
      } catch (authError) {
        if (
          authError instanceof ApiError &&
          (authError.status === 401 || authError.status === 403)
        ) {
          router.replace(
            `/account/login?next=${encodeURIComponent("/checkout")}`
          );
          return;
        }
        throw authError;
      }

      if (user.is_admin) {
        router.replace("/admin");
        return;
      }

      const cartData = await api<Cart>("/cart/");

      if (!cartData.items.length) {
        router.replace("/cart");
        return;
      }

      setCart(cartData);

      try {
        const addressData = await api<AddressResponse>(
          "/accounts/addresses/"
        );

        const savedAddresses = Array.isArray(addressData)
          ? addressData
          : addressData.results;

        setAddresses(savedAddresses);

        const defaultAddress = savedAddresses.find(
          (address) => address.is_default
        );

        if (defaultAddress) {
          setSelectedAddress(String(defaultAddress.id));
        }
      } catch {
        setAddresses([]);
        setSelectedAddress("new");
      }
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to prepare checkout."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadCheckout();
  }, [loadCheckout]);

  function getDeliveryAddress(): DeliveryAddress | null {
    if (selectedAddress !== "new") {
      const saved = addresses.find(
        (address) => String(address.id) === selectedAddress
      );

      if (!saved) return null;

      return {
        label: saved.label,
        recipient: saved.recipient,
        phone: saved.phone,
        address_line: saved.address_line,
        city: saved.city,
        state: saved.state,
      };
    }

    if (
      !recipient.trim() ||
      !phone.trim() ||
      !addressLine.trim() ||
      !city.trim() ||
      !state.trim()
    ) {
      return null;
    }

    return {
      label: addressLabel.trim(),
      recipient: recipient.trim(),
      phone: phone.trim(),
      address_line: addressLine.trim(),
      city: city.trim(),
      state: state.trim(),
    };
  }

  async function initializePayment(orderId: number, csrfToken: string) {
    const payment = await api<PaymentResponse>(
      "/payments/initialize/",
      {
        method: "POST",
        headers: {
          "X-CSRFToken": csrfToken,
        },
        body: JSON.stringify({
          order_id: orderId,
        }),
      }
    );

    if (!payment.authorization_url) {
      throw new Error("The payment provider did not return a payment link.");
    }

    window.location.assign(payment.authorization_url);
  }

  async function retryPayment() {
    if (!pendingOrderId) return;

    setSubmitting(true);
    setError("");

    try {
      const csrf = await api<CsrfResponse>("/accounts/csrf/");
      await initializePayment(pendingOrderId, csrf.csrfToken);
    } catch (paymentError) {
      setError(
        paymentError instanceof Error
          ? paymentError.message
          : "Unable to initialize payment. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function placeOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!cart || submitting || pendingOrderId) return;

    setError("");

    let deliveryAddress: DeliveryAddress | null = null;

    if (fulfilment === "DELIVERY") {
      deliveryAddress = getDeliveryAddress();

      if (!deliveryAddress) {
        setError("Please complete all required delivery address fields.");
        return;
      }
    }

    setSubmitting(true);

    try {
      const csrf = await api<CsrfResponse>("/accounts/csrf/");

      if (
        fulfilment === "DELIVERY" &&
        selectedAddress === "new" &&
        saveAddress
      ) {
        await api<Address>("/accounts/addresses/", {
          method: "POST",
          headers: {
            "X-CSRFToken": csrf.csrfToken,
          },
          body: JSON.stringify({
            ...deliveryAddress,
            is_default: false,
          }),
        });
      }

      const order = await api<CheckoutOrder>(
        "/orders/checkout/",
        {
          method: "POST",
          headers: {
            "X-CSRFToken": csrf.csrfToken,
          },
          body: JSON.stringify({
            fulfilment,
            delivery_address: deliveryAddress ?? {},
          }),
        }
      );

      setPendingOrderId(order.id);

      await initializePayment(order.id, csrf.csrfToken);
    } catch (orderError) {
      setError(
        orderError instanceof Error
          ? orderError.message
          : "Unable to complete checkout. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="container-luxe section-pad">
        <p className="text-sm text-luxe-grey">
          Preparing your secure checkout...
        </p>
      </div>
    );
  }

  if (!cart) {
    return (
      <div className="container-luxe section-pad">
        <p className="eyebrow">Secure checkout</p>
        <h1 className="display mt-4 text-5xl">
          Complete your order.
        </h1>
        {error && (
          <p role="alert" className="mt-6 text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="container-luxe section-pad">
      <p className="eyebrow">Secure checkout</p>

      <h1 className="display mt-4 text-5xl md:text-6xl">
        Complete your order.
      </h1>

      <p className="mt-4 text-sm text-luxe-grey">
        Review your items and provide your fulfilment details.
      </p>

      {error && (
        <p
          role="alert"
          className="mt-7 border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
        </p>
      )}

      {pendingOrderId ? (
        <div className="mt-10 max-w-2xl border border-black/10 p-7">
          <p className="eyebrow">Order created</p>
          <h2 className="display mt-4 text-3xl">
            Your order is awaiting payment.
          </h2>
          <p className="mt-4 text-sm leading-7 text-luxe-grey">
            Order #{pendingOrderId} has been created. Your shopping bag has
            been cleared. If payment did not open, you can retry payment
            without creating another order.
          </p>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void retryPayment()}
            className="btn-gold mt-7 disabled:opacity-50"
          >
            {submitting ? "Connecting to Paystack..." : "Retry payment"}
          </button>
        </div>
      ) : (
        <form
          onSubmit={placeOrder}
          className="mt-10 grid gap-12 lg:grid-cols-[1fr_360px]"
        >
          <div className="space-y-10">
            <section>
              <h2 className="display text-2xl">
                1. Choose fulfilment
              </h2>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="flex cursor-pointer items-start gap-3 border border-black/15 p-5">
                  <input
                    type="radio"
                    name="fulfilment"
                    value="DELIVERY"
                    checked={fulfilment === "DELIVERY"}
                    onChange={() => setFulfilment("DELIVERY")}
                    className="mt-1 accent-[#CD9A31]"
                  />
                  <span>
                    <span className="block text-sm font-medium">
                      Delivery
                    </span>
                    <span className="mt-2 block text-xs leading-5 text-luxe-grey">
                      Have your order delivered to your address.
                    </span>
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-3 border border-black/15 p-5">
                  <input
                    type="radio"
                    name="fulfilment"
                    value="PICKUP"
                    checked={fulfilment === "PICKUP"}
                    onChange={() => setFulfilment("PICKUP")}
                    className="mt-1 accent-[#CD9A31]"
                  />
                  <span>
                    <span className="block text-sm font-medium">
                      Pickup
                    </span>
                    <span className="mt-2 block text-xs leading-5 text-luxe-grey">
                      Arrange collection with our team.
                    </span>
                  </span>
                </label>
              </div>
            </section>

            {fulfilment === "DELIVERY" && (
              <section>
                <h2 className="display text-2xl">
                  2. Delivery address
                </h2>

                {addresses.length > 0 && (
                  <div className="mt-5 space-y-3">
                    {addresses.map((address) => (
                      <label
                        key={address.id}
                        className="flex cursor-pointer items-start gap-3 border border-black/15 p-4"
                      >
                        <input
                          type="radio"
                          name="savedAddress"
                          value={address.id}
                          checked={selectedAddress === String(address.id)}
                          onChange={() =>
                            setSelectedAddress(String(address.id))
                          }
                          className="mt-1 accent-[#CD9A31]"
                        />
                        <span className="text-sm">
                          <span className="font-medium">
                            {address.label || "Saved address"}
                          </span>
                          {address.is_default && (
                            <span className="ml-2 text-xs text-luxe-grey">
                              Default
                            </span>
                          )}
                          <span className="mt-1 block">
                            {address.recipient} · {address.phone}
                          </span>
                          <span className="mt-1 block text-xs leading-5 text-luxe-grey">
                            {address.address_line}, {address.city},{" "}
                            {address.state}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                )}

                <label className="mt-5 flex cursor-pointer items-center gap-3 border border-black/15 p-4">
                  <input
                    type="radio"
                    name="savedAddress"
                    value="new"
                    checked={selectedAddress === "new"}
                    onChange={() => setSelectedAddress("new")}
                    className="accent-[#CD9A31]"
                  />
                  <span className="text-sm font-medium">
                    Use a new delivery address
                  </span>
                </label>

                {selectedAddress === "new" && (
                  <div className="mt-6 grid gap-5 sm:grid-cols-2">
                    <label className="text-sm sm:col-span-2">
                     Recipient&apos;s full name
                      <input
                        required
                        value={recipient}
                        onChange={(event) => setRecipient(event.target.value)}
                        autoComplete="name"
                        className="mt-2 w-full border border-black/20 bg-transparent px-4 py-3 outline-none focus:border-[#CD9A31]"
                        placeholder="Full name"
                      />
                    </label>

                    <label className="text-sm sm:col-span-2">
                      Phone number
                      <input
                        required
                        type="tel"
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        autoComplete="tel"
                        className="mt-2 w-full border border-black/20 bg-transparent px-4 py-3 outline-none focus:border-[#CD9A31]"
                        placeholder="Phone number"
                      />
                    </label>

                    <label className="text-sm sm:col-span-2">
                      Street address
                      <input
                        required
                        value={addressLine}
                        onChange={(event) => setAddressLine(event.target.value)}
                        autoComplete="street-address"
                        className="mt-2 w-full border border-black/20 bg-transparent px-4 py-3 outline-none focus:border-[#CD9A31]"
                        placeholder="House number, street, area"
                      />
                    </label>

                    <label className="text-sm">
                      City
                      <input
                        required
                        value={city}
                        onChange={(event) => setCity(event.target.value)}
                        autoComplete="address-level2"
                        className="mt-2 w-full border border-black/20 bg-transparent px-4 py-3 outline-none focus:border-[#CD9A31]"
                        placeholder="City"
                      />
                    </label>

                    <label className="text-sm">
                      State
                      <input
                        required
                        value={state}
                        onChange={(event) => setState(event.target.value)}
                        autoComplete="address-level1"
                        className="mt-2 w-full border border-black/20 bg-transparent px-4 py-3 outline-none focus:border-[#CD9A31]"
                        placeholder="State"
                      />
                    </label>

                    <label className="text-sm">
                      Address label
                      <input
                        value={addressLabel}
                        onChange={(event) => setAddressLabel(event.target.value)}
                        className="mt-2 w-full border border-black/20 bg-transparent px-4 py-3 outline-none focus:border-[#CD9A31]"
                        placeholder="Home, Office, etc."
                      />
                    </label>

                    <label className="flex items-center gap-3 text-sm sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={saveAddress}
                        onChange={(event) => setSaveAddress(event.target.checked)}
                        className="accent-[#CD9A31]"
                      />
                      Save this address to my account
                    </label>
                  </div>
                )}
              </section>
            )}

            {fulfilment === "PICKUP" && (
              <section>
                <h2 className="display text-2xl">
                  2. Pickup information
                </h2>
                <p className="mt-4 text-sm leading-7 text-luxe-grey">
                  Your order will be prepared for collection. Our team will
                  contact you with pickup arrangements after your order is
                  placed and payment is verified.
                </p>
              </section>
            )}
          </div>

          <aside className="h-fit border border-black/10 p-6 lg:sticky lg:top-8">
            <p className="eyebrow">Order summary</p>

            <div className="mt-6 space-y-4">
              {cart.items.map((item) => (
                <div
                  key={item.id}
                  className="flex justify-between gap-4 text-sm"
                >
                  <span className="text-luxe-grey">
                    {item.variant.product.name} × {item.quantity}
                    {item.variant.colour ? ` · ${item.variant.colour}` : ""}
                    {item.variant.size ? ` · ${item.variant.size}` : ""}
                  </span>
                  <span className="shrink-0">
                    {formatNaira(item.line_total_ngn)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-6 space-y-4 border-t border-black/10 pt-5">
              <div className="flex justify-between text-sm">
                <span>Subtotal</span>
                <span>{formatNaira(cart.subtotal_ngn)}</span>
              </div>

              <div className="flex justify-between text-sm">
                <span>Delivery</span>
                <span>
                  {fulfilment === "PICKUP"
                    ? "₦0"
                    : "Calculated by our team"}
                </span>
              </div>

              <p className="text-xs leading-5 text-luxe-grey">
                Final delivery fees are calculated by the server. If delivery
                pricing has not been configured, you will be asked to choose
                pickup or contact our team.
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-gold mt-7 flex w-full justify-center disabled:opacity-50"
            >
              {submitting ? "Processing order..." : "Continue to payment"}
            </button>

            <p className="mt-4 text-center text-xs leading-5 text-luxe-grey">
              You will be redirected to Paystack to complete payment securely.
            </p>
          </aside>
        </form>
      )}
    </div>
  );
}
