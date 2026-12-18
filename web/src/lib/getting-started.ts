import type { Industry } from "./industries";

export type GuideStep = Industry["firstTask"] & {
  done: boolean;
  status: string;
  optional?: boolean;
};
export type Guide = { businessId: string; steps: GuideStep[] };

type Progress = {
  factor?: boolean;
  firstRecord: boolean;
  structure: "individual" | "registered_entity" | null;
  verification:
    | "business_type_required"
    | "owner_identity_required"
    | "company_verification_required"
    | "verified";
  review: string;
  pageLive: boolean;
  draft: boolean;
  customerAccess?: boolean;
  payment: "direct" | "connected" | "pending" | "unknown" | "none";
};

export function guideSteps(industry: Industry, p: Progress): GuideStep[] {
  const verified = p.verification === "verified";
  const identity =
    verified || p.verification === "company_verification_required";
  const website = industry.siteKind === "website";
  const paymentReady = p.payment === "direct" || p.payment === "connected";
  const steps: GuideStep[] = [
    {
      slug: "settings",
      module: "",
      title: "Business profile",
      detail:
        "Your industry sets your daily tools. Update your business details in Settings.",
      done: true,
      status: "Saved",
    },
    {
      ...industry.firstTask,
      done: p.firstRecord,
      status: p.firstRecord ? "Added" : "Get started",
    },
    {
      slug: "verification",
      module: "",
      title: "Verify your identity",
      done: identity,
      status: identity
        ? "Verified"
        : !p.structure
          ? "Choose legal structure"
          : p.review,
      detail: !p.structure
        ? "Choose individual or sole proprietor if you trade in your own name. Registered entities need an extra check."
        : "Have your ID ready. You choose when to share your ID and selfie with Didit.",
    },
  ];
  if (p.structure === "registered_entity")
    steps.push({
      slug: "company-verification",
      module: "",
      title: "Verify your organisation",
      done: verified,
      status: verified
        ? "Verified"
        : identity
          ? p.review
          : "After identity check",
      detail:
        "Prepare registration evidence and proof of your authority to represent the organisation. A reviewer checks your role.",
    });
  const access = (
    {
      services: [
        "Offer appointments",
        "Publish available times for an active service and a staff member. Share your booking link with clients.",
      ],
      entertainment: [
        "Open ticket reservations",
        "Set up showtimes and seats, then choose which performances customers can reserve.",
      ],
      "real-estate": [
        "Share a rent receipt",
        "Use a tenant’s confirmed email to issue a private link for a rent record. Never post this link publicly.",
      ],
    } as Record<string, string[]>
  )[industry.id];
  if (access)
    steps.push({
      slug: "customer-access",
      module: "",
      title: access[0],
      detail: access[1],
      optional: true,
      done: verified && !!p.customerAccess,
      status: !verified
        ? "After verification"
        : p.customerAccess
          ? "Configured"
          : "Optional",
    });
  steps.push(
    {
      slug: website ? "website" : "online-shop",
      module: "",
      title: website ? "Publish your website" : "Publish your shop",
      done: p.pageLive,
      status: p.pageLive ? "Live" : p.draft ? "Draft saved" : "Choose a layout",
      detail:
        (website
          ? "Share your services, contact details and a booking or enquiry link."
          : "Choose a public address, catalogue and delivery or pickup details.") +
        (verified ? "" : " You can draft now and publish after verification."),
    },
    {
      slug: "payments",
      module: "",
      title: "Payments for delivered orders",
      optional: website,
      done: verified && paymentReady,
      status:
        p.payment === "unknown"
          ? "Check status"
          : p.payment === "pending"
            ? "Pending"
            : paymentReady
              ? verified
                ? p.payment === "direct"
                  ? "Direct payments"
                  : "Connected"
                : "Saved · verification needed"
              : website
                ? "Optional"
                : "Choose a method",
      detail:
        (website
          ? "Only needed if you take delivery orders. Your website has no checkout. "
          : "") +
        (p.payment === "direct"
          ? "Confirm transfers in your own account before marking an order paid. Direct methods take priority over online checkout."
          : p.payment === "pending"
            ? "Paystack needs to verify your settlement account. Check its status before accepting online payments."
            : "Save an M-Pesa till, Paybill or bank transfer destination. Online checkout needs merchant verification and a verified settlement account."),
    },
  );
  if (p.factor !== undefined)
    steps.push({
      slug: "centre",
      module: "",
      title: "Protect your account",
      optional: true,
      detail:
        "Set up an authenticator, check signed-in devices or redeem an invitation in Account centre.",
      status: p.factor ? "Enabled" : "Set up later",
      done: p.factor,
    });
  return steps;
}
