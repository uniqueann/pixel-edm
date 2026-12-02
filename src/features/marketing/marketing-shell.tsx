"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Brand } from "@/components/brand";
import { LocaleToggle } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import styles from "./marketing.module.css";

export function MarketingHeader({ isSignedIn }: { isSignedIn: boolean }) {
  const pathname = usePathname();
  const t = useTranslations("marketing.nav");

  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <div className={styles.headerLeft}>
          <Link href="/" className={styles.brandLink}>
            <Brand />
          </Link>
          <nav className={styles.headerNav} aria-label={t("ariaLabel")}>
            <Link
              href="/"
              className={styles.navLink}
              aria-current={pathname === "/" ? "page" : undefined}
            >
              {t("home")}
            </Link>
            <Link
              href="/pricing"
              className={styles.navLink}
              aria-current={pathname === "/pricing" ? "page" : undefined}
            >
              {t("pricing")}
            </Link>
            <Link
              href="/docs"
              className={styles.navLink}
              aria-current={
                pathname === "/docs" || pathname.startsWith("/docs/")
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

export function MarketingFooter({ isSignedIn }: { isSignedIn: boolean }) {
  const t = useTranslations("marketing.footer");

  return (
    <footer className={styles.footer}>
      <div className={`${styles.container} ${styles.footerInner}`}>
        <p className={styles.footerTagline}>{t("tagline")}</p>
        <nav className={styles.footerNav} aria-label={t("ariaLabel")}>
          <Link href="/" className={styles.footerLink}>
            {t("home")}
          </Link>
          <Link href="/pricing" className={styles.footerLink}>
            {t("pricing")}
          </Link>
          <Link href="/docs" className={styles.footerLink}>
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
