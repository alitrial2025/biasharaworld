"use client";
import { T, LocalButton } from "@/components/locale";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  ChevronDown,
  CircleHelp,
  HeartHandshake,
  Menu,
  Package,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Users,
  X,
} from "lucide-react";
import { Brand, Button } from "@/components/ui";
import { useDemo } from "@/lib/store";
import type { ComponentProps } from "react";

const menus = {
  Product: [
    {
      href: "/features",
      icon: ShoppingBag,
      title: "Product overview",
      text: "Sales, stock, money and more",
    },
    {
      href: "/features#insights",
      icon: Sparkles,
      title: "Business insights",
      text: "Sales trends and reports",
    },
    {
      href: "/download",
      icon: Smartphone,
      title: "Web + Android",
      text: "Compare your options",
    },
  ],
  Solutions: [
    {
      href: "/solutions/retail",
      icon: Store,
      title: "Retail shops & dukas",
      text: "Checkout and customer balances",
    },
    {
      href: "/solutions/minimarkets",
      icon: ShoppingBag,
      title: "Mini markets",
      text: "Keep busy shelves in sync",
    },
    {
      href: "/solutions/wholesale",
      icon: Package,
      title: "Wholesalers",
      text: "Purchase orders and bulk sales",
    },
    {
      href: "/solutions/services",
      icon: Users,
      title: "Service businesses",
      text: "Services and bookings",
    },
  ],
  Resources: [
    {
      href: "/resources",
      icon: BookOpen,
      title: "The business notebook",
      text: "Practical ideas, simply explained",
    },
    {
      href: "/help",
      icon: CircleHelp,
      title: "Help centre",
      text: "Guides and common questions",
    },
    {
      href: "/about",
      icon: HeartHandshake,
      title: "Why BiasharaOS",
      text: "Our story",
    },
    {
      href: "/contact",
      icon: BarChart3,
      title: "Talk to us",
      text: "Tell us about your business",
    },
  ],
};

function useWorkspaceEntry() {
  const { store } = useDemo();
  const authenticated = store.authenticated;
  const setup =
    authenticated && store.ready && !store.workspace && !store.error;
  return {
    store,
    authenticated,
    href: setup ? "/onboarding" : "/dashboard",
    label: setup ? "Finish setup" : "Open workspace",
  };
}

export function WorkspaceCTA({
  signedOutLabel = "Get started",
  signedOutHref = "/signup",
  industry,
  ...props
}: Omit<ComponentProps<typeof Button>, "href" | "children"> & {
  signedOutLabel?: string;
  signedOutHref?: string;
  industry?: string;
}) {
  const entry = useWorkspaceEntry();
  return (
    <Button
      {...props}
      href={
        entry.authenticated
          ? entry.href === "/onboarding" && industry
            ? "/onboarding?industry=" + encodeURIComponent(industry)
            : entry.href
          : signedOutHref
      }
    >
      <T>{entry.authenticated ? entry.label : signedOutLabel}</T>
    </Button>
  );
}

