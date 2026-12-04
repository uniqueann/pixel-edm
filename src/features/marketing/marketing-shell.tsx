"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Brand } from "@/components/brand";
import { LocaleToggle } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import type { AppLocale } from "@/i18n/config";
import { localizeMarketingPath, stripMarketingLocalePrefix } from "@/lib/seo";
import { useMarketingAuth } from "./marketing-auth-context";
import styles from "./marketing.module.css";

export function MarketingHeader({ locale }: { locale: AppLocale }) {
  const pathname = usePathname();
  const t = useTranslations("marketing.nav");
  const { isSignedIn } = useMarketingAuth();
  const activeBasePath = stripMarketingLocalePrefix(pathname)?.basePath ?? "/";

  const homeHref = localizeMarketingPath("/", locale);
  const templatesHref = localizeMarketingPath("/email-templates", locale);
  const compareHref = localizeMarketingPath("/compare", locale);
  const pricingHref = localizeMarketingPath("/pricing", locale);
  const docsHref = localizeMarketingPath("/docs", locale);

  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <div className={styles.headerLeft}>
          <Link href={homeHref} className={styles.brandLink}>
            <Brand />
          </Link>
          <nav className={styles.headerNav} aria-label={t("ariaLabel")}>
            <Link
              href={homeHref}
              className={styles.navLink}
              aria-current={activeBasePath === "/" ? "page" : undefined}
            >
              {t("home")}
            </Link>
            <Link
              href={templatesHref}
              className={styles.navLink}
              aria-current={
                activeBasePath === "/email-templates" ? "page" : undefined
              }
            >
              {t("templates")}
            </Link>
            <Link
              href={compareHref}
              className={styles.navLink}
              aria-current={
                activeBasePath === "/compare" ||
                activeBasePath.startsWith("/compare/")
                  ? "page"
                  : undefined
              }
            >
              {t("compare")}
            </Link>
            <Link
              href={pricingHref}
              className={styles.navLink}
              aria-current={activeBasePath === "/pricing" ? "page" : undefined}
            >
              {t("pricing")}
            </Link>
            <Link
              href={docsHref}
              className={styles.navLink}
              aria-current={
                activeBasePath === "/docs" ||
                activeBasePath.startsWith("/docs/")
                  ? "page"
                  : undefined
              }
            >
              {t("docs")}
            </Link>
          </nav>
        </div>

        <div className={styles.headerActions}>
          <div className={styles.headerToggles}>
            <LocaleToggle />
            <ThemeToggle />
          </div>
          <div className={styles.headerCtas}>
            {isSignedIn ? (
              <Button asChild size="sm">
                <Link href="/dashboard">{t("goToDashboard")}</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/login">{t("signIn")}</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/register">{t("register")}</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

export function MarketingFooter({ locale }: { locale: AppLocale }) {
  const t = useTranslations("marketing.footer");
  const { isSignedIn } = useMarketingAuth();

  return (
    <footer className={styles.footer}>
      <div className={`${styles.container} ${styles.footerInner}`}>
        <p className={styles.footerTagline}>{t("tagline")}</p>
        <nav className={styles.footerNav} aria-label={t("ariaLabel")}>
          <Link
            href={localizeMarketingPath("/", locale)}
            className={styles.footerLink}
          >
            {t("home")}
          </Link>
          <Link
            href={localizeMarketingPath("/email-templates", locale)}
            className={styles.footerLink}
          >
            {t("templates")}
          </Link>
          <Link
            href={localizeMarketingPath("/compare", locale)}
            className={styles.footerLink}
          >
            {t("compare")}
          </Link>
          <Link
            href={localizeMarketingPath("/pricing", locale)}
            className={styles.footerLink}
          >
            {t("pricing")}
          </Link>
          <Link
            href={localizeMarketingPath("/docs", locale)}
            className={styles.footerLink}
          >
            {t("docs")}
          </Link>
          {isSignedIn ? (
            <Link href="/dashboard" className={styles.footerLink}>
              {t("goToDashboard")}
            </Link>
          ) : (
            <>
              <Link href="/login" className={styles.footerLink}>
                {t("signIn")}
              </Link>
              <Link href="/register" className={styles.footerLink}>
                {t("register")}
              </Link>
            </>
          )}
        </nav>
      </div>
    </footer>
  );
}

/** 公开营销页共享外框（挂载于多根布局内，同语种页面间切换保持不卸载）。 */
export function MarketingShell({
  locale,
  skipToContent,
  children,
}: {
  locale: AppLocale;
  skipToContent: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.shell}>
      <a className="skip-link" href="#main-content">
        {skipToContent}
      </a>
      <MarketingHeader locale={locale} />
      <main id="main-content" className={styles.main}>
        {children}
      </main>
      <MarketingFooter locale={locale} />
    </div>
  );
}
