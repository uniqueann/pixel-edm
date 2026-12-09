export const authCookieName = "pixel-edm-auth";
export const DEFAULT_PUBLIC_SITE_URL = "https://edm.pixelsai.app";

export function isConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
export function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("请先配置 Supabase 连接信息");
  return { url, key };
}
export function siteUrl() {
  const value = process.env.NEXT_PUBLIC_SITE_URL;
  if (!value) throw new Error("请配置本站回调地址");
  return new URL(value).origin;
}

/** 公开页 Metadata / robots / sitemap 专用安全站点地址，未配置或无效时回退默认生产域名。 */
export function safeSiteUrl(): string {
  const value = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!value) return DEFAULT_PUBLIC_SITE_URL;
  try {
    return new URL(value).origin;
  } catch {
    return DEFAULT_PUBLIC_SITE_URL;
  }
}

/** 判断请求是否携带 Supabase 会话 Cookie（主 Cookie 或分片 `.0`/`.1`），排除 PKCE 临时校验 Cookie。 */
export function hasSupabaseAuthCookie(
  cookies: readonly { name: string }[],
): boolean {
  return cookies.some(
    (item) =>
      item.name === authCookieName ||
      item.name.startsWith(`${authCookieName}.`),
  );
}

/** 解析浏览器 `document.cookie` 字符串并检测是否存在 Supabase 会话 Cookie。 */
export function hasBrowserSupabaseAuthCookie(cookieString: string): boolean {
  if (!cookieString) return false;
  const parsedCookies = cookieString
    .split(";")
    .map((entry) => {
      const separatorIndex = entry.indexOf("=");
      const name = (
        separatorIndex === -1 ? entry : entry.slice(0, separatorIndex)
      ).trim();
      return { name };
    })
    .filter((entry) => entry.name.length > 0);
  return hasSupabaseAuthCookie(parsedCookies);
}

/**
 * 注册、OAuth 的回调。普通注册只用精确 /auth/callback（引导页由回调默认），
 * 只有重置密码和邀请才附带 next，避免未入白名单的地址回退到共享 Site URL。
 */
export function authCallbackUrl(next?: string) {
  const callback = `${siteUrl()}/auth/callback`;
  const supportedNext =
    next === "/reset-password" ||
    (typeof next === "string" && next.startsWith("/invite/"))
      ? next
      : null;
  return supportedNext
    ? `${callback}?next=${encodeURIComponent(supportedNext)}`
    : callback;
}

/** 重置密码邮件的 redirectTo。斜杠不编码，与已验收的白名单写法一致。 */
export function passwordRecoveryRedirectUrl() {
  return `${siteUrl()}/auth/callback?next=/reset-password`;
}
