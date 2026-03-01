// ===== ChatSD v0.4 模型适配层 =====
// 根据模型名称自动适配 API 调用行为

import { createLogger } from "./logger.js";

const log = createLogger("model-compat");

export type ToolMode = "native" | "prompt" | "disabled";

export interface ModelProfile {
  /** 模型家族标识 */
  family: string;
  /** 是否支持原生 function calling（通过 OpenAI tools 参数） */
  nativeTools: boolean;
  /** 中转站是否可能破坏 tools 格式 */
  proxyToolsBuggy: boolean;
  /** 是否支持 assistant message prefill */
  assistantPrefill: boolean;
  /** 消息是否必须以 user 结尾 */
  mustEndWithUser: boolean;
  /** 是否支持 system role */
  supportsSystemRole: boolean;
  /** 是否支持流式 tool_calls delta */
  streamToolCalls: boolean;
  /** 推荐的工具调用模式 */
  recommendedToolMode: ToolMode;
}

// 模型名称匹配规则（按优先级排序）
const MODEL_PATTERNS: Array<{ pattern: RegExp; profile: Partial<ModelProfile> & { family: string } }> = [
  // === Claude 系列 ===
  {
    pattern: /claude[_-]?(opus|sonnet|haiku)?[_-]?(4|5|3)/i,
    profile: {
      family: "claude",
      nativeTools: true,
      proxyToolsBuggy: true,    // 中转站需要特殊格式适配
      assistantPrefill: false,   // 4.6 不支持
      mustEndWithUser: true,
      supportsSystemRole: true,
      streamToolCalls: true,
      recommendedToolMode: "native", // 走原生 tools，由 callLLM 做格式适配
    },
  },
  // === Gemini 系列 ===
  {
    pattern: /gemini[_-]?(pro|flash|ultra|nano|exp)?/i,
    profile: {
      family: "gemini",
      nativeTools: true,
      proxyToolsBuggy: false,
      assistantPrefill: true,
      mustEndWithUser: false,
      supportsSystemRole: true,
      streamToolCalls: true,
      recommendedToolMode: "native",
    },
  },
  // === Grok 系列 ===
  {
    pattern: /grok/i,
    profile: {
      family: "grok",
      nativeTools: true,
      proxyToolsBuggy: false,
      assistantPrefill: true,
      mustEndWithUser: false,
      supportsSystemRole: true,
      streamToolCalls: true,
      recommendedToolMode: "native",
    },
  },
  // === GLM 系列（智谱） ===
  {
    pattern: /glm[_-]?(4|3)/i,
    profile: {
      family: "glm",
      nativeTools: true,
      proxyToolsBuggy: false,
      assistantPrefill: true,
      mustEndWithUser: false,
      supportsSystemRole: true,
      streamToolCalls: true,
      recommendedToolMode: "native",
    },
  },
  // === KIMI / Moonshot 系列 ===
  {
    pattern: /kimi|moonshot/i,
    profile: {
      family: "kimi",
      nativeTools: true,
      proxyToolsBuggy: false,
      assistantPrefill: true,
      mustEndWithUser: false,
      supportsSystemRole: true,
      streamToolCalls: true,
      recommendedToolMode: "native",
    },
  },
  // === DeepSeek 系列 ===
  {
    pattern: /deepseek/i,
    profile: {
      family: "deepseek",
      nativeTools: true,
      proxyToolsBuggy: false,
      assistantPrefill: true,
      mustEndWithUser: false,
      supportsSystemRole: true,
      streamToolCalls: true,
      recommendedToolMode: "native",
    },
  },
  // === Qwen 系列（通义千问） ===
  {
    pattern: /qwen/i,
    profile: {
      family: "qwen",
      nativeTools: true,
      proxyToolsBuggy: false,
      assistantPrefill: true,
      mustEndWithUser: false,
      supportsSystemRole: true,
      streamToolCalls: true,
      recommendedToolMode: "native",
    },
  },
];

// 默认 profile（兜底）
const DEFAULT_PROFILE: ModelProfile = {
  family: "unknown",
  nativeTools: true,
  proxyToolsBuggy: false,
  assistantPrefill: true,
  mustEndWithUser: false,
  supportsSystemRole: true,
  streamToolCalls: true,
  recommendedToolMode: "native",
};

// 缓存已识别的模型
const profileCache = new Map<string, ModelProfile>();

/**
 * 根据模型名称获取适配 profile
 */
export function getModelProfile(modelName: string): ModelProfile {
  // 检查缓存
  const cached = profileCache.get(modelName);
  if (cached) return cached;

  // 匹配模型
  for (const { pattern, profile } of MODEL_PATTERNS) {
    if (pattern.test(modelName)) {
      const full: ModelProfile = { ...DEFAULT_PROFILE, ...profile };
      profileCache.set(modelName, full);
      log.info(`模型识别: "${modelName}" → ${full.family} (tools=${full.recommendedToolMode})`);
      return full;
    }
  }

  // 未匹配，使用默认
  const fallback = { ...DEFAULT_PROFILE };
  profileCache.set(modelName, fallback);
  log.info(`模型未识别: "${modelName}" → 使用默认 profile (native tools)`);
  return fallback;
}

/**
 * 修正消息顺序以满足模型要求
 * - mustEndWithUser: 确保最后一条消息是 user
 */
export function fixMessageOrder<T extends { role: string; content: string }>(
  messages: T[],
  profile: ModelProfile,
): T[] {
  if (messages.length === 0) return messages;

  const result = [...messages];

  // 如果模型要求以 user 结尾，检查并修正
  if (profile.mustEndWithUser) {
    const last = result[result.length - 1];
    if (last.role !== "user") {
      if (last.role === "system") {
        result[result.length - 1] = { ...last, role: "user", content: `[系统] ${last.content}` };
      } else if (last.role === "assistant") {
        result.push({ ...last, role: "user", content: "[继续]" } as T);
      }
    }
  }

  return result;
}

/**
 * 清除缓存（模型切换时调用）
 */
export function clearModelProfileCache(): void {
  profileCache.clear();
}
