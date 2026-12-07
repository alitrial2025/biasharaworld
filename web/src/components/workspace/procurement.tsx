"use client";
import { T, LocalButton } from "@/components/locale";
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import {
  ArrowDownToLine,
  ArrowLeft,
  CheckCircle2,
  Minus,
  Package,
  Plus,
  ShoppingCart,
  Truck,
} from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  CheckList,
  EmptyState,
  Field,
  Modal,
  PageHeading,
  ProductArt,
  SearchField,
  SelectField,
  StatCard,
  Tabs,
  useToast,
} from "@/components/ui";
import { money, type Order } from "@/lib/data";
import { useDemo } from "@/lib/store";
import { downloadCSV } from "@/lib/csv";

export function SuppliersPage() {
  const {state,store}=useDemo();
  const suppliers = state.suppliers ?? [];
  const canManage = ["Owner", "Manager"].includes(store.workspace?.role ?? "");
  const categories = [...new Set(suppliers.map((supplier) => supplier.category))].sort();
  const [adding,setAdding]=useState(false);
  const [error,setError]=useState('');
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All suppliers");
  const rows = suppliers.filter(
    (s) =>
      s.name.toLowerCase().includes(query.toLowerCase()) &&
      (filter === "All suppliers" || s.category === filter),
  );
  return (
    <>
      <PageHeading
        eyebrow="GOOD BUSINESS STARTS WITH GOOD CONNECTIONS"
        title="Your next shelf, sorted."
        description="Keep your supplier contacts and recorded quotes together. Use the supplier network to exchange orders with verified businesses."
      >
        <Button
          href="/dashboard/orders"
          variant="secondary"
          icon={ShoppingCart}
        >
          <T>Your purchase orders</T>
        </Button>
        {canManage && <Button href="/dashboard/supplier-network" variant="secondary">Supplier network</Button>}
        {canManage && <Button onClick={() => { setError(""); setAdding(true); }}>Add supplier</Button>}
      </PageHeading>
      {canManage && adding && <section className="panel settings-panel supplier-editor"><h2>Your supplier</h2>{error && <p role="alert">{error}</p>}<form className="workspace-stack" onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        const form = new FormData(event.currentTarget);
        try {
          await store.saveRecord({
            type: "addSupplier",
            name: String(form.get("name")),
            category: String(form.get("category")),
            description: String(form.get("description")),
            delivery: String(form.get("delivery")),
            minimum: Number(form.get("minimum")),
            deliveryFee: Number(form.get("deliveryFee")),
          });
          setAdding(false);
        } catch (error) {
          setError(error instanceof Error ? error.message : "Could not save supplier.");
        }
      }}>
        <div className="form-grid">
          <Field label="Supplier name" name="name" required />
          <Field label="Category" name="category" defaultValue="Groceries" required />
          <Field label="Notes" name="description" />
          <Field label="Delivery terms" name="delivery" />
          <Field label="Minimum order (KES)" name="minimum" type="number" min={0} step="0.01" defaultValue={0} required />
          <Field label="Delivery fee (KES)" name="deliveryFee" type="number" min={0} step="0.01" defaultValue={0} required />
        </div>
        <div className="button-row">
          <Button type="submit" disabled={store.busy}>Save supplier</Button>
          <Button variant="secondary" onClick={() => setAdding(false)}>Cancel</Button>
        </div>
      </form></section>}
      <div className="supplier-intro">
        <div>
          <Badge>
            <T>FIND YOUR NEXT SUPPLY PARTNER</T>
          </Badge>
          <h2>
            <T>Familiar essentials.</T>
            <br />
            <T>Fresh possibilities.</T>
          </h2>
          <p>
            <T>Discover a simpler way to keep your business stocked.</T>
          </p>
        </div>
        <Image
          src="/images/features.webp"
          alt="Everyday retail products and business tools"
          width={1024}
          height={1024}
        />
      </div>
      <div className="table-toolbar standalone-toolbar">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search suppliers…"
        />
        <Tabs
          items={["All suppliers", ...categories.filter((category) => category !== "All suppliers")]}
          value={filter}
          onChange={setFilter}
        />
      </div>
      <div className="supplier-grid">
        <T>
          {rows.map((s) => (
            <article className="panel supplier-card" key={s.id}>
              <div className="supplier-card-top">
                <Avatar name={s.initial} color={s.color} />
                <Badge tone="gray">
                  <T>Your supplier</T>
                </Badge>
              </div>
              <h2>
                <T>{s.name}</T>
              </h2>
              <span className="supplier-location"><T>{s.category}</T></span>
              <p>
                <T>{s.description}</T>
              </p>
              <div className="supplier-meta">
                <span>
                  <Truck size={14} />
                  <T>{s.delivery}</T>
                </span>
                <span>
                  <T>Min. KES</T> <T>{money(s.minimum)}</T>
                </span>
              </div>
              <Button
                href={`/dashboard/suppliers/${s.id}`}
                variant="secondary"
                arrow
              >
                <T>View supplier</T>
              </Button>
            </article>
          ))}
        </T>
      </div>

      <T>
        {!rows.length && (
          <EmptyState
            icon={Truck}
            title="No supplier matches yet."
            description="Try another name or category."
          />
        )}
      </T>

      <p className="quiet-note">
        <T>
          Supplier details and quotes are entered by your business. Contact the supplier to confirm prices and place an external order.
        </T>
      </p>
    </>
  );
}

