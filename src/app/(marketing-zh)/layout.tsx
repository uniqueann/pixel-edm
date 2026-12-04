import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  MarketingRootLayout,
  buildMarketingRootMetadata,
} from "@/features/marketing/marketing-root";

export async function generateMetadata(): Promise<Metadata> {
  return buildMarketingRootMetadata("zh-CN");
}

export default async function ZhMarketingRootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <MarketingRootLayout locale="zh-CN">{children}</MarketingRootLayout>;
}
