import type { Metadata } from "next";
import {
  TemplatesPageView,
  buildTemplatesMetadata,
} from "@/features/marketing/templates-page";

export async function generateMetadata(): Promise<Metadata> {
  return buildTemplatesMetadata("zh-CN");
}

export default async function EmailTemplatesPage() {
  return <TemplatesPageView locale="zh-CN" />;
}
