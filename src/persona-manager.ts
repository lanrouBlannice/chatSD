// ===== ChatSD v0.4 用户角色管理器 =====
import fs from "fs";
import path from "path";
import crypto from "crypto";
import type { Persona } from "./types.js";
import { getConfig } from "./config.js";

const PERSONA_DIR = "data/personas";
let rootDir = "";

function personaDir(): string {
  return path.join(rootDir, PERSONA_DIR);
}

function personaPath(id: string): string {
  return path.join(personaDir(), `${id}.json`);
}

/** 初始化 persona 管理器，确保目录存在 */
export function initPersonaManager(root: string): void {
  rootDir = root;
  try {
    fs.mkdirSync(personaDir(), { recursive: true });
    console.log("[persona-manager] 初始化完成:", personaDir());
  } catch (err) {
    console.error("[persona-manager] 初始化目录失败:", err);
  }
}

/** 返回所有 persona 列表 */
export function loadPersonaList(): Persona[] {
  try {
    const files = fs.readdirSync(personaDir()).filter(f => f.endsWith(".json"));
    const list: Persona[] = [];
    for (const file of files) {
      try {
        const raw = fs.readFileSync(path.join(personaDir(), file), "utf-8");
        list.push(JSON.parse(raw) as Persona);
      } catch {
        // 跳过损坏的文件
      }
    }
    return list;
  } catch (err) {
    console.error("[persona-manager] 读取 persona 列表失败:", err);
    return [];
  }
}

/** 加载单个 persona */
export function loadPersona(id: string): Persona | null {
  try {
    const raw = fs.readFileSync(personaPath(id), "utf-8");
    return JSON.parse(raw) as Persona;
  } catch (err) {
    console.error(`[persona-manager] 加载 persona ${id} 失败:`, err);
    return null;
  }
}

/** 保存 persona */
export function savePersona(persona: Persona): boolean {
  try {
    fs.mkdirSync(personaDir(), { recursive: true });
    fs.writeFileSync(personaPath(persona.id), JSON.stringify(persona, null, 2), "utf-8");
    return true;
  } catch (err) {
    console.error(`[persona-manager] 保存 persona ${persona.id} 失败:`, err);
    return false;
  }
}

/** 删除 persona */
export function deletePersona(id: string): boolean {
  try {
    fs.unlinkSync(personaPath(id));
    return true;
  } catch (err) {
    console.error(`[persona-manager] 删除 persona ${id} 失败:`, err);
    return false;
  }
}

/** 创建新 persona */
export function createPersona(name: string, description: string): Persona | null {
  try {
    const persona: Persona = {
      id: crypto.randomUUID(),
      name,
      description,
      createdAt: Date.now(),
    };
    if (!savePersona(persona)) return null;
    return persona;
  } catch (err) {
    console.error("[persona-manager] 创建 persona 失败:", err);
    return null;
  }
}

/** 获取当前活跃 persona */
export function getActivePersona(): Persona | null {
  try {
    const config = getConfig();
    const id = config.activePersonaId;
    if (!id) return null;
    return loadPersona(id);
  } catch (err) {
    console.error("[persona-manager] 获取活跃 persona 失败:", err);
    return null;
  }
}
