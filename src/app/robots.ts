import type { MetadataRoute } from "next";
import { buildRobotsConfig } from "@/lib/seo";
import { safeSiteUrl } from "@/lib/supabase/config";

export default function robots(): MetadataRoute.Robots {
  return buildRobotsConfig(process.env.VERCEL_ENV, safeSiteUrl());
}
