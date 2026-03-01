// ===== ChatSD v0.3 预设管理 =====
import fs from "fs";
import path from "path";
import type { Preset, PresetEntry, OpenAIMessage, ChatRecord } from "./types.js";

const PRESETS_DIR = "data/presets";
const DEFAULT_PRESET_FILE = "default.json";

let projectRoot = "";

// 默认预设内容（参考 SillyTavern 的 Prompt Manager 结构）
const DEFAULT_PRESET: Preset = {
  name: "默认预设",
  version: 1,
  entries: [
    {
      id: "entry-main",
      name: "Main Prompt",
      role: "system",
      content: "Write {{char}}'s next reply in a fictional chat between {{char}} and {{user}}.",
      position: "top",
      enabled: true,
    },
    {
      id: "entry-nsfw",
      name: "NSFW Prompt",
      role: "system",
      content: "",
      position: "top",
      enabled: false,
    },
    {
      id: "entry-sd",
      name: "SD 绘图指令",
      role: "system",
      content:
        '你可以通过 SD 指令协议调用本地 Stable Diffusion WebUI 进行文生图/图生图。当用户要求画图时，在回复中嵌入指令块：\n<!--SD_COMMAND\n{"action":"txt2img","prompt":"...","negative_prompt":"...","steps":28,"width":512,"height":768}\nSD_COMMAND-->\n\n可用模型: {{sd_models}}\n可用 Lora: {{sd_loras}}\n使用 Lora 的方式是在 prompt 中加入 <lora:名称:权重>，例如 <lora:myLora:0.8>',
      position: "top",
      enabled: true,
    },
    {
      id: "entry-char-description",
      name: "Char Description",
      role: "system",
      content: "",
      position: "top",
      enabled: true,
    },
    {
      id: "entry-char-personality",
      name: "Char Personality",
      role: "system",
      content: "",
      position: "top",
      enabled: true,
    },
    {
      id: "entry-scenario",
      name: "Scenario",
      role: "system",
      content: "",
      position: "top",
      enabled: true,
    },
    {
      id: "entry-chat-history",
      name: "[Chat History]",
      role: "system",
      content: "",
      position: "before_chat",
      enabled: true,
      marker: true,
    },
    {
      id: "entry-jailbreak",
      name: "Jailbreak",
      role: "system",
      content: "",
      position: "after_chat",
      enabled: false,
    },
  ],
};

/**
 * 初始化预设管理器
 */
export function initPresetManager(root: string): void {
  projectRoot = root;
  const presetsDir = path.join(root, PRESETS_DIR);
  if (!fs.existsSync(presetsDir)) {
    fs.mkdirSync(presetsDir, { recursive: true });
  }
  // 确保默认预设存在
  const defaultPath = path.join(presetsDir, DEFAULT_PRESET_FILE);
  if (!fs.existsSync(defaultPath)) {
    try {
      fs.writeFileSync(defaultPath, JSON.stringify(DEFAULT_PRESET, null, 2), "utf-8");
      console.log("[preset] 已创建默认预设");
    } catch (err) {
      console.error("[preset] 创建默认预设失败:", err);
    }
  }
}

/**
 * 加载所有预设（文件名列表 + 内容）
 */
export function loadPresets(): Array<{ filename: string; preset: Preset }> {
  const presetsDir = path.join(projectRoot, PRESETS_DIR);
  const results: Array<{ filename: string; preset: Preset }> = [];
  try {
    if (!fs.existsSync(presetsDir)) return results;
    const files = fs.readdirSync(presetsDir).filter((f) => f.endsWith(".json"));
    for (const file of files) {
      try {
        const raw = fs.readFileSync(path.join(presetsDir, file), "utf-8");
        results.push({ filename: file, preset: JSON.parse(raw) as Preset });
      } catch (err) {
        console.error(`[preset] 加载预设 ${file} 失败:`, err);
      }
    }
  } catch (err) {
    console.error("[preset] 读取预设目录失败:", err);
  }
  return results;
}

/**
 * 保存预设到文件
 */
export function savePreset(filename: string, preset: Preset): void {
  const presetsDir = path.join(projectRoot, PRESETS_DIR);
  if (!fs.existsSync(presetsDir)) {
    fs.mkdirSync(presetsDir, { recursive: true });
  }
  const safeName = filename.endsWith(".json") ? filename : `${filename}.json`;
  fs.writeFileSync(path.join(presetsDir, safeName), JSON.stringify(preset, null, 2), "utf-8");
}

/**
 * 删除预设
 */
export function deletePreset(filename: string): boolean {
  const safeName = filename.endsWith(".json") ? filename : `${filename}.json`;
  const filePath = path.join(projectRoot, PRESETS_DIR, safeName);
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return true;
    }
  } catch (err) {
    console.error(`[preset] 删除预设 ${safeName} 失败:`, err);
  }
  return false;
}

