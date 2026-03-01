// ===== ChatSD v0.4 世界书/Lorebook (ST 兼容) =====
import fs from "fs";
import path from "path";
import type { WorldInfoBook, WorldInfoEntry, CharacterBook, CharacterBookEntry } from "./types.js";

const WORLDINFO_DIR = "data/worldinfo";
let projectRoot = "";

export function initWorldInfo(root: string): void {
  projectRoot = root;
  const dir = path.join(root, WORLDINFO_DIR);
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  } catch (err) {
    console.error("[worldinfo] 初始化目录失败:", err);
  }
}

// ===== CRUD =====

export function loadWorldInfoList(): Array<{ id: string; name: string; entryCount: number }> {
  const dir = path.join(projectRoot, WORLDINFO_DIR);
  const results: Array<{ id: string; name: string; entryCount: number }> = [];
  try {
    if (!fs.existsSync(dir)) return results;
    const files = fs.readdirSync(dir).filter(f => f.endsWith(".json"));
    for (const file of files) {
      try {
        const raw = fs.readFileSync(path.join(dir, file), "utf-8");
        const book = JSON.parse(raw) as WorldInfoBook;
        results.push({ id: book.id, name: book.name, entryCount: book.entries.length });
      } catch (err) {
        console.error(`[worldinfo] 加载 ${file} 失败:`, err);
      }
    }
  } catch (err) {
    console.error("[worldinfo] 读取目录失败:", err);
  }
  return results;
}

export function loadWorldInfoBook(id: string): WorldInfoBook | null {
  const filePath = path.join(projectRoot, WORLDINFO_DIR, `${id}.json`);
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf-8")) as WorldInfoBook;
    }
  } catch (err) {
    console.error(`[worldinfo] 加载世界书 ${id} 失败:`, err);
  }
  return null;
}

export function saveWorldInfoBook(book: WorldInfoBook): void {
  const dir = path.join(projectRoot, WORLDINFO_DIR);
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${book.id}.json`), JSON.stringify(book, null, 2), "utf-8");
  } catch (err) {
    console.error(`[worldinfo] 保存世界书 ${book.id} 失败:`, err);
  }
}

export function deleteWorldInfoBook(id: string): boolean {
  const filePath = path.join(projectRoot, WORLDINFO_DIR, `${id}.json`);
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return true;
    }
  } catch (err) {
    console.error(`[worldinfo] 删除世界书 ${id} 失败:`, err);
  }
  return false;
}

export function createWorldInfoBook(name: string): WorldInfoBook {
  const book: WorldInfoBook = {
    id: `wi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    scan_depth: 4,
    token_budget: 2048,
    recursive_scanning: false,
    entries: [],
  };
  saveWorldInfoBook(book);
  return book;
}

// ===== 从角色卡的 CharacterBook 转换 =====

export function characterBookToWorldInfo(charBook: CharacterBook, charName: string): WorldInfoBook {
  const book: WorldInfoBook = {
    id: `wi-char-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: charBook.name || `${charName} 的世界书`,
    description: charBook.description,
    scan_depth: charBook.scan_depth ?? 4,
    token_budget: charBook.token_budget ?? 2048,
    recursive_scanning: charBook.recursive_scanning ?? false,
    entries: charBook.entries.map((e, i) => convertCharBookEntry(e, i)),
  };
  return book;
}

function convertCharBookEntry(entry: CharacterBookEntry, index: number): WorldInfoEntry {
  return {
    uid: entry.id ?? index,
    keys: entry.keys,
    secondary_keys: entry.secondary_keys,
    content: entry.content,
    comment: entry.comment || entry.name,
    enabled: entry.enabled,
    selective: entry.selective,
    selective_logic: 0, // AND_ANY default
    constant: entry.constant,
    position: entry.position || "before_char",
    insertion_order: entry.insertion_order,
    priority: entry.priority,
    case_sensitive: entry.case_sensitive,
  };
}

// ===== 扫描与激活 =====

export interface ActivatedEntry {
  entry: WorldInfoEntry;
  bookId: string;
  position: string;
  insertionOrder: number;
}

/**
 * 扫描聊天历史，激活匹配的世界书条目
 * @param chatText 拼接的聊天文本（最近 N 条消息）
 * @param books 要扫描的世界书列表
 * @param scanDepthOverride 覆盖扫描深度
 */
export function scanAndActivate(
  chatText: string,
  books: WorldInfoBook[],
): ActivatedEntry[] {
  const activated: ActivatedEntry[] = [];
  const textLower = chatText.toLowerCase();

  for (const book of books) {
    for (const entry of book.entries) {
      if (!entry.enabled) continue;

      // constant 条目始终激活
      if (entry.constant) {
        activated.push({
          entry,
          bookId: book.id,
          position: entry.position,
          insertionOrder: entry.insertion_order,
        });
        continue;
      }

      // 关键词匹配
      const primaryMatch = matchKeys(entry.keys, textLower, entry.case_sensitive);

      if (entry.selective && entry.secondary_keys && entry.secondary_keys.length > 0) {
        const secondaryMatch = matchKeys(entry.secondary_keys, textLower, entry.case_sensitive);
        const logic = entry.selective_logic ?? 0;

        let shouldActivate = false;
        switch (logic) {
          case 0: // AND_ANY: primary AND secondary 都至少匹配一个
            shouldActivate = primaryMatch && secondaryMatch;
            break;
          case 1: // NOT_ALL: primary 匹配但 secondary 不全匹配
            shouldActivate = primaryMatch && !secondaryMatch;
            break;
          case 2: // NOT_ANY: primary 匹配但 secondary 一个都不匹配
            shouldActivate = primaryMatch && !secondaryMatch;
            break;
          case 3: // AND_ALL: primary 和 secondary 都全部匹配
            shouldActivate = primaryMatch && matchAllKeys(entry.secondary_keys, textLower, entry.case_sensitive);
            break;
          default:
            shouldActivate = primaryMatch;
        }

        if (shouldActivate) {
          activated.push({
            entry,
            bookId: book.id,
            position: entry.position,
            insertionOrder: entry.insertion_order,
          });
        }
      } else if (primaryMatch) {
        activated.push({
          entry,
          bookId: book.id,
          position: entry.position,
          insertionOrder: entry.insertion_order,
        });
      }
    }
  }

  // 按 insertion_order 排序（低的先插入 = 在更高位置）
  activated.sort((a, b) => a.insertionOrder - b.insertionOrder);

  return activated;
}

/** 检查是否至少一个关键词匹配 */
function matchKeys(keys: string[], text: string, caseSensitive?: boolean): boolean {
  for (const key of keys) {
    if (!key.trim()) continue;
    const needle = caseSensitive ? key.trim() : key.trim().toLowerCase();
    const haystack = caseSensitive ? text : text; // text 已经是 lowercase
    if (haystack.includes(needle)) return true;
  }
  return false;
}

/** 检查是否所有关键词都匹配 */
function matchAllKeys(keys: string[], text: string, caseSensitive?: boolean): boolean {
  for (const key of keys) {
    if (!key.trim()) continue;
    const needle = caseSensitive ? key.trim() : key.trim().toLowerCase();
    if (!text.includes(needle)) return false;
  }
  return true;
}
