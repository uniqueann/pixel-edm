"use client";

import Link from "next/link";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@/app/globals.css";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="zh-CN">
      <body>
        <main className="auth-wrap">
          <section className="auth-card">
            <h1>页面暂时无法加载</h1>
            <p className="hint">
              请重试一次；如果问题持续，可以返回首页或重新登录。
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" onClick={reset}>
                重新尝试
              </Button>
              <Button asChild variant="outline">
                <Link href="/">返回首页</Link>
              </Button>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
