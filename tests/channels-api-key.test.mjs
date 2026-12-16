import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { channelApiKeyIssueCode } from "../src/features/channels/api-key.ts";
import { resolveValidationMessage } from "../src/lib/validation-messages.ts";

test("Resend API Key 长度不足与缺少 re_ 前缀分别提示", () => {
  assert.equal(
    channelApiKeyIssueCode("re_123456789012345", "resend"),
    "validation.channelApiKeyTooShort",
  );

  // 长度足够但没有 re_ 前缀：不能再误报为"长度无效"。
  const message = channelApiKeyIssueCode("local_fixture_only_123456", "resend");
  assert.equal(message, "validation.channelResendKeyFormat");
  assert.equal(
    resolveValidationMessage(message),
    "Resend API Key 必须以 re_ 开头",
  );

  assert.equal(
    channelApiKeyIssueCode("re_local_fixture_only_123456", "resend"),
    null,
  );
});

test("SendGrid API Key 长度不足与缺少 SG. 前缀分别提示，兼容旧 boolean 调用", () => {
  assert.equal(
    channelApiKeyIssueCode("SG.123456789012345", "sendgrid"),
    "validation.channelApiKeyTooShort",
  );

  const issue = channelApiKeyIssueCode("local_fixture_only_123456", "sendgrid");
  assert.equal(issue, "validation.channelSendgridKeyFormat");
  assert.equal(
    resolveValidationMessage(issue),
    "SendGrid API Key 必须以 SG. 开头",
  );

  assert.equal(
    channelApiKeyIssueCode("SG.local_fixture_only_123456", "sendgrid"),
    null,
  );

  // 兼容旧 boolean 参数调用
  assert.equal(
    channelApiKeyIssueCode("local_fixture_only_123456", false),
    null,
  );
  assert.equal(
    channelApiKeyIssueCode("sg_123", false),
    "validation.channelApiKeyTooShort",
  );
});

test("Resend 与 SendGrid 前缀校验文案中英文同步", async () => {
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
  assert.equal(zh.channelSendgridKeyFormat, "SendGrid API Key 必须以 SG. 开头");
  assert.equal(
    en.channelSendgridKeyFormat,
    "SendGrid API Key must start with SG.",
  );
});
