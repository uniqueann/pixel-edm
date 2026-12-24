import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import IntlMessageFormat from "intl-messageformat";
import { buildLocalReview } from "../src/features/ai/rules.ts";

const LOCALES = ["zh-CN", "en"];

// 覆盖 ai.json 与 settings.ai 中所有 ICU 占位符的示例值。
const sampleValues = {
  time: "10:00",
  raw: "Bad",
  key: "discount_code",
  length: 90,
  limit: 60,
  count: 3,
  scheme: "javascript",
  host: "bit.ly",
  storeName: "示例店铺",
  workspaceName: "测试店铺",
  probability: 80,
  confidence: 70,
  score: 2,
};

const baseContext = {
  workspaceName: "测试店铺",
  mailingAddress: "上海市测试路 1 号",
  mailingAddressProblemCode: null,
  senderAlias: "测试店铺",
  senderAddress: "hello@send.example.test",
  memberDisplayName: "Anna Chen",
  memberDisplayNameCustomized: true,
};

async function loadMessages(locale, namespace) {
  return JSON.parse(
    await readFile(
      new URL(`../messages/${locale}/${namespace}.json`, import.meta.url),
      "utf8",
    ),
  );
}

function flattenMessages(node, prefix = "", out = new Map()) {
  if (typeof node === "string") {
    out.set(prefix, node);
    return out;
  }
  for (const [key, value] of Object.entries(node)) {
    flattenMessages(value, prefix ? `${prefix}.${key}` : key, out);
  }
  return out;
}

test("AI 文案全部可被 ICU 解析与格式化（中英文，含设置页 ai 分区）", async () => {
  for (const locale of LOCALES) {
    const ai = flattenMessages(await loadMessages(locale, "ai"));
    assert.ok(ai.size > 0);
    for (const [key, template] of ai.entries()) {
      assert.doesNotThrow(
        () => new IntlMessageFormat(template, locale).format(sampleValues),
        `${locale} ai.${key} 无法按 ICU 格式化：${template}`,
      );
    }

    const settings = await loadMessages(locale, "settings");
    for (const [key, template] of flattenMessages(settings.ai).entries()) {
      assert.doesNotThrow(
        () => new IntlMessageFormat(template, locale).format(sampleValues),
        `${locale} settings.ai.${key} 无法按 ICU 格式化：${template}`,
      );
    }
  }
});

test("未知变量与修复建议文案保留字面量双花括号，不触发 MALFORMED_ARGUMENT", async () => {
  const zh = await loadMessages("zh-CN", "ai");
  const en = await loadMessages("en", "ai");

  assert.equal(
    new IntlMessageFormat(zh.findings.variableUnknown, "zh-CN").format({
      key: "discount_code",
    }),
    "使用了未知变量 {{discount_code}}，请改用支持的变量。",
  );
  assert.equal(
    new IntlMessageFormat(en.findings.variableUnknown, "en").format({
      key: "discount_code",
    }),
    "Unknown variable {{discount_code}} is used. Use a supported variable instead.",
  );
  assert.equal(
    new IntlMessageFormat(zh.suggestions.fixTemplateVariables, "zh-CN").format(
      {},
    ),
    "改用支持的变量并补全双花括号，例如 {{name}}、{{discount}}。",
  );
  assert.equal(
    new IntlMessageFormat(en.suggestions.fixTemplateVariables, "en").format({}),
    "Use supported variables and close the double braces, such as {{name}} and {{discount}}.",
  );

  const zhSettings = await loadMessages("zh-CN", "settings");
  const enSettings = await loadMessages("en", "settings");
  assert.ok(
    new IntlMessageFormat(zhSettings.ai.externalNoticeBody, "zh-CN")
      .format({})
      .includes("{{变量}}"),
  );
  assert.ok(
    new IntlMessageFormat(enSettings.ai.externalNoticeBody, "en")
      .format({})
      .includes("{{variables}}"),
  );

  // 与本地规则真实产出的 params 串联，确保界面渲染路径可读。
  for (const locale of LOCALES) {
    const messages = locale === "zh-CN" ? zh : en;
    const review = buildLocalReview("detect", {
      subject: "Hello {{unknown}}",
      body: "Hi {{name}}, 欢迎选购。",
      context: baseContext,
    });
    const unknown = review.findings.find(
      (item) => item.code === "variableUnknown",
    );
    assert.ok(unknown?.params?.key, "本地规则应输出 variableUnknown 参数");
    const formatted = new IntlMessageFormat(
      messages.findings.variableUnknown,
      locale,
    ).format(unknown.params);
    assert.ok(formatted.includes(`{{${unknown.params.key}}}`));
  }
});
