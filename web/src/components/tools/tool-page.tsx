"use client";
import { LiveSync } from "@/components/live-sync";
import { T } from "@/components/locale";
import Link from "next/link";
import { Button, PageHeading } from "@/components/ui";
import { features } from "./common";
import { WorkspaceLinks } from "@/components/workspace/shell";
import { industryFor } from "@/lib/industries";
import { useDemo } from "@/lib/store";
import {
  AdvancedCheckout,
  ScannerTool,
  BasketsTool,
  PromotionsTool,
  ReturnsTool,
  DocumentsTool,
  RegisterTool,
} from "./selling";
import {
  StocktakesTool,
  ExpiryTool,
  VariantsTool,
  MovementsTool,
  TransfersTool,
} from "./stock";
import {
  CompareTool,
  DeliveriesTool,
  LoyaltyTool,
  BranchesTool,
  OnlineShopTool,
  PortalTool,
  PreferencesTool,
} from "./growth";
const screens: Record<string, React.ComponentType> = {
  scanner: ScannerTool,
  baskets: BasketsTool,
  promotions: PromotionsTool,
  "split-payments": () => <AdvancedCheckout splitByDefault />,
  returns: ReturnsTool,
  documents: DocumentsTool,
  register: RegisterTool,
  stocktakes: StocktakesTool,
  expiry: ExpiryTool,
  variants: VariantsTool,
  movements: MovementsTool,
  transfers: TransfersTool,
  compare: CompareTool,
  deliveries: DeliveriesTool,
  loyalty: LoyaltyTool,
  branches: BranchesTool,
  "online-shop": OnlineShopTool,
  "customer-portal": PortalTool,
  sync: LiveSync,
  preferences: PreferencesTool,
};
export const toolSlugs = ["tools", ...Object.keys(screens)];
function ToolsHub() {
  const { state, store } = useDemo();
  const industry = industryFor(state.profile.type);
  return (
    <>
      <PageHeading title="Workspace tools" eyebrow={industry.label}>
        {["Owner", "Manager"].includes(store.workspace?.role ?? "") && (
          <Button href="/dashboard/industries" variant="secondary">
            <T>Industry workflows</T>
          </Button>
        )}
      </PageHeading>
      <WorkspaceLinks includeIndustry />
    </>
  );
}

export function ToolPage({ slug }: { slug: string }) {
  if (slug === "tools") return <ToolsHub />;
  const feature = features.find((f) => f.slug === slug)!;
  const View = screens[slug];
  return (
    <>
      <Link className="back-link" href="/dashboard/tools">
        <T>← Workspace tools</T>
      </Link>
      <PageHeading title={feature.title} description={feature.description} />
      <View />
    </>
  );
}
