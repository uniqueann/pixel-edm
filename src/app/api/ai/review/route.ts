import { handleAiReviewRequest } from "@/features/ai/review-service";

/** 手动触发 AI 检测 / 优化的独立路由，隔离现有模板、活动与发送 Server Action。 */
export async function POST(request: Request) {
  return handleAiReviewRequest(request);
}
