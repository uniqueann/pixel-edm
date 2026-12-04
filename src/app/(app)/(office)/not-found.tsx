import Link from "next/link";
import { getTranslations } from "next-intl/server";

/** 工作台内部 404 边界：保留外层 AppShell 顶栏与工作区切换器，避免嵌套 main 标签。 */
export default async function OfficeNotFoundPage() {
  const t = await getTranslations("shell.notFound");
  return (
    <section className="auth-wrap">
      <h1>{t("title")}</h1>
      <Link href="/dashboard">{t("backToApp")}</Link>
    </section>
  );
}
