"use client";
import { T } from "@/components/locale";
import { useState, type ReactNode } from "react";
import {
  Barcode,
  BookOpen,
  Boxes,
  ClipboardCheck,
  CreditCard,
  Gift,
  Globe,
  Layers,
  MapPin,
  PackageSearch,
  Pause,
  Percent,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShoppingBag,
  Truck,
  Wallet,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { useToast } from "@/components/ui";
import { useDemo } from "@/lib/store";
import type { Action } from "@/lib/operations";

export const features: {
  id: number;
  slug: string;
  title: string;
  description: string;
  icon: LucideIcon;
  group: string;
  tone: string;
}[] = [
  {
    id: 1,
    slug: "scanner",
    title: "Barcode scanner",
    description: "Find products by barcode and print shelf labels.",
    icon: Barcode,
    group: "Selling",
    tone: "green",
  },
  {
    id: 2,
    slug: "baskets",
    title: "Held baskets",
    description: "Save a basket and resume checkout later.",
    icon: Pause,
    group: "Selling",
    tone: "amber",
  },
  {
    id: 3,
    slug: "promotions",
    title: "Offers & discounts",
    description: "Set discount amounts and dates.",
    icon: Percent,
    group: "Selling",
    tone: "red",
  },
  {
    id: 4,
    slug: "split-payments",
    title: "Split payments",
    description: "Record one sale with multiple payment methods.",
    icon: CreditCard,
    group: "Selling",
    tone: "blue",
  },
  {
    id: 5,
    slug: "returns",
    title: "Returns & refunds",
    description: "Find a receipt and record returned items.",
    icon: RotateCcw,
    group: "Selling",
    tone: "red",
  },
  {
    id: 6,
    slug: "documents",
    title: "Quotes & invoices",
    description: "Prepare quotes and track unpaid invoices.",
    icon: BookOpen,
    group: "Selling",
    tone: "blue",
  },
  {
    id: 7,
    slug: "register",
    title: "Daily cash register",
    description: "Set the opening float and reconcile cash at closing.",
    icon: Wallet,
    group: "Selling",
    tone: "amber",
  },
  {
    id: 8,
    slug: "stocktakes",
    title: "Stocktaking",
    description: "Compare physical counts with recorded stock.",
    icon: ClipboardCheck,
    group: "Stock",
    tone: "green",
  },
  {
    id: 9,
    slug: "expiry",
    title: "Batches & expiry",
    description: "Track batch quantities and expiry dates.",
    icon: PackageSearch,
    group: "Stock",
    tone: "amber",
  },
  {
    id: 10,
    slug: "variants",
    title: "Variants & bundles",
    description: "Group product options or sell items together.",
    icon: Layers,
    group: "Stock",
    tone: "purple",
  },
  {
    id: 11,
    slug: "movements",
    title: "Stock movements",
    description: "Review stock changes by product and branch.",
    icon: RefreshCw,
    group: "Stock",
    tone: "blue",
  },
  {
    id: 12,
    slug: "transfers",
    title: "Branch transfers",
    description: "Send and receive stock between branches.",
    icon: Warehouse,
    group: "Stock",
    tone: "green",
  },
  {
    id: 13,
    slug: "compare",
    title: "Compare suppliers",
    description: "Compare quotes, minimum orders and delivery fees.",
    icon: Boxes,
    group: "Growth",
    tone: "amber",
  },
  {
    id: 14,
    slug: "deliveries",
    title: "Customer deliveries",
    description: "Track orders from packing to delivery.",
    icon: Truck,
    group: "Growth",
    tone: "green",
  },
  {
    id: 15,
    slug: "loyalty",
    title: "Customer loyalty",
    description: "Set rewards and review customer points.",
    icon: Gift,
    group: "Growth",
    tone: "purple",
  },
  {
    id: 16,
    slug: "branches",
    title: "Your branches",
    description: "Switch locations and review branch totals.",
    icon: MapPin,
    group: "Growth",
    tone: "blue",
  },
  {
    id: 17,
    slug: "online-shop",
    title: "Your online shop",
    description: "Choose which products customers can order online.",
    icon: ShoppingBag,
    group: "Growth",
    tone: "green",
  },
  {
    id: 18,
    slug: "customer-portal",
    title: "Customer portal",
    description: "Review orders, invoices and balances by customer.",
    icon: Globe,
    group: "Growth",
    tone: "blue",
  },
  {
    id: 19,
    slug: "sync",
    title: "Connection & saved work",
    description: "Check connection status and review pending changes.",
    icon: RefreshCw,
    group: "Your space",
    tone: "amber",
  },
  {
    id: 20,
    slug: "preferences",
    title: "Language & appearance",
    description: "Change the language, theme and text size.",
    icon: Settings2,
    group: "Your space",
    tone: "purple",
  },
];
export function useOperations() {
  const { state, store } = useDemo();
  const [error, setError] = useState("");
  const toast = useToast();
  async function act(action: Action, quiet = false) {
    try {
      const result = await store.command(action);
      setError("");
      if (!quiet) toast(result.message);
      return result;
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Please review this action.";
      setError(message);
      toast(message, "info");
      return undefined;
    }
  }
  return {
    state,
    op: state.operations,
    store,
    act,
    error,
    clearError: () => setError(""),
  };
}
export function OperationError({ message }: { message: string }) {
  return message ? (
    <div className="operation-error" role="alert">
      <T>{message}</T>
    </div>
  ) : null;
}
export function ToolPanel({
  title,
  description,
  children,
  action,
}: {
  title?: string;
  description?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="panel tool-panel">
      <T>
        {title && (
          <div className="panel-heading">
            <div>
              <h2>
                <T>{title}</T>
              </h2>

              <T>
                {description && (
                  <p>
                    <T>{description}</T>
                  </p>
                )}
              </T>
            </div>
            <T>{action}</T>
          </div>
        )}
      </T>

      <div className="tool-panel-content">
        <T>{children}</T>
      </div>
    </section>
  );
}
