import { renderBrandOgImage } from "@/lib/og-image";

export const alt = "Pixel EDM Documentation & Sending Guides";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  return renderBrandOgImage({
    title: "Documentation & Sending Guides",
    subtitle:
      "Step-by-step guides for DirectMail DNS & EventBridge receipts, consented imports, campaign snapshot locking, and launch checks.",
    badges: [
      "DirectMail Walkthrough",
      "Consent & Suppression",
      "30-Min Launch Checklist",
    ],
    routeLabel: "edm.contentup.cc/docs",
  });
}
