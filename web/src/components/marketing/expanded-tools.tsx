"use client";
import { features } from "@/components/tools/common";
import { T } from "@/components/locale";
import { Button, Badge } from "@/components/ui";
export function ExpandedTools() {
  return (
    <section className="section expanded-public-tools">
      <div className="container">
        <div className="section-title-row">
          <div>
            <p className="eyebrow">
              <T>TOOL DIRECTORY</T>
            </p>
            <h2>
              <T>Business tools</T>
            </h2>
            <p>
              <T>Sign in to use these tools with your business records.</T>
            </p>
          </div>
          <Button href="/dashboard" arrow>
            <T>Open workspace</T>
          </Button>
        </div>
        <div className="expanded-public-grid">
          {["Selling", "Stock", "Growth", "Your space"].map((group) => (
            <article className="panel" key={group}>
              <Badge>{group}</Badge>
              {features
                .filter((f) => f.group === group)
                .map((f) => (
                  <a key={f.id} href={`/dashboard/${f.slug}`}>
                    <f.icon size={17} />
                    <span>
                      <T>{f.title}</T>
                    </span>
                  </a>
                ))}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
