"use client";
import {
  T,
  LocalButton,
  LocalSelect,
  LocalTextarea,
} from "@/components/locale";

import Image from "next/image";
import Link from "next/link";
import { ExpandedTools } from "./expanded-tools";
import { useState, type FormEvent } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  CircleHelp,
  Globe2,
  HeartHandshake,
  Laptop,
  Leaf,
  Mail,
  MapPin,
  Package,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import {
  Badge,
  Button,
  CheckList,
  Field,
  IconBox,
  SearchField,
} from "@/components/ui";
import { articles, faqs } from "@/lib/data";
import { useDemo } from "@/lib/store";
import { planDestination, subscriptionPlans } from "@/lib/subscription-plans";
import { CTABanner, WorkspaceCTA } from "./site-shell";
import { FAQList, MiniDashboard } from "./home";

function PageIntro({
  eyebrow,
  title,
  text,
  children,
}: {
  eyebrow: string;
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="page-intro container">
      <span className="eyebrow">
        <T>{eyebrow}</T>
      </span>
      <h1>
        <T>{title}</T>
      </h1>
      <p>
        <T>{text}</T>
      </p>
      <T>{children}</T>
    </div>
  );
}

export function FeaturesPage() {
  return (
    <>
      <PageIntro
        eyebrow="FEATURES"
        title="From the till to the stockroom"
        text="See how checkout, stock counts and daily reports work together."
      >
        <Button href="/dashboard" arrow>
          <T>Explore the workspace</T>
        </Button>
      </PageIntro>
      <div className="container feature-nav">
        <T>
          {["Sales", "Stock", "Money", "People", "Insights"].map((s) => (
            <a key={s} href={`#${s.toLowerCase()}`}>
              <T>{s}</T>
              <ArrowUpRight size={13} />
            </a>
          ))}
        </T>
      </div>

      <T>
        {[
          {
            id: "sales",
            eyebrow: "SELL WITH CONFIDENCE",
            title: "Record a sale at the till",
            text: "Find a product, build a basket and review a payment method in a few simple steps. Every completed sale updates stock and appears in your sales history.",
            checks: [
              "Cash, card and M-Pesa payment records",
              "Searchable transactions and clear receipts",
              "Downloadable CSV sales exports",
            ],
            image: "app-sale",
            icon: ShoppingBag,
            tone: "mint",
          },
          {
            id: "stock",
            eyebrow: "A WELL-STOCKED BUSINESS",
            title: "Check stock before you reorder",
            text: "Search your catalogue for quantities, selling prices, costs and reorder points.",
            checks: [
              "Search, filter and organise your catalogue",
              "Low-stock and out-of-stock views",
              "Add products, restock and export your list",
            ],
            image: "app-inventory",
            icon: Package,
            tone: "blue",
          },
          {
            id: "money",
            eyebrow: "EVERY SHILLING COUNTS",
            title: "Track costs and profit",
            text: "See how transport, utilities and supplies affect your profit. Compare expenses with sales over time.",
            checks: [
              "A simple expense ledger with categories",
              "Customer credit and repayments",
              "Sales, profit and expense report previews",
            ],
            image: "app-reports",
            icon: Wallet,
            tone: "sand",
          },
          {
            id: "people",
            eyebrow: "BETTER BUSINESS, TOGETHER",
            title: "Manage contacts and balances",
            text: "Keep your customers, suppliers and team organised. Prepare restock orders and give everyone a clearer view of the work ahead.",
            checks: [
              "Customer profiles and outstanding balances",
              "Supplier listings and purchase orders",
              "Web staff directory and role previews",
            ],
            image: "app-customers",
            icon: Users,
            tone: "rose",
          },
          {
            id: "insights",
            eyebrow: "YOUR NEXT SMART MOVE",
            title: "Ask about your business",
            text: "Explore sample trends and ask BiasharaAI about stock, sales or balances.",
            checks: [
              "Readable sales and product performance charts",
              "A conversational assistant interface",
              "Insights based on your business records",
            ],
            image: "app-assistant",
            icon: Sparkles,
            tone: "lavender",
          },
        ].map((item, i) => (
          <section
            key={item.id}
            id={item.id}
            className={`feature-detail container ${i % 2 ? "detail-reverse" : ""}`}
          >
            <div>
              <IconBox icon={item.icon} />
              <span className="eyebrow">
                <T>{item.eyebrow}</T>
              </span>
              <h2>
                <T>
                  {item.title.split("\n").map((s, j) => (
                    <span key={s}>
                      <T>{j > 0 && <br />}</T> <T>{s}</T>
                    </span>
                  ))}
                </T>
              </h2>
              <p>
                <T>{item.text}</T>
              </p>
              <CheckList items={item.checks} />
              <Link href="/dashboard" className="text-link">
                <T>Open workspace</T>
                <ArrowRight size={16} />
              </Link>
            </div>
            <div className={`feature-visual bg-${item.tone}`}>
              <div className="feature-phone">
                <Image
                  src={`/images/${item.image}.webp`}
                  alt={`${item.id} screen in the matching Android app`}
                  width={393}
                  height={852}
                />
              </div>
              <span className="feature-stamp">
                <CheckCircle2 size={16} />
                <T>Web + Android experience</T>
              </span>
            </div>
          </section>
        ))}
      </T>

      <ExpandedTools />
      <CTABanner />
    </>
  );
}

