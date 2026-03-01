// ===== ChatSD v0.3 动态配置管理 =====
import fs from "fs";
import path from "path";
import type { RuntimeConfig } from "./types.js";

const CONFIG_FILE = "data/config.json";

let currentConfig: RuntimeConfig = {
  apiUrl: process.env.API_URL || "https://api.openai.com/v1",
  apiKey: process.env.API_KEY || "",
  modelName: process.env.MODEL_NAME || "gpt-4o",
  sdApiUrl: process.env.SD_API_URL || "http://127.0.0.1:7860",
  port: parseInt(process.env.CHATSD_PORT || "4342", 10),
  endpoints: [],
  activeEndpointId: "",
  activeCharacterId: "",
  activePersonaId: "",
  activePresetFile: "default.json",
};

let projectRoot = "";

/**
 * 获取项目根目录
 */
export function getProjectRoot(): string {
  return projectRoot;
}

/**
 * 从磁盘加载配置，合并环境变量默认值
 */
export function loadConfig(root: string): void {
  projectRoot = root;
  const configPath = path.join(root, CONFIG_FILE);
  try {
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, "utf-8");
      const saved = JSON.parse(raw) as Partial<RuntimeConfig>;
      currentConfig = { ...currentConfig, ...saved };
      console.log("[config] 已加载配置:", configPath);
    } else {
      console.log("[config] 无持久化配置，使用环境变量/默认值");
    }
  } catch (err) {
    console.error("[config] 加载配置失败，使用默认值:", err);
  }
}

/**
 * 保存当前配置到磁盘
 */
export function saveConfig(root?: string): void {
  const r = root || projectRoot;
  if (!r) return;
  const configPath = path.join(r, CONFIG_FILE);
  try {
    const dir = path.dirname(configPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(configPath, JSON.stringify(currentConfig, null, 2), "utf-8");
  } catch (err) {
    console.error("[config] 保存配置失败:", err);
  }
}

/**
 * 获取当前运行时配置（只读副本）
 */
export function getConfig(): RuntimeConfig {
  return { ...currentConfig };
}

/**
 * 运行时更新配置（部分更新），自动持久化
 */
export function updateConfig(partial: Partial<RuntimeConfig>): void {
  currentConfig = { ...currentConfig, ...partial };
  saveConfig();
  console.log("[config] 配置已更新:", Object.keys(partial).join(", "));
}
