"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import type { AppLocale } from "@/i18n/config";

export function Providers({
  locale,
  messages,
  children,
}: {
  locale: AppLocale;
  messages: Record<string, unknown>;
  children: ReactNode;
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
      }),
  );
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={messages as AbstractIntlMessages}
      timeZone="UTC"
    >
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        disableTransitionOnChange
      >
        <QueryClientProvider client={client}>
          {children}
          <Toaster richColors position="bottom-center" />
        </QueryClientProvider>
      </ThemeProvider>
    </NextIntlClientProvider>
  );
}
