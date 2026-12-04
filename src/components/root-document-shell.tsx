import type { ReactNode } from "react";
import "@fontsource/fraunces/600.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@/app/globals.css";
import { Providers } from "@/components/providers";
import type { AppLocale } from "@/i18n/config";

/** 共享 HTML 文档壳组件（无动态请求依赖，供多根布局共用）。 */
export function RootDocumentShell({
  locale,
  messages,
  children,
}: {
  locale: AppLocale;
  messages: Record<string, unknown>;
  children: ReactNode;
}) {
  return (
    <html lang={locale} suppressHydrationWarning>
      <body>
        <Providers locale={locale} messages={messages}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
