"use client";
import { T, LocalButton } from "@/components/locale";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  Check,
  ChevronLeft,
  ChevronRight,
  CalendarCheck,
  RotateCcw,
  Package,
  Play,
  Scissors,
  ShoppingBag,
  ShoppingBasket,
  Store,
} from "lucide-react";
import { Badge, ProductArt, SalesChart } from "@/components/ui";
import { CTABanner, WorkspaceCTA } from "./site-shell";
import { industries } from "@/lib/industries";
import { faqs } from "@/lib/data";

export function MiniDashboard({ large = false }: { large?: boolean }) {
  return (
    <div className={`mini-dashboard ${large ? "mini-large" : ""}`}>
      <div className="browser-chrome">
        <span />
        <span />
        <span />
        <div>
          <T>BiasharaOS workspace</T>
        </div>
        <Badge tone="green" dot>
          <T>Sample activity</T>
        </Badge>
      </div>
      <div className="mini-content">
        <div className="mini-heading">
          <div>
            <small>
              <T>GOOD MORNING, WANJIKU</T>
            </small>
            <h3>
              <T>Your business, at a glance.</T>
            </h3>
          </div>
          <span className="avatar avatar-photo" />
        </div>
        <div className="mini-stats">
          <T>
            {[
              ["Total Sales", "12,450", "12%", "mint"],
              ["Profit", "3,890", "8%", "blue"],
              ["Expenses", "2,300", "5%", "rose"],
              ["Pending Debts", "5,600", "5 customers", "sand"],
            ].map(([label, amount, growth, tone]) => (
              <div key={label} className={`mini-stat bg-${tone}`}>
                <span>
                  <T>{label}</T>
                </span>
                <strong>
                  <small>
                    <T>KES</T>
                  </small>
                  <T> </T> <T>{amount}</T>
                </strong>
                <em>
                  <T>{growth.includes("%") ? "↗ " : ""}</T> <T>{growth}</T>
                </em>
              </div>
            ))}
          </T>
        </div>
        <div className="mini-chart-heading">
          <strong>
            <T>Sales Trend</T>
          </strong>
          <span>
            <T>This week</T>
            <ChevronRight size={12} />
          </span>
        </div>
        <SalesChart mini />
        <div className="mini-recent">
          <div>
            <span className="tiny-check">
              <Check size={12} />
            </span>
            <div>
              <strong>
                <T>Mary Wambui</T>
              </strong>
              <small>
                <T>M-Pesa · Sale #1048</T>
              </small>
            </div>
          </div>
          <strong>
            <T>+ KES 1,250</T>
          </strong>
        </div>
      </div>
    </div>
  );
}

export function FAQList({ items = faqs.slice(0, 5) }: { items?: string[][] }) {
  return (
    <div className="faq-list">
      <T>
        {items.map(([question, answer]) => (
          <details key={question}>
            <summary>
              <T>{question}</T>
              <span>
                <T>+</T>
              </span>
            </summary>
            <p>
              <T>{answer}</T>
            </p>
          </details>
        ))}
      </T>
    </div>
  );
}

const businesses = [
  { label: "Retail shops", slug: "retail", icon: Store },
  { label: "Mini markets", slug: "minimarkets", icon: ShoppingBasket },
  { label: "Wholesalers", slug: "wholesale", icon: Boxes },
  { label: "Service businesses", slug: "services", icon: Scissors },
];

const tour = [
  {
    title: "Sales",
    id: "sales",
    icon: ShoppingBag,
    headline: "From basket to receipt",
    detail:
      "Record cash, card and M-Pesa sales. Each completed sale updates your stock and creates a receipt.",
  },
  {
    title: "Inventory",
    id: "stock",
    icon: Package,
    headline: "Know when to reorder",
    detail:
      "Check quantities across branches, count what’s on the shelf and see which products are running low.",
  },
  {
    title: "Reports",
    id: "money",
    icon: BarChart3,
    headline: "See where the money goes",
    detail:
      "Review daily sales, expenses and customer balances. Export the figures when it’s time to do your accounts.",
  },
];