/**
 * 获取当前活跃预设（默认返回 default.json）
 */
export function getActivePreset(): Preset {
  const defaultPath = path.join(projectRoot, PRESETS_DIR, DEFAULT_PRESET_FILE);
  try {
    if (fs.existsSync(defaultPath)) {
      return JSON.parse(fs.readFileSync(defaultPath, "utf-8")) as Preset;
    }
  } catch (err) {
    console.error("[preset] 加载活跃预设失败:", err);
  }
  return DEFAULT_PRESET;
}

/**
 * 宏替换
 */
function replaceMacros(text: string, macros: Record<string, string>): string {
  let result = text;
  for (const [key, value] of Object.entries(macros)) {
    result = result.replaceAll(`{{${key}}}`, value);
  }
  return result;
}

/**
 * 将聊天记录转为 OpenAI 消息格式
 */
function chatToMessages(history: ChatRecord[]): OpenAIMessage[] {
  return history.map((msg) => ({
    role: msg.role as "user" | "assistant",
    content: msg.content,
  }));
}

/**
 * 根据预设和聊天历史组装 OpenAI messages 数组
 *
 * 完整复刻 SillyTavern 的消息组装逻辑：
 * 1. position="top" 的条目按顺序放在最前面
 * 2. 遇到 marker=true 的条目，在该位置插入聊天历史
 *    - 如果 marker 条目自身有 content，也会发送（content 在历史之前）
 * 3. position="after_chat" 的条目放在聊天历史之后
 * 4. 支持 injection_depth：条目可以注入到聊天历史中距末尾 N 条消息的位置
 *    - injection_position=0 (relative): depth 从聊天历史末尾算起
 *    - depth=0 表示在最末尾，depth=4 表示在倒数第4条消息之前
 */
export function buildMessages(
  preset: Preset,
  chatHistory: ChatRecord[],
  macros: Record<string, string> = {}
): OpenAIMessage[] {
  const enabled = preset.entries.filter((e) => e.enabled);

  // 分类条目
  const topEntries: PresetEntry[] = [];
  const afterChatEntries: PresetEntry[] = [];
  const depthInjections: Array<{ entry: PresetEntry; depth: number }> = [];
  let hasMarker = false;

  for (const entry of enabled) {
    if (entry.marker) {
      hasMarker = true;
      // marker 自身的 content 也作为 top 条目发送
      if (entry.content && entry.content.trim()) {
        topEntries.push(entry);
      }
      continue;
    }

    // 有 injection_depth 的条目走深度注入
    if (entry.injection_depth != null && entry.injection_depth > 0) {
      depthInjections.push({ entry, depth: entry.injection_depth });
      continue;
    }

    if (entry.position === "after_chat") {
      afterChatEntries.push(entry);
    } else {
      topEntries.push(entry);
    }
  }

  const messages: OpenAIMessage[] = [];

  // 1. Top entries (system prompts, char description, etc.)
  for (const entry of topEntries) {
    const content = replaceMacros(entry.content, macros);
    if (content.trim()) {
      messages.push({ role: entry.role, content });
    }
  }

  // 2. Chat history with depth injections
  const historyMessages = chatToMessages(chatHistory);

  if (depthInjections.length > 0 && historyMessages.length > 0) {
    // Sort depth injections by depth descending (deepest first = earliest in history)
    depthInjections.sort((a, b) => b.depth - a.depth);

    // Build a map: position -> entries to inject before that position
    // depth=0 means after all history, depth=1 means before last message, etc.
    const injectionMap = new Map<number, OpenAIMessage[]>();
    for (const { entry, depth } of depthInjections) {
      const content = replaceMacros(entry.content, macros);
      if (!content.trim()) continue;
      // Calculate insertion index: historyMessages.length - depth
      const insertIdx = Math.max(0, historyMessages.length - depth);
      if (!injectionMap.has(insertIdx)) injectionMap.set(insertIdx, []);
      injectionMap.get(insertIdx)!.push({ role: entry.role, content });
    }

    // Interleave history with injections
    for (let i = 0; i <= historyMessages.length; i++) {
      const injected = injectionMap.get(i);
      if (injected) {
        messages.push(...injected);
      }
      if (i < historyMessages.length) {
        messages.push(historyMessages[i]);
      }
    }
  } else {
    messages.push(...historyMessages);
  }

  // 3. After-chat entries (jailbreak, etc.)
  for (const entry of afterChatEntries) {
    const content = replaceMacros(entry.content, macros);
    if (content.trim()) {
      messages.push({ role: entry.role, content });
    }
  }

  // Fallback: if no marker was found and no history was inserted, append history
  if (!hasMarker && historyMessages.length === 0) {
    messages.push(...chatToMessages(chatHistory));
  }

  return messages;
}
