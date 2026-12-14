import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { channelApiKeyIssueCode } from "../src/features/channels/api-key.ts";
import { resolveValidationMessage } from "../src/lib/validation-messages.ts";

test("Resend API Key 长度不足与缺少 re_ 前缀分别提示", () => {
  assert.equal(
    channelApiKeyIssueCode("re_123456789012345", true),
    "validation.channelApiKeyTooShort",
  );

  // 长度足够但没有 re_ 前缀：不能再误报为"长度无效"。
  const message = channelApiKeyIssueCode("local_fixture_only_123456", true);
  assert.equal(message, "validation.channelResendKeyFormat");
  assert.equal(
    resolveValidationMessage(message),
    "Resend API Key 必须以 re_ 开头",
  );

  assert.equal(
    channelApiKeyIssueCode("re_local_fixture_only_123456", true),
    null,
  );
});

test("前缀规则只作用于 Resend，SendGrid 行为不变", () => {
  // SendGrid 不要求 re_ 前缀，长度足够即可通过。
  assert.equal(
    channelApiKeyIssueCode("local_fixture_only_123456", false),
    null,
  );
  assert.equal(
    channelApiKeyIssueCode("sg_123", false),
    "validation.channelApiKeyTooShort",
  );
});

test("Resend 前缀校验文案中英文同步", async () => {
  const read = async (locale) =>
    JSON.parse(
      await readFile(
        path.join(process.cwd(), "messages", locale, "validation.json"),
        "utf8",
      ),
    );
  const zh = await read("zh-CN");
  const en = await read("en");
  assert.equal(zh.channelResendKeyFormat, "Resend API Key 必须以 re_ 开头");
  assert.equal(en.channelResendKeyFormat, "Resend API Key must start with re_");
});