export const solutionData: Record<
  string,
  {
    title: string;
    eyebrow: string;
    text: string;
    icon: typeof Store;
    benefits: string[];
    color: string;
  }
> = {
  retail: {
    title: "Keep your counter moving",
    eyebrow: "FOR RETAIL SHOPS & DUKAS",
    text: "Record a sale, check a customer’s balance and see which products to restock before you close.",
    icon: Store,
    benefits: [
      "A quick checkout for your everyday products",
      "Stock reminders before the busy hours",
      "Customer balances that are easy to follow",
      "Simple reports for planning the next restock",
    ],
    color: "mint",
  },
  minimarkets: {
    title: "Keep track of every shelf",
    eyebrow: "FOR MINI MARKETS",
    text: "More products shouldn’t mean more guesswork. Keep a growing catalogue organised and your next move in sight.",
    icon: ShoppingBag,
    benefits: [
      "Searchable product lists with categories",
      "Selling prices, costs and reorder points",
      "CSV exports for a broader view",
      "A web workspace with room for your team",
    ],
    color: "blue",
  },
  wholesale: {
    title: "Manage bulk orders",
    eyebrow: "FOR WHOLESALERS",
    text: "Bring stock, customers and purchasing into the same picture. Make room for bigger baskets and longer-term relationships.",
    icon: Truck,
    benefits: [
      "Customer balances and repayments",
      "Purchase orders and goods receipts",
      "Inventory quantities and cost visibility",
      "Reports and exports on a larger screen",
    ],
    color: "sand",
  },
  services: {
    title: "Keep bookings organised",
    eyebrow: "FOR SERVICE BUSINESSES",
    text: "List services, manage bookings and keep notes on each customer’s requests.",
    icon: HeartHandshake,
    benefits: [
      "Service bookings and customer notes",
      "Expenses organised by category",
      "A shared view of your team and roles",
      "Sales and money reports in one workspace",
    ],
    color: "lavender",
  },
};
export function SolutionsPage() {
  return (
    <>
      <PageIntro
        eyebrow="SOLUTIONS"
        title="What do you run?"
        text="Choose a business type to see the tools you’ll use most."
      />
      <div className="container solutions-grid">
        <T>
          {Object.entries(solutionData).map(([slug, s]) => (
            <Link
              href={`/solutions/${slug}`}
              className={`solution-card bg-${s.color}`}
              key={slug}
            >
              <IconBox icon={s.icon} />
              <h2>
                <T>{s.eyebrow.replace("FOR ", "").toLowerCase()}</T>
              </h2>
              <p>
                <T>{s.text}</T>
              </p>
              <span className="text-link">
                <T>See how it works</T>
                <ArrowRight size={16} />
              </span>
            </Link>
          ))}
        </T>
      </div>
      <CTABanner />
    </>
  );
}
export function SolutionPage({ slug }: { slug: string }) {
  const s = solutionData[slug];
  const industry=slug==="minimarkets"?"supermarket":slug;
  return (
    <>
      <section className="container solution-hero">
        <div>
          <span className="eyebrow">
            <T>{s.eyebrow}</T>
          </span>
          <h1>
            <T>{s.title}</T>
          </h1>
          <p>
            <T>{s.text}</T>
          </p>
          <div className="button-row">
            <WorkspaceCTA industry={industry} signedOutHref={"/signup?industry="+industry} arrow/>
            <Button href="/features" variant="secondary">
              <T>See features</T>
            </Button>
          </div>
        </div>
        <div className={`solution-hero-visual bg-${s.color}`}>
          <IconBox icon={s.icon} />
          <MiniDashboard />
        </div>
      </section>
      <section className="section container solution-benefits">
        <div>
          <span className="eyebrow">
            <T>FEATURES</T>
          </span>
          <h2>
            <T>Tools for your</T>
            <br />
            <T>daily routine</T>
          </h2>
          <p>
            <T>
              Start with what you need today. Explore the tools that can support
              your next step.
            </T>
          </p>
        </div>
        <div>
          <T>
            {s.benefits.map((b, i) => (
              <div className="benefit-row" key={b}>
                <span>
                  <T>0</T> <T>{i + 1}</T>
                </span>
                <h3>
                  <T>{b}</T>
                </h3>
                <CheckCircle2 size={20} />
              </div>
            ))}
          </T>
        </div>
      </section>
      <CTABanner />
    </>
  );
}

