import type { Metadata } from "next";
import {
  HomePageView,
  buildHomeMetadata,
} from "@/features/marketing/home-page";

export async function generateMetadata(): Promise<Metadata> {
  return buildHomeMetadata("zh-CN");
}

export default async function LandingPage() {
  return <HomePageView locale="zh-CN" />;
}
