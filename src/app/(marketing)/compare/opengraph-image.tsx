import { renderBrandOgImage } from "@/lib/og-image";

export const alt =
  "Pixel EDM Compare — BYO ESP Workspace vs Mailchimp, Klaviyo, or Raw ESP";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  return renderBrandOgImage({
    title: "Compare Email Architectures Honestly",
    subtitle:
      "See how Pixel EDM's two-bill BYO ESP model compares with Mailchimp, Klaviyo, and raw cloud ESP consoles.",
    badges: ["Zero ESP Markup", "Honest Tradeoffs", "Consent Guardrails"],
    routeLabel: "edm.contentup.cc/compare",
  });
}
