// ===== ChatSD v0.4 智能体循环 =====
// 双模式：原生 function calling + 提示词模拟 fallback
// 支持多轮工具调用，实时推送思考/工具状态到前端

import { getConfig } from "./config.js";
import { getOpenAITools, executeTool, getToolDefinitions } from "./tool-registry.js";
import { createLogger } from "./logger.js";
import { getModelProfile, fixMessageOrder } from "./model-compat.js";
import type {
  OpenAIMessage,
  OpenAIMessageWithTools,
  OpenAIToolCall,
  ToolCall,
  ToolResult,
  AgentPhase,
} from "./types.js";

// broadcast 由外部注入
let broadcastFn: ((type: string, data: unknown) => void) | null = null;

export function setAgentBroadcast(fn: (type: string, data: unknown) => void): void {
  broadcastFn = fn;
}

function emitPhase(phase: AgentPhase): void {
  if (broadcastFn) broadcastFn("agent:phase", phase);
}

const log = createLogger("agent");

// ===== 构建 Prompt 注入的工具说明 =====
import type { ToolDefinition } from "./types.js";

function buildToolPrompt(toolDefs: ToolDefinition[]): string {
  let prompt = `# 可用工具

你可以通过以下格式调用工具。每次只调用一个工具，等待结果后再继续。

调用格式（三种任选其一）：

格式A（推荐）：
\`\`\`json
{"tool": "工具名", "params": {"参数名": "参数值"}}
\`\`\`

格式B：
<!--TOOL_CALL {"tool": "工具名", "params": {"参数名": "参数值"}} TOOL_CALL-->

格式C：
[TOOL: 工具名({"参数名": "参数值"})]

## 工具列表

`;

  for (const def of toolDefs) {
    prompt += `### ${def.name}\n`;
    prompt += `${def.description}\n`;
    const params = def.parameters as { properties?: Record<string, { type?: string; description?: string; enum?: string[] }>; required?: string[] };
    if (params.properties && Object.keys(params.properties).length > 0) {
      prompt += `参数：\n`;
      for (const [key, val] of Object.entries(params.properties)) {
        const req = params.required?.includes(key) ? "（必填）" : "（可选）";
        const enumStr = val.enum ? ` 可选值: ${val.enum.join(", ")}` : "";
        prompt += `- ${key}: ${val.type || "string"} — ${val.description || ""}${enumStr} ${req}\n`;
      }
    } else {
      prompt += `参数：无\n`;
    }
    prompt += `\n`;
  }

  prompt += `重要：当你需要查询信息（如模型列表、LoRA列表）或执行操作（如生成图片）时，必须使用上述格式调用工具。不要猜测或编造数据。调用工具后等待系统返回结果。`;

  return prompt;
}

// ===== 提示词模拟工具调用的正则 =====
const TOOL_CALL_REGEX = /<!--TOOL_CALL\s*([\s\S]*?)\s*TOOL_CALL-->/g;

interface ParsedToolCalls {
  text: string;
  toolCalls: ToolCall[];
}

/**
 * 从字符串中提取完整的 JSON 对象（括号计数法，不怕嵌套）
 * 从 startIdx 开始找第一个 {，然后计数到匹配的 }
 */
function extractJsonObject(str: string, startIdx: number): { json: string; endIdx: number } | null {
  let braceStart = str.indexOf("{", startIdx);
  if (braceStart === -1) return null;

  let depth = 0;
  let inString = false;
  let escape = false;

  for (let i = braceStart; i < str.length; i++) {
    const ch = str[i];

    if (escape) {
      escape = false;
      continue;
    }

    if (ch === "\\") {
      escape = true;
      continue;
    }

    if (ch === '"') {
      inString = !inString;
      continue;
    }

    if (inString) continue;

    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        return {
          json: str.slice(braceStart, i + 1),
          endIdx: i + 1,
        };
      }
    }
  }

  return null; // 未闭合
}

