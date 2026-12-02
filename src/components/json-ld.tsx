import { serializeJsonLd } from "@/lib/json-ld";

/** 服务端安全注入 Schema.org JSON-LD 结构化数据脚本。 */
export function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: serializeJsonLd(data),
      }}
    />
  );
}
