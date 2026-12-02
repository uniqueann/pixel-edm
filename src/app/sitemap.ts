import type { MetadataRoute } from "next";
import { buildSitemapEntries } from "@/lib/seo";
import { safeSiteUrl } from "@/lib/supabase/config";

export default function sitemap(): MetadataRoute.Sitemap {
  return buildSitemapEntries(safeSiteUrl());
}
