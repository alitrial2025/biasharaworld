"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Heart,
  LayoutGrid,
  MapPin,
  Package,
  Search,
  Sparkles,
  Store,
  Truck,
  X,
} from "lucide-react";
import { industryFor } from "@/lib/industries";
import { useDemo } from "@/lib/store";
import { storefrontPalettes } from "@/lib/storefront";
import { LocalInput, T } from "./locale";
import { SaveShop, useSavedShops } from "./shop-actions";

const filters = [
  ["all", "All shops", LayoutGrid],
  ["products", "Products", Package],
  ["services", "Services", Sparkles],
  ["pickup", "Pickup", MapPin],
  ["delivery", "Delivery", Truck],
] as const;

type Listing = {
  username: string;
  name: string;
  headline: string;
  fulfillment: "pickup" | "delivery";
  image: string;
  palette: string;
  products: number;
  services: number;
  product: { id: number; name: string } | null;
};

function ListingCard({ shop }: { shop: Listing }) {
  const palette =
    storefrontPalettes.find((p) => p.id === shop.palette) ??
    storefrontPalettes[0];
  const path = "/" + shop.username;
  return (
    <article className="shop-listing">
      <div
        className="listing-art"
        style={{ backgroundColor: palette.ink, color: palette.wash }}
      >
        <Store size={72} strokeWidth={1.2} />
        {shop.image && (
          // Merchant-hosted HTTPS and uploaded images use the same policy as the storefront.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={shop.image}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(event) => {
              event.currentTarget.hidden = true;
            }}
          />
        )}
        <SaveShop username={shop.username} />
        <span>
          {shop.fulfillment === "pickup" ? (
            <>
              <MapPin size={15} />
              <T>Pickup</T>
            </>
          ) : (
            <>
              <Truck size={16} />
              <T>Delivery</T>
            </>
          )}
        </span>
      </div>
      <div className="listing-copy">
        <small>@{shop.username}</small>
        <h3>
          <Link href={path}>
            {shop.name}
            <ArrowUpRight size={21} />
          </Link>
        </h3>
        {shop.headline && <p>{shop.headline}</p>}
        {shop.product ? (
          <Link
            className="listing-match"
            href={path + "?product=" + shop.product.id}
          >
            <Package size={16} />
            {shop.product.name}
            <ArrowRight size={16} />
          </Link>
        ) : (
          <div className="listing-counts">
            {shop.products > 0 && (
              <span>
                {shop.products}{" "}
                <T>{shop.products === 1 ? "product" : "products"}</T>
              </span>
            )}
            {shop.services > 0 && (
              <span>
                {shop.services}{" "}
                <T>{shop.services === 1 ? "service" : "services"}</T>
              </span>
            )}
            {!shop.services && !shop.products && <T>Visit shop</T>}
          </div>
        )}
      </div>
    </article>
  );
}

