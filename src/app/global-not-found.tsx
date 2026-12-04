import type { Metadata } from "next";
import { RootDocumentShell } from "@/components/root-document-shell";
import { MarketingAuthProvider } from "@/features/marketing/marketing-auth-context";
import { MarketingNotFound } from "@/features/marketing/marketing-not-found";
import { MarketingShell } from "@/features/marketing/marketing-shell";
import { MARKETING_CLIENT_NAMESPACES } from "@/i18n/config";
import { loadMessagesByNamespaces } from "@/i18n/messages";
import { safeSiteUrl } from "@/lib/supabase/config";

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(safeSiteUrl()),
    title: "没有找到这个页面 · 卖家邮局",
    description: "你访问的页面不存在或已被移动。",
    robots: { index: false, follow: false },
  };
}

export default async function GlobalNotFound() {
  const messages = await loadMessagesByNamespaces(
    "zh-CN",
    MARKETING_CLIENT_NAMESPACES,
  );
  const skipToContent =
    typeof messages.shell?.skipToContent === "string"
      ? messages.shell.skipToContent
      : "跳到内容";

  return (
    <RootDocumentShell locale="zh-CN" messages={messages}>
      <MarketingAuthProvider>
        <MarketingShell locale="zh-CN" skipToContent={skipToContent}>
          <MarketingNotFound locale="zh-CN" />
        </MarketingShell>
      </MarketingAuthProvider>
    </RootDocumentShell>
  );
}
