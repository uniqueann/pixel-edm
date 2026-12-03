import type { Metadata } from "next";
import {
  CompareIndexPageView,
  buildCompareIndexMetadata,
} from "@/features/marketing/compare-index-page";

export async function generateMetadata(): Promise<Metadata> {
  return buildCompareIndexMetadata("en");
}

export default async function EnglishComparePage() {
  return <CompareIndexPageView locale="en" />;
}
