import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("邮箱", { exact: true }).fill(email);
  await page.getByLabel("密码", { exact: true }).fill("edm-test-password");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function openAiSettings(page: Page) {
  await page.goto("/settings#settings-ai");
  await expect(
    page.getByRole("heading", { name: "AI 助手", exact: true }),
  ).toBeVisible();
}

async function discardUnsavedChangesIfNeeded(page: Page) {
  const confirm = page.getByTestId("confirm-dialog");
  if (await confirm.isVisible().catch(() => false)) {
    await confirm
      .getByRole("button", { name: "放弃更改", exact: true })
      .click();
  }
}

const draftSubject = "URGENT SALE!!! 您的订单即将取消!!!";
const draftBody = "{{sender_name}} 限时促销 8 折优惠!!! 立即购买";

test("AI 助手：默认关闭 → 开启开关后才出现浮动按钮 → 手动触发检测与优化且不改文案", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const aiRequests: { url: string; body: string }[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/ai/review")) {
      aiRequests.push({ url: request.url(), body: request.postData() ?? "" });
    }
  });

  await login(page, "ai@example.test");

  // 1. 默认关闭：设置页双开关关闭、无云端 AI 配置；业务页面没有 AI 按钮与请求。
  await openAiSettings(page);
  const detectionSwitch = page.getByTestId("ai-toggle-detection");
  const optimizationSwitch = page.getByTestId("ai-toggle-optimization");
  await expect(detectionSwitch).toHaveAttribute("aria-checked", "false");
  await expect(optimizationSwitch).toHaveAttribute("aria-checked", "false");
  await expect(page.getByTestId("ai-settings-save")).toBeDisabled();
  await expect(page.getByTestId("ai-remote-status")).toContainText(
    "云端 AI 暂不可用，当前仅提供本地检查。",
  );
  const remoteNotice = page.getByTestId("ai-remote-content-notice");
  await expect(remoteNotice).toBeVisible();
  await expect(remoteNotice).toContainText("Vercel AI Gateway");
  await expect(remoteNotice).toContainText("Gemini Decision 2");
  await expect(remoteNotice).toContainText("{{变量}}");
  await expect(remoteNotice).toContainText("不会被遮蔽");
  await expect(remoteNotice).toContainText("关闭开关后即停止外发");
  await expect(
    page.getByText(
      "开启后手动检测时，会将已保存文案（已脱敏）发送至 Vercel AI Gateway；仅管理员可修改本开关。",
    ),
  ).toBeVisible();
  await expect(
    page.getByText(
      "开启后手动优化时，会将已保存文案（已脱敏）发送至 Vercel AI Gateway；仅管理员可修改本开关。",
    ),
  ).toBeVisible();

  await page.goto("/templates");
  await page.getByRole("button", { name: "预览", exact: true }).first().click();
  let dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("ai-floating-actions")).toHaveCount(0);
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();

  await page.getByRole("button", { name: "新建模板", exact: true }).click();
  let editor = page.getByRole("dialog", { name: "新建模板", exact: true });
  await editor.getByLabel("模板名称", { exact: true }).fill("AI 检测草稿");
  await editor.getByLabel("邮件主题", { exact: true }).fill(draftSubject);
  await editor.getByLabel("纯文本正文", { exact: true }).fill(draftBody);
  await expect(editor.getByTestId("ai-floating-actions")).toHaveCount(0);
  expect(aiRequests.length).toBe(0);
  await editor.getByRole("button", { name: "取消", exact: true }).click();
  await discardUnsavedChangesIfNeeded(page);

  // 2. 仅开启 AI 检测：先校验开启确认弹窗（取消不保存、保留草稿），确认后才保存。
  await openAiSettings(page);
  await detectionSwitch.click();
  await expect(detectionSwitch).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("ai-settings-save").click();
  const enableConfirm = page.getByTestId("confirm-dialog");
  await expect(enableConfirm).toBeVisible();
  await expect(enableConfirm).toContainText("确认开启 AI 助手？");
  await expect(enableConfirm).toContainText("Vercel AI Gateway");
  await expect(enableConfirm).toContainText("费用");
  await enableConfirm
    .getByRole("button", { name: "取消", exact: true })
    .click();
  await expect(enableConfirm).toHaveCount(0);
  await expect(detectionSwitch).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("ai-settings-save")).toBeEnabled();
  await expect(page.getByText("AI 设置已保存")).toHaveCount(0);

  await page.getByTestId("ai-settings-save").click();
  await expect(enableConfirm).toBeVisible();
  await enableConfirm
    .getByRole("button", { name: "确认开启并保存", exact: true })
    .click();
  await expect(page.getByText("AI 设置已保存")).toBeVisible();
  await expect(page.getByTestId("ai-settings-save")).toBeDisabled();
  await page.reload();
  await expect(page.getByTestId("ai-toggle-detection")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByTestId("ai-toggle-optimization")).toHaveAttribute(
    "aria-checked",
    "false",
  );
  expect(aiRequests.length).toBe(0);

  await page.goto("/templates");
  await page.getByRole("button", { name: "新建模板", exact: true }).click();
  editor = page.getByRole("dialog", { name: "新建模板", exact: true });
  await editor.getByLabel("模板名称", { exact: true }).fill("AI 检测草稿");
  await editor.getByLabel("邮件主题", { exact: true }).fill(draftSubject);
  await editor.getByLabel("纯文本正文", { exact: true }).fill(draftBody);
  await expect(editor.getByTestId("ai-floating-detection")).toBeVisible();
  await expect(editor.getByTestId("ai-floating-optimization")).toHaveCount(0);
  expect(aiRequests.length).toBe(0);

  await editor.getByTestId("ai-floating-detection").click();
  let panel = editor.getByTestId("ai-result-panel");
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId("ai-status")).toContainText(
    "本次仅使用本地规则",
  );
  await expect(panel.getByTestId("ai-scope")).toHaveText("本地规则");
  await expect(
    panel.locator('[data-code="excessiveExclamation"]').first(),
  ).toBeVisible();
  await expect(
    panel.locator('[data-code="misleadingSubject"]').first(),
  ).toBeVisible();
  await expect(editor.getByLabel("邮件主题", { exact: true })).toHaveValue(
    draftSubject,
  );
  await expect(editor.getByLabel("纯文本正文", { exact: true })).toHaveValue(
    draftBody,
  );
  expect(aiRequests.length).toBe(0);

  // 面板内“定位主题”回到编辑视图并聚焦主题输入框。
  await panel
    .getByRole("button", { name: "定位主题", exact: true })
    .first()
    .click();
  await expect(editor.getByLabel("邮件主题", { exact: true })).toBeFocused();
  await panel.getByRole("button", { name: "关闭结果", exact: true }).click();
  await expect(editor.getByTestId("ai-floating-detection")).toBeFocused();
  await editor.getByRole("button", { name: "取消", exact: true }).click();
  await discardUnsavedChangesIfNeeded(page);

  // 3. 同时开启 AI 优化：草稿建议在浏览器本地生成，不自动写入文案。
  await openAiSettings(page);
  await page.getByTestId("ai-toggle-optimization").click();
  await page.getByTestId("ai-settings-save").click();
  const optimizeConfirm = page.getByTestId("confirm-dialog");
  await expect(optimizeConfirm).toBeVisible();
  await optimizeConfirm
    .getByRole("button", { name: "确认开启并保存", exact: true })
    .click();
  await expect(page.getByText("AI 设置已保存")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("ai-toggle-detection")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByTestId("ai-toggle-optimization")).toHaveAttribute(
    "aria-checked",
    "true",
  );

  await page.goto("/templates");
  await page.getByRole("button", { name: "新建模板", exact: true }).click();
  editor = page.getByRole("dialog", { name: "新建模板", exact: true });
  await editor.getByLabel("模板名称", { exact: true }).fill("AI 优化草稿");
  await editor.getByLabel("邮件主题", { exact: true }).fill(draftSubject);
  await editor.getByLabel("纯文本正文", { exact: true }).fill(draftBody);
  await expect(editor.getByTestId("ai-floating-detection")).toBeVisible();
  await expect(editor.getByTestId("ai-floating-optimization")).toBeVisible();
  await editor.getByTestId("ai-floating-optimization").click();
  panel = editor.getByTestId("ai-result-panel");
  await expect(panel.getByTestId("ai-suggestions")).toBeVisible();
  await expect(panel.getByTestId("ai-copy-all")).toBeVisible();
  await expect(
    panel.locator('[data-code="reduceExclamation"]').first(),
  ).toBeVisible();
  await expect(
    panel.locator('[data-code="sentenceCaseSubject"]').first(),
  ).toBeVisible();
  await expect(editor.getByLabel("邮件主题", { exact: true })).toHaveValue(
    draftSubject,
  );
  await expect(editor.getByLabel("纯文本正文", { exact: true })).toHaveValue(
    draftBody,
  );
  expect(aiRequests.length).toBe(0);
  await panel.getByRole("button", { name: "关闭结果", exact: true }).click();
  await editor.getByRole("button", { name: "取消", exact: true }).click();
  await discardUnsavedChangesIfNeeded(page);

  // 4. 已保存模板预览走 /api/ai/review：仅传上下文标识，不传正文或收件人信息。
  await page.getByRole("button", { name: "预览", exact: true }).first().click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("ai-floating-detection")).toBeVisible();
  await expect(dialog.getByTestId("ai-floating-optimization")).toBeVisible();
  expect(aiRequests.length).toBe(0);
  await dialog.getByTestId("ai-floating-detection").click();
  await expect(dialog.getByTestId("ai-result-panel")).toBeVisible();
  await expect(dialog.getByTestId("ai-status")).toContainText(
    "本次仅使用本地规则",
  );
  await expect.poll(() => aiRequests.length).toBe(1);
  const templateRequest = JSON.parse(aiRequests[0].body) as {
    action: string;
    context: { type: string; id: string; version: number };
    settingsVersion: number;
    workspaceId: string;
  };
  expect(Object.keys(templateRequest).sort()).toEqual([
    "action",
    "context",
    "settingsVersion",
    "workspaceId",
  ]);
  expect(templateRequest.action).toBe("detect");
  expect(templateRequest.context).toMatchObject({
    type: "template",
    version: expect.any(Number),
  });
  expect(aiRequests[0].body).not.toContain("ai-preview@example.test");
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();

  // 5. 活动预览：打开不自动调用；点击后才发起检查，发送确认入口保持原有行为。
  await page.goto("/campaigns");
  const campaignCard = page
    .getByRole("heading", { name: "AI 预览活动", exact: true })
    .locator("xpath=ancestor::div[@data-slot='card']");
  await campaignCard.getByRole("button", { name: "预览", exact: true }).click();
  dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", { name: "确认活动名单", exact: true }),
  ).toBeVisible();
  await expect(dialog.getByTestId("ai-floating-detection")).toBeVisible();
  await expect(dialog.getByTestId("ai-floating-optimization")).toBeVisible();
  expect(aiRequests.length).toBe(1);
  await dialog.getByTestId("ai-floating-detection").click();
  await expect(dialog.getByTestId("ai-result-panel")).toBeVisible();
  await expect.poll(() => aiRequests.length).toBe(2);
  const campaignRequest = JSON.parse(aiRequests[1].body) as {
    action: string;
    context: { type: string; version: number; templateVersion: number };
  };
  expect(campaignRequest.action).toBe("detect");
  expect(campaignRequest.context).toMatchObject({
    type: "campaign",
    version: expect.any(Number),
    templateVersion: expect.any(Number),
  });
  expect(aiRequests[1].body).not.toContain("ai-preview@example.test");
  await expect(
    dialog.getByRole("button", { name: "确认活动名单", exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();

  // 6. 关闭开关无需确认弹窗，保存后已保存模板预览不再出现 AI 入口。
  await openAiSettings(page);
  await page.getByTestId("ai-toggle-detection").click();
  await page.getByTestId("ai-toggle-optimization").click();
  await page.getByTestId("ai-settings-save").click();
  await expect(page.getByTestId("confirm-dialog")).toHaveCount(0);
  await expect(page.getByText("AI 设置已保存")).toBeVisible();
  await page.goto("/templates");
  await page.getByRole("button", { name: "预览", exact: true }).first().click();
  dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("ai-floating-actions")).toHaveCount(0);
  await dialog.getByRole("button", { name: "关闭", exact: true }).click();

  expect(errors).toEqual([]);
});

test("查看者看不到 AI 浮动按钮，也不能修改 AI 设置", async ({
  page,
  request,
}) => {
  const fixtureUrl = "http://127.0.0.1:54329/__fixtures/onboarding";
  const scenario = await request.post(fixtureUrl, {
    data: { state: "existing", role: "viewer" },
  });
  expect(scenario.ok(), await scenario.text()).toBe(true);
  try {
    await login(page, "onboarding@example.test");
    await openAiSettings(page);
    await expect(page.getByTestId("ai-remote-content-notice")).toBeVisible();
    await expect(page.getByTestId("ai-toggle-detection")).toBeDisabled();
    await expect(page.getByTestId("ai-toggle-optimization")).toBeDisabled();
    await expect(page.getByTestId("ai-settings-save")).toBeDisabled();
    await expect(page.getByText("仅管理员可以修改 AI 设置。")).toBeVisible();

    await page.goto("/templates");
    await page
      .getByRole("button", { name: "预览", exact: true })
      .first()
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("ai-floating-actions")).toHaveCount(0);
    await dialog.getByRole("button", { name: "关闭", exact: true }).click();
  } finally {
    await request.post(fixtureUrl, { data: {} });
  }
});
