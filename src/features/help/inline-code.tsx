import { Fragment } from "react";

/**
 * 将文本中的反引号片段（如 `` `send.example.com` ``）渲染为等宽行内代码标记。
 * 兼顾 Server Component 与 Client Component，严格复用全局 `--font-mono`（IBM Plex Mono）。
 */
export function InlineCodeText({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`)/g);
  if (parts.length === 1) {
    return <>{text}</>;
  }

  return (
    <>
      {parts.map((part, index) => {
        if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
          return (
            <code
              key={`${index}-${part}`}
              className="mx-0.5 rounded border border-border/80 bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        return <Fragment key={`${index}-${part}`}>{part}</Fragment>;
      })}
    </>
  );
}
