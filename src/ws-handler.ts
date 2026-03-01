// ===== ChatSD v0.4 WebSocket 消息处理 =====
import { WebSocket, WebSocketServer } from "ws";
import type { Server } from "http";
import type { WSMessage, ChatRecord, Conversation, OpenAIMessage } from "./types.js";
import { getConfig } from "./config.js";
import { runAgentLoop } from "./agent-loop.js";
import { parseSDCommand, executeSDCommand } from "./sd-protocol.js";
import { getActivePreset, buildMessages } from "./preset-manager.js";
import { getActiveCharacter } from "./character-manager.js";
import { getActivePersona } from "./persona-manager.js";
import { replaceMacros, type MacroContext } from "./macro-engine.js";
import { applyRegex } from "./regex-engine.js";
import { scanAndActivate, characterBookToWorldInfo, loadWorldInfoBook, loadWorldInfoList } from "./world-info.js";
import { createLogger } from "./logger.js";
import {
  createConversation,
  addMessageToConv,
  loadConvMessages,
  updateMessageInConv,
} from "./conversation-store.js";

// === 客户端管理 ===
const clients = new Set<WebSocket>();
const wsLog = createLogger("ws");

// === 消息队列：缓存客户端断开期间的消息 ===
const messageQueue: string[] = [];
const MAX_QUEUE_SIZE = 200;

/**
 * 广播消息给所有连接的客户端
 * 如果没有客户端连接，消息会被缓存到队列中
 */
export function broadcast(type: string, data: unknown): void {
  const msg = JSON.stringify({ type, data, timestamp: Date.now() });

  if (clients.size === 0) {
    // 没有客户端连接，缓存消息
    messageQueue.push(msg);
    if (messageQueue.length > MAX_QUEUE_SIZE) {
      messageQueue.shift(); // 丢弃最旧的
    }
    return;
  }

  for (const ws of clients) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(msg);
      } catch (err) {
        console.error("[ws] 广播发送失败:", err);
      }
    }
  }
}

/**
 * 将缓存的消息发送给新连接的客户端
 */
function flushQueueToClient(ws: WebSocket): void {
  if (messageQueue.length === 0) return;
  console.log(`[ws] 发送 ${messageQueue.length} 条缓存消息给重连客户端`);
  for (const msg of messageQueue) {
    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(msg);
      }
    } catch (err) {
      console.error("[ws] 发送缓存消息失败:", err);
      break;
    }
  }
  messageQueue.length = 0; // 清空队列
}

/**
 * 初始化 WebSocket 服务
 */
export function initWebSocket(server: Server): void {
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws) => {
    clients.add(ws);
    wsLog.info(`客户端连接 (总数: ${clients.size})`);

    const config = getConfig();
    try {
      ws.send(
        JSON.stringify({
          type: "status:connected",
          data: { title: "openclaw-chatSD", sdApiUrl: config.sdApiUrl },
          timestamp: Date.now(),
        })
      );
    } catch (err) {
      wsLog.error("发送连接状态失败:", err);
    }

    // 发送缓存的消息（客户端重连时补发）
    flushQueueToClient(ws);

    ws.on("message", async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as WSMessage;
        // 处理心跳 ping → 回复 pong
        if ((msg as { type: string }).type === "ping") {
          try {
            ws.send(JSON.stringify({ type: "pong", timestamp: Date.now() }));
          } catch { /* ignore */ }
          return;
        }
        await handleMessage(msg);
      } catch (e) {
        wsLog.error("消息处理错误:", e instanceof Error ? e.message : String(e));
      }
    });

    ws.on("close", () => {
      clients.delete(ws);
      wsLog.info(`客户端断开 (总数: ${clients.size})`);
    });

    ws.on("error", (err) => {
      wsLog.error(`连接错误: ${err.message}`);
      clients.delete(ws);
    });
  });
}

/**
 * 处理收到的 WebSocket 消息
 */
