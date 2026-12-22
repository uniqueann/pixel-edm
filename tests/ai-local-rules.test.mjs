import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  analyzeLocalContent,
  buildLocalReview,
  buildOptimizationSuggestions,
} from "../src/features/ai/rules.ts";

const baseContext = {
  workspaceName: "测试店铺",
  mailingAddress: "上海市测试路 1 号",
  mailingAddressProblemCode: null,
  senderAlias: "测试店铺",
  senderAddress: "hello@send.example.test",
  memberDisplayName: "Anna Chen",
  memberDisplayNameCustomized: true,
};

const codes = (findings) => findings.map((item) => item.code);

async function loadAiMessages(locale) {
  return JSON.parse(
    await readFile(
      new URL(`../messages/${locale}/ai.json`, import.meta.url),
      "utf8",
    ),
  );
}

test("本地检查：正常中英文营销邮件不产生需关注阻断类误报", () => {
  const zh = analyzeLocalContent({
    subject: "夏日精选好物上市",
    body: "你好 {{name}}，本周精选帆布包与夏日新品，欢迎到店选购。\n\nAnna",
    context: { ...baseContext },
  });
  assert.equal(
    zh.findings.filter((item) => item.severity === "review").length,
    0,
  );

  const en = analyzeLocalContent({
    subject: "New summer collection is here",
    body: "Hi {{name}}, discover our new canvas totes and seasonal picks.",
    context: { ...baseContext },
  });
  assert.equal(
    en.findings.filter((item) => item.severity === "review").length,
    0,
  );
});

test("本地检查：页脚地址、发件地址与变量写法", () => {
  const result = analyzeLocalContent({
    subject: "欢迎 {{name}}",
    body: "使用 {{discount_code}} 与 {{Bad}} 变量 {{name",
    context: {
      ...baseContext,
      mailingAddressProblemCode: "validation.mailingAddressPlaceholder",
      senderAddress: "",
    },
  });
  assert.ok(codes(result.findings).includes("mailingAddressInvalid"));
  assert.ok(codes(result.findings).includes("senderAddressMissing"));
  assert.equal(
    result.findings.find((item) => item.code === "variableUnknown")?.params
      ?.key,
    "discount_code",
  );
  assert.ok(codes(result.findings).includes("variableSyntax"));
  assert.ok(codes(result.findings).includes("bracesUnclosed"));
  assert.equal(
    result.findings.find((item) => item.code === "mailingAddressInvalid")
      ?.severity,
    "review",
  );
});

test("本地检查：主题换行、超长、感叹号、大写、营销词、表情与链接", () => {
  const longSubject = `Summer sale ${"with great offers ".repeat(5)}`;
  const result = analyzeLocalContent({
    subject: `${longSubject}!!! 😀😀😀😀`,
    body: [
      "FREE SALE DISCOUNT OFF BUY NOW ACT NOW LAST CHANCE LIMITED TIME",
      "点击 https://bit.ly/abc 或 https://a.example.test、https://b.example.test、https://c.example.test",
      "联系 javascript:alert(1)",
    ].join("\n"),
    context: baseContext,
  });
  const found = codes(result.findings);
  assert.ok(found.includes("subjectTooLong"));
  assert.ok(found.includes("excessiveExclamation"));
  assert.ok(found.includes("emojiStack"));
  assert.ok(found.includes("repeatedPromoWords"));
  assert.ok(found.includes("shortLink"));
  assert.ok(found.includes("manyLinkDomains"));
  assert.ok(found.includes("dangerousLink"));
  const shortLink = result.findings.find((item) => item.code === "shortLink");
  assert.equal(shortLink.params.host, "bit.ly");

  const caps = analyzeLocalContent({
    subject: "SUMMER SALE FOR ALL {{store_name}}",
    body: "Enjoy the new collection.",
    context: baseContext,
  });
  assert.ok(codes(caps.findings).includes("allCapsSubject"));
  const sentenceCase = caps.suggestions.find(
    (item) => item.code === "sentenceCaseSubject",
  );
  assert.equal(
    sentenceCase.suggestedText,
    "Summer sale for all {{store_name}}",
  );
});