const planCopy = {
  starter: {
    text: "For your first clear view of the business.",
    features: [
      "Sales and customer payments",
      "Product catalogue & stock alerts",
      "Customer balances",
      "Basic sales overview",
      "Web + Android experience",
    ],
  },
  growth: {
    text: "For businesses with a growing team.",
    features: [
      "Everything in Starter",
      "Financial overview",
      "Industry and rent roll CSV exports",
    ],
  },
  business: {
    text: "For businesses managing more branches and team members.",
    features: [
      "Everything in Growth",
    ],
  },
};
export function PricingPage() {
  const { store } = useDemo();
  return (
    <>
      <PageIntro
        eyebrow="PRICING"
        title="One plan for web and Android"
        text="New businesses get 30 days of Growth, then Starter for free. No card required."
      >
        <p className="pricing-disclosure">
          <T>Prices are per business in Kenyan shillings. One month at a time, with no automatic charges. Check Plan & billing for checkout availability.</T>
        </p>
      </PageIntro>
      <div className="container pricing-grid">
        <T>
          {subscriptionPlans.map((p, i) => (
            <div
              className={`pricing-card ${i === 1 ? "popular" : ""}`}
              key={p.id}
            >
              <T>
                {i === 1 && (
                  <span className="popular-label">
                    <Sparkles size={13} />
                    <T>FOR SMALL TEAMS</T>
                  </span>
                )}
              </T>

              <IconBox icon={i === 0 ? Leaf : i === 1 ? Sparkles : Store} />
              <h2>
                <T>{p.label}</T>
              </h2>
              <p>
                <T>{planCopy[p.id].text}</T>
              </p>
              <div className="plan-price">
                <span>
                  <T>KES</T>
                </span>
                <strong>
                  <T>
                    {p.monthlyKes.toLocaleString("en-KE", {
                      maximumFractionDigits: 0,
                    })}
                  </T>
                </strong>
                <small>
                  <T>/ month</T>
                </small>
              </div>
              <span className="plan-frequency">
                <T>
                  {p.monthlyKes === 0
                    ? "Free for one person"
                    : "Per business, including all seats shown"}
                </T>
              </span>
              <Button
                href={store.authenticated ? planDestination(Boolean(store.workspace), p.id) : `/signup?plan=${p.id}`}
                variant={i === 1 ? "primary" : "secondary"}
                arrow
              >
                <T>{store.authenticated ? "Review plan" : "Get started"}</T>
              </Button>
              <div className="plan-divider" />
              <CheckList items={[
                ...planCopy[p.id].features,
                `${p.branchLimit} ${p.branchLimit === 1 ? "branch" : "branches"}`,
                `${p.teamLimit} ${p.teamLimit === 1 ? "team seat" : "team seats"}, including the owner`,
              ]} />
            </div>
          ))}
        </T>
      </div>
      <section className="container comparison-section">
        <div className="section-heading centered">
          <span className="eyebrow">
            <T>A CLOSER LOOK</T>
          </span>
          <h2>
            <T>The right tools for your next step.</T>
          </h2>
        </div>
        <div className="table-scroll">
          <table className="comparison-table">
            <thead>
              <tr>
                <th>
                  <T>What’s included</T>
                </th>

                <T>
                  {subscriptionPlans.map((p) => (
                    <th key={p.id}>
                      <T>{p.label}</T>
                    </th>
                  ))}
                </T>
              </tr>
            </thead>
            <tbody>
              <T>
                {[
                  ["Sales & inventory", true, true, true],
                  ["Customer balances", true, true, true],
                  ["Basic reports", true, true, true],
                  ["Branches", ...subscriptionPlans.map(plan => plan.branchLimit)],
                  ["Team seats", ...subscriptionPlans.map(plan => plan.teamLimit)],
                  ["Financial overview", ...subscriptionPlans.map(plan => plan.advancedReports)],
                  ["Industry and rent roll CSV exports", ...subscriptionPlans.map(plan => plan.csvExports)],
                ].map(([label, ...values]) => (
                  <tr key={label as string}>
                    <td>
                      <T>{label}</T>
                    </td>

                    <T>
                      {values.map((v, i) => (
                        <td key={i}>
                          <T>
                            {typeof v === "number" ? v : v ? (
                              <Check size={17} />
                            ) : (
                              <span className="muted">
                                <T>—</T>
                              </span>
                            )}
                          </T>
                        </td>
                      ))}
                    </T>
                  </tr>
                ))}
              </T>
            </tbody>
          </table>
        </div>
      </section>
      <section className="section container pricing-faq">
        <h2>
          <T>A few questions about plans.</T>
        </h2>
        <FAQList items={[faqs[4], faqs[0], faqs[3], faqs[2]]} />
      </section>
      <CTABanner />
    </>
  );
}

