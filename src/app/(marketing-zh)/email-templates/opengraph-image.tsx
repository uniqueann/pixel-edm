import { STARTER_TEMPLATE_COUNT } from "@/lib/billing/edm-plan-catalog";
import { renderBrandOgImage } from "@/lib/og-image";

export const alt =
  "Pixel EDM Email Templates — 6 Plain-Text E-Commerce Starter Templates";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  return renderBrandOgImage({
    title: `${STARTER_TEMPLATE_COUNT} E-Commerce Email Templates Included Free`,
    subtitle:
      "Welcome, abandoned cart, promo, shipping, win-back, and review plain-text templates with dynamic variables and signed unsubscribe footers.",
    badges: [
      `${STARTER_TEMPLATE_COUNT} Starter Templates`,
      "7 Dynamic Variables",
      "Compliance Footer",
    ],
    routeLabel: "edm.contentup.cc/email-templates",
  });
}
