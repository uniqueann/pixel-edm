import { renderBrandOgImage } from "@/lib/og-image";

export const alt =
  "Pixel EDM — Calm Email Marketing on Your Own ESP (edm.contentup.cc)";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  return renderBrandOgImage({
    title: "Calm Email Marketing on Your Own ESP",
    subtitle:
      "Connect Alibaba DirectMail, Amazon SES, or SendGrid with consent-first lists, snapshot locking, and zero per-send markup.",
    badges: ["Zero ESP Markup", "6 Starter Templates", "Signed Unsubscribe"],
    routeLabel: "edm.contentup.cc",
  });
}
