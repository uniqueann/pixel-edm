import type { Metadata } from "next";
import {
  HomePageView,
  buildHomeMetadata,
} from "@/features/marketing/home-page";

export async function generateMetadata(): Promise<Metadata> {
  return buildHomeMetadata("en");
}

export default async function EnglishLandingPage() {
  return <HomePageView locale="en" />;
}