function Listings({
  params,
  emptySaved,
  reset,
  filtered,
}: {
  params: string;
  emptySaved: boolean;
  reset: () => void;
  filtered: boolean;
}) {
  const [shops, setShops] = useState<Listing[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [after, setAfter] = useState("");
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (emptySaved) return;
    const controller = new AbortController();
    const data = new URLSearchParams(params);
    if (after) data.set("after", after);
    const timer = setTimeout(
      async () => {
        try {
          const response = await fetch("/api/shops?" + data, {
            signal: controller.signal,
            cache: "no-store",
          });
          if (!response.ok) throw new Error();
          const page = await response.json();
          if (controller.signal.aborted) return;
          setShops((previous) => [...previous, ...page.shops]);
          setNext(page.next);
          setStatus("ready");
        } catch {
          if (!controller.signal.aborted) setStatus("error");
        }
      },
      data.has("q") && !after ? 260 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [params, after, retry, emptySaved]);

  if (emptySaved || (status === "ready" && !shops.length)) {
    return (
      <section className="directory-empty" role="status">
        {emptySaved ? <Heart /> : filtered ? <Search /> : <Store />}
        <h2>
          <T>
            {emptySaved
              ? "No saved shops yet"
              : filtered
                ? "No matching shops"
                : "No shops published yet"}
          </T>
        </h2>
        <p>
          <T>
            {emptySaved
              ? "Tap the heart on a shop to keep it here."
              : filtered
                ? "Try a different search or clear your filters."
                : "New shops will appear here when merchants publish them."}
          </T>
        </p>
        {filtered && (
          <button onClick={reset}>
            <T>Browse all shops</T>
            <ArrowRight size={16} />
          </button>
        )}
      </section>
    );
  }
  return (
    <>
      <div className="directory-grid">
        {shops.map((shop) => (
          <ListingCard key={shop.username} shop={shop} />
        ))}
      </div>
      {status === "loading" ? (
        <p className="directory-feedback" role="status">
          <T>Loading shops…</T>
        </p>
      ) : status === "error" ? (
        <div className="directory-feedback" role="alert">
          <T>Could not load shops.</T>
          <button
            onClick={() => {
              setStatus("loading");
              setRetry(retry + 1);
            }}
          >
            <T>Retry</T>
          </button>
        </div>
      ) : (
        next && (
          <button
            className="directory-more"
            onClick={() => {
              setAfter(next);
              setStatus("loading");
            }}
          >
            <T>Load more shops</T>
          </button>
        )
      )}
    </>
  );
}

export function ShopDirectory({
  search,
  filter,
  saved,
}: {
  search: string;
  filter?: string;
  saved: boolean;
}) {
  const { store, state } = useDemo();
  const swahili = state.operations.preferences.language === "sw";
  const names = useSavedShops();
  const [q, setQuery] = useState(search);
  const [facet, setFacet] = useState(
    filters.find(([id]) => id === filter)?.[0] ?? "all",
  );
  const [onlySaved, setOnlySaved] = useState(saved);
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  if (facet !== "all") params.set("filter", facet);
  if (onlySaved) params.set("saved", "1");
  const url = params.size ? "/shops?" + params : "/shops";
  useEffect(() => {
    window.history.replaceState(null, "", url);
  }, [url]);
  if (onlySaved) params.set("saved", names.join(","));
  function reset() {
    setQuery("");
    setFacet("all");
    setOnlySaved(false);
  }
  return (
    <div className="container shop-directory">
      <section className="directory-hero">
        <div className="directory-photo" aria-hidden="true" />
        <div className="directory-copy">
          <span>
            <BadgeCheck size={18} />
            <T>Verified merchants</T>
          </span>
          <h1>
            {swahili ? "Nunua" : "Shop"}{" "}
            <em>{swahili ? "karibu." : "local."}</em>
          </h1>
          <div className="directory-search" role="search">
            <Search size={23} />
            <LocalInput
              aria-label="Search shops"
              placeholder="Search shops, products or services"
              type="search"
              maxLength={100}
              value={q}
              onChange={(event) => setQuery(event.target.value)}
            />
            {q && (
              <button
                onClick={() => setQuery("")}
                aria-label={swahili ? "Futa utafutaji" : "Clear search"}
              >
                <X size={20} />
              </button>
            )}
          </div>
        </div>
        <div className="directory-seal" aria-hidden="true">
          <Store size={44} strokeWidth={1.65} />
        </div>
      </section>
      <div className="directory-tools">
        <div className="directory-facets">
          {filters.map(([id, label, Icon]) => (
            <button
              key={id}
              aria-pressed={facet === id}
              onClick={() => setFacet(id)}
            >
              <Icon size={17} />
              <T>{label}</T>
            </button>
          ))}
        </div>
        <button
          className="directory-saved"
          aria-pressed={onlySaved}
          onClick={() => setOnlySaved(!onlySaved)}
        >
          <Heart size={18} fill={onlySaved ? "currentColor" : "none"} />
          <T>Saved</T>
          {names.length > 0 && <span>{names.length}</span>}
        </button>
      </div>
      {onlySaved && (
        <p className="directory-note">
          <T>Saved in this browser</T>
        </p>
      )}
      <Listings
        key={params.toString()}
        params={params.toString()}
        emptySaved={onlySaved && !names.length}
        reset={reset}
        filtered={params.size > 0}
      />
      {(!store.workspace ||
        (store.workspace.role === "Owner" &&
          industryFor(state.profile.type, store.workspace?.siteKind).siteKind === "shop")) && (
        <aside className="directory-sell">
          <div>
            <h2>
              <T>Bring your shop online.</T>
            </h2>
            <p>
              <T>Publish a storefront and take orders with BiasharaOS.</T>
            </p>
          </div>
          <Link
            href={store.authenticated ? "/dashboard/online-shop" : "/signup"}
          >
            <T>{store.authenticated ? "Open Shop builder" : "Create a shop"}</T>
            <ArrowUpRight size={19} />
          </Link>
        </aside>
      )}
    </div>
  );
}
