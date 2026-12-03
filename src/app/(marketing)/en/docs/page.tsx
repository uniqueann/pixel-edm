import type { Metadata } from "next";
import {
  DocsIndexPageView,
  buildDocsIndexMetadata,
} from "@/features/docs/docs-index-page";

export async function generateMetadata(): Promise<Metadata> {
  return buildDocsIndexMetadata("en");
}

export default async function EnglishDocsIndexPage() {
  return <DocsIndexPageView locale="en" />;
}
