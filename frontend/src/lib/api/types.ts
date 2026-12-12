export type ProductVariant = {
  id: number;
  sku: string;
  colour: string;
  size: string;
  price_ngn: number;
};

export type ProductImage = {
  id: number;
  image: string;
  alt_text: string;
  position: number;
};

export type Product = {
  id: number;
  name: string;
  slug: string;
  description: string;
  specs: Record<string, unknown>;
  fulfilment_type:
    | "IN_STOCK"
    | "MADE_TO_ORDER"
    | "SPECIAL_ORDER"
    | "PRE_ORDER";
  lead_time_text: string;
  category: number;
  variants: ProductVariant[];
  images: ProductImage[];
};

export type Page<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

export type CartItem = {
  id: number;
  variant: {
    id: number;
    sku: string;
    colour: string;
    size: string;
    price_ngn: number;
    product: {
      id: number;
      name: string;
      slug: string;
      fulfilment_type: Product["fulfilment_type"];
      lead_time_text: string;
      images: ProductImage[];
    };
  };
  quantity: number;
  line_total_ngn: number;
  available_quantity: number | null;
};

export type Cart = {
  id: number;
  items: CartItem[];
  subtotal_ngn: number;
  updated_at: string;
};

export type GuestCartItem = {
  variant_id: number;
  quantity: number;
  variant: ProductVariant;
  product: Pick<
    Product,
    "id" | "name" | "slug" | "fulfilment_type" | "lead_time_text" | "images"
  >;
};
