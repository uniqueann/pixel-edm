import {
  HELP_SECTION_IDS,
  getHelpSectionBySlug,
  stripInlineCodeTicks,
} from "@/features/help/docs-data";
import { renderBrandOgImage } from "@/lib/og-image";

export const alt = "Pixel EDM Sending Guide";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return HELP_SECTION_IDS.map((slug) => ({ slug }));
}

export default async function Image({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const section = getHelpSectionBySlug(slug, "en");

  if (!section) {
    return renderBrandOgImage({
      title: "Documentation & Sending Guides",
      subtitle:
        "Guides for connecting your own ESP, managing consented contacts, and locking campaign snapshots.",
      badges: ["Pixel EDM Docs", "BYO ESP", "edm.contentup.cc"],
      routeLabel: "edm.contentup.cc/docs",
    });
  }

  return renderBrandOgImage({
    title: stripInlineCodeTicks(section.title),
    subtitle: stripInlineCodeTicks(section.summary),
    badges: [
      section.targetRoleLabel,
      `${section.readingMinutes} min read`,
      "Pixel EDM Docs",
    ],
    routeLabel: `edm.contentup.cc/docs/${section.slug}`,
  });
}
