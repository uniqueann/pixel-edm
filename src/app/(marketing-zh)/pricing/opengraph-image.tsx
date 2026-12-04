import { EDM_PLAN_CATALOG, formatUsd } from "@/lib/billing/edm-plan-catalog";
import { renderBrandOgImage } from "@/lib/og-image";

export const alt = "Pixel EDM Pricing — Free, Pro, and Team Plans";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  return renderBrandOgImage({
    title: "Clear Pricing That Scales With Your List",
    subtitle:
      "Pay only for workspace contacts, collaboration seats, and audit visibility — connect your own ESP with zero per-email markup.",
    badges: [
      `Free ${formatUsd(EDM_PLAN_CATALOG.free.monthlyUsd)}/mo`,
      `Pro ${formatUsd(EDM_PLAN_CATALOG.pro.monthlyUsd)}/mo`,
      `Team ${formatUsd(EDM_PLAN_CATALOG.team.monthlyUsd)}/mo`,
    ],
    routeLabel: "edm.contentup.cc/pricing",
  });
}