export function AboutPage() {
  return (
    <>
      <PageIntro
        eyebrow="ABOUT BIASHARAOS"
        title="Built for local trade"
        text="BiasharaOS brings sales, stock and customer accounts together for shop owners in Kenya."
      />
      <div className="container about-photo">
        <Image
          src="/images/shop.webp"
          alt="A shopkeeper surrounded by her grocery stock"
          width={1024}
          height={1536}
          priority
        />
      </div>
      <section className="section container about-story">
        <h2><T>Why we built BiasharaOS</T></h2>
        <div>
          <p>
            <T>
              Running a small business means holding a lot in your head. What
              sold. What is low. Who still owes you. Which supplier to call
              next.
            </T>
          </p>
          <p>
            <T>
              We believe the tools for that work should feel clear, approachable
              and connected. Not another complicated thing to manage, but a
              useful part of the day.
            </T>
          </p>
          <p>
            <T>
              BiasharaOS brings the essentials together on Android and the web,
              with an experience shaped around the realities of everyday trade.
            </T>
          </p>
        </div>
      </section>
      <section className="section container values-grid">
        <T>
          {[
            [
              HeartHandshake,
              "Built around people",
              "A business is more than its numbers. We design for the people behind the counter and the customers across it.",
            ],
            [
              Globe2,
              "Accessible by design",
              "A phone, a laptop, a familiar language. The experience should meet you where you are.",
            ],
            [
              ShieldCheck,
              "Clear from the beginning",
              "Good relationships start with honesty. We identify proposed plans and upcoming integrations.",
            ],
          ].map(([Icon, title, text]) => {
            const I = Icon as typeof Store;
            return (
              <div key={title as string}>
                <IconBox icon={I} />
                <h3>
                  <T>{title as string}</T>
                </h3>
                <p>
                  <T>{text as string}</T>
                </p>
              </div>
            );
          })}
        </T>
      </section>
      <CTABanner />
    </>
  );
}

