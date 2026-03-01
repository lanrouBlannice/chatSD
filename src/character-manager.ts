// ===== ChatSD v0.4 角色卡管理器 =====
import fs from "fs";
import path from "path";
import crypto from "crypto";
import type { CharacterCardV2, CharacterData } from "./types.js";
import { getConfig } from "./config.js";

const CHAR_DIR = "data/characters";
let rootDir = "";

function charDir(): string {
  return path.join(rootDir, CHAR_DIR);
}

function charPath(id: string): string {
  return path.join(charDir(), `${id}.json`);
}

/** 初始化角色卡管理器，确保目录存在 */
export function initCharacterManager(root: string): void {
  rootDir = root;
  try {
    fs.mkdirSync(charDir(), { recursive: true });
    console.log("[character-manager] 初始化完成:", charDir());
  } catch (err) {
    console.error("[character-manager] 初始化目录失败:", err);
  }
}

/** 返回所有角色卡摘要列表 */
export function loadCharacterList(): { id: string; name: string; creator: string; tags: string[] }[] {
  try {
    const files = fs.readdirSync(charDir()).filter(f => f.endsWith(".json"));
    const list: { id: string; name: string; creator: string; tags: string[] }[] = [];
    for (const file of files) {
      try {
        const raw = fs.readFileSync(path.join(charDir(), file), "utf-8");
        const card = JSON.parse(raw) as CharacterCardV2;
        list.push({
          id: path.basename(file, ".json"),
          name: card.data?.name ?? "Unknown",
          creator: card.data?.creator ?? "",
          tags: card.data?.tags ?? [],
        });
      } catch {
        // 跳过损坏的文件
      }
    }
    return list;
  } catch (err) {
    console.error("[character-manager] 读取角色列表失败:", err);
    return [];
  }
}

/** 加载完整角色卡 */
export function loadCharacter(id: string): CharacterCardV2 | null {
  try {
    const raw = fs.readFileSync(charPath(id), "utf-8");
    return JSON.parse(raw) as CharacterCardV2;
  } catch (err) {
    console.error(`[character-manager] 加载角色 ${id} 失败:`, err);
    return null;
  }
}

/** 保存角色卡 */
export function saveCharacter(id: string, card: CharacterCardV2): boolean {
  try {
    fs.mkdirSync(charDir(), { recursive: true });
    fs.writeFileSync(charPath(id), JSON.stringify(card, null, 2), "utf-8");
    return true;
  } catch (err) {
    console.error(`[character-manager] 保存角色 ${id} 失败:`, err);
    return false;
  }
}

/** 删除角色卡 */
export function deleteCharacter(id: string): boolean {
  try {
    fs.unlinkSync(charPath(id));
    return true;
  } catch (err) {
    console.error(`[character-manager] 删除角色 ${id} 失败:`, err);
    return false;
  }
}

/** 默认 CharacterData */
function defaultCharacterData(): CharacterData {
  return {
    name: "New Character",
    description: "",
    personality: "",
    scenario: "",
    first_mes: "",
    mes_example: "",
    creator_notes: "",
    system_prompt: "",
    post_history_instructions: "",
    alternate_greetings: [],
    tags: [],
    creator: "",
    character_version: "1.0",
    extensions: {},
  };
}

/** 创建新角色卡，自动生成 id */
export function createCharacter(data: Partial<CharacterData>): { id: string; card: CharacterCardV2 } | null {
  try {
    const id = crypto.randomUUID();
    const card: CharacterCardV2 = {
      spec: "chara_card_v2",
      spec_version: "2.0",
      data: { ...defaultCharacterData(), ...data },
    };
    if (!saveCharacter(id, card)) return null;
    return { id, card };
  } catch (err) {
    console.error("[character-manager] 创建角色失败:", err);
    return null;
  }
}

/** 从 JSON 导入角色卡，兼容 V1 和 V2 格式 */
export function importCharacterFromJSON(json: unknown): { id: string; card: CharacterCardV2 } | null {
  try {
    if (!json || typeof json !== "object") return null;
    const obj = json as Record<string, unknown>;
    let card: CharacterCardV2;

    if (obj.spec === "chara_card_v2" && obj.data && typeof obj.data === "object") {
      // V2 格式
      card = {
        spec: "chara_card_v2",
        spec_version: "2.0",
        data: { ...defaultCharacterData(), ...(obj.data as Partial<CharacterData>) },
      };
    } else if (typeof obj.name === "string") {
      // V1 格式 — 升级为 V2
      card = {
        spec: "chara_card_v2",
        spec_version: "2.0",
        data: {
          ...defaultCharacterData(),
          name: (obj.name as string) || "Imported",
          description: (obj.description as string) ?? "",
          personality: (obj.personality as string) ?? "",
          scenario: (obj.scenario as string) ?? "",
          first_mes: (obj.first_mes as string) ?? "",
          mes_example: (obj.mes_example as string) ?? "",
        },
      };
    } else {
      return null;
    }

    const id = crypto.randomUUID();
    if (!saveCharacter(id, card)) return null;
    return { id, card };
  } catch (err) {
    console.error("[character-manager] 导入角色失败:", err);
    return null;
  }
}

/** 导出角色卡为 V2 JSON */
export function exportCharacter(id: string): CharacterCardV2 | null {
  return loadCharacter(id);
}

/** 获取当前活跃角色 */
export function getActiveCharacter(): { id: string; card: CharacterCardV2 } | null {
  try {
    const config = getConfig();
    const id = config.activeCharacterId;
    if (!id) return null;
    const card = loadCharacter(id);
    if (!card) return null;
    return { id, card };
  } catch (err) {
    console.error("[character-manager] 获取活跃角色失败:", err);
    return null;
  }
}
