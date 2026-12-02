import "server-only";
import { getCachedAuthMember } from "@/i18n/locale";

/** 在公开页面中安全读取当前登录态；匿名请求无会话 Cookie 时不查询数据库。 */
export async function resolveMarketingSignedIn(): Promise<boolean> {
  try {
    const { user } = await getCachedAuthMember();
    return Boolean(user);
  } catch {
    return false;
  }
}
