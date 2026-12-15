"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { api, ApiError } from "@/lib/api/client";

type StaffRole = "OWNER" | "MANAGER" | "CONTENT" | "PROCUREMENT" | "SALES";

type AdminUser = {
  id: number;
  email: string;
  staff_role: StaffRole | "";
  is_staff: boolean;
  is_superuser: boolean;
  is_admin: boolean;
};

type Category = {
  id: number;
  name: string;
  slug: string;
  parent: number | null;
  is_active: boolean;
};

type Variant = {
  id: number;
  product: number;
  sku: string;
  colour: string;
  size: string;
  price_ngn: number;
  is_active: boolean;
};

type ProductImage = {
  id: number;
  product: number;
  image: string;
  alt_text: string;
  position: number;
};

type Product = {
  id: number;
  name: string;
  slug: string;
  description: string;
  specs: Record<string, unknown>;
  fulfilment_type: string;
  lead_time_text: string;
  category: number;
  variants: Variant[];
  images: ProductImage[];
  is_active: boolean;
  is_placeholder: boolean;
  created_at: string;
};

type PageResult<T> = {
  count: number;
  results: T[];
};

type CsrfResponse = {
  csrfToken: string;
};

type ProductForm = {
  name: string;
  slug: string;
  description: string;
  category: string;
  fulfilment_type: string;
  lead_time_text: string;
  specs: string;
  is_placeholder: boolean;
  is_active: boolean;
};

type VariantForm = {
  sku: string;
  colour: string;
  size: string;
  price_ngn: string;
  is_active: boolean;
};

type ConfirmState = {
  message: string;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
};

const emptyProduct: ProductForm = {
  name: "",
  slug: "",
  description: "",
  category: "",
  fulfilment_type: "MADE_TO_ORDER",
  lead_time_text: "",
  specs: "{}",
  is_placeholder: true,
  is_active: false,
};

const emptyVariant: VariantForm = {
  sku: "",
  colour: "",
  size: "",
  price_ngn: "",
  is_active: true,
};

const money = (amount: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);

/**
 * Builds a usable image URL whether the API returns a bare path
 * ("products/a.jpg"), a "/media/..." path, or an absolute URL.
 */
function mediaUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith("/media/")) return path;
  return `/media/${path.replace(/^\/+/, "")}`;
}

/**
 * Fetches every page of a paginated list endpoint so catalogues larger
 * than the server page size are not silently truncated.
 * Assumes DRF-style `?page=N` pagination; stops safely if a page adds
 * nothing new.
 */
async function fetchAll<T extends { id: number }>(path: string): Promise<T[]> {
  const first = await api<PageResult<T>>(path);
  let items = [...first.results];
  let page = 2;

  while (items.length < first.count) {
    const next = await api<PageResult<T>>(`${path}?page=${page}`);
    const seen = new Set(items.map((item) => item.id));
    const fresh = next.results.filter((item) => !seen.has(item.id));

    if (fresh.length === 0) break;

    items = [...items, ...fresh];
    page += 1;
  }

  return items;
}

function productToForm(product: Product): ProductForm {
  return {
    name: product.name,
    slug: product.slug,
    description: product.description,
    category: String(product.category),
    fulfilment_type: product.fulfilment_type,
    lead_time_text: product.lead_time_text,
    specs: JSON.stringify(product.specs ?? {}, null, 2),
    is_placeholder: product.is_placeholder,
    is_active: product.is_active,
  };
}