const sampleItems = [
  {
    name: "Soko Maize Flour",
    size: "2 kg",
    price: 180,
    quantity: 2,
    stock: 42,
  },
  {
    name: "Blue Band",
    size: "500 g",
    price: 350,
    quantity: 1,
    stock: 18,
  },
  {
    name: "Coca-Cola",
    size: "500 ml",
    price: 80,
    quantity: 1,
    stock: 4,
  },
];
const sampleTotal = sampleItems.reduce(
  (total, item) => total + item.price * item.quantity,
  0,
);
const sampleAmount = (amount: number) =>
  "KES " + amount.toLocaleString("en-KE");

function ProductTour() {
  const [custom, setCustom] = useState(false);
  const [industry, setIndustry] = useState(
    industries.find((i) => i.id === "services") ?? industries[0],
  );
  const [part, setPart] = useState(0);
  const website = industry.siteKind === "website";
  const preview = [
    industry.firstTask,
    {
      title: "Verify your business",
      detail:
        "Choose your legal structure and verify the owner’s identity. Registered entities also complete a company and representative review.",
    },
    {
      title: website ? "Publish a business website" : "Open your online shop",
      detail: website
        ? "Build a public profile with your services, contact information and an enquiry or booking link."
        : "Choose a layout and decide which products, prices and delivery options customers can see.",
    },
    {
      title: website ? "Share your website" : "Set up payments",
      detail: website
        ? "Share your address with clients. You can publish without a basket or a payment account."
        : "Choose M-Pesa or bank transfer details for delivered orders, or connect a verified settlement account for online checkout.",
    },
  ];

  const [selected, setSelected] = useState(tour[0]);
  const sale = selected.id === "sales";
  const [sold, setSold] = useState(false);
  const todaySales = 12450 + (sold ? sampleTotal : 0);
  return (
    <section className="walkthrough container" id="tour">
      <div>
        <span className="eyebrow">
          <T>INTERACTIVE DEMO</T>
        </span>
        <h2>
          {custom ? (
            <>
              See your <em>setup.</em>
            </>
          ) : (
            <>
              <T>Try the</T>{" "}
              <em>
                <T>sample shop.</T>
              </em>
            </>
          )}
        </h2>
        <div className="tour-options">
          {tour.map((item) => (
            <button
              key={item.id}
              aria-pressed={!custom && item === selected}
              onClick={() => {
                setCustom(false);
                setSelected(item);
              }}
            >
              <item.icon size={17} />
              <T>{item.title}</T>
            </button>
          ))}
          <button aria-pressed={custom} onClick={() => setCustom(true)}>
            <Store size={17} /> My industry
          </button>
        </div>
        {custom ? (
          <div className="industry-demo-choice">
            <label htmlFor="sample-industry">Business type</label>
            <select
              id="sample-industry"
              className="input"
              value={industry.id}
              onChange={(event) => {
                const choice = industries.find(
                  (i) => i.id === event.target.value,
                );
                if (choice) {
                  setIndustry(choice);
                  setPart(0);
                }
              }}
            >
              {industries.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.label}
                </option>
              ))}
            </select>
            <WorkspaceCTA
              industry={industry.id}
              signedOutHref={"/signup?industry=" + industry.id}
              signedOutLabel="Start with this industry"
              arrow
            />
          </div>
        ) : (
          <div aria-live="polite">
            <h3>
              <T>{selected.headline}</T>
            </h3>
            <p>
              <T>{selected.detail}</T>
            </p>
            <Link href={"/features#" + selected.id} className="text-link">
              <T>Explore features</T>
              <ArrowRight size={17} />
            </Link>
          </div>
        )}
      </div>
      <div className="tour-stage">
        {custom ? (
          <div className="tour-sheet industry-demo" aria-live="polite">
            <span className="eyebrow">{industry.label}</span>
            <div className="industry-demo-count">
              {part + 1} / {preview.length}
            </div>
            <h3>{preview[part].title}</h3>
            <p>{preview[part].detail}</p>
            <div className="button-row">
              {part > 0 && (
                <button
                  className="btn btn-secondary"
                  onClick={() => setPart(part - 1)}
                >
                  Back
                </button>
              )}
              <button
                className="btn btn-primary"
                onClick={() => setPart((part + 1) % preview.length)}
              >
                {part === preview.length - 1 ? "Replay" : "Next step"}
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        ) : selected.id === "money" ? (
          <div className="tour-sheet report-sheet" key="report">
            <header>
              <strong>
                <T>Sales report</T>
              </strong>
              <Badge>
                <T>Sample shop</T>
              </Badge>
            </header>
            <p>
              <T>Today’s sales</T>
            </p>
            <strong>{sampleAmount(todaySales)}</strong>
            <SalesChart
              mini
              series={[5200, 8300, 7400, 11400, 9600, 13100, todaySales]}
            />
            <footer>
              <T>Latest sale</T>
              <strong>{sampleAmount(sold ? sampleTotal : 1250)}</strong>
            </footer>
            <button className="try-sale" onClick={() => setSelected(tour[0])}>
              <T>Back to sales</T>
              <ArrowRight size={18} />
            </button>
          </div>
        ) : (
          <div className="tour-sheet" key={selected.id}>
            <header>
              <strong>
                <T>
                  {sale ? (sold ? "Sale recorded" : "New sale") : "Inventory"}
                </T>
              </strong>
              <Badge>
                <T>Sample shop</T>
              </Badge>
            </header>
            {sampleItems.map((item, i) => (
              <div key={item.name} className="tour-item">
                <ProductArt art={i} name={item.name} small />
                <div>
                  <strong>{item.name}</strong>
                  <small>
                    {item.size}
                    {sale && " × " + item.quantity}
                  </small>
                </div>
                {sale ? (
                  <strong>{sampleAmount(item.price * item.quantity)}</strong>
                ) : (
                  <Badge tone={item.stock < 5 ? "amber" : "green"}>
                    {item.stock - (sold ? item.quantity : 0)} <T>in stock</T>
                  </Badge>
                )}
              </div>
            ))}
            <footer>
              <T>{sale ? "Total" : "Low stock"}</T>
              <strong>
                <T>{sale ? sampleAmount(sampleTotal) : "1 product"}</T>
              </strong>
            </footer>
            {sale ? (
              <>
                <button
                  className="try-sale"
                  aria-pressed={sold}
                  onClick={() => setSold(!sold)}
                >
                  <T>{sold ? "Reset sample sale" : "Complete sample sale"}</T>
                  {sold ? <RotateCcw size={17} /> : <ArrowRight size={18} />}
                </button>
                <small role="status">
                  <T>
                    {sold
                      ? "Check Inventory and Reports to see what changed."
                      : "Practice only. No payment will be taken."}
                  </T>
                </small>
              </>
            ) : (
              <button className="try-sale" onClick={() => setSelected(tour[2])}>
                <T>View sales report</T>
                <ArrowRight size={18} />
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function DailySales() {
  const line =
    "M0 51 Q12 52 20 44 T36 40 T52 34 T70 33 T88 29 T107 21 T125 25 T148 18 T165 12 T186 6";
  return (
    <div
      className="daily-sales"
      role="img"
      aria-label="Sample daily sales of KES 12,450, up 18 percent"
    >
      <div>
        <T>Today’s sales</T>
        <span>
          <ArrowUpRight size={13} strokeWidth={2.5} />
          18%
        </span>
      </div>
      <strong>KES 12,450</strong>
      <svg viewBox="0 0 192 62" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="sales-fill" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#23bf7d" stopOpacity=".32" />
            <stop offset="1" stopColor="#23bf7d" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={line + " V62 H0Z"} fill="url(#sales-fill)" />
        <path
          d={line}
          pathLength="1"
          className="chart-trace"
          stroke="#099b61"
          strokeLinecap="round"
          strokeWidth="2.6"
        />
        <circle cx="186" cy="6" r="6" fill="#b2f2d3" />
        <circle cx="186" cy="6" r="3.5" fill="#008858" />
      </svg>
    </div>
  );
}

const portraits = [
  {
    image: "shop",
    alt: "A shopkeeper checking her phone behind a counter of fresh produce",
  },
  {
    image: "barber",
    alt: "A barber at work in a sunlit neighbourhood barbershop",
  },
  {
    image: "textiles",
    alt: "A textile shop owner inspecting a new roll of kitenge fabric",
  },
];

function MerchantStories() {
  const [index, setIndex] = useState(0);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  function change(step: number) {
    setIndex(
      (current) => (current + step + portraits.length) % portraits.length,
    );
  }
  return (
    <div
      className="merchant-portrait"
      role="region"
      aria-label="Business examples"
      aria-roledescription="carousel"
    >
      <div
        className="portrait-frame"
        onTouchStart={(e) => {
          touchStart.current =
            e.touches.length === 1
              ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
              : null;
        }}
        onTouchEnd={(e) => {
          if (touchStart.current === null) return;
          const dx = touchStart.current.x - e.changedTouches[0].clientX;
          const dy = touchStart.current.y - e.changedTouches[0].clientY;
          if (Math.abs(dx) > Math.max(50, Math.abs(dy))) change(Math.sign(dx));
          touchStart.current = null;
        }}
      >
        {portraits.map(({ image, alt }, i) => (
          <Image
            key={image}
            src={"/images/" + image + ".webp"}
            alt={alt}
            fill
            aria-hidden={index !== i}
            preload={i === 0}
            sizes="(max-width: 760px) 95vw, (max-width: 1300px) 48vw, 600px"
          />
        ))}
      </div>
      <div aria-live="polite" aria-atomic="true">
        {index === 0 ? (
          <DailySales />
        ) : index === 1 ? (
          <div key="appointments" className="daily-sales business-example">
            <div>
              <T>Today’s bookings</T>
              <CalendarCheck size={17} />
            </div>
            <strong>
              8 <T>confirmed</T>
            </strong>
            <small>
              <T>Up next</T> · 2:30 PM
            </small>
          </div>
        ) : (
          <div key="delivery" className="daily-sales business-example">
            <div>
              <T>Stock received</T>
              <Package size={18} />
            </div>
            <strong>
              24 <T>rolls</T>
            </strong>
            <small>
              <Check size={15} />
              <T>Inventory updated</T>
            </small>
          </div>
        )}
      </div>
      <div className="portrait-controls">
        <LocalButton aria-label="Previous business" onClick={() => change(-1)}>
          <ChevronLeft size={19} />
        </LocalButton>
        <span aria-hidden="true">
          {portraits.map(({ image }, i) => (
            <i key={image} className={i === index ? "current" : ""} />
          ))}
        </span>
        <LocalButton aria-label="Next business" onClick={() => change(1)}>
          <ChevronRight size={19} />
        </LocalButton>
      </div>
    </div>
  );
}

export function HomePage() {
  return (
    <>
      <section className="merchant-hero container">
        <div className="merchant-copy">
          <div className="origin">
            <span aria-hidden="true" />
            <T>Built for Kenyan businesses</T>
          </div>
          <h1>
            <T>Your business,</T>
            <br />
            <em>
              <T>all together.</T>
              <svg
                className="ink-stroke"
                viewBox="0 0 296 22"
                aria-hidden="true"
              >
                <path
                  d="M3 18C62 4 211 -3 291 8C302 10 259 8 237 8C146 7 57 13 6 21Q-1 22 3 18Z"
                  fill="currentColor"
                />
              </svg>
            </em>
          </h1>
          <p>
            <T>
              Manage sales, bookings and payments with tools made for your
              industry. Run your business from your phone or computer.
            </T>
          </p>
          <div className="merchant-actions">
            <WorkspaceCTA size="large" arrow />
            <Link href="#tour">
              <span>
                <Play size={13} fill="currentColor" />
              </span>
              <T>See how it works</T>
            </Link>
          </div>
        </div>
        <MerchantStories />
      </section>
      <nav className="business-types" aria-label="Business types">
        <div className="container">
          {businesses.map(({ label, slug, icon: Icon }) => (
            <Link href={"/solutions/" + slug} key={slug}>
              <Icon size={27} strokeWidth={1.65} />
              <T>{label}</T>
            </Link>
          ))}
        </div>
      </nav>
      <ProductTour />
      <section className="section container faq-section">
        <div>
          <h2>
            <T>Common questions</T>
          </h2>
          <Link href="/help" className="text-link">
            <T>Visit the help centre</T>
            <ArrowRight size={16} />
          </Link>
        </div>
        <FAQList />
      </section>
      <CTABanner />
    </>
  );
}
