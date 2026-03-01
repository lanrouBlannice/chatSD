// ===== ChatSD v0.4 SD 工具集 =====
// 注册为智能体可调用的工具

import { registerTool } from "../tool-registry.js";
import {
  checkSDStatus,
  getModels,
  getLoras,
  getSamplers,
  getSchedulers,
  getOptions,
  txt2img,
  img2img,
  getSDBaseUrl,
  getProgress,
} from "../sd-api.js";
import { saveSDOutput } from "../file-manager.js";
import { getProjectRoot } from "../config.js";
import { updateMessageInConv } from "../conversation-store.js";
import type { SDCommand } from "../types.js";

// broadcast 由外部注入
let sdToolsBroadcast: ((type: string, data: unknown) => void) | null = null;
// 当前会话 ID 和消息 ID（由 ws-handler 在每次调用前设置）
let currentConvId: string | null = null;
let currentMsgId: string | null = null;

// 暂存 SD 结果，等消息写入磁盘后再补写
// key: `${convId}:${msgId}`, value: SDResult
const pendingSDResults = new Map<string, import("../types.js").SDResult>();

export function setSDToolsBroadcast(fn: (type: string, data: unknown) => void): void {
  sdToolsBroadcast = fn;
}

export function setSDToolsContext(convId: string, msgId: string): void {
  currentConvId = convId;
  currentMsgId = msgId;
}

/**
 * 将暂存的 SD 结果写入已持久化的消息。
 * 由 ws-handler 在 addMessageToConv 之后调用。
 */
export function flushPendingSDResults(convId: string, msgId: string): void {
  const key = `${convId}:${msgId}`;
  const pending = pendingSDResults.get(key);
  if (!pending) return;
  pendingSDResults.delete(key);
  try {
    const ok = updateMessageInConv(convId, msgId, { sdResult: pending });
    if (ok) {
      console.log(`[sd-tools] 补写 sdResult 成功: ${key}`);
    } else {
      console.error(`[sd-tools] 补写 sdResult 失败（消息未找到）: ${key}`);
    }
  } catch (err) {
    console.error(`[sd-tools] 补写 sdResult 异常:`, err);
  }
}

/** 查询 ControlNet 模型列表 */
async function queryControlNetModels(): Promise<unknown> {
  const url = `${getSDBaseUrl()}/controlnet/model_list`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status}`);
    return await res.json();
  } catch (err) {
    try {
      const res2 = await fetch(`${getSDBaseUrl()}/controlnet/control_types`);
      if (res2.ok) return await res2.json();
    } catch { /* ignore */ }
    throw err;
  }
}

/** 查询 ControlNet 预处理器列表 */
async function queryControlNetModules(): Promise<unknown> {
  const url = `${getSDBaseUrl()}/controlnet/module_list`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

/** 查询 ADetailer 模型列表 */
async function queryADetailerModels(): Promise<unknown> {
  const url = `${getSDBaseUrl()}/adetailer/v1/ad_model`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status}`);
    return await res.json();
  } catch {
    try {
      const res2 = await fetch(`${getSDBaseUrl()}/sdapi/v1/scripts`);
      if (res2.ok) {
        const scripts = await res2.json() as { txt2img?: string[]; img2img?: string[] };
        const hasAD = scripts.txt2img?.includes("adetailer") || scripts.img2img?.includes("adetailer");
        return { available: hasAD, note: "ADetailer 已安装但无法获取模型列表" };
      }
    } catch { /* ignore */ }
    return { available: false, error: "ADetailer API 不可用" };
  }
}

/** 切换基础模型 */
async function switchModel(modelName: string): Promise<unknown> {
  const url = `${getSDBaseUrl()}/sdapi/v1/options`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sd_model_checkpoint: modelName }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`切换模型失败 (${res.status}): ${body.slice(0, 200)}`);
  }
  return { success: true, model: modelName };
}

