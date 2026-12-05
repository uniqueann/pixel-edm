"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Menu, X } from "lucide-react";
import { Brand } from "@/components/brand";
import { LocaleToggle } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import type { AppLocale } from "@/i18n/config";
import { localizeMarketingPath, stripMarketingLocalePrefix } from "@/lib/seo";
import { useMarketingAuth } from "./marketing-auth-context";
import styles from "./marketing.module.css";

/** 移动端折叠菜单面板的固定 id，供菜单按钮 aria-controls 引用。 */
const MOBILE_MENU_ID = "marketing-mobile-menu";

export function MarketingHeader({ locale }: { locale: AppLocale }) {
  const pathname = usePathname();
  const t = useTranslations("marketing.nav");
  const { isSignedIn } = useMarketingAuth();
  const activeBasePath = stripMarketingLocalePrefix(pathname)?.basePath ?? "/";
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);

  const homeHref = localizeMarketingPath("/", locale);
  const templatesHref = localizeMarketingPath("/email-templates", locale);
  const compareHref = localizeMarketingPath("/compare", locale);
  const pricingHref = localizeMarketingPath("/pricing", locale);
  const docsHref = localizeMarketingPath("/docs", locale);

  const navItems = [
    {
      key: "home" as const,
      href: homeHref,
      current: activeBasePath === "/",
    },
    {
      key: "templates" as const,
      href: templatesHref,
      current: activeBasePath === "/email-templates",
    },
    {
      key: "compare" as const,
      href: compareHref,
      current:
        activeBasePath === "/compare" || activeBasePath.startsWith("/compare/"),
    },
    {
      key: "pricing" as const,
      href: pricingHref,
      current: activeBasePath === "/pricing",
    },
    {
      key: "docs" as const,
      href: docsHref,
      current:
        activeBasePath === "/docs" || activeBasePath.startsWith("/docs/"),
    },
  ];

  // 路由变化后收起面板，避免软导航后菜单悬挂在内容上方。
  useEffect(() => {
    // 路由变化是外部导航事件；此处同步收起仅触发一次额外渲染。
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMobileOpen(false);
  }, [pathname]);

  // 视口回到桌面宽度时收起面板，保证 aria-expanded 与可见性一致。
  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 641px)");
    const handleChange = () => {
      if (desktopQuery.matches) setMobileOpen(false);
    };
    desktopQuery.addEventListener("change", handleChange);
    return () => desktopQuery.removeEventListener("change", handleChange);
  }, []);

  // Esc 关闭移动菜单并把焦点交还菜单按钮。
  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setMobileOpen(false);
      menuTriggerRef.current?.focus();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  const closeMobileMenu = () => setMobileOpen(false);

  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <div className={styles.headerLeft}>
          <Link href={homeHref} className={styles.brandLink}>
            <Brand />
          </Link>
          <nav className={styles.headerNav} aria-label={t("ariaLabel")}>
            {navItems.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                className={styles.navLink}
                aria-current={item.current ? "page" : undefined}
              >
                {t(item.key)}
              </Link>
            ))}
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
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className={styles.headerSignIn}
                >
                  <Link href="/login">{t("signIn")}</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/register">{t("register")}</Link>
                </Button>
              </>
            )}
          </div>
        </div>

        <div className={styles.mobileMenuButton}>
          <Button
            ref={menuTriggerRef}
            type="button"
            variant="ghost"
            size="icon"
            className={styles.menuTrigger}
            aria-expanded={mobileOpen}
            aria-controls={MOBILE_MENU_ID}
            aria-label={t("menuLabel")}
            onClick={() => setMobileOpen((open) => !open)}
          >
            {mobileOpen ? <X aria-hidden /> : <Menu aria-hidden />}
          </Button>
        </div>
      </div>

      <div
        id={MOBILE_MENU_ID}
        className={styles.mobileMenu}
        hidden={!mobileOpen}
      >
        <div
          role="navigation"
          aria-label={t("menuAriaLabel")}
          className={styles.mobileNav}
        >
          {navItems.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className={styles.mobileNavLink}
              aria-current={item.current ? "page" : undefined}
              onClick={closeMobileMenu}
            >
              {t(item.key)}
            </Link>
          ))}
        </div>
        <div className={styles.mobileMenuMeta}>
          {isSignedIn ? null : (
            <Link
              href="/login"
              className={styles.mobileSignIn}
              onClick={closeMobileMenu}
            >
              {t("signIn")}
            </Link>
          )}
          <div className={styles.mobileMenuToggles}>
            <LocaleToggle />
            <ThemeToggle />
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
          <Link
            href={localizeMarketingPath("/privacy", locale)}
            className={styles.footerLink}
          >
            {t("privacy")}
          </Link>
          <Link
            href={localizeMarketingPath("/terms", locale)}
            className={styles.footerLink}
          >
            {t("terms")}
          </Link>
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
