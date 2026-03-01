import type { SDCommand, SDCard } from "./types.js";
import { txt2img, img2img, getProgress } from "./sd-api.js";
import { saveSDOutput } from "./file-manager.js";
import { updateMessageInConv } from "./conversation-store.js";
import path from "path";
import { fileURLToPath } from "url";

// broadcast 由 server.ts 提供，这里延迟绑定
let broadcastFn: ((type: string, data: unknown) => void) | null = null;

export function setBroadcast(fn: (type: string, data: unknown) => void) {
  broadcastFn = fn;
}

function broadcast(type: string, data: unknown) {
  if (broadcastFn) broadcastFn(type, data);
}

import fs from "fs";

const __sdDirname = path.dirname(fileURLToPath(import.meta.url));
// 兼容 tsx (src/) 和 node dist (dist/src/)
const PROJECT_ROOT = fs.existsSync(path.resolve(__sdDirname, "..", "public"))
  ? path.resolve(__sdDirname, "..")       // tsx: src/ → chatsd/
  : path.resolve(__sdDirname, "..", ".."); // dist: dist/src/ → chatsd/

// SD 指令块的正则
const SD_COMMAND_REGEX = /<!--SD_COMMAND\s*([\s\S]*?)\s*SD_COMMAND-->/;

export interface ParsedReply {
  text: string;           // 用户可见的文字部分
  sdCommand: SDCommand | null;  // 提取的 SD 指令
}

/**
 * 解析 AI 回复，提取文字和 SD 指令
 */
export function parseSDCommand(reply: string): ParsedReply {
  const match = reply.match(SD_COMMAND_REGEX);

  if (!match) {
    return { text: reply.trim(), sdCommand: null };
  }

  // 提取文字部分（指令块前后的内容）
  const text = reply.replace(SD_COMMAND_REGEX, "").trim();

  // 解析 JSON 指令
  let sdCommand: SDCommand | null = null;
  try {
    sdCommand = JSON.parse(match[1]) as SDCommand;
  } catch (e) {
    console.error("[chatsd] Failed to parse SD command JSON:", e);
    return { text: reply.trim(), sdCommand: null };
  }

  return { text, sdCommand };
}

/**
 * 执行 SD 指令，推送进度和结果
 */
export async function executeSDCommand(
  command: SDCommand,
  messageId: string,
  log?: { info: (...args: unknown[]) => void; error: (...args: unknown[]) => void },
  convId?: string
): Promise<void> {
  const cardId = `sd-${Date.now()}`;

  // 通知前端：开始生成
  broadcast("sd:progress", {
    cardId,
    messageId,
    status: "generating",
    progress: 0,
    step: 0,
    totalSteps: command.steps ?? 28,
    params: command,
  });

  // 启动进度轮询
  let generating = true;
  const progressInterval = setInterval(async () => {
    if (!generating) return;
    try {
      const progress = await getProgress();
      broadcast("sd:progress", {
        cardId,
        messageId,
        status: "generating",
        progress: progress.progress,
        step: progress.state?.sampling_step ?? 0,
        totalSteps: progress.state?.sampling_steps ?? (command.steps ?? 28),
        currentImage: progress.current_image || null,
        params: command,
      });
    } catch {
      // 进度查询失败不中断生成
    }
  }, 500);

  try {
    // 执行生成
    let result: { images: string[]; parameters: Record<string, unknown>; info: string };

    if (command.action === "img2img") {
      result = await img2img(command);
    } else {
      result = await txt2img(command);
    }

    generating = false;
    clearInterval(progressInterval);

    // 解析 info 获取实际参数
    let actualParams: Record<string, unknown> = {};
    try {
      actualParams = JSON.parse(result.info);
    } catch {
      actualParams = result.parameters || {};
    }

    // 保存图片到本地
    const savedImages: string[] = [];
    for (let i = 0; i < result.images.length; i++) {
    const filename = saveSDOutput(result.images[i], PROJECT_ROOT);
      savedImages.push(`/api/outputs/${filename}`);
    }

    // 通知前端：生成完成
    broadcast("sd:complete", {
      cardId,
      messageId,
      status: "completed",
      images: savedImages,
      params: {
        ...command,
        seed: actualParams.seed ?? command.seed,
      },
      actualParams,
    });

    // 持久化 SD 结果到会话消息中（刷新后不丢失）
    if (convId && messageId) {
      try {
        updateMessageInConv(convId, messageId, {
          sdResult: {
            cardId,
            images: savedImages,
            params: { ...command, seed: (actualParams.seed as number) ?? command.seed ?? -1 },
            actualParams: actualParams as Record<string, unknown>,
          },
        });
      } catch (err) {
        log?.error(`[chatsd] Failed to persist SD result: ${err}`);
      }
    }

    log?.info(`[chatsd] SD generation complete: ${savedImages.length} images`);

  } catch (error) {
    generating = false;
    clearInterval(progressInterval);

    const errMsg = error instanceof Error ? error.message : String(error);
    log?.error(`[chatsd] SD generation failed: ${errMsg}`);

    broadcast("sd:error", {
      cardId,
      messageId,
      status: "error",
      error: errMsg,
      params: command,
    });
  }
}
