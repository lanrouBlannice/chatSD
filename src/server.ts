// ===== ChatSD v0.4 入口 =====
import express from "express";
import { createServer } from "http";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { loadConfig, getConfig } from "./config.js";
import { initLogger, cleanOldLogs } from "./logger.js";
import { initPresetManager } from "./preset-manager.js";
import {
  initConversationStore,
  loadConvIndex,
  createConversation,
  saveConvMessages,
} from "./conversation-store.js";
import { ensureDataDirs } from "./file-manager.js";
import { setSDBaseUrl } from "./sd-api.js";
import { setBroadcast } from "./sd-protocol.js";
import { setAgentBroadcast } from "./agent-loop.js";
import { createRoutes } from "./routes.js";
import { initWebSocket, broadcast, closeAllClients } from "./ws-handler.js";
import { initCharacterManager } from "./character-manager.js";
import { initPersonaManager } from "./persona-manager.js";
import { initRegexEngine } from "./regex-engine.js";
import { initWorldInfo } from "./world-info.js";
import { registerSDTools, setSDToolsBroadcast, setSDToolsContext } from "./tools/sd-tools.js";
import { registerWebTools } from "./tools/web-search.js";
import { registerSDResearchTools } from "./tools/sd-research.js";
import type { ChatRecord } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// 兼容两种运行方式：
// - tsx 直接运行: __dirname = chatsd/src/ → 跳1级到 chatsd/
// - node dist/src/server.js: __dirname = chatsd/dist/src/ → 跳2级到 chatsd/
const PROJECT_ROOT = fs.existsSync(path.resolve(__dirname, "..", "public"))
  ? path.resolve(__dirname, "..")       // tsx: src/ → chatsd/
  : path.resolve(__dirname, "..", ".."); // dist: dist/src/ → chatsd/

async function main() {
  console.log("[chatsd] openclaw-chatSD v0.4.0");

  // 1. 加载配置
  loadConfig(PROJECT_ROOT);
  const config = getConfig();

  // 1.5 初始化日志系统
  initLogger(PROJECT_ROOT, { consoleLevel: "debug", fileLevel: "debug" });
  cleanOldLogs(7);
  console.log(`[chatsd] 配置: port=${config.port} api=${config.apiUrl} model=${config.modelName} sd=${config.sdApiUrl}`);

  // 2. 确保数据目录
  ensureDataDirs(PROJECT_ROOT);

  // 3. 初始化各模块
  initConversationStore(PROJECT_ROOT);
  initPresetManager(PROJECT_ROOT);
  initCharacterManager(PROJECT_ROOT);
  initPersonaManager(PROJECT_ROOT);
  initRegexEngine(PROJECT_ROOT);
  initWorldInfo(PROJECT_ROOT);
  setSDBaseUrl(config.sdApiUrl);
  setBroadcast(broadcast);
  setAgentBroadcast(broadcast);

  // 4. 注册智能体工具
  setSDToolsBroadcast(broadcast);
  registerSDTools();
  registerWebTools();
  registerSDResearchTools();
  console.log("[chatsd] 智能体工具注册完成");

  // 4. 迁移旧数据
  migrateOldData(PROJECT_ROOT);

  // 5. 创建 Express 应用
  const app = express();
  const server = createServer(app);

  app.use(express.json({ limit: "10mb" }));

  // 静态文件
  const publicDir = path.join(PROJECT_ROOT, "public");
  app.use(express.static(publicDir));

  // 挂载 API 路由
  app.use(createRoutes(PROJECT_ROOT, broadcast));

  // 首页
  app.get("/", (_req, res) => {
    res.sendFile(path.join(publicDir, "index.html"));
  });

  // 6. 初始化 WebSocket
  initWebSocket(server);

  // 7. 防御性端口绑定
  try {
    await new Promise<void>((resolve, reject) => {
      server.on("error", (err: NodeJS.ErrnoException) => {
        if (err.code === "EADDRINUSE") {
          console.error(`[chatsd] ❌ 端口 ${config.port} 被占用！请换一个端口：CHATSD_PORT=xxxx npm start`);
        } else {
          console.error(`[chatsd] ❌ 服务器错误: ${err.message}`);
        }
        reject(err);
      });
      server.listen(config.port, "0.0.0.0", () => {
        console.log(`[chatsd] ✅ 服务运行中: http://0.0.0.0:${config.port}`);
        resolve();
      });
    });
  } catch {
    console.error("[chatsd] 启动失败，进程退出。");
    process.exit(1);
  }

  // 优雅关闭
  process.on("SIGINT", () => {
    console.log("\n[chatsd] 正在关闭...");
    closeAllClients();
    server.close(() => process.exit(0));
  });
}

/**
 * 迁移旧版单文件聊天记录到多会话系统
 */
function migrateOldData(root: string): void {
  const oldHistory = path.join(root, "data", "chat-history.json");
  if (!fs.existsSync(oldHistory)) return;

  try {
    if (loadConvIndex().length > 0) return; // 已有会话数据，跳过

    const oldMsgs = JSON.parse(fs.readFileSync(oldHistory, "utf-8"));
    if (Array.isArray(oldMsgs) && oldMsgs.length > 0) {
      const conv = createConversation("历史对话（已迁移）");
      saveConvMessages(conv.id, oldMsgs as ChatRecord[]);
      console.log(`[chatsd] 迁移了 ${oldMsgs.length} 条旧消息到新会话系统`);
    }
    fs.renameSync(oldHistory, oldHistory + ".bak");
  } catch (e) {
    console.error("[chatsd] 迁移失败:", e);
  }
}

main().catch((err) => {
  console.error("[chatsd] Fatal:", err);
  process.exit(1);
});
