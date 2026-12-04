import { getCompareDetail } from "@/features/marketing/compare-data";
import { renderBrandOgImage } from "@/lib/og-image";
import { PUBLIC_COMPARE_SLUGS, isPublicCompareSlug } from "@/lib/seo";

export const alt = "Pixel EDM Architecture Comparison";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return PUBLIC_COMPARE_SLUGS.map((slug) => ({ slug }));
}

export default async function Image({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!isPublicCompareSlug(slug)) {
    return renderBrandOgImage({
      title: "Compare Pixel EDM",
      subtitle:
        "Clear architectural and billing comparisons for store email teams.",
      badges: ["BYO ESP", "Zero Markup", "edm.contentup.cc"],
      routeLabel: "edm.contentup.cc/compare",
    });
  }

  const detail = getCompareDetail(slug, "en");
  return renderBrandOgImage({
    title: detail.pageTitle,
    subtitle: detail.summary,
    badges: ["Two-Bill Model", "Honest Tradeoffs", "Pixel EDM"],
    routeLabel: `edm.contentup.cc/compare/${slug}`,
  });
}
