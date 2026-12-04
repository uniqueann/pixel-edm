import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  MarketingRootLayout,
  buildMarketingRootMetadata,
} from "@/features/marketing/marketing-root";

export async function generateMetadata(): Promise<Metadata> {
  return buildMarketingRootMetadata("en");
}

export default async function EnMarketingRootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <MarketingRootLayout locale="en">{children}</MarketingRootLayout>;
}
