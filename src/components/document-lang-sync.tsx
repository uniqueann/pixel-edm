"use client";

import { useEffect } from "react";
import type { AppLocale } from "@/i18n/config";

/** 在跨路由组客户端软导航后，保持 `<html lang>` 与当前路由组的服务端语言同步。 */
export function DocumentLangSync({ locale }: { locale: AppLocale }) {
  useEffect(() => {
    if (document.documentElement.lang !== locale) {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  return null;
}