export function ContactPage({topic}: {topic?: string}) {
  const [submitted, setSubmitted] = useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [reference,setReference]=useState('');
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const d=new FormData(e.currentTarget);setBusy(true);setError('');
    try{const r=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(d)),signal:AbortSignal.timeout(30000)});const data=await r.json();if(!r.ok)throw new Error(data.error);setReference(data.id);setSubmitted(true)}catch(e){setError(e instanceof Error?e.message:'Message unconfirmed. Please try again later.')}finally{setBusy(false)}
  }

  return (
    <>
      <PageIntro
        eyebrow="CONTACT"
        title="Talk to our team"
        text="Tell us about your business or ask for help with your account."
      />
      <section className="container contact-grid">
        <div>
          <IconBox icon={Mail} />
          <h2>
            <T>Start a conversation.</T>
          </h2>
          <p>
            <T>
              Have a product question? Exploring BiasharaOS for your business?
              Leave a note for the BiasharaOS team.
            </T>
          </p>
          <div className="contact-info">
            <MapPin size={18} />
            <span>
              <T>Built with Kenyan businesses in mind.</T>
            </span>
          </div>
          <Link href="/help" className="help-callout">
            <CircleHelp size={22} />
            <div>
              <strong>
                <T>Looking for a quick answer?</T>
              </strong>
              <span>
                <T>Visit the help centre</T>
              </span>
            </div>
            <ArrowUpRight size={17} />
          </Link>
          <p className="quiet-note">
            <T>
              Messages are saved privately for the team. Email notifications and guaranteed response times are not available yet.
            </T>
          </p>
        </div>
        <div className="contact-card">
          {error&&<p role="alert" className="operation-error">{error}</p>}
          <T>
            {submitted ? (
              <div className="form-success">
                <IconBox icon={CheckCircle2} />
                <h2>
                  <T>Your message is saved.</T>
                </h2>
                <p>
                  <T>
                    Thank you for your message. Keep this reference for follow-up: {reference}
                  </T>
                </p>
                <Button variant="secondary" onClick={() => setSubmitted(false)}>
                  <T>Write another message</T>
                </Button>
              </div>
            ) : (
              <form onSubmit={submit}>
                <div className="form-grid">
                  <Field
                    label="Your name"
                    name="name"
                    placeholder="e.g. Wanjiku Njeri"
                    required
                    autoComplete="name"
                  />
                  <Field
                    label="Email address"
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    required
                    autoComplete="email"
                  />
                </div>
                <Field
                  label="Business name"
                  name="business"
                  placeholder="What do you call your business?"
                />
                <div className="field">
                  <label htmlFor="contact-topic">
                    <T>What can we help with?</T>
                  </label>
                  <LocalSelect
                    id="contact-topic"
                    defaultValue={topic}
                    className="input"
                    name="topic"
                  >
                    <option>
                      <T>Getting started</T>
                    </option>
                    <option>
                      <T>Product feedback</T>
                    </option>
                    <option>
                      <T>Partnerships</T>
                    </option>
                    <option value="Plans and billing"><T>Plans and billing</T></option>
                    <option value="Privacy and account deletion"><T>Privacy and account deletion</T></option>
                    <option>
                      <T>Something else</T>
                    </option>
                  </LocalSelect>
                </div>
                <div className="field">
                  <label htmlFor="message">
                    <T>Your message</T>
                  </label>
                  <LocalTextarea
                    id="message"
                    className="input"
                    name="message"
                    rows={5}
                    required
                    placeholder="Tell us a little about it…"
                  />
                </div>
                <Button type="submit" arrow>
                  <T>{busy?"Saving…":"Send message"}</T>
                </Button>
                <p className="form-note">
                  <T>By sending this message, you agree to our</T>
                  <Link href="/privacy">
                    <T>privacy policy</T>
                  </Link>
                  <T>.</T>
                </p>
              </form>
            )}
          </T>
        </div>
      </section>
    </>
  );
}

