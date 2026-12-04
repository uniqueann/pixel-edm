import type { Metadata } from "next";
import {
  CompareIndexPageView,
  buildCompareIndexMetadata,
} from "@/features/marketing/compare-index-page";

export async function generateMetadata(): Promise<Metadata> {
  return buildCompareIndexMetadata("zh-CN");
}

export default async function ComparePage() {
  return <CompareIndexPageView locale="zh-CN" />;
}
