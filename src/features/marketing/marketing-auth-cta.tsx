"use client";

import type { ComponentProps, ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AppLocale } from "@/i18n/config";
import { localizeMarketingPath } from "@/lib/seo";
import docsStyles from "@/features/docs/docs.module.css";
import { useMarketingAuth } from "./marketing-auth-context";
import styles from "./marketing.module.css";

type ButtonSize = ComponentProps<typeof Button>["size"];
type ButtonVariant = ComponentProps<typeof Button>["variant"];

/** 根据客户端非阻塞登录态切换跳转地址与文案的公开页行动按钮。 */
export function MarketingAuthLinkButton({
  signedInHref,
  signedInLabel,
  anonymousHref,
  anonymousLabel,
  variant = "default",
  size = "default",
  className,
  showArrow = false,
}: {
  signedInHref: string;
  signedInLabel: string;
  anonymousHref: string;
  anonymousLabel: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  showArrow?: boolean;
}) {
  const { isSignedIn } = useMarketingAuth();
  const href = isSignedIn ? signedInHref : anonymousHref;
  const label = isSignedIn ? signedInLabel : anonymousLabel;

  return (
    <Button asChild variant={variant} size={size} className={className}>
      <Link href={href}>
        {label}
        {showArrow ? <ArrowRight aria-hidden="true" /> : null}
      </Link>
    </Button>
  );
}

/** 首页底部收口 CTA：已登录仅展示进入工作台，匿名展示注册与查看定价。 */
export function MarketingClosingActions({
  signedInLabel,
  primaryLabel,
  secondaryLabel,
  secondaryHref,
}: {
  signedInLabel: string;
  primaryLabel: string;
  secondaryLabel: string;
  secondaryHref: string;
}) {
  const { isSignedIn } = useMarketingAuth();

  return (
    <div className={styles.closingActions}>
      {isSignedIn ? (
        <Button asChild size="lg">
          <Link href="/dashboard">
            {signedInLabel}
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      ) : (
        <>
          <Button asChild size="lg">
            <Link href="/register">
              {primaryLabel}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href={secondaryHref}>{secondaryLabel}</Link>
          </Button>
        </>
      )}
    </div>
  );
}

/** 仅在客户端检测到已登录会话时渲染工作台快捷入口。 */
export function MarketingSignedInOnly({ children }: { children: ReactNode }) {
  const { isSignedIn } = useMarketingAuth();
  if (!isSignedIn) return null;
  return <>{children}</>;
}

/** 文档详情页底部 CTA 卡片，随客户端登录态切换工作台或注册引导。 */
export function MarketingDocsCtaCard({
  locale,
  copy,
}: {
  locale: AppLocale;
  copy: {
    ctaTitle: string;
    ctaDescription: string;
    ctaSignedInDescription: string;
    ctaRegister: string;
    ctaPricing: string;
    ctaWorkspace: string;
    ctaWorkspaceHelp: string;
  };
}) {
  const { isSignedIn } = useMarketingAuth();

  return (
    <div className={docsStyles.ctaCard}>
      <div className={docsStyles.ctaCopy}>
        <h2 className={docsStyles.ctaTitle}>{copy.ctaTitle}</h2>
        <p className={docsStyles.ctaDescription}>
          {isSignedIn ? copy.ctaSignedInDescription : copy.ctaDescription}
        </p>
      </div>
      <div className={docsStyles.ctaActions}>
        {isSignedIn ? (
          <>
            <Button asChild>
              <Link href="/dashboard">
                {copy.ctaWorkspace}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/help">{copy.ctaWorkspaceHelp}</Link>
            </Button>
          </>
        ) : (
          <>
            <Button asChild>
              <Link href="/register">
                {copy.ctaRegister}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={localizeMarketingPath("/pricing", locale)}>
                {copy.ctaPricing}
              </Link>
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

/** DirectMail 图文教程公开模式下的主行动链接。 */
export function DirectMailPublicPrimaryLink({
  signedInLabel,
  anonymousLabel,
}: {
  signedInLabel: string;
  anonymousLabel: string;
}) {
  const { isSignedIn } = useMarketingAuth();

  return (
    <Link
      href={isSignedIn ? "/settings" : "/register?next=/settings"}
      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[11px] bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 sm:min-h-10"
    >
      {isSignedIn ? signedInLabel : anonymousLabel}
      <ArrowUpRight className="size-4" aria-hidden="true" />
    </Link>
  );
}