export function HelpPage() {
  const [query, setQuery] = useState("");
  const filtered = faqs.filter((f) =>
    f.join(" ").toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <>
      <PageIntro
        eyebrow="HELP CENTRE"
        title="How can we help?"
        text="Search for answers about your workspace, sales and payments."
      >
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search sales, stock, payments…"
          className="help-search"
        />
      </PageIntro>
      <div className="container help-categories">
        <T>
          {[
            [ShoppingBag, "Making a sale"],
            [Package, "Managing stock"],
            [Users, "Your customers"],
            [Wallet, "Plans & payments"],
          ].map(([Icon, title]) => {
            const I = Icon as typeof Store;
            return (
              <LocalButton
                onClick={() =>
                  setQuery(
                    title === "Making a sale"
                      ? "sale"
                      : title === "Managing stock"
                        ? "stock"
                        : title === "Your customers"
                          ? "customer"
                          : "pricing",
                  )
                }
                key={title as string}
              >
                <IconBox icon={I} />
                <strong>
                  <T>{title as string}</T>
                </strong>
                <ArrowRight size={15} />
              </LocalButton>
            );
          })}
        </T>
      </div>
      <section className="container help-answers">
        <div className="section-heading">
          <h2>
            <T>
              {query ? `Answers for “${query}”` : "Common questions"}
            </T>
          </h2>
          <p>
            <T>{filtered.length}</T> <T>answers</T>
          </p>
        </div>

        <T>
          {filtered.length ? (
            <FAQList items={filtered} />
          ) : (
            <div className="empty-state">
              <CircleHelp size={32} />
              <h3>
                <T>No matching answers yet.</T>
              </h3>
              <p>
                <T>
                  Try “stock”, “payments” or “account”.
                </T>
              </p>
              <Button variant="secondary" onClick={() => setQuery("")}>
                <T>Show all answers</T>
              </Button>
            </div>
          )}
        </T>
      </section>
      <section className="container help-bottom">
        <h3>
          <T>Still need a little help?</T>
        </h3>
        <p>
          <T>We’d like to hear what would make the product clearer.</T>
        </p>
        <Button href="/contact" variant="secondary" arrow>
          <T>Get in touch</T>
        </Button>
      </section>
    </>
  );
}

export function ResourcesPage() {
  return (
    <>
      <PageIntro
        eyebrow="THE BUSINESS NOTEBOOK"
        title="Guides for shop owners"
        text="Practical thoughts on stock, sales, money and the small decisions that make a difference."
      />
      <section className="container articles-grid">
        <T>
          {articles.map((a, i) => (
            <Link
              href={`/resources/${a.slug}`}
              className="article-card"
              key={a.slug}
            >
              <div className={`article-art bg-${a.color}`}>
                <IconBox
                  icon={i === 0 ? BarChart3 : i === 1 ? Package : Users}
                />
                <span>
                  <T>{a.category}</T>
                </span>
              </div>
              <div>
                <span className="eyebrow">
                  <T>{a.category}</T> <T>·</T> <T>{a.read}</T>
                </span>
                <h2>
                  <T>{a.title}</T>
                </h2>
                <p>
                  <T>{a.excerpt}</T>
                </p>
                <span className="text-link">
                  <T>Take a look</T>
                  <ArrowUpRight size={15} />
                </span>
              </div>
            </Link>
          ))}
        </T>
      </section>
      <CTABanner />
    </>
  );
}
export function ArticlePage({ slug }: { slug: string }) {
  const a = articles.find((a) => a.slug === slug)!;
  return (
    <>
      <article className="article-page">
        <Link href="/resources" className="back-link">
          <T>← Back to the notebook</T>
        </Link>
        <Badge tone="green">
          <T>{a.category}</T>
        </Badge>
        <h1>
          <T>{a.title}</T>
        </h1>
        <p className="article-lead">
          <T>{a.excerpt}</T>
        </p>
        <div className="article-meta">
          <BookOpen size={15} />
          <T>{a.read}</T>
          <span>
            <T>BiasharaOS business basics</T>
          </span>
        </div>

        <T>
          {a.sections.map(([title, text]) => (
            <section key={title}>
              <h2>
                <T>{title}</T>
              </h2>
              <p>
                <T>{text}</T>
              </p>
            </section>
          ))}
        </T>

        <div className="article-tip">
          <Sparkles size={23} />
          <div>
            <h3>
              <T>Apply this in your shop</T>
            </h3>
            <p>
              <T>
                Open your workspace to review your products and customer balances.
              </T>
            </p>
            <Button href="/dashboard" size="small" arrow>
              <T>Try the workspace</T>
            </Button>
          </div>
        </div>
      </article>
      <CTABanner />
    </>
  );
}

