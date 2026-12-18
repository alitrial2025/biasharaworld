import { dailyActionPath, dailyActions } from "./workspace-activity";
import directory from "./industry-catalog/tools.json";
import catalog from "./industry-catalog/workspaces.json";

export type IndustryField = {
  key: string;
  label: string;
  type: "text" | "date" | "datetime" | "count" | "money" | "reference";
  module?: string;
  optional?: boolean;
  allowZero?: boolean;
  inventory?: boolean;
  readOnly?: boolean;
  statuses?: string[];
};
export type IndustryModule = {
  id: string;
  label: string;
  name: string;
  fields: IndustryField[];
  work?: string;
  flow: Record<string, string[]>;
  references?: Record<string, string>;
  ownerOnly?: string[];
};
export function openStatuses(module: IndustryModule) {
  return Object.keys(module.flow).filter(status => module.flow[status].length > 0);
}

export type Industry = {
  firstTask: { slug: string; module: string; title: string; detail: string };
  siteKind: "website" | "shop";
  id: string;
  label: string;
  tools: string[];
  modules: IndustryModule[];
  aliases: string[];
};
export type IndustryRecord = {
  id: string;
  module: string;
  name: string;
  values: Record<string, string | number>;
  status: string;
  createdBy: string;
  reviewerId?: string;
  instalments?: {amount:number;reference:string;at:string}[];
  createdAt: string;
  updatedAt: string;
  expiresAt?: string;
  code?: string;
  history?: { status: string; at: string; role: string; note?: string }[];
};
export const industries: Industry[] = catalog as unknown as Industry[];

export function industryFor(value: string, savedKind?: Industry["siteKind"]) {
  const key = value.trim().toLowerCase();
  const industry =
    industries.find((industry) =>
      [industry.id, industry.label, ...industry.aliases].some(
        (label) => label.toLowerCase() === key,
      ),
    ) ?? industries.find((industry) => industry.id === "general")!;
  if (!savedKind || savedKind === industry.siteKind) return industry;
  return {
    ...industry,
    siteKind: savedKind,
    tools: industry.tools.map((tool) =>
      tool === "online-shop" && savedKind === "website" ? "website" : tool,
    ),
  };
}

export function workspaceTools(industry: Industry) {
  return [
    ...new Set([
      ...(industry.modules.length ? ["industry"] : []),
      ...industry.tools,
      "documents",
      "expenses",
      "reports",
    ]),
  ].slice(0, 7);
}

export function workspaceCanUse(
  slug: string,
  industry: Industry,
  role: string,
) {
  if (slug === "website" || slug === "online-shop")
    return (
      role === "Owner" &&
      (slug === "website") === (industry.siteKind === "website")
    );
  if (["payments", "verification", "company-verification"].includes(slug))
    return role === "Owner";
  if (
    [
      "bookings",
      "customer-service",
      "industries",
      "financial-overview",
      "supplier-network",
      "payment-activity",
      "settlements",
      "imports",
      "team",
    ].includes(slug)
  )
    return ["Owner", "Manager"].includes(role);
  if (slug === "customer-access")
    return (
      ["services", "entertainment", "real-estate"].includes(industry.id) &&
      ["Owner", "Manager"].includes(role)
    );
  if (slug === "sales/new" || slug === "split-payments")
    return ["Owner", "Manager", "Cashier"].includes(role);
  return (
    slug !== "industry" ||
    (industry.modules.length > 0 &&
      (["Owner", "Manager"].includes(role) ||
        (industry.id === "entertainment" && role === "Cashier")))
  );
}

export const workspaceDirectory = directory.map(([slug, label, keywords]) => ({
  slug,
  label,
  keywords,
}));
export function workspaceLabel(slug: string) {
  return workspaceDirectory.find((tool) => tool.slug === slug)?.label ?? slug;
}

export function searchWorkspace(
  industry: Industry,
  role: string,
  query: string,
) {
  const term = query.trim().toLowerCase();
  const primary = workspaceTools(industry);
  if (!term) {
    const daily = dailyActions(industry.id, role, industry.siteKind);
    if (daily)
      return daily.map((action) => ({
        slug: dailyActionPath(action),
        label: action.label,
      }));
    return primary
      .filter((slug) => workspaceCanUse(slug, industry, role))
      .map((slug) => ({ slug, label: workspaceLabel(slug) }));
  }
  const modules =
    workspaceCanUse("industry", industry, role) && role !== "Cashier"
      ? industry.modules
          .filter((module) =>
            `${module.label} ${module.name} ${module.fields.map((field) => field.label).join(" ")}`
              .toLowerCase()
              .includes(term),
          )
          .map((module) => ({
            slug: `industry?module=${module.id}`,
            label: module.label,
          }))
      : [];
  const priority = (
    dailyActions(industry.id, role, industry.siteKind) ?? []
  ).flatMap((action) =>
    (action.slug === "industry" || action.view) &&
    action.label.toLowerCase().includes(term)
      ? [{ slug: dailyActionPath(action), label: action.label }]
      : [],
  );
  return [
    ...(industry.id==="real-estate" && ["Owner","Manager"].includes(role) && "apartments rent roll agent landlord vacancy leases portfolio".includes(term) ? [{slug:"industry?module=apartments",label:"Apartment rent roll"}]:[]),
    ...priority,
    ...modules,
    ...workspaceDirectory.filter(
      (tool) =>
        workspaceCanUse(tool.slug, industry, role) &&
        `${tool.label} ${tool.slug === "industry" ? industry.label : tool.keywords}`
          .toLowerCase()
          .includes(term),
    ),
  ];
}

export function industryActionReference(
  definition: IndustryModule,
  status: string,
  values: IndustryRecord["values"],
) {
  const moduleId = definition.id;
  if (definition.references?.[status]) return definition.references[status];
  if (
    (status === "Received" &&
      ["rent", "premiums"].includes(moduleId) &&
      !values.payment) ||
    (moduleId === "tickets" && status === "Issued" && Number(values.amount) > 0)
  )
    return "Payment reference";
  if (
    ["account-requests", "deposit-requests", "loan-reviews"].includes(
      moduleId,
    ) &&
    ["Approved", "Declined"].includes(status)
  )
    return "Decision reason";
  if (moduleId === "dispatch" && status === "Exception")
    return "Exception reason";
  if (moduleId === "batches" && status === "Released")
    return "Quality check reference";
  if (moduleId === "dispatch" && status === "Delivered" && !values.proof)
    return "Proof of delivery";
  return "";
}

export const ticketBars: Record<string, string> = {
  0: "nnnwwnwnn",
  1: "wnnwnnnnw",
  2: "nnwwnnnnw",
  3: "wnwwnnnnn",
  4: "nnnwwnnnw",
  5: "wnnwwnnnn",
  6: "nnwwwnnnn",
  7: "nnnwnnwnw",
  8: "wnnwnnwnn",
  9: "nnwwnnwnn",
  A: "wnnnnwnnw",
  B: "nnwnnwnnw",
  C: "wnwnnwnnn",
  D: "nnnnwwnnw",
  E: "wnnnwwnnn",
  F: "nnwnwwnnn",
  "*": "nwnnwnwnn",
};
