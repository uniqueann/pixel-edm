import type { Metadata } from "next";
import {
  DocsIndexPageView,
  buildDocsIndexMetadata,
} from "@/features/docs/docs-index-page";

export async function generateMetadata(): Promise<Metadata> {
  return buildDocsIndexMetadata("zh-CN");
}

export default async function DocsIndexPage() {
  return <DocsIndexPageView locale="zh-CN" />;
}
