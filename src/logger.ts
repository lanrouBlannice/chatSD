// ===== ChatSD v0.4 日志系统 =====
// 分级日志 + 文件持久化 + 控制台彩色输出

import fs from "fs";
import path from "path";

export type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const LEVEL_COLORS: Record<LogLevel, string> = {
  debug: "\x1b[90m",  // 灰色
  info: "\x1b[36m",   // 青色
  warn: "\x1b[33m",   // 黄色
  error: "\x1b[31m",  // 红色
};
const RESET = "\x1b[0m";

let logDir = "";
let currentLogFile = "";
let currentDate = "";
let minConsoleLevel: LogLevel = "debug";
let minFileLevel: LogLevel = "debug";
let logStream: fs.WriteStream | null = null;

/**
 * 初始化日志系统
 */
export function initLogger(projectRoot: string, options?: {
  consoleLevel?: LogLevel;
  fileLevel?: LogLevel;
}): void {
  logDir = path.join(projectRoot, "data", "logs");
  if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
  }
  minConsoleLevel = options?.consoleLevel ?? "debug";
  minFileLevel = options?.fileLevel ?? "debug";
  rotateLogFile();
  console.log(`[logger] 日志系统初始化: console=${minConsoleLevel} file=${minFileLevel} dir=${logDir}`);
}

/**
 * 按日期轮转日志文件
 */
function rotateLogFile(): void {
  const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  if (today === currentDate && logStream) return;

  // 关闭旧流
  if (logStream) {
    try { logStream.end(); } catch { /* ignore */ }
  }

  currentDate = today;
  currentLogFile = path.join(logDir, `chatsd-${today}.log`);
  logStream = fs.createWriteStream(currentLogFile, { flags: "a", encoding: "utf-8" });
  logStream.on("error", (err) => {
    console.error("[logger] 日志写入失败:", err.message);
  });
}

/**
 * 格式化时间戳 HH:mm:ss.SSS
 */
function timestamp(): string {
  const d = new Date();
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(d.getMinutes()).padStart(2, "0");
  const s = String(d.getSeconds()).padStart(2, "0");
  const ms = String(d.getMilliseconds()).padStart(3, "0");
  return `${h}:${m}:${s}.${ms}`;
}

/**
 * 核心日志函数
 */
function log(level: LogLevel, module: string, message: string, data?: unknown): void {
  const ts = timestamp();
  const tag = `[${module}]`;

  // 控制台输出
  if (LEVEL_PRIORITY[level] >= LEVEL_PRIORITY[minConsoleLevel]) {
    const color = LEVEL_COLORS[level];
    const levelTag = level.toUpperCase().padEnd(5);
    const prefix = `${color}${levelTag}${RESET} ${ts} ${tag}`;
    if (data !== undefined) {
      const dataStr = typeof data === "string" ? data : JSON.stringify(data, null, 0);
      // 截断过长的数据（控制台）
      const truncated = dataStr.length > 500 ? dataStr.slice(0, 500) + "..." : dataStr;
      console.log(`${prefix} ${message}`, truncated);
    } else {
      console.log(`${prefix} ${message}`);
    }
  }

  // 文件输出
  if (LEVEL_PRIORITY[level] >= LEVEL_PRIORITY[minFileLevel] && logStream) {
    rotateLogFile(); // 检查是否需要轮转
    const levelTag = level.toUpperCase().padEnd(5);
    let line = `${ts} ${levelTag} ${tag} ${message}`;
    if (data !== undefined) {
      const dataStr = typeof data === "string" ? data : JSON.stringify(data);
      // 文件里保留完整数据，但限制单行 5KB
      line += " " + (dataStr.length > 5000 ? dataStr.slice(0, 5000) + "...[truncated]" : dataStr);
    }
    logStream.write(line + "\n");
  }
}

/**
 * 创建模块级 logger
 */
export function createLogger(module: string) {
  return {
    debug: (msg: string, data?: unknown) => log("debug", module, msg, data),
    info: (msg: string, data?: unknown) => log("info", module, msg, data),
    warn: (msg: string, data?: unknown) => log("warn", module, msg, data),
    error: (msg: string, data?: unknown) => log("error", module, msg, data),
  };
}

export type Logger = ReturnType<typeof createLogger>;

/**
 * 清理旧日志（保留最近 N 天）
 */
export function cleanOldLogs(keepDays: number = 7): void {
  if (!logDir || !fs.existsSync(logDir)) return;
  const cutoff = Date.now() - keepDays * 24 * 60 * 60 * 1000;
  try {
    const files = fs.readdirSync(logDir).filter(f => f.startsWith("chatsd-") && f.endsWith(".log"));
    for (const file of files) {
      const dateStr = file.replace("chatsd-", "").replace(".log", "");
      const fileDate = new Date(dateStr).getTime();
      if (fileDate && fileDate < cutoff) {
        fs.unlinkSync(path.join(logDir, file));
      }
    }
  } catch (err) {
    console.error("[logger] 清理旧日志失败:", err);
  }
}