/** 从 AI 输出中解析提示词模拟的工具调用（支持多种格式） */
function parseSimulatedToolCalls(content: string): ParsedToolCalls {
  const toolCalls: ToolCall[] = [];
  let text = content;

  // 格式1: <!--TOOL_CALL {...} TOOL_CALL-->
  text = text.replace(TOOL_CALL_REGEX, (_, json) => {
    try {
      const parsed = JSON.parse(json) as { tool: string; params?: Record<string, unknown> };
      toolCalls.push({
        id: `tc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tool: parsed.tool,
        params: parsed.params || {},
      });
    } catch (err) {
      log.error("解析 TOOL_CALL 格式失败:", String(err));
    }
    return "";
  });

  // 格式2: ```json\n{...}\n``` 包含 "tool" 字段的 JSON 代码块
  // 用括号计数法提取完整 JSON，不怕嵌套大括号
  const codeBlockRegex = /```json\s*\n/g;
  let match: RegExpExecArray | null;
  const removals: Array<{ start: number; end: number }> = [];

  while ((match = codeBlockRegex.exec(text)) !== null) {
    const jsonStart = match.index + match[0].length;
    const extracted = extractJsonObject(text, jsonStart);
    if (!extracted) continue;

    // 找到 ``` 结束标记
    const closingTick = text.indexOf("```", extracted.endIdx);
    const blockEnd = closingTick !== -1 ? closingTick + 3 : extracted.endIdx;

    try {
      const parsed = JSON.parse(extracted.json) as { tool?: string; params?: Record<string, unknown> };
      if (parsed.tool) {
        toolCalls.push({
          id: `tc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          tool: parsed.tool,
          params: parsed.params || {},
        });
        removals.push({ start: match.index, end: blockEnd });
      }
    } catch (err) {
      log.error("解析 JSON 代码块工具调用失败:", String(err));
    }
  }

  // 从后往前删除已解析的代码块（避免索引偏移）
  for (let i = removals.length - 1; i >= 0; i--) {
    text = text.slice(0, removals[i].start) + text.slice(removals[i].end);
  }

  // 格式3: [TOOL: tool_name({"param": "value"})]
  const inlineRegex = /\[TOOL:\s*(\w+)\(/g;
  let inlineMatch: RegExpExecArray | null;
  const inlineRemovals: Array<{ start: number; end: number }> = [];

  while ((inlineMatch = inlineRegex.exec(text)) !== null) {
    const toolName = inlineMatch[1];
    const paramsStart = inlineMatch.index + inlineMatch[0].length;
    const extracted = extractJsonObject(text, paramsStart);
    if (!extracted) continue;

    // 找到 )] 结束
    const closingBracket = text.indexOf(")]", extracted.endIdx);
    const blockEnd = closingBracket !== -1 ? closingBracket + 2 : extracted.endIdx;

    try {
      const params = JSON.parse(extracted.json);
      toolCalls.push({
        id: `tc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tool: toolName,
        params: params || {},
      });
      inlineRemovals.push({ start: inlineMatch.index, end: blockEnd });
    } catch (err) {
      log.error("解析 TOOL 内联格式失败:", String(err));
    }
  }

  for (let i = inlineRemovals.length - 1; i >= 0; i--) {
    text = text.slice(0, inlineRemovals[i].start) + text.slice(inlineRemovals[i].end);
  }

  return { text: text.trim(), toolCalls };
}

/** 从 OpenAI tool_calls 响应中提取工具调用 */
function extractNativeToolCalls(toolCalls: OpenAIToolCall[]): ToolCall[] {
  return toolCalls.map(tc => {
    let params: Record<string, unknown> = {};
    try {
      const raw = tc.function.arguments;
      if (raw && raw.trim() && raw.trim() !== "null") {
        params = JSON.parse(raw);
      }
    } catch {
      console.error(`[agent] 解析工具参数失败: ${tc.function.name}, args="${tc.function.arguments}"`);
      // 参数解析失败时用空对象，工具仍然可以执行
    }
    return {
      id: tc.id,
      tool: tc.function.name,
      params,
    };
  });
}

// ===== 核心 Agent Loop =====

const MAX_TOOL_ROUNDS = 8; // 最多工具调用轮数，防止无限循环

export interface AgentResult {
  content: string;
  toolHistory: Array<{ call: ToolCall; result: ToolResult }>;
  totalRounds: number;
}

/**
 * 执行智能体循环
 * @param messages 初始消息列表
 * @param messageId 当前消息 ID（用于前端追踪）
 * @param onToken 流式 token 回调
 */
export async function runAgentLoop(
  messages: OpenAIMessage[],
  messageId: string,
  onToken?: (token: string) => void,
): Promise<AgentResult> {
  const config = getConfig();
  const tools = getOpenAITools();
  const toolDefs = getToolDefinitions();
  const hasTools = tools.length > 0;
  const profile = getModelProfile(config.modelName);

  const toolHistory: Array<{ call: ToolCall; result: ToolResult }> = [];
  let currentMessages: OpenAIMessageWithTools[] = [...messages];
  let finalContent = "";
  let round = 0;

  // 根据模型 profile 决定初始工具模式
  let usePromptTools = hasTools && profile.recommendedToolMode === "prompt";

  if (usePromptTools && hasTools) {
    // 直接注入工具说明，不浪费一次原生 tools 请求
    const toolPrompt = buildToolPrompt(toolDefs);
    currentMessages.push({ role: "system", content: toolPrompt });
    log.info(`模型 ${profile.family}: 直接使用 prompt 注入工具模式`);
  }

  log.info(`开始智能体循环: msgId=${messageId} tools=${hasTools ? tools.length : 0} model=${profile.family} toolMode=${usePromptTools ? "prompt" : "native"} messages=${currentMessages.length}`);

  while (round < MAX_TOOL_ROUNDS) {
    round++;

    emitPhase({
      messageId,
      phase: round === 1 ? "thinking" : "generating",
      summary: round === 1 ? "思考中..." : `第 ${round} 轮推理...`,
      timestamp: Date.now(),
    });

    // 调用 LLM（修正消息顺序以满足模型要求）
    // 所有轮次都传 onToken，确保最终回复也能流式推送到前端
    // （工具调用 JSON 由前端 stream-renderer 过滤，不会显示给用户）

    // 决定是否传 tools 参数（prompt 注入模式下不传）
    const sendNativeTools = hasTools && !usePromptTools;

    // 修正消息顺序
    const fixedMessages = fixMessageOrder(currentMessages, profile) as OpenAIMessageWithTools[];

    const response = await callLLM(
      fixedMessages,
      sendNativeTools ? tools : undefined,
      onToken,
    );

    // 检查是否需要降级到 prompt 注入模式
    if (response.fallbackToPromptTools && hasTools && !usePromptTools) {
      log.warn("原生 tools 失败，切换到 prompt 注入模式");
      usePromptTools = true;

      // 注入工具说明到消息中
      const toolPrompt = buildToolPrompt(toolDefs);
      currentMessages.push({
        role: "system",
        content: toolPrompt,
      });

      // 重试本轮（不增加 round 计数）
      round--;
      continue;
    }

    log.debug(`第 ${round} 轮: content=${(response.content || "").slice(0, 100)}... toolCalls=${response.toolCalls?.length || 0}`);

    // 检查是否有原生 tool_calls
    if (response.toolCalls && response.toolCalls.length > 0) {
      const nativeCalls = extractNativeToolCalls(response.toolCalls);

      // 将 assistant 消息（含 tool_calls）加入历史
      currentMessages.push({
        role: "assistant",
        content: response.content || "",
        tool_calls: response.toolCalls,
      });

      // 执行每个工具
      for (const call of nativeCalls) {
        emitPhase({
          messageId,
          phase: "tool_call",
          tool: call.tool,
          summary: `调用工具: ${call.tool}`,
          timestamp: Date.now(),
        });

        const result = await executeTool(call);
        toolHistory.push({ call, result });

        log.info(`工具完成: ${call.tool} (${result.durationMs}ms)${result.error ? " 错误: " + result.error : ""}`, { params: call.params, result: result.error || result.result });

        emitPhase({
          messageId,
          phase: "tool_result",
          tool: call.tool,
          summary: result.error
            ? `工具失败: ${result.error}`
            : `工具完成 (${result.durationMs}ms)`,
          timestamp: Date.now(),
        });

        // 将工具结果加入消息历史
        currentMessages.push({
          role: "tool" as unknown as "assistant", // OpenAI tool result role
          content: JSON.stringify(result.result ?? result.error),
          tool_call_id: call.id,
          name: call.tool,
        } as OpenAIMessageWithTools);
      }

      // 继续循环让 LLM 处理工具结果
      continue;
    }

    // 检查提示词模拟的工具调用
    const parsed = parseSimulatedToolCalls(response.content);

    if (parsed.toolCalls.length > 0) {
      // 有模拟工具调用
      if (parsed.text) {
        // 先推送文本部分
        finalContent += parsed.text;
      }

      // 将 assistant 回复加入历史
      currentMessages.push({
        role: "assistant",
        content: response.content,
      });

      // 执行模拟工具调用
      const toolResults: string[] = [];
      for (const call of parsed.toolCalls) {
        emitPhase({
          messageId,
          phase: "tool_call",
          tool: call.tool,
          summary: `调用工具: ${call.tool}`,
          timestamp: Date.now(),
        });

        const result = await executeTool(call);
        toolHistory.push({ call, result });

        emitPhase({
          messageId,
          phase: "tool_result",
          tool: call.tool,
          summary: result.error
            ? `工具失败: ${result.error}`
            : `工具完成 (${result.durationMs}ms)`,
          timestamp: Date.now(),
        });

        toolResults.push(
          `[工具 ${call.tool} 结果]: ${JSON.stringify(result.result ?? result.error)}`
        );
      }

      // 将工具结果作为 user 消息注入（某些中转站/Claude 要求最后一条必须是 user）
      currentMessages.push({
        role: "user",
        content: `[系统] 工具调用结果:\n${toolResults.join("\n")}\n\n请根据以上工具结果继续回复用户。`,
      });

      // 继续循环
      continue;
    }

    // 没有工具调用，这是最终回复
    // 清理 <think> 标签（某些模型会输出思考过程）
    let cleanContent = response.content;
    cleanContent = cleanContent.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    // 处理未闭合的 <think> 标签
    cleanContent = cleanContent.replace(/<think>[\s\S]*$/g, "").trim();
    finalContent = cleanContent || response.content;
    break;
  }

  emitPhase({
    messageId,
    phase: "complete",
    summary: toolHistory.length > 0
      ? `完成 (使用了 ${toolHistory.length} 个工具)`
      : "完成",
    timestamp: Date.now(),
  });

  return {
    content: finalContent,
    toolHistory,
    totalRounds: round,
  };
}

// ===== LLM 调用 =====

interface LLMResponse {
  content: string;
  toolCalls?: OpenAIToolCall[];
  fallbackToPromptTools?: boolean; // 标记需要降级到 prompt 注入模式
}

async function callLLM(
  messages: OpenAIMessageWithTools[],
  tools?: Array<{ type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } }>,
  onToken?: (token: string) => void,
): Promise<LLMResponse> {
  const config = getConfig();
  const profile = getModelProfile(config.modelName);
  const url = `${config.apiUrl}/chat/completions`;

  console.log(`[agent] callLLM: url=${url} model=${config.modelName} tools=${tools?.length || 0} stream=${!!onToken}`);
  log.info(`callLLM: model=${config.modelName} tools=${tools?.length || 0} stream=${!!onToken} messages=${messages.length}`);

  const body: Record<string, unknown> = {
    model: config.modelName,
    messages,
    stream: !!onToken,
  };

  if (tools && tools.length > 0) {
    if (profile.proxyToolsBuggy && profile.family === "claude") {
      // Claude 中转站需要混合格式：
      // - 顶层 name + input_schema（Claude 原生要求）
      // - 同时保留 type:"function" + function 包装（OpenAI 兼容层要求）
      // - 不传 tool_choice（中转站不支持字符串 "auto"）
      body.tools = tools.map(t => ({
        ...t,
        name: t.function.name,
        input_schema: t.function.parameters,
      }));
      // 不设置 tool_choice，让中转站/模型自行决定
    } else {
      body.tools = tools;
      body.tool_choice = "auto";
    }
  }

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      log.error(`LLM 错误 (${res.status}):`, errBody.slice(0, 1000));

      // 如果带 tools 请求失败（400/422/404），标记降级到 prompt 注入模式
      if (tools && tools.length > 0 && (res.status === 400 || res.status === 422 || res.status === 404)) {
        log.warn("原生 tools 请求失败，将降级到 prompt 注入模式");
        return { content: "", fallbackToPromptTools: true };
      }

      return { content: `[LLM 错误 ${res.status}] 无法获取回复` };
    }

    // 流式模式
    if (onToken && res.body) {
      return await parseSSEStreamWithTools(res.body, onToken);
    }

    // 非流式
    const json = await res.json() as {
      choices?: Array<{
        message?: {
          content?: string;
          tool_calls?: OpenAIToolCall[];
        };
      }>;
    };

    const choice = json.choices?.[0]?.message;
    return {
      content: choice?.content || "",
      toolCalls: choice?.tool_calls,
    };
  } catch (err) {
    log.error("LLM 连接失败:", err instanceof Error ? err.message : String(err));
    return { content: `[连接失败] 无法连接到 LLM API (${config.apiUrl})` };
  }
}

/** 解析 SSE 流，支持 tool_calls */
async function parseSSEStreamWithTools(
  body: ReadableStream<Uint8Array>,
  onToken: (token: string) => void,
): Promise<LLMResponse> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullText = "";
  const toolCallsMap = new Map<number, { id: string; name: string; args: string }>();

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(":")) continue;
        if (trimmed === "data: [DONE]") {
          // 组装 tool_calls
          if (toolCallsMap.size > 0) {
            const toolCalls: OpenAIToolCall[] = [];
            for (const [, tc] of toolCallsMap) {
              toolCalls.push({
                id: tc.id,
                type: "function",
                function: { name: tc.name, arguments: tc.args },
              });
            }
            return { content: fullText, toolCalls };
          }
          return { content: fullText };
        }

        if (trimmed.startsWith("data: ")) {
          try {
            const chunk = JSON.parse(trimmed.slice(6)) as {
              choices?: Array<{
                delta?: {
                  content?: string;
                  tool_calls?: Array<{
                    index: number;
                    id?: string;
                    function?: { name?: string; arguments?: string };
                  }>;
                };
              }>;
            };

            const delta = chunk.choices?.[0]?.delta;
            if (delta?.content) {
              fullText += delta.content;
              onToken(delta.content);
            }

            // 累积 tool_calls delta
            if (delta?.tool_calls) {
              for (const tc of delta.tool_calls) {
                if (!toolCallsMap.has(tc.index)) {
                  toolCallsMap.set(tc.index, {
                    id: tc.id || "",
                    name: tc.function?.name || "",
                    args: "",
                  });
                }
                const existing = toolCallsMap.get(tc.index)!;
                if (tc.id) existing.id = tc.id;
                if (tc.function?.name) existing.name = tc.function.name;
                if (tc.function?.arguments) existing.args += tc.function.arguments;
              }
            }
          } catch {
            // JSON 解析失败，跳过
          }
        }
      }
    }
  } catch (err) {
    log.error("SSE 流读取错误:", err instanceof Error ? err.message : String(err));
  } finally {
    try { reader.releaseLock(); } catch { /* ignore */ }
  }

  // 流结束后检查 tool_calls
  if (toolCallsMap.size > 0) {
    const toolCalls: OpenAIToolCall[] = [];
    for (const [, tc] of toolCallsMap) {
      toolCalls.push({
        id: tc.id,
        type: "function",
        function: { name: tc.name, arguments: tc.args },
      });
    }
    return { content: fullText, toolCalls };
  }

  return { content: fullText };
}
