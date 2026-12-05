import type { Metadata } from "next";
import { LegalPageView, buildLegalMetadata } from "@/features/legal/legal-page";

export async function generateMetadata(): Promise<Metadata> {
  return buildLegalMetadata("terms", "en");
}

export default async function EnglishTermsPage() {
  return <LegalPageView documentId="terms" locale="en" />;
}