export default function AdminProductsPage() {
  const router = useRouter();

  const [user, setUser] = useState<AdminUser | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyProduct);
  const [variantForm, setVariantForm] = useState<VariantForm>(emptyVariant);
  const [editingVariant, setEditingVariant] = useState<number | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [categorySlug, setCategorySlug] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  const isFullAdmin = Boolean(
    user?.is_superuser ||
      user?.staff_role === "OWNER" ||
      user?.staff_role === "MANAGER"
  );

  const canEditContent = Boolean(
    isFullAdmin || user?.staff_role === "CONTENT"
  );

  const canManageVariants = Boolean(
    isFullAdmin || user?.staff_role === "PROCUREMENT"
  );

  const canManageCategories = isFullAdmin;

  const selectedProduct = products.find(
    (product) => product.id === selectedId
  );

  const sortedImages = useMemo(
    () =>
      [...(selectedProduct?.images ?? [])].sort(
        (a, b) => a.position - b.position || a.id - b.id
      ),
    [selectedProduct]
  );

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();

    return products.filter((product) => {
      const matchesSearch =
        !term ||
        product.name.toLowerCase().includes(term) ||
        product.slug.toLowerCase().includes(term);

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "PUBLISHED" && product.is_active) ||
        (statusFilter === "DRAFT" && !product.is_active) ||
        (statusFilter === "PLACEHOLDER" && product.is_placeholder);

      return matchesSearch && matchesStatus;
    });
  }, [products, search, statusFilter]);

  const loadData = useCallback(async () => {
    setError("");

    const [productData, categoryData] = await Promise.all([
      fetchAll<Product>("/admin/catalog/products/"),
      fetchAll<Category>("/admin/catalog/categories/"),
    ]);

    setProducts(productData);
    setCategories(categoryData);
  }, []);

  useEffect(() => {
    let active = true;

    async function initialise() {
      try {
        const currentUser = await api<AdminUser>("/accounts/me/");

        if (!active) return;

        if (!currentUser.is_admin) {
          router.replace("/account");
          return;
        }

        setUser(currentUser);
        await loadData();
      } catch (err) {
        if (!active) return;

        if (
          err instanceof ApiError &&
          (err.status === 401 || err.status === 403)
        ) {
          router.replace("/admin/login?next=%2Fadmin%2Fproducts");
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load the product catalogue."
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    initialise();

    return () => {
      active = false;
    };
  }, [router, loadData]);

  // NOTE: the product form is deliberately NOT synced from `selectedProduct`
  // in an effect. Doing so overwrote unsaved edits every time the product
  // list was refreshed (after an image upload, variant save, etc.).
  // The form is loaded explicitly when a product is selected, created or
  // duplicated instead.

  async function getCsrfToken() {
    const response = await api<CsrfResponse>("/accounts/csrf/");
    return response.csrfToken;
  }

  async function mutate<T>(
    path: string,
    method: string,
    body?: unknown
  ): Promise<T> {
    const csrfToken = await getCsrfToken();
    const isFormData =
      typeof FormData !== "undefined" && body instanceof FormData;

    return api<T>(path, {
      method,
      headers: {
        "X-CSRFToken": csrfToken,
        ...(isFormData ? {} : { "Content-Type": "application/json" }),
      },
      body:
        body === undefined
          ? undefined
          : isFormData
            ? (body as FormData)
            : JSON.stringify(body),
    });
  }

  async function refreshData(message?: string) {
    await loadData();
    if (message) setNotice(message);
  }

  function updateForm<K extends keyof ProductForm>(
    key: K,
    value: ProductForm[K]
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function resetVariantEditor() {
    setEditingVariant(null);
    setVariantForm(emptyVariant);
  }

  function startNewProduct() {
    if (categories.length === 0) return;

    setSelectedId(null);
    setForm({
      ...emptyProduct,
      category: String(categories[0].id),
    });
    setCreating(true);
    resetVariantEditor();
    setNotice("");
    setError("");
  }

  function selectProduct(product: Product) {
    setSelectedId(product.id);
    setForm(productToForm(product));
    setCreating(false);
    setNotice("");
    setError("");
    resetVariantEditor();
  }

  function requestConfirm(state: ConfirmState) {
    setConfirmState(state);
  }

  async function runConfirmed() {
    const current = confirmState;
    setConfirmState(null);
    if (current) await current.onConfirm();
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");

    try {
      let specs: Record<string, unknown>;

      try {
        specs = JSON.parse(form.specs || "{}");
      } catch {
        throw new Error("Specifications must be valid JSON.");
      }

      if (!specs || typeof specs !== "object" || Array.isArray(specs)) {
        throw new Error("Specifications must be a JSON object.");
      }

      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        slug: form.slug.trim(),
        description: form.description,
        specs,
        is_active: form.is_active,
      };

      if (isFullAdmin) {
        if (!form.category) {
          throw new Error("Please select a product category.");
        }

        payload.category = Number(form.category);
        payload.fulfilment_type = form.fulfilment_type;
        payload.lead_time_text = form.lead_time_text;
        payload.is_placeholder = form.is_placeholder;
      }

      if (creating) {
        if (!isFullAdmin) {
          throw new Error("Only owners and managers can create products.");
        }

        const created = await mutate<Product>(
          "/admin/catalog/products/",
          "POST",
          payload
        );

        await loadData();
        setSelectedId(created.id);
        setForm(productToForm(created));
        setCreating(false);
        setNotice("Product created successfully.");
      } else if (selectedId !== null) {
        await mutate(
          `/admin/catalog/products/${selectedId}/`,
          "PATCH",
          payload
        );

        await refreshData("Product updated successfully.");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save the product."
      );
    } finally {
      setSaving(false);
    }
  }

  async function togglePublishing(product: Product) {
    setSaving(true);
    setError("");
    setNotice("");

    try {
      await mutate(`/admin/catalog/products/${product.id}/`, "PATCH", {
        is_active: !product.is_active,
      });

      // Keep the open form's checkbox in step without touching other edits.
      if (product.id === selectedId) {
        setForm((current) => ({ ...current, is_active: !product.is_active }));
      }

      await refreshData(
        product.is_active ? "Product unpublished." : "Product published."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update publishing."
      );
    } finally {
      setSaving(false);
    }
  }

  function buildCopySlug(baseSlug: string) {
    const existing = new Set(products.map((product) => product.slug));
    const root = `${baseSlug}-copy`;

    if (!existing.has(root)) return root;

    let counter = 2;
    while (existing.has(`${root}-${counter}`)) counter += 1;

    return `${root}-${counter}`;
  }

  async function duplicateProduct(product: Product) {
    if (!isFullAdmin) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const payload = {
        name: `${product.name} (Copy)`,
        slug: buildCopySlug(product.slug),
        description: product.description,
        specs: product.specs,
        fulfilment_type: product.fulfilment_type,
        lead_time_text: product.lead_time_text,
        category: product.category,
        is_placeholder: true,
        is_active: false,
      };

      const created = await mutate<Product>(
        "/admin/catalog/products/",
        "POST",
        payload
      );

      await loadData();
      setSelectedId(created.id);
      setForm(productToForm(created));
      setCreating(false);
      resetVariantEditor();
      setNotice(
        "Draft copy created. Review its name and URL slug, then add variants and images."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to duplicate product."
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveVariant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedId) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const payload = {
        product: selectedId,
        sku: variantForm.sku.trim(),
        colour: variantForm.colour.trim(),
        size: variantForm.size.trim(),
        price_ngn: Number(variantForm.price_ngn),
        is_active: variantForm.is_active,
      };

      if (!payload.sku || !Number.isFinite(payload.price_ngn)) {
        throw new Error("Enter a valid SKU and price.");
      }

      const path = editingVariant
        ? `/admin/catalog/variants/${editingVariant}/`
        : "/admin/catalog/variants/";

      await mutate(path, editingVariant ? "PATCH" : "POST", payload);

      resetVariantEditor();
      await refreshData("Variant saved successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save the variant."
      );
    } finally {
      setSaving(false);
    }
  }

  function editVariant(variant: Variant) {
    setEditingVariant(variant.id);
    setVariantForm({
      sku: variant.sku,
      colour: variant.colour,
      size: variant.size,
      price_ngn: String(variant.price_ngn),
      is_active: variant.is_active,
    });
  }

  function askRemoveVariant(variant: Variant) {
    requestConfirm({
      message: `Deactivate variant ${variant.sku}? It will no longer be available to customers.`,
      confirmLabel: "Deactivate",
      onConfirm: () => deactivateVariant(variant),
    });
  }

  // Uses PATCH is_active=false so the behaviour always matches the
  // "Deactivate" wording, regardless of how the API handles DELETE.
  async function deactivateVariant(variant: Variant) {
    setSaving(true);
    setError("");
    setNotice("");

    try {
      await mutate(`/admin/catalog/variants/${variant.id}/`, "PATCH", {
        is_active: false,
      });

      if (editingVariant === variant.id) resetVariantEditor();

      await refreshData("Variant deactivated.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to deactivate variant."
      );
    } finally {
      setSaving(false);
    }
  }

  async function uploadImage(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];

    if (!file || !selectedId) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const nextPosition =
        sortedImages.length > 0
          ? Math.max(...sortedImages.map((image) => image.position)) + 1
          : 0;

      const data = new FormData();
      data.append("product", String(selectedId));
      data.append("image", file);
      data.append("alt_text", `${selectedProduct?.name ?? "Product"} image`);
      data.append("position", String(nextPosition));

      await mutate("/admin/catalog/images/", "POST", data);
      await refreshData("Image uploaded successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to upload the image."
      );
    } finally {
      input.value = "";
      setSaving(false);
    }
  }

  function askRemoveImage(image: ProductImage) {
    requestConfirm({
      message: "Remove this product image? This cannot be undone.",
      confirmLabel: "Remove",
      onConfirm: () => removeImage(image),
    });
  }

  async function removeImage(image: ProductImage) {
    setSaving(true);
    setError("");
    setNotice("");

    try {
      await mutate(`/admin/catalog/images/${image.id}/`, "DELETE");
      await refreshData("Image removed.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to remove the image."
      );
    } finally {
      setSaving(false);
    }
  }

  /**
   * Swaps an image with its neighbour and rewrites positions as a clean
   * 0..n-1 sequence, so two images can never share a position.
   */
  async function moveImage(image: ProductImage, direction: -1 | 1) {
    const index = sortedImages.findIndex((item) => item.id === image.id);
    const target = index + direction;

    if (index < 0 || target < 0 || target >= sortedImages.length) return;

    const reordered = [...sortedImages];
    [reordered[index], reordered[target]] = [
      reordered[target],
      reordered[index],
    ];

    setSaving(true);
    setError("");
    setNotice("");

    try {
      for (let position = 0; position < reordered.length; position += 1) {
        const item = reordered[position];

        if (item.position !== position) {
          await mutate(`/admin/catalog/images/${item.id}/`, "PATCH", {
            position,
          });
        }
      }

      await refreshData("Image order updated.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to reorder the image."
      );
      // Re-sync so the UI reflects whatever the server actually saved.
      try {
        await loadData();
      } catch {
        /* keep the original error message */
      }
    } finally {
      setSaving(false);
    }
  }

  async function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");

    try {
      await mutate("/admin/catalog/categories/", "POST", {
        name: categoryName.trim(),
        slug: categorySlug.trim(),
        parent: null,
        is_active: true,
      });

      setCategoryName("");
      setCategorySlug("");
      await refreshData("Category created.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create the category."
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleCategory(category: Category) {
    setSaving(true);
    setError("");
    setNotice("");

    try {
      await mutate(`/admin/catalog/categories/${category.id}/`, "PATCH", {
        is_active: !category.is_active,
      });
      await refreshData("Category status updated.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update the category."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="container-luxe section-pad">
        <p className="eyebrow">Administration</p>
        <h1 className="display mt-4 text-5xl">Loading catalogue.</h1>
      </main>
    );
  }

  return (
    <main className="container-luxe section-pad">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <Link
            href="/admin"
            className="text-xs uppercase tracking-widest text-luxe-grey hover:text-black"
          >
            ← Administration
          </Link>
          <p className="eyebrow mt-8">Catalogue management</p>
          <h1 className="display mt-3 text-5xl">Products & categories.</h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-luxe-grey">
            Manage product information, placeholder listings, variants,
            pricing, photography and publishing.
          </p>
          <p className="mt-3 text-xs text-luxe-grey">
            Signed in as {user?.email} · {user?.staff_role || "Administrator"}
          </p>
        </div>

        {isFullAdmin && (
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <button
              type="button"
              onClick={startNewProduct}
              disabled={categories.length === 0}
              className="btn-gold disabled:cursor-not-allowed disabled:opacity-50"
            >
              + Add product
            </button>
            {categories.length === 0 && (
              <p className="text-xs text-luxe-grey">
                Create a category first to add products.
              </p>
            )}
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-8 border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="mt-8 border border-green-200 bg-green-50 p-4 text-sm text-green-800"
        >
          {notice}
        </div>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {saving ? "Saving changes" : ""}
      </p>

      <div className="mt-10 grid gap-4 sm:grid-cols-3">
        <div className="border border-black/10 p-5">
          <p className="eyebrow">Total products</p>
          <p className="display mt-2 text-4xl">{products.length}</p>
        </div>
        <div className="border border-black/10 p-5">
          <p className="eyebrow">Published</p>
          <p className="display mt-2 text-4xl">
            {products.filter((product) => product.is_active).length}
          </p>
        </div>
        <div className="border border-black/10 p-5">
          <p className="eyebrow">Placeholders</p>
          <p className="display mt-2 text-4xl">
            {products.filter((product) => product.is_placeholder).length}
          </p>
        </div>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.5fr)]">
        <section>
          <h2 className="display text-3xl">Catalogue.</h2>

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search products..."
            aria-label="Search products"
            className="mt-5 w-full border border-black/15 bg-white px-4 py-3 text-sm outline-none focus:border-luxe-gold"
          />

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filter products by status"
            className="mt-3 w-full border border-black/15 bg-white px-4 py-3 text-sm"
          >
            <option value="ALL">All products</option>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Drafts</option>
            <option value="PLACEHOLDER">Placeholders</option>
          </select>

          <div className="mt-5 space-y-2">
            {filteredProducts.map((product) => (
              <button
                key={product.id}
                type="button"
                onClick={() => selectProduct(product)}
                className={`w-full border p-4 text-left transition ${
                  selectedId === product.id && !creating
                    ? "border-luxe-gold bg-[#F6F2E9]"
                    : "border-black/10 bg-white hover:bg-[#F6F2E9]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="font-medium">{product.name}</span>
                  <span className="text-[10px] uppercase tracking-wider text-luxe-grey">
                    {product.is_active ? "Published" : "Draft"}
                  </span>
                </div>
                <p className="mt-2 text-xs text-luxe-grey">
                  {product.is_placeholder ? "Placeholder · " : ""}
                  {product.variants.length} variants · {product.images.length}{" "}
                  images
                </p>
              </button>
            ))}

            {filteredProducts.length === 0 && (
              <p className="border border-dashed border-black/20 p-5 text-sm text-luxe-grey">
                No products match this search.
              </p>
            )}
          </div>
        </section>

        <section className="min-w-0">
          {creating || selectedProduct ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="display text-3xl">
                  {creating ? "New product." : "Product details."}
                </h2>

                {selectedProduct && !creating && (
                  <div className="flex flex-wrap gap-2">
                    {isFullAdmin && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => duplicateProduct(selectedProduct)}
                        className="border border-black/20 px-4 py-2 text-xs uppercase tracking-wider hover:border-luxe-gold disabled:opacity-50"
                      >
                        Duplicate
                      </button>
                    )}

                    {canEditContent && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => togglePublishing(selectedProduct)}
                        className="border border-black/20 px-4 py-2 text-xs uppercase tracking-wider hover:border-luxe-gold disabled:opacity-50"
                      >
                        {selectedProduct.is_active ? "Unpublish" : "Publish"}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <form
                onSubmit={saveProduct}
                className="mt-6 space-y-5 border border-black/10 p-5 sm:p-7"
              >
                <div>
                  <label className="eyebrow" htmlFor="product-name">
                    Product name
                  </label>
                  <input
                    id="product-name"
                    required
                    value={form.name}
                    onChange={(event) => updateForm("name", event.target.value)}
                    disabled={!canEditContent || saving}
                    className="mt-2 w-full border border-black/15 px-3 py-3 text-sm disabled:bg-gray-100"
                  />
                </div>

                <div>
                  <label className="eyebrow" htmlFor="product-slug">
                    Product URL slug
                  </label>
                  <input
                    id="product-slug"
                    required
                    value={form.slug}
                    onChange={(event) => updateForm("slug", event.target.value)}
                    disabled={!canEditContent || saving}
                    className="mt-2 w-full border border-black/15 px-3 py-3 text-sm disabled:bg-gray-100"
                  />
                </div>

                <div>
                  <label className="eyebrow" htmlFor="product-description">
                    Description / write-up
                  </label>
                  <textarea
                    id="product-description"
                    required
                    rows={5}
                    value={form.description}
                    onChange={(event) =>
                      updateForm("description", event.target.value)
                    }
                    disabled={!canEditContent || saving}
                    className="mt-2 w-full border border-black/15 px-3 py-3 text-sm disabled:bg-gray-100"
                  />
                </div>

                {isFullAdmin && (
                  <>
                    <div>
                      <label className="eyebrow" htmlFor="product-category">
                        Category
                      </label>
                      <select
                        id="product-category"
                        required
                        value={form.category}
                        onChange={(event) =>
                          updateForm("category", event.target.value)
                        }
                        disabled={saving}
                        className="mt-2 w-full border border-black/15 bg-white px-3 py-3 text-sm"
                      >
                        <option value="">Select a category</option>
                        {categories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="eyebrow" htmlFor="fulfilment-type">
                        Fulfilment type
                      </label>
                      <select
                        id="fulfilment-type"
                        value={form.fulfilment_type}
                        onChange={(event) =>
                          updateForm("fulfilment_type", event.target.value)
                        }
                        disabled={saving}
                        className="mt-2 w-full border border-black/15 bg-white px-3 py-3 text-sm"
                      >
                        <option value="IN_STOCK">In stock</option>
                        <option value="MADE_TO_ORDER">Made to order</option>
                        <option value="SPECIAL_ORDER">Special order</option>
                        <option value="PRE_ORDER">Pre-order</option>
                      </select>
                    </div>

                    <div>
                      <label className="eyebrow" htmlFor="lead-time">
                        Lead time
                      </label>
                      <input
                        id="lead-time"
                        value={form.lead_time_text}
                        onChange={(event) =>
                          updateForm("lead_time_text", event.target.value)
                        }
                        disabled={saving}
                        placeholder="e.g. 4–6 weeks"
                        className="mt-2 w-full border border-black/15 px-3 py-3 text-sm"
                      />
                    </div>

                    <label className="flex items-center gap-3 text-sm">
                      <input
                        type="checkbox"
                        checked={form.is_placeholder}
                        onChange={(event) =>
                          updateForm("is_placeholder", event.target.checked)
                        }
                        disabled={saving}
                      />
                      Mark as placeholder / demonstration product
                    </label>
                  </>
                )}

                <div>
                  <label className="eyebrow" htmlFor="product-specs">
                    Specifications (JSON)
                  </label>
                  <textarea
                    id="product-specs"
                    rows={6}
                    value={form.specs}
                    onChange={(event) => updateForm("specs", event.target.value)}
                    disabled={!canEditContent || saving}
                    className="mt-2 w-full border border-black/15 px-3 py-3 font-mono text-xs disabled:bg-gray-100"
                  />
                  <p className="mt-2 text-xs text-luxe-grey">
                    Example: {"{"}&quot;Material&quot;: &quot;Solid wood&quot;, &quot;Colour&quot;: &quot;Walnut&quot;{"}"}
                  </p>
                </div>

                {canEditContent && (
                  <label className="flex items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(event) =>
                        updateForm("is_active", event.target.checked)
                      }
                      disabled={saving}
                    />
                    Publish this product
                  </label>
                )}

                {canEditContent && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn-gold disabled:opacity-50"
                  >
                    {saving
                      ? "Saving..."
                      : creating
                        ? "Create product"
                        : "Save product"}
                  </button>
                )}

                {!canEditContent && (
                  <p className="text-xs text-luxe-grey">
                    Your role has view-only access to product details.
                  </p>
                )}
              </form>

              {selectedProduct && !creating && (
                <>
                  <section className="mt-10">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="display text-2xl">Variants & pricing.</h3>
                      <span className="text-xs text-luxe-grey">
                        {selectedProduct.variants.length} variants
                      </span>
                    </div>

                    <div className="mt-4 space-y-2">
                      {selectedProduct.variants.map((variant) => (
                        <div
                          key={variant.id}
                          className="flex flex-wrap items-center justify-between gap-3 border border-black/10 p-4"
                        >
                          <div>
                            <p className="text-sm font-medium">{variant.sku}</p>
                            <p className="mt-1 text-xs text-luxe-grey">
                              {[variant.colour, variant.size]
                                .filter(Boolean)
                                .join(" · ") || "Standard"}
                              {" · "}
                              {money(variant.price_ngn)}
                              {" · "}
                              {variant.is_active ? "Active" : "Inactive"}
                            </p>
                          </div>

                          {canManageVariants && (
                            <div className="flex gap-3 text-xs">
                              <button
                                type="button"
                                onClick={() => editVariant(variant)}
                                className="underline underline-offset-4"
                              >
                                Edit
                              </button>
                              {variant.is_active && (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => askRemoveVariant(variant)}
                                  className="text-red-700 underline underline-offset-4 disabled:opacity-50"
                                >
                                  Deactivate
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {canManageVariants && (
                      <form
                        onSubmit={saveVariant}
                        className="mt-5 border border-black/10 p-5"
                      >
                        <h4 className="eyebrow">
                          {editingVariant ? "Edit variant" : "Add variant"}
                        </h4>

                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="sr-only" htmlFor="variant-sku">
                              SKU
                            </label>
                            <input
                              id="variant-sku"
                              required
                              value={variantForm.sku}
                              onChange={(event) =>
                                setVariantForm({
                                  ...variantForm,
                                  sku: event.target.value,
                                })
                              }
                              placeholder="SKU"
                              className="w-full border border-black/15 px-3 py-3 text-sm"
                            />
                          </div>
                          <div>
                            <label className="sr-only" htmlFor="variant-colour">
                              Colour
                            </label>
                            <input
                              id="variant-colour"
                              value={variantForm.colour}
                              onChange={(event) =>
                                setVariantForm({
                                  ...variantForm,
                                  colour: event.target.value,
                                })
                              }
                              placeholder="Colour"
                              className="w-full border border-black/15 px-3 py-3 text-sm"
                            />
                          </div>
                          <div>
                            <label className="sr-only" htmlFor="variant-size">
                              Size
                            </label>
                            <input
                              id="variant-size"
                              value={variantForm.size}
                              onChange={(event) =>
                                setVariantForm({
                                  ...variantForm,
                                  size: event.target.value,
                                })
                              }
                              placeholder="Size"
                              className="w-full border border-black/15 px-3 py-3 text-sm"
                            />
                          </div>
                          <div>
                            <label className="sr-only" htmlFor="variant-price">
                              Price in NGN
                            </label>
                            <input
                              id="variant-price"
                              required
                              min="0"
                              type="number"
                              value={variantForm.price_ngn}
                              onChange={(event) =>
                                setVariantForm({
                                  ...variantForm,
                                  price_ngn: event.target.value,
                                })
                              }
                              placeholder="Price in NGN"
                              className="w-full border border-black/15 px-3 py-3 text-sm"
                            />
                          </div>
                        </div>

                        <label className="mt-4 flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={variantForm.is_active}
                            onChange={(event) =>
                              setVariantForm({
                                ...variantForm,
                                is_active: event.target.checked,
                              })
                            }
                          />
                          Active variant
                        </label>

                        <div className="mt-4 flex flex-wrap gap-3">
                          <button
                            disabled={saving}
                            className="btn-gold disabled:opacity-50"
                            type="submit"
                          >
                            {saving
                              ? "Saving..."
                              : editingVariant
                                ? "Update variant"
                                : "Add variant"}
                          </button>
                          {editingVariant && (
                            <button
                              type="button"
                              onClick={resetVariantEditor}
                              className="border border-black/20 px-4 py-2 text-xs uppercase tracking-wider"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </form>
                    )}
                  </section>

                  <section className="mt-10">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="display text-2xl">Product photography.</h3>
                      <span className="text-xs text-luxe-grey">
                        {sortedImages.length} images
                      </span>
                    </div>

                    {canEditContent && (
                      <label className="mt-5 inline-flex cursor-pointer border border-black/20 px-5 py-3 text-xs uppercase tracking-widest transition hover:border-luxe-gold">
                        + Upload image
                        <input
                          type="file"
                          accept="image/*"
                          onChange={uploadImage}
                          disabled={saving}
                          className="sr-only"
                        />
                      </label>
                    )}

                    <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
                      {sortedImages.map((image, index) => (
                        <div
                          key={image.id}
                          className="border border-black/10 p-2"
                        >
                          <div className="relative aspect-square overflow-hidden bg-[#F6F2E9]">
                            <Image
                              src={mediaUrl(image.image)}
                              alt={image.alt_text || selectedProduct.name}
                              fill
                              unoptimized
                              sizes="(max-width: 640px) 50vw, 200px"
                              className="object-cover"
                            />
                          </div>

                          <p className="mt-2 truncate text-xs text-luxe-grey">
                            {image.alt_text}
                          </p>

                          {canEditContent && (
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                              <button
                                type="button"
                                disabled={saving || index === 0}
                                onClick={() => moveImage(image, -1)}
                                className="underline underline-offset-4 disabled:opacity-30"
                              >
                                Move up
                              </button>
                              <button
                                type="button"
                                disabled={
                                  saving || index === sortedImages.length - 1
                                }
                                onClick={() => moveImage(image, 1)}
                                className="underline underline-offset-4 disabled:opacity-30"
                              >
                                Move down
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => askRemoveImage(image)}
                                className="text-red-700 underline underline-offset-4 disabled:opacity-50"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {sortedImages.length === 0 && (
                      <p className="mt-4 border border-dashed border-black/20 p-5 text-sm text-luxe-grey">
                        No product images have been uploaded yet.
                      </p>
                    )}
                  </section>
                </>
              )}
            </>
          ) : (
            <div className="flex min-h-64 flex-col justify-center border border-dashed border-black/20 p-8">
              <p className="eyebrow">Product workspace</p>
              <h2 className="display mt-3 text-3xl">Select a product.</h2>
              <p className="mt-3 max-w-md text-sm leading-7 text-luxe-grey">
                Choose a product from the catalogue to manage its details,
                variants, prices and images.
              </p>
            </div>
          )}
        </section>
      </div>

      {canManageCategories && (
        <section className="mt-16 border-t border-black/10 pt-10">
          <h2 className="display text-3xl">Categories.</h2>
          <p className="mt-3 text-sm text-luxe-grey">
            Create categories and control whether they are available for use.
          </p>

          <form
            onSubmit={addCategory}
            className="mt-5 grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
          >
            <input
              required
              value={categoryName}
              onChange={(event) => setCategoryName(event.target.value)}
              placeholder="Category name"
              aria-label="Category name"
              className="border border-black/15 px-3 py-3 text-sm"
            />
            <input
              required
              value={categorySlug}
              onChange={(event) => setCategorySlug(event.target.value)}
              placeholder="category-url-slug"
              aria-label="Category URL slug"
              className="border border-black/15 px-3 py-3 text-sm"
            />
            <button
              disabled={saving}
              className="btn-gold disabled:opacity-50"
              type="submit"
            >
              Add category
            </button>
          </form>

          <div className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => (
              <div
                key={category.id}
                className="flex items-center justify-between gap-3 border border-black/10 p-4"
              >
                <div>
                  <p className="text-sm font-medium">{category.name}</p>
                  <p className="mt-1 text-xs text-luxe-grey">
                    {category.slug} ·{" "}
                    {category.is_active ? "Active" : "Inactive"}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => toggleCategory(category)}
                  className="text-xs underline underline-offset-4 disabled:opacity-50"
                >
                  {category.is_active ? "Deactivate" : "Activate"}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {confirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-title"
          onKeyDown={(event) => {
            if (event.key === "Escape") setConfirmState(null);
          }}
        >
          <div className="w-full max-w-md border border-black/10 bg-white p-7">
            <p className="eyebrow">Please confirm</p>
            <h2 id="confirm-title" className="display mt-3 text-2xl">
              Are you sure?
            </h2>
            <p className="mt-3 text-sm leading-7 text-luxe-grey">
              {confirmState.message}
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmState(null)}
                className="border border-black/20 px-4 py-2 text-xs uppercase tracking-wider hover:border-luxe-gold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={runConfirmed}
                className="bg-red-700 px-4 py-2 text-xs uppercase tracking-wider text-white hover:bg-red-800"
              >
                {confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