export function DownloadPage({ androidDownloadUrl }: { androidDownloadUrl?: string }) {
  return (
    <>
      <PageIntro
        eyebrow="WEB & ANDROID"
        title="Choose your device"
        text="Use the web workspace on any screen, or explore the matching Android app."
      />
      <section className="container download-grid">
        <div className="download-card">
          <span className="download-platform">
            <Laptop size={24} />
            <T>THE WEB WORKSPACE</T>
          </span>
          <h2>
            <T>A bigger view</T>
            <br />
            <T>of your business.</T>
          </h2>
          <p>
            <T>
              Open your browser. Find your workspace. Explore sales, stock,
              reports, team tools and more.
            </T>
          </p>
          <div className="download-web-preview">
            <MiniDashboard />
          </div>
          <Button href="/dashboard" arrow>
            <T>Open the web workspace</T>
          </Button>
          <span className="quiet-note">
            <T>Sign in from your browser. No installation required.</T>
          </span>
        </div>
        <div className="download-card bg-mint">
          <span className="download-platform">
            <Smartphone size={24} />
            <T>ANDROID</T>
          </span>
          <h2>
            <T>Your shop,</T>
            <br />
            <T>in your pocket.</T>
          </h2>
          <p>
            <T>
              A familiar, touch-friendly UI built in Kotlin and Jetpack Compose.
            </T>
          </p>
          <div className="download-phone">
            <Image
              src="/images/app-dashboard.webp"
              alt="BiasharaOS Android application"
              width={393}
              height={852}
            />
          </div>
          {androidDownloadUrl ? (
            <a className="btn btn-dark" href={androidDownloadUrl}>
              <ArrowDownToLine size={17} />
              <T>Download Android app</T>
            </a>
          ) : (
            <p className="quiet-note"><T>The Android release is not yet available to download.</T></p>
          )}
          <span className="quiet-note"><T>Requires Android 8.0 or later.</T></span>
        </div>
      </section>
      <section className="container download-note">
        <ShieldCheck size={22} />
        <div>
          <h3>
            <T>Your business records</T>
          </h3>
          <p>
            <T>
              The web and Android workspaces use the same account and business records.
              At checkout, record payments after you receive them.
            </T>
          </p>
        </div>
      </section>
    </>
  );
}