/** 注册所有 SD 相关工具 */
export function registerSDTools(): void {
  registerTool(
    {
      name: "sd_status",
      description: "检查 Stable Diffusion WebUI 是否在线",
      parameters: { type: "object", properties: {}, required: [] },
    },
    async () => {
      const online = await checkSDStatus();
      if (online) {
        const options = await getOptions();
        return {
          online: true,
          current_model: options.sd_model_checkpoint,
          clip_skip: options.CLIP_stop_at_last_layers,
        };
      }
      return { online: false };
    }
  );

  registerTool(
    {
      name: "sd_query_models",
      description: "查询可用的 Stable Diffusion 基础模型(checkpoint)列表",
      parameters: { type: "object", properties: {}, required: [] },
    },
    async () => {
      const models = await getModels();
      return models.map(m => ({ title: m.title, model_name: m.model_name }));
    }
  );

  registerTool(
    {
      name: "sd_query_loras",
      description: "查询可用的 LoRA 列表，包含名称和别名",
      parameters: { type: "object", properties: {}, required: [] },
    },
    async () => {
      const loras = await getLoras();
      return loras.map(l => ({ name: l.name, alias: l.alias }));
    }
  );

  registerTool(
    {
      name: "sd_query_samplers",
      description: "查询可用的采样器列表",
      parameters: { type: "object", properties: {}, required: [] },
    },
    async () => getSamplers()
  );

  registerTool(
    {
      name: "sd_query_schedulers",
      description: "查询可用的调度器列表",
      parameters: { type: "object", properties: {}, required: [] },
    },
    async () => getSchedulers()
  );

  registerTool(
    {
      name: "sd_query_controlnet",
      description: "查询 ControlNet 可用的模型和预处理器",
      parameters: { type: "object", properties: {}, required: [] },
    },
    async () => {
      const [models, modules] = await Promise.allSettled([
        queryControlNetModels(),
        queryControlNetModules(),
      ]);
      return {
        models: models.status === "fulfilled" ? models.value : { error: "不可用" },
        modules: modules.status === "fulfilled" ? modules.value : { error: "不可用" },
      };
    }
  );

  registerTool(
    {
      name: "sd_query_adetailer",
      description: "查询 ADetailer 可用的模型列表",
      parameters: { type: "object", properties: {}, required: [] },
    },
    async () => queryADetailerModels()
  );

  registerTool(
    {
      name: "sd_switch_model",
      description: "切换 Stable Diffusion 基础模型。需要提供完整的模型名称(title)。",
      parameters: {
        type: "object",
        properties: {
          model_name: { type: "string", description: "模型的完整名称(title)" },
        },
        required: ["model_name"],
      },
    },
    async (params) => switchModel(params.model_name as string)
  );

  registerTool(
    {
      name: "sd_generate",
      description: "调用 Stable Diffusion 生成图片。支持 txt2img 和 img2img。生成完成后图片会自动推送到前端显示。",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["txt2img", "img2img"], description: "生成模式" },
          prompt: { type: "string", description: "正向提示词" },
          negative_prompt: { type: "string", description: "负向提示词" },
          steps: { type: "number", description: "采样步数，默认28" },
          width: { type: "number", description: "宽度，默认512" },
          height: { type: "number", description: "高度，默认768" },
          cfg_scale: { type: "number", description: "CFG Scale，默认7" },
          seed: { type: "number", description: "种子，-1为随机" },
          sampler_name: { type: "string", description: "采样器名称" },
          scheduler: { type: "string", description: "调度器名称" },
          batch_size: { type: "number", description: "批次大小" },
          denoising_strength: { type: "number", description: "去噪强度(img2img用)" },
        },
        required: ["action", "prompt"],
      },
    },
    async (params) => {
      const command = params as unknown as SDCommand;

      // 先检查 SD 是否在线
      const online = await checkSDStatus();
      if (!online) {
        return { success: false, error: "Stable Diffusion WebUI 不在线，无法生成图片" };
      }

      const cardId = `agent-sd-${Date.now()}`;
      // Capture at call time — module-level vars may change during async generation
      const sdMsgId = currentMsgId;
      const sdConvId = currentConvId;

      // Send progress immediately — ws-handler sends a placeholder bubble before
      // the agent loop starts, so the target DOM element already exists on frontend.
      if (sdToolsBroadcast) {
        sdToolsBroadcast("sd:progress", {
          cardId,
          messageId: sdMsgId || cardId,
          status: "generating",
          progress: 0,
          step: 0,
          totalSteps: command.steps ?? 28,
          params: command,
        });
      }

      // Start progress polling
      let generating = true;
      const progressInterval = setInterval(async () => {
        if (!generating || !sdToolsBroadcast) return;
        try {
          const progress = await getProgress();
          sdToolsBroadcast("sd:progress", {
            cardId,
            messageId: sdMsgId || cardId,
            status: "generating",
            progress: progress.progress,
            step: progress.state?.sampling_step ?? 0,
            totalSteps: progress.state?.sampling_steps ?? (command.steps ?? 28),
            currentImage: progress.current_image || null,
            params: command,
          });
        } catch { /* ignore */ }
      }, 500);

      try {
        const fn = command.action === "img2img" ? img2img : txt2img;
        const result = await fn(command);

        generating = false;
        clearInterval(progressInterval);

        // 解析实际参数
        let actualParams: Record<string, unknown> = {};
        try {
          if (result.info) actualParams = JSON.parse(result.info);
        } catch { actualParams = result.parameters || {}; }

        // 保存图片
        const root = getProjectRoot();
        const savedImages: string[] = [];
        for (const img of result.images) {
          const filename = saveSDOutput(img, root);
          savedImages.push(`/api/outputs/${filename}`);
        }

        // Send complete immediately
        if (sdToolsBroadcast) {
          sdToolsBroadcast("sd:complete", {
            cardId,
            messageId: sdMsgId || cardId,
            status: "completed",
            images: savedImages,
            params: { ...command, seed: (actualParams.seed as number) ?? command.seed },
            actualParams,
            conversationId: sdConvId,
          });
        }

        // 持久化 SD 结果到会话消息（刷新后不丢失）
        // 注意：sd_generate 在 agent loop 期间异步执行，此时消息可能还没被
        // addMessageToConv 写入磁盘。先尝试直接写入，失败则暂存等 flush。
        if (sdConvId && sdMsgId) {
          const sdResultData: import("../types.js").SDResult = {
            cardId,
            images: savedImages,
            params: { ...command, seed: (actualParams.seed as number) ?? command.seed ?? -1 },
            actualParams,
          };
          try {
            const ok = updateMessageInConv(sdConvId, sdMsgId, { sdResult: sdResultData });
            if (!ok) {
              // 消息还没写入磁盘，暂存等 flush
              const key = `${sdConvId}:${sdMsgId}`;
              pendingSDResults.set(key, sdResultData);
              console.log(`[sd-tools] 消息未就绪，暂存 sdResult: ${key}`);
            }
          } catch {
            const key = `${sdConvId}:${sdMsgId}`;
            pendingSDResults.set(key, sdResultData);
            console.log(`[sd-tools] 写入异常，暂存 sdResult: ${key}`);
          }
        }

        return {
          success: true,
          image_count: result.images.length,
          images: savedImages,
          seed: actualParams.seed ?? command.seed,
        };
      } catch (error) {
        generating = false;
        clearInterval(progressInterval);

        const errMsg = error instanceof Error ? error.message : String(error);
        if (sdToolsBroadcast) {
          sdToolsBroadcast("sd:error", {
            cardId,
            messageId: sdMsgId || cardId,
            status: "error",
            error: errMsg,
            params: command,
          });
        }

        return { success: false, error: errMsg };
      }
    }
  );

  console.log("[sd-tools] SD 工具集注册完成");
}
