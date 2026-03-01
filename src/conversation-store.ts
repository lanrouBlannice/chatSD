// ===== ChatSD v0.3 会话存储 =====
import fs from "fs";
import path from "path";
import type { ChatRecord, Conversation } from "./types.js";

const CONV_DIR_NAME = "data/conversations";
const INDEX_FILE = "index.json";

let convDir = "";
let indexPath = "";

/**
 * 初始化会话存储
 */
export function initConversationStore(projectRoot: string): void {
  convDir = path.join(projectRoot, CONV_DIR_NAME);
  indexPath = path.join(convDir, INDEX_FILE);
  if (!fs.existsSync(convDir)) {
    fs.mkdirSync(convDir, { recursive: true });
  }
}

/**
 * 加载会话索引
 */
export function loadConvIndex(): Conversation[] {
  try {
    if (fs.existsSync(indexPath)) {
      return JSON.parse(fs.readFileSync(indexPath, "utf-8"));
    }
  } catch (err) {
    console.error("[conv-store] 加载索引失败:", err);
  }
  return [];
}

/**
 * 保存会话索引
 */
export function saveConvIndex(convs: Conversation[]): void {
  try {
    fs.writeFileSync(indexPath, JSON.stringify(convs, null, 2), "utf-8");
  } catch (err) {
    console.error("[conv-store] 保存索引失败:", err);
  }
}

/**
 * 加载某个会话的消息
 */
export function loadConvMessages(convId: string): ChatRecord[] {
  const p = path.join(convDir, `${convId}.json`);
  try {
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, "utf-8"));
    }
  } catch (err) {
    console.error(`[conv-store] 加载会话 ${convId} 消息失败:`, err);
  }
  return [];
}

/**
 * 保存某个会话的消息
 */
export function saveConvMessages(convId: string, msgs: ChatRecord[]): void {
  try {
    fs.writeFileSync(
      path.join(convDir, `${convId}.json`),
      JSON.stringify(msgs, null, 2),
      "utf-8"
    );
  } catch (err) {
    console.error(`[conv-store] 保存会话 ${convId} 消息失败:`, err);
  }
}

/**
 * 创建新会话
 */
export function createConversation(title?: string): Conversation {
  const conv: Conversation = {
    id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: title || `对话 ${new Date().toLocaleString("zh-CN")}`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  const index = loadConvIndex();
  index.push(conv);
  saveConvIndex(index);
  saveConvMessages(conv.id, []);
  return conv;
}

/**
 * 删除会话
 */
export function deleteConversation(convId: string): boolean {
  let index = loadConvIndex();
  const before = index.length;
  index = index.filter((c) => c.id !== convId);
  if (index.length === before) return false;
  saveConvIndex(index);
  const p = path.join(convDir, `${convId}.json`);
  try {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  } catch (err) {
    console.error(`[conv-store] 删除会话文件失败:`, err);
  }
  return true;
}

/**
 * 添加消息到会话
 */
export function addMessageToConv(convId: string, msg: ChatRecord): void {
  const msgs = loadConvMessages(convId);
  msgs.push(msg);
  saveConvMessages(convId, msgs);
  // 更新索引的 updatedAt
  const index = loadConvIndex();
  const conv = index.find((c) => c.id === convId);
  if (conv) {
    conv.updatedAt = Date.now();
    saveConvIndex(index);
  }
}

/**
 * 删除会话中的单条消息
 */
export function deleteMessageFromConv(convId: string, msgId: string): boolean {
  const msgs = loadConvMessages(convId);
  const idx = msgs.findIndex((m) => m.id === msgId);
  if (idx === -1) return false;
  msgs.splice(idx, 1);
  saveConvMessages(convId, msgs);
  return true;
}

/**
 * 更新会话中的某条消息（用于写入 sdResult 等）
 */
export function updateMessageInConv(
  convId: string,
  msgId: string,
  update: Partial<ChatRecord>
): boolean {
  const msgs = loadConvMessages(convId);
  const msg = msgs.find((m) => m.id === msgId);
  if (!msg) return false;
  Object.assign(msg, update);
  saveConvMessages(convId, msgs);
  return true;
}
