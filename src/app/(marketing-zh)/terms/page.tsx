import type { Metadata } from "next";
import { LegalPageView, buildLegalMetadata } from "@/features/legal/legal-page";

export async function generateMetadata(): Promise<Metadata> {
  return buildLegalMetadata("terms", "zh-CN");
}

export default async function TermsPage() {
  return <LegalPageView documentId="terms" locale="zh-CN" />;
}
