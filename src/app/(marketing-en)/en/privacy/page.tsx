import type { Metadata } from "next";
import { LegalPageView, buildLegalMetadata } from "@/features/legal/legal-page";

export async function generateMetadata(): Promise<Metadata> {
  return buildLegalMetadata("privacy", "en");
}

export default async function EnglishPrivacyPage() {
  return <LegalPageView documentId="privacy" locale="en" />;
}
