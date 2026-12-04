import type { Metadata } from "next";
import {
  TemplatesPageView,
  buildTemplatesMetadata,
} from "@/features/marketing/templates-page";

export async function generateMetadata(): Promise<Metadata> {
  return buildTemplatesMetadata("en");
}

export default async function EnglishEmailTemplatesPage() {
  return <TemplatesPageView locale="en" />;
}
