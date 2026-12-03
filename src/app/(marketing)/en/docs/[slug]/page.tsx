import type { Metadata } from "next";
import {
  DocsArticlePageView,
  buildDocsArticleMetadata,
} from "@/features/docs/docs-article-page";
import { HELP_SECTION_IDS } from "@/features/help/docs-data";

export function generateStaticParams() {
  return HELP_SECTION_IDS.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return buildDocsArticleMetadata(slug, "en");
}

export default async function EnglishDocsSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <DocsArticlePageView slug={slug} locale="en" />;
}
