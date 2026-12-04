import type { Metadata } from "next";
import {
  CompareDetailPageView,
  buildCompareDetailMetadata,
} from "@/features/marketing/compare-detail-page";
import { PUBLIC_COMPARE_SLUGS } from "@/lib/seo";

export function generateStaticParams() {
  return PUBLIC_COMPARE_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return buildCompareDetailMetadata(slug, "en");
}

export default async function EnglishCompareSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <CompareDetailPageView slug={slug} locale="en" />;
}
