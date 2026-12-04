import type { Metadata } from "next";
import {
  PricingPageView,
  buildPricingMetadata,
} from "@/features/marketing/pricing-page";

export async function generateMetadata(): Promise<Metadata> {
  return buildPricingMetadata("zh-CN");
}

export default async function PricingPage() {
  return <PricingPageView locale="zh-CN" />;
}
