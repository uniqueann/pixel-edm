import test from "node:test";
import assert from "node:assert/strict";
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_DOCUMENTS,
  LEGAL_EFFECTIVE_DATE,
  LEGAL_OPERATOR_EN,
  LEGAL_OPERATOR_ZH,
} from "../src/features/legal/legal-content.ts";

/**
 * 法务文案回归：章节数量、双语句点对齐与关键事实不得在后续改动中漂移。
 * 中文草稿为唯一来源，测试只校验结构，不替代 owner/法务审阅。
 */
test("隐私政策 11 节、服务条款 14 节，中英文结构一一对应", () => {
  assert.equal(LEGAL_DOCUMENTS.privacy["zh-CN"].sections.length, 11);
  assert.equal(LEGAL_DOCUMENTS.privacy.en.sections.length, 11);
  assert.equal(LEGAL_DOCUMENTS.terms["zh-CN"].sections.length, 14);
  assert.equal(LEGAL_DOCUMENTS.terms.en.sections.length, 14);

  for (const documentId of ["privacy", "terms"]) {
    const zh = LEGAL_DOCUMENTS[documentId]["zh-CN"];
    const en = LEGAL_DOCUMENTS[documentId].en;
    assert.deepEqual(
      zh.sections.map((section) => section.id),
      en.sections.map((section) => section.id),
      `${documentId} 的章节锚点必须双语一致`,
    );
    assert.deepEqual(
      zh.sections.map((section) => section.blocks.length),
      en.sections.map((section) => section.blocks.length),
      `${documentId} 的章节段落数量必须双语一致`,
    );
  }
});

test("法律页固定事实：生效日期、运营主体与联系邮箱", () => {
  assert.equal(LEGAL_EFFECTIVE_DATE, "2026-12-06");
  assert.equal(LEGAL_CONTACT_EMAIL, "uniqueainn@gmail.com");
  assert.equal(LEGAL_OPERATOR_ZH, "Pixel EDM（个人开发者）");
  assert.equal(LEGAL_OPERATOR_EN, "Pixel EDM (individual developer)");

  for (const documentId of ["privacy", "terms"]) {
    for (const locale of ["zh-CN", "en"]) {
      const body = JSON.stringify(LEGAL_DOCUMENTS[documentId][locale]);
      assert.ok(body.includes(LEGAL_CONTACT_EMAIL), `${documentId}/${locale}`);
      // 草稿中的占位符不得进入线上文案。
      assert.equal(
        body.includes("[联系邮箱]"),
        false,
        `${documentId}/${locale}`,
      );
      assert.equal(body.includes("待填写"), false, `${documentId}/${locale}`);
    }
  }
});

test("隐私政策第 4 节与服务条款第 7 节披露 Vercel AI Gateway 与 Gemini", () => {
  for (const locale of ["zh-CN", "en"]) {
    const privacySection4 = JSON.stringify(
      LEGAL_DOCUMENTS.privacy[locale].sections.find(
        (section) => section.id === "section-4",
      ),
    );
    assert.ok(privacySection4.includes("Vercel AI Gateway"), locale);
    assert.ok(privacySection4.includes("Gemini"), locale);

    const termsSection7 = JSON.stringify(
      LEGAL_DOCUMENTS.terms[locale].sections.find(
        (section) => section.id === "section-7",
      ),
    );
    assert.ok(termsSection7.includes("Vercel AI Gateway"), locale);
    assert.ok(termsSection7.includes("Gemini"), locale);
  }
});
