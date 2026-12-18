import {
  ArrowUpRight,
  Clock3,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
} from "lucide-react";
import {
  storefrontPalettes,
  type PublicStorefront,
  type ShopCatalog,
} from "@/lib/storefront";
import { cash } from "@/lib/operations";
import type { CSSProperties } from "react";
import "./business-website.css";

export const websiteTemplates = [
  {
    id: "studio",
    label: "Studio",
    description:
      "An editorial introduction with an arched portrait and your story.",
  },
  {
    id: "market",
    label: "Panorama",
    description: "A full-width photo with a bold invitation to get in touch.",
  },
  {
    id: "directory",
    label: "Profile",
    description:
      "A compact page that puts your services and contact details first.",
  },
] as const;

export function BusinessWebsite({
  design,
  services,
  preview = false,
}: {
  design: PublicStorefront;
  services: ShopCatalog["services"];
  preview?: boolean;
}) {
  const palette =
    storefrontPalettes.find((p) => p.id === design.palette) ??
    storefrontPalettes[0];
  const name = design.name || "Your business";
  const action = design.actionLabel && design.actionUrl;
  const cover = design.cover;
  const style = {
    "--site-tone": palette.ink,
    "--site-tint": palette.wash,
    "--site-image": cover ? "url(" + JSON.stringify(cover) + ")" : "none",
  } as CSSProperties;
  const renderPhoto =
    design.template !== "market" && (cover || design.template !== "directory");
  return (
    <div
      className={"business-website website-" + (design.template || "studio")}
      style={style}
    >
      <header>
        <div>
          {design.logo && (
            <span
              style={{
                backgroundImage: "url(" + JSON.stringify(design.logo) + ")",
              }}
            />
          )}
          {name}
        </div>
        {!preview && (
          <nav aria-label="Website navigation">
            {!!services?.length && <a href="#services">Services</a>}
            <a href="#contact">
              Contact <ArrowUpRight size={17} />
            </a>
          </nav>
        )}
      </header>
      <section className="website-hero">
        <div>
          {design.location && (
            <p className="website-place">
              <MapPin size={17} />
              {design.location}
            </p>
          )}
          <h1>{design.headline || name}</h1>
          <p>{design.description}</p>
          {preview ? (
            <span className="website-cta">
              {design.actionLabel || "Get in touch"} <ArrowUpRight size={20} />
            </span>
          ) : (
            <a
              className="website-cta"
              href={action || "#contact"}
              rel="noreferrer"
            >
              {action ? design.actionLabel : "Get in touch"}{" "}
              <ArrowUpRight size={20} />
            </a>
          )}
        </div>
        {renderPhoto && (
          <div aria-hidden="true" className="website-portrait">
            {!cover && <b>{Array.from(name)[0]}</b>}
          </div>
        )}
      </section>
      {!!services?.length && (
        <section
          className="website-services"
          id={preview ? undefined : "services"}
        >
          <h2>Our services</h2>
          <div>
            {services.map((service) => (
              <article key={service.id}>
                <h3>{service.name}</h3>
                <span>{service.duration} min</span>
                <strong>{cash(service.price)}</strong>
              </article>
            ))}
          </div>
        </section>
      )}
      <footer id={preview ? undefined : "contact"}>
        <div>
          <h2>Get in touch</h2>
          {design.hours && (
            <p>
              <Clock3 size={18} />
              {design.hours}
            </p>
          )}
          {design.location && (
            <p>
              <MapPin size={18} />
              {design.location}
            </p>
          )}
        </div>
        <div>
          {design.email && (
            <a href={preview ? undefined : "mailto:" + design.email}>
              <Mail size={18} />
              {design.email}
            </a>
          )}
          {design.phone && (
            <a
              href={
                preview
                  ? undefined
                  : "tel:" + design.phone.replace(/[ ()-]/g, "")
              }
            >
              <Phone size={18} />
              {design.phone}
            </a>
          )}
          {design.whatsapp && (
            <a
              href={
                preview
                  ? undefined
                  : "https://wa.me/" + design.whatsapp.replace(/^\+/, "")
              }
              rel="noreferrer"
            >
              <MessageCircle size={18} />
              WhatsApp
            </a>
          )}
        </div>
      </footer>
      <div className="website-credit">
        <span>© {name}</span>
        <span>Powered by BiasharaOS</span>
      </div>
    </div>
  );
}
