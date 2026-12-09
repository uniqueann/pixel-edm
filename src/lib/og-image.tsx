import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { safeSiteUrl } from "@/lib/supabase/config";

export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;

type FontSpec = {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 600;
  style: "normal";
};

let cachedFontsPromise: Promise<FontSpec[]> | null = null;

async function readSafeFont(
  reader: () => Promise<Buffer>,
  name: string,
  weight: 400 | 600,
): Promise<FontSpec | null> {
  try {
    const buffer = await reader();
    const arrayBuffer = Uint8Array.from(buffer).buffer;
    return {
      name,
      data: arrayBuffer,
      weight,
      style: "normal",
    };
  } catch {
    return null;
  }
}

async function loadOgFonts(): Promise<FontSpec[]> {
  if (!cachedFontsPromise) {
    cachedFontsPromise = Promise.all([
      readSafeFont(
        () =>
          readFile(
            join(
              process.cwd(),
              "node_modules",
              "@fontsource",
              "fraunces",
              "files",
              "fraunces-latin-600-normal.woff",
            ),
          ),
        "Fraunces",
        600,
      ),
      readSafeFont(
        () =>
          readFile(
            join(
              process.cwd(),
              "node_modules",
              "@fontsource",
              "ibm-plex-sans",
              "files",
              "ibm-plex-sans-latin-400-normal.woff",
            ),
          ),
        "IBM Plex Sans",
        400,
      ),
      readSafeFont(
        () =>
          readFile(
            join(
              process.cwd(),
              "node_modules",
              "@fontsource",
              "ibm-plex-sans",
              "files",
              "ibm-plex-sans-latin-600-normal.woff",
            ),
          ),
        "IBM Plex Sans",
        600,
      ),
      readSafeFont(
        () =>
          readFile(
            join(
              process.cwd(),
              "node_modules",
              "@fontsource",
              "ibm-plex-mono",
              "files",
              "ibm-plex-mono-latin-400-normal.woff",
            ),
          ),
        "IBM Plex Mono",
        400,
      ),
    ]).then((items) => items.filter((item): item is FontSpec => item !== null));
  }
  return cachedFontsPromise;
}

/** OG 图展示用的站点域名，跟随 NEXT_PUBLIC_SITE_URL，未配置时回退默认生产域名。 */
export function ogSiteHost(): string {
  return new URL(safeSiteUrl()).host;
}

export async function renderBrandOgImage(input: {
  title: string;
  subtitle: string;
  badges: readonly string[];
  /** 以 / 开头的站内路径；首页传空字符串，域名统一由 OG 渲染器派生。 */
  routePath: string;
}) {
  const fonts = await loadOgFonts();
  const titleFontSize = input.title.length > 48 ? 44 : 54;
  const siteHost = ogSiteHost();
  const routeLabel = input.routePath
    ? `${siteHost}${input.routePath}`
    : siteHost;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        backgroundColor: "#f6f6f3",
        color: "#1c2b45",
        padding: "56px 64px",
        fontFamily: "IBM Plex Sans, sans-serif",
      }}
    >
      {/* 顶栏品牌识别与域名 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingBottom: "28px",
          borderBottom: "1px solid #e5e4de",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
          }}
        >
          <div
            style={{
              width: "48px",
              height: "48px",
              borderRadius: "12px",
              backgroundColor: "#e9ecf1",
              border: "1px solid #e5e4de",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#1c2b45"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="2" y="4" width="20" height="16" rx="2" />
              <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
            </svg>
          </div>
          <div
            style={{
              display: "flex",
              fontFamily: "Fraunces, serif",
              fontSize: "28px",
              fontWeight: 600,
              color: "#1c2b45",
              letterSpacing: "-0.01em",
            }}
          >
            Pixel EDM
          </div>
        </div>

        <div
          style={{
            display: "flex",
            fontFamily: "IBM Plex Mono, monospace",
            fontSize: "18px",
            color: "#5b6478",
          }}
        >
          {siteHost}
        </div>
      </div>

      {/* 主视觉标题与副标题（无标题上方 kicker） */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "22px",
          maxWidth: "980px",
          paddingTop: "12px",
          paddingBottom: "12px",
        }}
      >
        <div
          style={{
            display: "flex",
            fontFamily: "Fraunces, serif",
            fontSize: `${titleFontSize}px`,
            fontWeight: 600,
            lineHeight: 1.18,
            color: "#1c2b45",
            letterSpacing: "-0.02em",
          }}
        >
          {input.title}
        </div>
        <div
          style={{
            display: "flex",
            fontFamily: "IBM Plex Sans, sans-serif",
            fontSize: "24px",
            fontWeight: 400,
            lineHeight: 1.48,
            color: "#5b6478",
          }}
        >
          {input.subtitle}
        </div>
      </div>

      {/* 底部特性标签与路径标识 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingTop: "26px",
          borderTop: "1px solid #e5e4de",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
          }}
        >
          {input.badges.slice(0, 3).map((badge) => (
            <div
              key={badge}
              style={{
                display: "flex",
                alignItems: "center",
                padding: "9px 16px",
                borderRadius: "999px",
                border: "1px solid #e5e4de",
                backgroundColor: "#ffffff",
                color: "#1c2b45",
                fontSize: "17px",
                fontWeight: 600,
              }}
            >
              {badge}
            </div>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            fontFamily: "IBM Plex Mono, monospace",
            fontSize: "16px",
            color: "#5b6478",
          }}
        >
          {routeLabel}
        </div>
      </div>
    </div>,
    {
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
      fonts: fonts.length > 0 ? fonts : undefined,
    },
  );
}