test("本地检查：误导主题、品牌署名与店铺名一致性", () => {
  const misleading = analyzeLocalContent({
    subject: "您的订单即将取消，请立即处理",
    body: "限时促销，今天购买可享八折优惠！",
    context: baseContext,
  });
  assert.ok(codes(misleading.findings).includes("misleadingSubject"));
  assert.equal(
    misleading.findings.find((item) => item.code === "misleadingSubject")
      ?.severity,
    "review",
  );

  const defaultSignoff = analyzeLocalContent({
    subject: "Hello {{name}}",
    body: "Best,\n{{sender_name}}",
    context: { ...baseContext, memberDisplayNameCustomized: false },
  });
  assert.ok(codes(defaultSignoff.findings).includes("senderNameDefault"));
  assert.ok(
    defaultSignoff.suggestions.some((item) => item.code === "setRealSignOff"),
  );

  const mismatch = analyzeLocalContent({
    subject: "Hello {{name}}",
    body: "Best,\n{{sender_name}}",
    context: {
      ...baseContext,
      variables: { store_name: "别的店铺", sender_name: "Anna Chen" },
    },
  });
  assert.ok(codes(mismatch.findings).includes("storeNameMismatch"));
  assert.ok(
    mismatch.suggestions.some((item) => item.code === "alignStoreName"),
  );

  const noAlias = analyzeLocalContent({
    subject: "Hello",
    body: "World",
    context: { ...baseContext, senderAlias: "" },
  });
  assert.ok(codes(noAlias.findings).includes("senderAliasMissing"));
});

test("本地检查：优化建议来自检测结果且不自动改写原文", () => {
  const subject = "BIG SALE!!! BUY NOW!!!";
  const body = "Only today! Sale!! Sale!! Sale!!";
  const findings = analyzeLocalContent({
    subject,
    body,
    context: baseContext,
  }).findings;
  const suggestions = buildOptimizationSuggestions({
    subject,
    body,
    findings,
  });
  const codesSet = new Set(suggestions.map((item) => item.code));
  assert.ok(codesSet.has("reduceExclamation"));
  assert.ok(codesSet.has("sentenceCaseSubject"));
  const reduce = suggestions.find(
    (item) => item.code === "reduceExclamation" && item.field === "subject",
  );
  assert.equal(reduce.suggestedText, "BIG SALE! BUY NOW!");
  // 原始文案保持未被修改
  assert.equal(subject, "BIG SALE!!! BUY NOW!!!");
});

test("本地审查结果：模板草稿仅本地执行且结构统一", () => {
  const input = {
    subject: "Hello {{name}}",
    body: "Welcome to our store.",
    context: baseContext,
  };
  const detect = buildLocalReview("detect", input);
  assert.equal(detect.action, "detect");
  assert.equal(detect.status, "local_only");
  assert.equal(detect.scope, "local");
  assert.equal(detect.cached, false);
  assert.deepEqual(detect.suggestions, []);
  assert.ok(detect.checkedAt);

  const optimize = buildLocalReview("optimize", {
    subject: "Hello!!!",
    body: "Welcome to our store.",
    context: baseContext,
  });
  assert.equal(optimize.action, "optimize");
  assert.ok(optimize.suggestions.length > 0);

  const empty = buildLocalReview("detect", {
    subject: "",
    body: "",
    context: baseContext,
  });
  assert.ok(codes(empty.findings).includes("subjectEmpty"));
  assert.ok(codes(empty.findings).includes("bodyEmpty"));
});

test("本地规则与建议用到的文案键在中英文语言包中均已登记", async () => {
  const zh = await loadAiMessages("zh-CN");
  const en = await loadAiMessages("en");
  const scenarios = [
    { subject: "", body: "", context: baseContext },
    {
      subject: "Hello {{name}}\n{{unknown}}",
      body: "使用 {{Bad}}、{{sender_name}} 与 {{name，联系 javascript:alert(1) https://bit.ly/x",
      context: {
        ...baseContext,
        mailingAddressProblemCode: "validation.mailingAddressPlaceholder",
        senderAddress: "",
        senderAlias: "",
        memberDisplayNameCustomized: false,
      },
    },
    {
      subject:
        "SUMMER SALE!!! 😀😀😀😀 您的订单即将取消 with great offers ".repeat(2),
      body: "{{sender_name}} 限时促销 8 折优惠！免费 免费 限时 限时 立即购买 立即抢购 最后机会 特价 FREE SALE DISCOUNT OFF BUY NOW https://bit.ly/x https://a.example.test https://b.example.test https://c.example.test",
      context: {
        ...baseContext,
        variables: { store_name: "别的店铺", sender_name: "店主" },
      },
    },
  ];
  const findingKeys = new Set();
  const suggestionKeys = new Set();
  for (const scenario of scenarios) {
    const analysis = analyzeLocalContent(scenario);
    for (const finding of analysis.findings) findingKeys.add(finding.code);
    for (const suggestion of analysis.suggestions)
      suggestionKeys.add(suggestion.code);
  }
  for (const code of findingKeys) {
    assert.ok(zh.findings[code], `zh-CN 缺少 findings.${code}`);
    assert.ok(en.findings[code], `en 缺少 findings.${code}`);
  }
  for (const code of suggestionKeys) {
    assert.ok(zh.suggestions[code], `zh-CN 缺少 suggestions.${code}`);
    assert.ok(en.suggestions[code], `en 缺少 suggestions.${code}`);
  }
});
