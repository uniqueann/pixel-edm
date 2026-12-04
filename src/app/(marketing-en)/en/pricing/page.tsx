import type { Metadata } from "next";
import {
  PricingPageView,
  buildPricingMetadata,
} from "@/features/marketing/pricing-page";

export async function generateMetadata(): Promise<Metadata> {
  return buildPricingMetadata("en");
}

export default async function EnglishPricingPage() {
  return <PricingPageView locale="en" />;
}
