import type { Metadata } from "next";
import { LegalPageView, buildLegalMetadata } from "@/features/legal/legal-page";

export async function generateMetadata(): Promise<Metadata> {
  return buildLegalMetadata("privacy", "zh-CN");
}

export default async function PrivacyPage() {
  return <LegalPageView documentId="privacy" locale="zh-CN" />;
}