async function handleMessage(msg: WSMessage): Promise<void> {
  if (msg.type !== "chat:message") return;

  const data = msg.data as {
    content: string;
    files?: Array<{ name?: string; mime?: string; url?: string }>;
    conversationId?: string;
  };

  wsLog.info(`用户消息: convId=${data.conversationId || "new"} content=${data.content.slice(0, 80)} files=${data.files?.length || 0}`);

  // 确定会话 ID
  let convId = data.conversationId;
  let newConv: Conversation | null = null;
  if (!convId) {
    newConv = createConversation();
    convId = newConv.id;
    broadcast("conv:created", newConv);
  }

  // 应用用户输入正则
  const processedContent = applyRegex(data.content, "user_input");

  // 记录用户消息
  const userMsg: ChatRecord = {
    id: `user-${Date.now()}`,
    role: "user",
    content: processedContent,
    timestamp: Date.now(),
    files: data.files,
  };
  addMessageToConv(convId, userMsg);

  // 构造包含文件信息的消息内容
  let messageContent = processedContent;
  const config = getConfig();
  if (data.files && Array.isArray(data.files) && data.files.length > 0) {
    const fileDescs = data.files
      .map(
        (f) =>
          `[附件: ${f.name || "file"} (${f.mime || "unknown"}), URL: http://127.0.0.1:${config.port}${f.url || ""}]`
      )
      .join("\n");
    messageContent = `${processedContent}\n\n${fileDescs}`;
  }

  // 获取角色卡和用户角色
  const activeChar = getActiveCharacter();
  const activePersona = getActivePersona();
  const charData = activeChar?.card.data;

  // 构建宏上下文
  const macroCtx: MacroContext = {
    charName: charData?.name,
    userName: activePersona?.name,
    charDescription: charData?.description,
    charPersonality: charData?.personality,
    scenario: charData?.scenario,
    mesExample: charData?.mes_example,
    systemPrompt: charData?.system_prompt,
    jailbreak: charData?.post_history_instructions,
  };

  // 获取 SD 可用信息
  try {
    const [modelsRes, lorasRes] = await Promise.allSettled([
      fetch(`http://127.0.0.1:${config.port}/api/sd/models`).then(r => r.ok ? r.json() : []),
      fetch(`http://127.0.0.1:${config.port}/api/sd/loras`).then(r => r.ok ? r.json() : []),
    ]);
    const models = modelsRes.status === "fulfilled" ? modelsRes.value as Array<{title: string}> : [];
    const loras = lorasRes.status === "fulfilled" ? lorasRes.value as Array<{name: string; alias: string}> : [];
    if (models.length > 0) macroCtx.sdModels = models.map(m => m.title).join(", ");
    if (loras.length > 0) macroCtx.sdLoras = loras.map(l => `${l.name} (alias: ${l.alias})`).join(", ");
  } catch { /* SD 不在线 */ }

  // 使用预设组装消息
  const preset = getActivePreset();
  const chatHistory = loadConvMessages(convId);

  // 将宏上下文转为 Record<string, string> 给 buildMessages
  const macroRecord: Record<string, string> = {};
  if (macroCtx.charName) macroRecord["char"] = macroCtx.charName;
  if (macroCtx.userName) macroRecord["user"] = macroCtx.userName;
  if (macroCtx.charDescription) macroRecord["description"] = macroCtx.charDescription;
  if (macroCtx.charPersonality) macroRecord["personality"] = macroCtx.charPersonality;
  if (macroCtx.scenario) macroRecord["scenario"] = macroCtx.scenario;
  if (macroCtx.mesExample) macroRecord["mes_example"] = macroCtx.mesExample;
  if (macroCtx.sdModels) macroRecord["sd_models"] = macroCtx.sdModels;
  if (macroCtx.sdLoras) macroRecord["sd_loras"] = macroCtx.sdLoras;

  const messages = buildMessages(preset, chatHistory, macroRecord);

  // ===== 角色卡核心设定注入 =====
  // 这是角色身份的关键：description, personality, scenario, mes_example
  // 必须注入到提示词中，AI 才能知道自己是谁
  if (charData) {
    const charIdentityParts: string[] = [];

    if (charData.description?.trim()) {
      charIdentityParts.push(`[${charData.name || "Character"}'s Description]\n${replaceMacros(charData.description, macroCtx)}`);
    }
    if (charData.personality?.trim()) {
      charIdentityParts.push(`[${charData.name || "Character"}'s Personality]\n${replaceMacros(charData.personality, macroCtx)}`);
    }
    if (charData.scenario?.trim()) {
      charIdentityParts.push(`[Scenario]\n${replaceMacros(charData.scenario, macroCtx)}`);
    }
    if (charData.mes_example?.trim()) {
      charIdentityParts.push(`[Example Dialogue]\n${replaceMacros(charData.mes_example, macroCtx)}`);
    }

    if (charIdentityParts.length > 0) {
      // 找到第一条 system 消息之后插入（在 Main Prompt 之后）
      const firstSystemIdx = messages.findIndex(m => m.role === "system");
      const insertIdx = firstSystemIdx >= 0 ? firstSystemIdx + 1 : 0;
      messages.splice(insertIdx, 0, {
        role: "system",
        content: charIdentityParts.join("\n\n"),
      });
    }
  }

  // 世界书扫描：拼接最近消息文本
  try {
    const recentText = chatHistory.slice(-10).map(m => m.content).join("\n");
    const wiBooks = [];

    // 角色卡内置世界书
    if (charData?.character_book) {
      wiBooks.push(characterBookToWorldInfo(charData.character_book, charData.name));
    }

    // 全局世界书
    const globalBooks = loadWorldInfoList();
    for (const bookInfo of globalBooks) {
      const book = loadWorldInfoBook(bookInfo.id);
      if (book) wiBooks.push(book);
    }

    if (wiBooks.length > 0) {
      const activated = scanAndActivate(recentText, wiBooks);
      if (activated.length > 0) {
        // 将激活的世界书条目注入到消息中
        const beforeCharEntries = activated.filter(a => a.position === "before_char");
        const afterCharEntries = activated.filter(a => a.position === "after_char" || a.position === "after_example");

        if (beforeCharEntries.length > 0) {
          const wiContent = beforeCharEntries.map(a => replaceMacros(a.entry.content, macroCtx)).join("\n\n");
          // 插入到第一条 system 消息之后
          const firstSystemIdx = messages.findIndex(m => m.role === "system");
          const insertIdx = firstSystemIdx >= 0 ? firstSystemIdx + 1 : 0;
          messages.splice(insertIdx, 0, { role: "system", content: wiContent });
        }

        if (afterCharEntries.length > 0) {
          const wiContent = afterCharEntries.map(a => replaceMacros(a.entry.content, macroCtx)).join("\n\n");
          // 插入到聊天历史之前
          let lastSystemBeforeChat = -1;
          for (let si = messages.length - 1; si >= 0; si--) {
            if (messages[si].role === "system") { lastSystemBeforeChat = si; break; }
          }
          const insertIdx = lastSystemBeforeChat >= 0 ? lastSystemBeforeChat + 1 : messages.length;
          messages.splice(insertIdx, 0, { role: "system", content: wiContent });
        }
      }
    }
  } catch (err) {
    console.error("[ws] 世界书扫描失败:", err);
  }

  // 角色卡 system_prompt 覆盖（最高优先级，放在消息最前面）
  if (charData?.system_prompt?.trim()) {
    const charSysPrompt = replaceMacros(charData.system_prompt, macroCtx);
    // 替换掉预设中的 Main Prompt，或者插入到最前面
    messages.unshift({ role: "system", content: charSysPrompt });
  }

  // 角色卡 post_history_instructions (jailbreak) 追加
  if (charData?.post_history_instructions) {
    const jb = replaceMacros(charData.post_history_instructions, macroCtx);
    if (jb.trim()) {
      messages.push({ role: "system", content: jb });
    }
  }

  // 用户角色描述注入
  if (activePersona?.description) {
    const personaDesc = replaceMacros(activePersona.description, macroCtx);
    if (personaDesc.trim()) {
      // 在聊天历史前注入
      const chatStartIdx = messages.findIndex(m => m.role === "user" || m.role === "assistant");
      const insertIdx = chatStartIdx >= 0 ? chatStartIdx : messages.length;
      messages.splice(insertIdx, 0, {
        role: "system",
        content: `[${activePersona.name}的信息]: ${personaDesc}`,
      });
    }
  }

  // 替换最后一条 user 消息的 content（如果有文件附件）
  if (data.files && data.files.length > 0) {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "user") {
        messages[i].content = messageContent;
        break;
      }
    }
  }

  // 对所有消息应用 prompt 正则
  for (const m of messages) {
    m.content = applyRegex(m.content, "prompt");
  }

  wsLog.info(`消息组装完成: ${messages.length} 条消息, char=${activeChar?.card.data.name || "无"}, persona=${activePersona?.name || "无"}`);

  const msgId = `msg-${Date.now()}`;
  const convIdFinal = convId;

  // === 立即创建 AI 消息占位气泡 ===
  // 后续流式 token、agent phase、SD 卡片都挂载到这个气泡上
  broadcast("chat:message", {
    id: msgId,
    role: "assistant",
    content: "",
    timestamp: Date.now(),
    conversationId: convIdFinal,
    placeholder: true,
  });

  // 使用智能体循环（替代原来的直接 LLM 调用）
  let fullReply = "";
  try {
    // 设置 SD 工具的会话上下文（用于持久化）
    const { setSDToolsContext } = await import("./tools/sd-tools.js");
    setSDToolsContext(convIdFinal, msgId);

    const agentResult = await runAgentLoop(messages, msgId, (token) => {
      broadcast("chat:stream", {
        type: "stream:token",
        content: token,
        messageId: msgId,
        conversationId: convIdFinal,
      });
    });
    fullReply = agentResult.content;

    if (agentResult.toolHistory.length > 0) {
      wsLog.info(`智能体完成: ${agentResult.toolHistory.length} 个工具, ${agentResult.totalRounds} 轮`);
    }
  } catch (err) {
    wsLog.error("智能体循环失败:", err instanceof Error ? err.message : String(err));
    fullReply = "[连接失败] 无法获取回复";
  }

  // 应用 AI 输出正则
  fullReply = applyRegex(fullReply, "ai_output");

  // 解析 SD 指令
  const parsed = parseSDCommand(fullReply);

  // 持久化消息并更新占位气泡
  const finalContent = parsed.text || fullReply;
  const aiMsg: ChatRecord = {
    id: msgId,
    role: "assistant",
    content: finalContent,
    timestamp: Date.now(),
  };
  addMessageToConv(convIdFinal, aiMsg);

  // 消息已写入磁盘，补写之前暂存的 SD 结果
  try {
    const { flushPendingSDResults } = await import("./tools/sd-tools.js");
    flushPendingSDResults(convIdFinal, msgId);
  } catch { /* ignore */ }

  // 更新占位气泡的文字内容（不创建新气泡）
  broadcast("chat:update", {
    id: msgId,
    content: finalContent,
    conversationId: convIdFinal,
  });

  broadcast("chat:stream", {
    type: "stream:end",
    messageId: msgId,
    conversationId: convIdFinal,
  });

  // 执行 SD 指令（sd-protocol 解析模式，非工具模式）
  if (parsed.sdCommand) {
    wsLog.info("执行 SD 指令:", parsed.sdCommand);
    executeSDCommand(parsed.sdCommand, msgId, console, convIdFinal).catch((err) => {
      wsLog.error("SD 执行错误:", err instanceof Error ? err.message : String(err));
    });
  }
}

/**
 * 关闭所有 WebSocket 连接
 */
export function closeAllClients(): void {
  for (const ws of clients) {
    try {
      ws.close();
    } catch {
      // ignore
    }
  }
  clients.clear();
}
