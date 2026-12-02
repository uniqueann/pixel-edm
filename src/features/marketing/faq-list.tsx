import { ChevronDown } from "lucide-react";
import styles from "./marketing.module.css";

export type FaqItem = {
  id: string;
  question: string;
  answer: string;
};

/** 克制细线可折叠 FAQ 列表（默认展开首条供直接扫码）。 */
export function FaqList({ items }: { items: readonly FaqItem[] }) {
  return (
    <div className={styles.faqList}>
      {items.map((item, index) => (
        <details
          key={item.id}
          className={styles.faqItem}
          open={index === 0 ? true : undefined}
        >
          <summary className={styles.faqSummary}>
            <span>{item.question}</span>
            <ChevronDown size={16} className={styles.faqChevron} aria-hidden />
          </summary>
          <p className={styles.faqAnswer}>{item.answer}</p>
        </details>
      ))}
    </div>
  );
}