export function SupplierDetailPage({ id }: { id: string }) {
  const { state, store } = useDemo();
  const supplier = state.suppliers?.find((s) => s.id === id);
  const canManage = ["Owner", "Manager"].includes(store.workspace?.role ?? "");
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [filter, setFilter] = useState("All");
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<Order | null>(null);
  const [orderError, setOrderError] = useState("");
  const toast = useToast();
  if (!supplier) return <EmptyState icon={Truck} title="Supplier not found" description="Add your own suppliers to prepare purchase orders." />;
  const stockItems = state.products.filter((product) => !product.components?.length);
  const categories = [...new Set(stockItems.map((product) => product.category))].sort();
  const products = stockItems.filter((product) => filter === "All" || product.category === filter);
  const quotes = supplier.quotes;
  const deliveryFee = supplier.deliveryFee ?? 0;
  const unitCost = (product: (typeof products)[number]) => quotes?.[product.id] ?? product.cost;
  const lines = stockItems.filter((product) => quantities[product.id] > 0).map((product) => ({
    product,
    productId: product.id,
    quantity: quantities[product.id],
    cost: unitCost(product),
  }));
  const subtotal = lines.reduce((sum, line) => sum + Math.round(line.cost * 100) * line.quantity, 0) / 100;
  const canReview = canManage && lines.length > 0 && subtotal >= supplier.minimum;

  function change(id: number, n: number) {
    setQuantities((q) => ({
      ...q,
      [id]: Math.max(0, Math.min(10000, (q[id] ?? 0) + n)),
    }));
  }
  function review() {
    setCreated(null);
    setOrderError("");
    setOpen(true);
  }

  async function create() {
    if (!supplier || !canReview || store.busy) return;
    setOrderError("");
    try {
      const order = await store.createOrder(
        supplier.name,
        lines.map(({ productId, quantity, cost }) => ({ productId, quantity, cost })),
        deliveryFee,
      );
      setCreated(order);
      setQuantities({});
    } catch (error) {
      setOrderError(error instanceof Error ? error.message : "Could not save this purchase order.");
    }
  }

  return (
    <>
      <Link href="/dashboard/suppliers" className="back-link">
        <ArrowLeft size={15} />
        <T>Back to suppliers</T>
      </Link>
      <div className="supplier-detail-hero">
        <Avatar name={supplier.initial} color={supplier.color} />
        <div>
          <h1>
            <T>{supplier.name}</T>
          </h1>
          <p><T>{supplier.category}</T></p>
        </div>
        {canManage && <Button
          variant="white"
          icon={ShoppingCart}
          disabled={!canReview}
          onClick={review}
        >
          <T>Review order ·</T> <T>{lines.length}</T>
        </Button>}
      </div>
      {canManage && (
        <section className="panel settings-panel supplier-editor">
          <h2>Record a supplier quote</h2>
          <p>Orders use the recorded product cost where you have no supplier quote.</p>
          <form className="workspace-stack" onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            try {
              await store.saveRecord({
                type: "supplierQuote",
                id,
                productId: Number(form.get("product")),
                cost: Number(form.get("cost")),
              });
              toast("Quote saved.");
            } catch (failure) {
              toast(failure instanceof Error ? failure.message : "Quote could not be saved.", "info");
            }
          }}>
            <div className="form-grid">
              <SelectField label="Product" name="product" required disabled={!stockItems.length}>
                {stockItems.map((product) => (
                  <option key={product.id} value={product.id}>{product.name}</option>
                ))}
              </SelectField>
              <Field label="Quoted unit cost (KES)" name="cost" type="number" min={0} step="0.01" required />
            </div>
            <Button type="submit" disabled={!stockItems.length || store.busy}>Save quote</Button>
          </form>
        </section>
      )}
      <div className="procurement-layout">
        <section className="panel">
          <div className="panel-heading">
            <h2>
              <T>Products for purchase orders</T>
            </h2>
            <Tabs
              items={["All", ...categories.filter((category) => category !== "All")]}
              value={filter}
              onChange={setFilter}
            />
          </div>
          <div className="supplier-catalog">
            <T>
              {products.map((p) => (
                <div className="supplier-product-row" key={p.id}>
                  <ProductArt art={p.art} name={p.name} />
                  <div>
                    <strong>
                      <T>{p.name}</T>
                    </strong>
                    <small>
                      <T>{p.size}</T> <T>·</T> <T>{p.category}</T>
                    </small>
                    <span>
                      <T>KES</T> <T>{money(unitCost(p))}</T> <T> </T>
                      <small>
                        <T>per unit</T>
                      </small>
                    </span>
                  </div>
                  {canManage && <div className="quantity-control">
                    <LocalButton
                      onClick={() => change(p.id, -1)}
                      aria-label={`Order one less ${p.name}`}
                      disabled={!quantities[p.id]}
                    >
                      <Minus size={14} />
                    </LocalButton>
                    <span>
                      <T>{quantities[p.id] ?? 0}</T>
                    </span>
                    <LocalButton
                      onClick={() => change(p.id, 1)}
                      aria-label={`Order ${p.name}`}
                      disabled={(quantities[p.id] ?? 0) >= 10000}
                    >
                      <Plus size={14} />
                    </LocalButton>
                  </div>}
                </div>
              ))}
            </T>
          </div>
          {!products.length && <EmptyState icon={Package} title="No products to order" description="Add individual stock items in Inventory to use them on purchase orders." />}
        </section>
        <aside className="panel supplier-about">
          <h2>
            <T>A little about your supplier.</T>
          </h2>
          <p>
            <T>{supplier.description}</T>
          </p>
          <CheckList
            items={[
              ...(supplier.delivery ? [supplier.delivery] : []),
              `Minimum goods order: KES ${money(supplier.minimum)}`,
              `Delivery fee: KES ${money(deliveryFee)}`,
              "Purchase orders are private business records",
            ]}
          />
          {canManage && <><div className="order-preview">
            <span>
              <T>Your goods subtotal</T>
            </span>
            <strong>
              <T>KES</T> <T>{money(subtotal)}</T>
            </strong>
          </div>
          <Button
            disabled={!canReview}
            onClick={review}
            arrow
          >
            <T>Review your order</T>
          </Button>

          <T>
            {subtotal > 0 && subtotal < supplier.minimum && (
              <p className="quiet-note text-amber">
                <T>Add KES</T> <T>{money(supplier.minimum - subtotal)}</T>{" "}
                <T>to meet the minimum order.</T>
              </p>
            )}
          </T></>}
        </aside>
      </div>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={created ? "Purchase order saved" : "Review purchase order"}
        description={
          created
            ? `Draft #${created.id} · ${supplier.name}`
            : supplier.name
        }
      >
        <T>
          {created ? (
            <div className="success-state">
              <CheckCircle2 size={42} />
              <p>
                <T>
                  Send the order to your supplier separately. Mark it received when the goods arrive to update branch stock.
                </T>
              </p>
              <Button href="/dashboard/orders" arrow>
                <T>View purchase orders</T>
              </Button>
            </div>
          ) : (
            <>
              <div className="order-lines">
                <T>
                  {lines.map(({ product, productId, quantity, cost }) => (
                    <div key={productId}>
                      <ProductArt art={product.art} name={product.name} small />
                      <span>
                        <T>{product.name}</T>
                        <small>
                          <T>{quantity}</T> <T>× KES</T>{" "}
                          <T>{money(cost)}</T>
                        </small>
                      </span>
                      <strong>
                        <T>KES</T> <T>{money(cost * quantity)}</T>
                      </strong>
                    </div>
                  ))}
                </T>
              </div>
              <div className="cart-summary">
                <div>
                  <span>
                    <T>Subtotal</T>
                  </span>
                  <strong>
                    <T>KES</T> <T>{money(subtotal)}</T>
                  </strong>
                </div>
                <div>
                  <span>
                    <T>Delivery</T>
                  </span>
                  <span>
                    <T>KES</T> <T>{money(deliveryFee)}</T>
                  </span>
                </div>
                <div className="cart-total">
                  <span>
                    <T>Total</T>
                  </span>
                  <strong>
                    <T>KES</T> <T>{money(subtotal + deliveryFee)}</T>
                  </strong>
                </div>
              </div>
              <p className="quiet-note">
                <T>No payment is collected and no supplier is contacted.</T>
              </p>
              {orderError && <p className="operation-error" role="alert">{orderError}</p>}
              <div className="modal-actions">
                <Button
                  disabled={!canReview || store.busy}
                  onClick={create}
                >
                  <T>Save purchase order</T>
                </Button>
              </div>
            </>
          )}
        </T>
      </Modal>
    </>
  );
}

