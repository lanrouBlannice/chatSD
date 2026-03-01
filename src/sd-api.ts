import type { SDCommand, SDCommandV2, SDProgress, ControlNetUnit, ADetailerUnit } from "./types.js";

let sdBaseUrl = "http://127.0.0.1:7860";

export function setSDBaseUrl(url: string) {
  sdBaseUrl = url.replace(/\/+$/, "");
}

export function getSDBaseUrl() {
  return sdBaseUrl;
}

async function sdFetch(endpoint: string, options?: RequestInit): Promise<Response> {
  const url = `${sdBaseUrl}${endpoint}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000); // 30s 超时

  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...options?.headers,
      },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`SD API ${endpoint} failed (${res.status}): ${body.slice(0, 200)}`);
    }
    return res;
  } finally {
    clearTimeout(timeout);
  }
}

// 检查 SD WebUI 是否在线
export async function checkSDStatus(): Promise<boolean> {
  try {
    await sdFetch("/sdapi/v1/sd-models");
    return true;
  } catch {
    return false;
  }
}

// 获取可用采样器
export async function getSamplers(): Promise<Array<{ name: string; aliases: string[] }>> {
  const res = await sdFetch("/sdapi/v1/samplers");
  return res.json();
}

// 获取可用调度器
export async function getSchedulers(): Promise<Array<{ name: string; label: string }>> {
  const res = await sdFetch("/sdapi/v1/schedulers");
  return res.json();
}

// 获取可用模型
export async function getModels(): Promise<Array<{ title: string; model_name: string; hash: string }>> {
  const res = await sdFetch("/sdapi/v1/sd-models");
  return res.json();
}

// 获取当前选项（包括当前模型）
export async function getOptions(): Promise<Record<string, unknown>> {
  const res = await sdFetch("/sdapi/v1/options");
  return res.json();
}

// 文生图 — 无超时限制（生成可能很慢）
export async function txt2img(params: SDCommand): Promise<{ images: string[]; parameters: Record<string, unknown>; info: string }> {
  const body = {
    prompt: params.prompt || "",
    negative_prompt: params.negative_prompt || "",
    steps: params.steps ?? 28,
    sampler_name: params.sampler_name ?? "Euler a",
    scheduler: params.scheduler ?? "Normal",
    width: params.width ?? 512,
    height: params.height ?? 768,
    batch_size: params.batch_size ?? 1,
    n_iter: params.n_iter ?? 1,
    cfg_scale: params.cfg_scale ?? 7,
    seed: params.seed ?? -1,
    override_settings: params.override_settings ?? {},
    alwayson_scripts: params.alwayson_scripts ?? {},
  };

  const url = `${sdBaseUrl}/sdapi/v1/txt2img`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`SD API /sdapi/v1/txt2img failed (${res.status}): ${errBody.slice(0, 200)}`);
  }
  return res.json();
}

// 图生图 — 无超时限制
export async function img2img(params: SDCommand): Promise<{ images: string[]; parameters: Record<string, unknown>; info: string }> {
  const body = {
    prompt: params.prompt || "",
    negative_prompt: params.negative_prompt || "",
    steps: params.steps ?? 28,
    sampler_name: params.sampler_name ?? "Euler a",
    scheduler: params.scheduler ?? "Normal",
    width: params.width ?? 512,
    height: params.height ?? 768,
    batch_size: params.batch_size ?? 1,
    n_iter: params.n_iter ?? 1,
    cfg_scale: params.cfg_scale ?? 7,
    seed: params.seed ?? -1,
    init_images: params.init_images ?? [],
    denoising_strength: params.denoising_strength ?? 0.75,
    override_settings: params.override_settings ?? {},
    alwayson_scripts: params.alwayson_scripts ?? {},
  };

  const url = `${sdBaseUrl}/sdapi/v1/img2img`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`SD API /sdapi/v1/img2img failed (${res.status}): ${errBody.slice(0, 200)}`);
  }
  return res.json();
}

// 获取可用 Lora
export async function getLoras(): Promise<Array<{ name: string; alias: string; path: string }>> {
  const res = await sdFetch("/sdapi/v1/loras");
  return res.json();
}

// 获取可用 embeddings
export async function getEmbeddings(): Promise<Record<string, unknown>> {
  const res = await sdFetch("/sdapi/v1/embeddings");
  return res.json();
}

// 获取生成进度
export async function getProgress(): Promise<SDProgress> {
  const res = await sdFetch("/sdapi/v1/progress");
  return res.json();
}

// 中断生成
export async function interrupt(): Promise<void> {
  await sdFetch("/sdapi/v1/interrupt", { method: "POST" });
}

// ===== ControlNet API =====

/** 获取 ControlNet 模型列表 */
export async function getControlNetModels(): Promise<unknown> {
  try {
    const res = await sdFetch("/controlnet/model_list");
    return res.json();
  } catch {
    // fallback
    try {
      const res = await sdFetch("/controlnet/control_types");
      return res.json();
    } catch {
      return { error: "ControlNet API 不可用" };
    }
  }
}

/** 获取 ControlNet 预处理器列表 */
export async function getControlNetModules(): Promise<unknown> {
  try {
    const res = await sdFetch("/controlnet/module_list");
    return res.json();
  } catch {
    return { error: "ControlNet API 不可用" };
  }
}

// ===== ADetailer API =====

/** 获取 ADetailer 模型列表 */
export async function getADetailerModels(): Promise<unknown> {
  try {
    const res = await sdFetch("/adetailer/v1/ad_model");
    return res.json();
  } catch {
    return { available: false, error: "ADetailer API 不可用" };
  }
}

// ===== 扩展 txt2img/img2img 支持 ControlNet + ADetailer =====

/** 构建 alwayson_scripts 参数 */
function buildAlwaysonScripts(
  existing: Record<string, unknown>,
  controlnetUnits?: ControlNetUnit[],
  adetailerUnits?: ADetailerUnit[],
): Record<string, unknown> {
  const scripts = { ...existing };

  if (controlnetUnits && controlnetUnits.length > 0) {
    scripts["controlnet"] = {
      args: controlnetUnits.map(unit => ({
        enabled: unit.enabled ?? true,
        module: unit.module || "none",
        model: unit.model || "None",
        weight: unit.weight ?? 1.0,
        resize_mode: unit.resize_mode ?? 1,
        guidance_start: unit.guidance_start ?? 0,
        guidance_end: unit.guidance_end ?? 1,
        pixel_perfect: unit.pixel_perfect ?? false,
        input_image: unit.input_image || undefined,
      })),
    };
  }

  if (adetailerUnits && adetailerUnits.length > 0) {
    scripts["ADetailer"] = {
      args: [
        true, // enabled
        false, // skip_img2img
        ...adetailerUnits.map(unit => ({
          ad_model: unit.ad_model,
          ad_prompt: unit.ad_prompt || "",
          ad_negative_prompt: unit.ad_negative_prompt || "",
          ad_confidence: unit.ad_confidence ?? 0.3,
          ad_denoising_strength: unit.ad_denoising_strength ?? 0.4,
          ad_inpaint_only_masked: unit.ad_inpaint_only_masked ?? true,
          ad_mask_blur: unit.ad_mask_blur ?? 4,
        })),
      ],
    };
  }

  return scripts;
}

/** 扩展版 txt2img，支持 ControlNet + ADetailer + HiRes */
export async function txt2imgV2(params: SDCommandV2): Promise<{ images: string[]; parameters: Record<string, unknown>; info: string }> {
  const scripts = buildAlwaysonScripts(
    params.alwayson_scripts ?? {},
    params.controlnet_units,
    params.adetailer_units,
  );

  const body: Record<string, unknown> = {
    prompt: params.prompt || "",
    negative_prompt: params.negative_prompt || "",
    steps: params.steps ?? 28,
    sampler_name: params.sampler_name ?? "Euler a",
    scheduler: params.scheduler ?? "Normal",
    width: params.width ?? 512,
    height: params.height ?? 768,
    batch_size: params.batch_size ?? 1,
    n_iter: params.n_iter ?? 1,
    cfg_scale: params.cfg_scale ?? 7,
    seed: params.seed ?? -1,
    override_settings: params.override_settings ?? {},
    alwayson_scripts: scripts,
  };

  // HiRes Fix
  if (params.hr_enabled) {
    body.enable_hr = true;
    body.hr_scale = params.hr_scale ?? 2;
    body.hr_upscaler = params.hr_upscaler ?? "Latent";
    body.hr_second_pass_steps = params.hr_second_pass_steps ?? 15;
    body.denoising_strength = params.hr_denoising_strength ?? 0.55;
  }

  const res = await sdFetch("/sdapi/v1/txt2img", {
    method: "POST",
    body: JSON.stringify(body),
  });
  return res.json();
}

/** 扩展版 img2img，支持 ControlNet + ADetailer */
export async function img2imgV2(params: SDCommandV2): Promise<{ images: string[]; parameters: Record<string, unknown>; info: string }> {
  const scripts = buildAlwaysonScripts(
    params.alwayson_scripts ?? {},
    params.controlnet_units,
    params.adetailer_units,
  );

  const body: Record<string, unknown> = {
    prompt: params.prompt || "",
    negative_prompt: params.negative_prompt || "",
    steps: params.steps ?? 28,
    sampler_name: params.sampler_name ?? "Euler a",
    scheduler: params.scheduler ?? "Normal",
    width: params.width ?? 512,
    height: params.height ?? 768,
    batch_size: params.batch_size ?? 1,
    n_iter: params.n_iter ?? 1,
    cfg_scale: params.cfg_scale ?? 7,
    seed: params.seed ?? -1,
    init_images: params.init_images ?? [],
    denoising_strength: params.denoising_strength ?? 0.75,
    override_settings: params.override_settings ?? {},
    alwayson_scripts: scripts,
  };

  const res = await sdFetch("/sdapi/v1/img2img", {
    method: "POST",
    body: JSON.stringify(body),
  });
  return res.json();
}