export function LegalPage({ type }: { type: "privacy" | "terms" }) {
  const privacy = type === "privacy";
  return (
    <article className="legal-page">
      <span className="eyebrow">
        <T>CLEAR FROM THE BEGINNING</T>
      </span>
      <h1>
        <T>
          {privacy ? "Privacy, in plain language." : "Terms of use"}
        </T>
      </h1>
      <Badge tone="amber">
        <T>Draft for review</T>
      </Badge>
      <p className="legal-lead">
        <T>
          {privacy
            ? "BiasharaOS is a service of Phantoms Graphics DD Solutions. This draft explains how we handle account, business and verification data."
            : "These draft terms cover the BiasharaOS service from Phantoms Graphics DD Solutions. They are pending review."}
        </T>
      </p>

      <T>
        {(privacy
          ? [
              [
                "Business records",
                "Your signed-in business records are stored securely and shared across your devices. Account sessions and display preferences may be retained on your device. Sign out on devices you share.",
              ],
              [
                "Account forms",
                "Supabase Auth processes email signup, sign-in, confirmation and password recovery. Your device retains your account session so you can return to your workspace.",
              ],
              [
                "Owner identity verification",
                "When identity verification is enabled, business owners submit identity documents and a selfie to Didit. BiasharaOS retains the verification reference and status. Use the hosted verification form for identity documents.",
              ],
              [
                "Online payments",
                "Buyers pay the merchant directly by M-Pesa. We store the merchant’s payment instructions and the references used to match payments to orders and receipts. Paystack processes web subscription payments when enabled. For earlier Paystack shop connections, we may retain the settlement bank name, last four account digits and payment references.",
              ],
              [
                "Messages and requests",
                "Contact messages are saved for staff review. Team invitations and supplier purchase orders are business records. Contact a supplier separately to arrange a purchase.",
              ],
              [
                "Using the website",
                "Vercel hosts our website and APIs. Supabase provides authentication, database and storage services. Operational logs may be retained to diagnose problems. We do not add advertising trackers.",
              ],
              [
                "Your controls",
                "Sign out on shared devices. Clearing browser storage removes local session and display data. Use the privacy and account deletion form below to request access, correction or deletion. Include your account email and business name. Never include passwords, identity documents or payment details. A request needs identity checks before any records can be deleted.",
              ],
              [
                "Support, security and sponsored access",
                "We use device sessions to secure accounts. Authorised staff can review support messages, verification status, sponsorships and account activity. Sponsors receive aggregate reports. Confirm deletion in Account centre. We check ownership and may retain records required for tax, fraud prevention or disputes. Sync pending expenses before clearing device storage.",
              ],
              [
                "Before launch",
                "A production release will need final policies covering the operating entity, hosting, integrations, retention, account deletion and customer support. This draft should be reviewed and replaced before that release.",
              ],
            ]
          : [
              [
                "Sponsored access",
                "Founding Merchant codes are subject to availability and expiry. Check your invitation for eligibility and duration. We review referrals for abuse. Free access expires without an automatic charge.",
              ],
              [
                "Your workspace",
                "Use your own account and keep accurate business records. The owner must complete applicable identity and business checks to publish a shop and accept customer orders.",
              ],
              [
                "Payments and purchasing",
                "Online payment options depend on the merchant’s verification and provider setup. BiasharaOS records online payments after provider confirmation. Cash payments are recorded by the merchant. Supplier purchase orders are internal records.",
              ],
              [
                "Plans and availability",
                "New businesses receive 30 days of Growth. Starter limits apply after the trial or paid term ends. Existing records stay available. Saving a plan preference is free. Where checkout is enabled, the owner can pay for one month at a time. Borrowing applications are closed.",
              ],
              [
                "Verification and sensitive information",
                "Submit identity documents through the provider’s hosted verification form. Keep payment credentials and identity documents out of contact messages.",
              ],
              [
                "Changes and feedback",
                "The interface and features may change during development. You can send feedback through the contact form.",
              ],
              [
                "Production terms",
                "Before a public launch, final terms must identify the operating entity and define the actual service, support, billing, cancellation and applicable legal arrangements. This page is a starter draft, not those final terms.",
              ],
            ]
        ).map(([title, text]) => (
          <section key={title}>
            <h2>
              <T>{title}</T>
            </h2>
            <p>
              <T>{text}</T>
            </p>
          </section>
        ))}
      </T>

      {privacy&&<p><Link href="/dashboard/centre" className="text-link">Manage your account or confirm deletion</Link></p>}
      <Link href={privacy ? "/contact?topic=privacy" : "/contact?topic=billing"} className="text-link">
        <T>{privacy ? "Privacy and account deletion" : "Plans and billing"}</T>
        <ArrowRight size={16} />
      </Link>
    </article>
  );
}