export function SiteHeader() {
  const entry = useWorkspaceEntry();
  const [open, setOpen] = useState<string | null>(null);
  const [mobile, setMobile] = useState(false);
  const [sessionError, setSessionError] = useState("");
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    function close(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) {
        setOpen(null);
        setMobile(false);
      }
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(null);
        setMobile(false);
      }
    }
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  async function signOut() {
    setSessionError("");
    try {
      await entry.store.signOut();
      setMobile(false);
    } catch (error) {
      setSessionError(
        error instanceof Error
          ? error.message
          : "Could not sign out. Please try again.",
      );
    }
  }
  const signOutButton = (
    <LocalButton
      className="nav-link site-signout"
      onClick={() => void signOut()}
    >
      <T>Sign out</T>
    </LocalButton>
  );

  return (
    <header className="site-header" ref={ref}>
      <div className="container nav-inner">
        <Brand />
        <nav
          className={`site-nav ${mobile ? "mobile-open" : ""}`}
          aria-label="Main navigation"
        >
          <T>
            {Object.entries(menus).map(([label, items]) => (
              <div className="nav-dropdown" key={label}>
                <LocalButton
                  className={open === label ? "nav-link active" : "nav-link"}
                  onClick={() => setOpen(open === label ? null : label)}
                  aria-expanded={open === label}
                >
                  <T>{label}</T>
                  <ChevronDown size={13} />
                </LocalButton>

                <T>
                  {open === label && (
                    <div className="dropdown-panel">
                      <T>
                        {items.map((item) => (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => {
                              setOpen(null);
                              setMobile(false);
                            }}
                          >
                            <span className="dropdown-icon">
                              <item.icon size={19} />
                            </span>
                            <span>
                              <strong>
                                <T>{item.title}</T>
                              </strong>
                              <small>
                                <T>{item.text}</T>
                              </small>
                            </span>
                            <ArrowRight size={14} />
                          </Link>
                        ))}
                      </T>
                    </div>
                  )}
                </T>
              </div>
            ))}
          </T>

          <Link
            href="/shops"
            className="nav-link"
            onClick={() => {
              setOpen(null);
              setMobile(false);
            }}
          >
            <T>Shops</T>
          </Link>
          <Link
            href="/pricing"
            className="nav-link"
            onClick={() => setMobile(false)}
          >
            <T>Pricing</T>
          </Link>
          <div className="mobile-auth">
            {entry.authenticated ? (
              signOutButton
            ) : (
              <Button href="/login" variant="secondary">
                <T>Log in</T>
              </Button>
            )}
            <WorkspaceCTA arrow />
          </div>
        </nav>
        <div className="nav-auth">
          {entry.authenticated ? (
            signOutButton
          ) : (
            <Link href="/login">
              <T>Log in</T>
            </Link>
          )}
          <WorkspaceCTA size="small" arrow />
        </div>
        <LocalButton
          className="mobile-menu icon-button"
          aria-label={mobile ? "Close menu" : "Open menu"}
          aria-expanded={mobile}
          onClick={() => {
            setMobile(!mobile);
            setOpen(null);
          }}
        >
          <T>{mobile ? <X size={23} /> : <Menu size={23} />}</T>
        </LocalButton>
      </div>
      {sessionError && (
        <div role="alert" className="operation-error site-session-error">
          {sessionError}
        </div>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-top">
          <div className="footer-brand">
            <Brand />
            <p>
              <T>Sales, stock and accounts</T>
              <br />
              <T>for Kenyan businesses.</T>
            </p>
          </div>

          <T>
            {[
              [
                "Product",
                ["Features", "/features"],
                ["Shops", "/shops"],
                ["Pricing", "/pricing"],
                ["Web workspace", "/dashboard"],
                ["Android app", "/download"],
              ],
              [
                "Your business",
                ["Retail shops", "/solutions/retail"],
                ["Mini markets", "/solutions/minimarkets"],
                ["Wholesalers", "/solutions/wholesale"],
                ["Services", "/solutions/services"],
              ],
              [
                "Get to know us",
                ["About BiasharaOS", "/about"],
                ["Business notebook", "/resources"],
                ["Help centre", "/help"],
                ["Contact", "/contact"],
              ],
            ].map(([title, ...links]) => (
              <div className="footer-links" key={title as string}>
                <h3>
                  <T>{title}</T>
                </h3>

                <T>
                  {(links as string[][]).map(([label, href]) => (
                    <Link key={href} href={href}>
                      <T>{label}</T>
                    </Link>
                  ))}
                </T>
              </div>
            ))}
          </T>
        </div>
        <div className="footer-bottom">
          <span>
            <T>©</T> <T>{new Date().getFullYear()}</T> <T>BiasharaOS</T>
          </span>
          <div>
            <Link href="/privacy">
              <T>Privacy</T>
            </Link>
            <Link href="/terms">
              <T>Terms</T>
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

export function CTABanner({
  title = "Set up your business",
  text = "Create an account, add your products and record your first sale.",
}: {
  title?: string;
  text?: string;
}) {
  return (
    <section className="cta-section container">
      <div className="cta-banner">
        <div>
          <h2>
            <T>{title}</T>
          </h2>
          <p>
            <T>{text}</T>
          </p>
        </div>
        <div>
          <WorkspaceCTA variant="white" size="large" arrow />
          <Link href="/features">
            <T>Explore features</T>
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </section>
  );
}
