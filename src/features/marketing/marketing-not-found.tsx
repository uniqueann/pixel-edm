import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AppLocale } from "@/i18n/config";
import { localizeMarketingPath } from "@/lib/seo";

const NOT_FOUND_COPY: Record<
  AppLocale,
  {
    code: string;
    title: string;
    description: string;
    homeLabel: string;
    workspaceLabel: string;
  }
> = {
  "zh-CN": {
    code: "404",
    title: "没有找到这个页面",
    description: "你访问的页面可能已调整路径、下线，或链接地址拼写有误。",
    homeLabel: "返回首页",
    workspaceLabel: "进入工作台",
  },
  en: {
    code: "404",
    title: "Page not found",
    description:
      "The page you requested may have moved, been removed, or has an incorrect URL.",
    homeLabel: "Back to home",
    workspaceLabel: "Open workspace",
  },
};

/** 公开营销页静态 404 视图（纯服务端组件，零动态请求依赖）。 */
export function MarketingNotFound({ locale }: { locale: AppLocale }) {
  const copy = NOT_FOUND_COPY[locale];

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col items-start gap-5 px-5 py-20 sm:py-28">
      <p className="m-0 font-mono text-xs font-medium tracking-widest text-muted-foreground uppercase">
        {copy.code}
      </p>
      <h1 className="m-0 font-[Fraunces,serif] text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
        {copy.title}
      </h1>
      <p className="m-0 max-w-lg text-base leading-relaxed text-muted-foreground">
        {copy.description}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Button asChild>
          <Link href={localizeMarketingPath("/", locale)}>
            <ArrowLeft aria-hidden="true" />
            {copy.homeLabel}
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard">
            {copy.workspaceLabel}
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </section>
  );
}
