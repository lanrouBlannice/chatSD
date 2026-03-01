// ===== ChatSD v0.3 LLM 通信（流式，OpenAI 兼容） =====
import { getConfig } from "./config.js";
import type { OpenAIMessage } from "./types.js";

/**
 * 流式发送消息到 OpenAI 兼容 API
 * onToken 回调每次收到一个 token 时触发
 * 返回完整的拼接文本
 */
export async function sendToLLM(
  messages: OpenAIMessage[],
  onToken?: (token: string) => void
): Promise<string> {
  const config = getConfig();
  const url = `${config.apiUrl}/chat/completions`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: config.modelName,
        stream: !!onToken,
        messages,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`[llm] 错误 (${res.status}): ${body.slice(0, 200)}`);
      return `[LLM 错误 ${res.status}] 无法获取回复`;
    }

    // 流式模式
    if (onToken && res.body) {
      return await parseSSEStream(res.body, onToken);
    }

    // 非流式 fallback
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return json.choices?.[0]?.message?.content || "[无回复]";
  } catch (err) {
    const config2 = getConfig();
    console.error("[llm] 连接失败:", err);
    return `[连接失败] 无法连接到 LLM API (${config2.apiUrl})`;
  }
}

/**
 * 解析 SSE 流，逐 token 回调
 */
async function parseSSEStream(
  body: ReadableStream<Uint8Array>,
  onToken: (token: string) => void
): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullText = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      // 按行解析 SSE
      const lines = buffer.split("\n");
      buffer = lines.pop() || ""; // 最后一行可能不完整，保留

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(":")) continue; // 注释或空行

        if (trimmed === "data: [DONE]") {
          return fullText;
        }

        if (trimmed.startsWith("data: ")) {
          const jsonStr = trimmed.slice(6);
          try {
            const chunk = JSON.parse(jsonStr) as {
              choices?: Array<{
                delta?: { content?: string };
                finish_reason?: string | null;
              }>;
            };
            const content = chunk.choices?.[0]?.delta?.content;
            if (content) {
              fullText += content;
              onToken(content);
            }
          } catch {
            // JSON 解析失败，跳过这个 chunk
          }
        }
      }
    }
  } catch (err) {
    console.error("[llm] SSE 流读取错误:", err);
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore
    }
  }

  return fullText;
}