export function OrdersPage() {
  const { state, store } = useDemo();
  const [filter, setFilter] = useState("Draft");
  const [selected, setSelected] = useState<Order | null>(null);
  const toast = useToast();
  const branchOrders = state.orders.filter(
    (o) => (o.branch ?? "main") === state.operations.activeBranch,
  );
  const rows = branchOrders.filter(
    (o) => filter === "All orders" || o.status === filter,
  );
  const current = selected
    ? branchOrders.find((o) => o.id === selected.id)
    : null;
  return (
    <>
      <PageHeading
        eyebrow="YOUR NEXT SHELF STARTS HERE"
        title="Purchase orders"
        description="A little planning today. A well-stocked shop tomorrow."
      >
        <Button
          variant="secondary"
          icon={ArrowDownToLine}
          onClick={() =>
            downloadCSV(
              "purchase-orders.csv",
              ["Order", "Supplier", "Date", "Status", "KES"],
              rows.map((o) => [o.id, o.supplier, o.date, o.status, o.amount]),
            )
          }
        >
          <T>Export</T>
        </Button>
        <Button href="/dashboard/suppliers" icon={Plus}>
          <T>Create order</T>
        </Button>
      </PageHeading>
      <div className="stats-grid three-stats">
        <StatCard
          label="All purchase orders"
          value={String(branchOrders.length)}
          icon={ShoppingCart}
        />
        <StatCard
          label="Draft orders"
          value={String(
            branchOrders.filter((o) => o.status === "Draft").length,
          )}
          tone="amber"
          icon={Package}
        />
        <StatCard
          label="Received into stock"
          value={String(
            branchOrders.filter((o) => o.status === "Received").length,
          )}
          tone="blue"
          icon={CheckCircle2}
        />
      </div>
      <section className="panel">
        <div className="table-toolbar">
          <h2>
            <T>Your supply, in sight.</T>
          </h2>
          <Tabs
            items={["All orders", "Draft", "Received"]}
            value={filter}
            onChange={setFilter}
          />
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>
                  <T>Order</T>
                </th>
                <th>
                  <T>Supplier</T>
                </th>
                <th>
                  <T>Date</T>
                </th>
                <th>
                  <T>Products</T>
                </th>
                <th>
                  <T>Status</T>
                </th>
                <th>
                  <T>Total</T>
                </th>
                <th />
              </tr>
            </thead>
            <tbody>
              <T>
                {rows.map((o) => (
                  <tr key={o.id}>
                    <td className="strong">
                      <T>PO-</T> <T>{o.id}</T>
                    </td>
                    <td>
                      <T>{o.supplier}</T>
                    </td>
                    <td>
                      <T>{o.date}</T>
                    </td>
                    <td>
                      <T>{o.items.length}</T>
                    </td>
                    <td>
                      <Badge tone={o.status === "Received" ? "green" : "amber"}>
                        <T>{o.status}</T>
                      </Badge>
                    </td>
                    <td className="strong">
                      <T>KES</T> <T>{money(o.amount)}</T>
                    </td>
                    <td>
                      <LocalButton
                        className="text-button"
                        onClick={() => setSelected(o)}
                      >
                        <T>View order</T>
                      </LocalButton>
                    </td>
                  </tr>
                ))}
              </T>
            </tbody>
          </table>
        </div>

        <T>
          {!rows.length && (
            <EmptyState
              icon={ShoppingCart}
              title={branchOrders.length ? "No purchase orders match this view" : "No purchase orders for this branch"}
              description="Choose another status or prepare an order with a supplier."
            >
              <Button href="/dashboard/suppliers" arrow>
                <T>Find a supplier</T>
              </Button>
            </EmptyState>
          )}
        </T>

        <div className="table-foot">
          <T>Internal purchase orders · Send to the supplier separately</T>
        </div>
      </section>
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={`Purchase order #${current?.id ?? ""}`}
        description={`${current?.supplier ?? ""} · ${current?.date ?? ""}`}
      >
        <T>
          {current && (
            <>
              <Badge tone={current.status === "Received" ? "green" : "amber"}>
                <T>{current.status}</T>
              </Badge>
              <div className="order-lines">
                <T>
                  {current.items.map((i) => {
                    const p = state.products.find((p) => p.id === i.productId);
                    return (
                      <div key={i.productId}>
                        <ProductArt
                          art={p?.art ?? 0}
                          name={p?.name ?? "Product"}
                          small
                        />
                        <span>
                          <T>{p?.name ?? "Product"}</T>
                          <small>
                            <T>{i.quantity}</T> <T>× KES</T>{" "}
                            <T>{money(i.cost)}</T>
                          </small>
                        </span>
                        <strong>
                          <T>KES</T> <T>{money(i.quantity * i.cost)}</T>
                        </strong>
                      </div>
                    );
                  })}
                </T>
              </div>
              <div className="cart-summary">
                <div>
                  <span>
                    <T>Delivery</T>
                  </span>
                  <span>
                    <T>KES</T> <T>{money(current.deliveryFee ?? Math.max(0, Math.round((current.amount - current.items.reduce((total, item) => total + item.cost * item.quantity, 0)) * 100) / 100))}</T>
                  </span>
                </div>
                <div className="cart-total">
                  <span>
                    <T>Total</T>
                  </span>
                  <strong>
                    <T>KES</T> <T>{money(current.amount)}</T>
                  </strong>
                </div>
              </div>

              <T>
                {current.status === "Draft" ? (
                  <>
                    <p className="quiet-note">
                      <T>
                        Receiving this order adds its quantities to your branch inventory.
                      </T>
                    </p>
                    <div className="modal-actions">
                      <Button
                        icon={CheckCircle2}
                        onClick={async () => {
 try {

                          await store.receiveOrder(current.id);
                          toast(
                            "Goods received. Shared stock updated.",
                          );
                        
 } catch { /* The shared connection banner retains the server error and retry action. */ }
}}
                      >
                        <T>Receive goods</T>
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="inline-note">
                    <CheckCircle2 size={17} />
                    <T>These goods have been added to your branch inventory.</T>
                  </p>
                )}
              </T>
            </>
          )}
        </T>
      </Modal>
    </>
  );
}
