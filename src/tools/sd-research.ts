// ===== ChatSD v0.4 SD 研究型工具 =====
// 帮助 AI 研究如何优化提示词以精确控制扩散模型

import { registerTool } from "../tool-registry.js";
import { getLoras, getModels, getSDBaseUrl } from "../sd-api.js";

/** 获取 LoRA 的详细元数据（如果 WebUI 支持） */
async function getLoraMetadata(loraName: string): Promise<unknown> {
  const url = `${getSDBaseUrl()}/sdapi/v1/loras`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status}`);
    const loras = await res.json() as Array<{
      name: string;
      alias: string;
      path: string;
      metadata?: Record<string, unknown>;
    }>;
    const found = loras.find(l =>
      l.name === loraName ||
      l.alias === loraName ||
      l.name.toLowerCase().includes(loraName.toLowerCase())
    );
    if (!found) return { error: `未找到 LoRA: ${loraName}` };
    return found;
  } catch (err) {
    throw err;
  }
}

/** 分析提示词结构，给出优化建议 */
function analyzePrompt(prompt: string): Record<string, unknown> {
  const tags = prompt.split(",").map(t => t.trim()).filter(Boolean);
  const loraMatches = prompt.match(/<lora:[^>]+>/g) || [];
  const weightMatches = prompt.match(/\([^)]+:\d+\.?\d*\)/g) || [];
  const negativeIndicators = ["bad", "worst", "low quality", "ugly", "deformed"];

  return {
    tag_count: tags.length,
    lora_count: loraMatches.length,
    loras_used: loraMatches,
    weighted_tags: weightMatches,
    has_quality_tags: tags.some(t =>
      ["masterpiece", "best quality", "high quality", "absurdres"].some(q => t.toLowerCase().includes(q))
    ),
    potential_issues: [
      tags.length > 30 ? "标签过多(>30)，可能互相干扰" : null,
      tags.length < 3 ? "标签过少(<3)，生成结果可能不稳定" : null,
      loraMatches.length > 3 ? "LoRA 过多(>3)，可能导致风格冲突" : null,
      !tags.some(t => t.toLowerCase().includes("quality")) ? "缺少质量标签(如 masterpiece, best quality)" : null,
    ].filter(Boolean),
    suggestions: [
      "将最重要的主体描述放在提示词前部",
      "使用 (tag:weight) 语法调整关键标签权重",
      "LoRA 权重建议 0.5-0.8，过高可能过拟合",
      "使用逗号分隔不同概念，保持每个概念简洁",
    ],
  };
}

export function registerSDResearchTools(): void {
  registerTool(
    {
      name: "sd_research_lora",
      description: "研究指定 LoRA 的详细信息，包括元数据、推荐用法。帮助确定最佳提示词和权重。",
      parameters: {
        type: "object",
        properties: {
          lora_name: { type: "string", description: "LoRA 名称或别名" },
        },
        required: ["lora_name"],
      },
    },
    async (params) => {
      const name = params.lora_name as string;
      const metadata = await getLoraMetadata(name);
      return {
        metadata,
        usage_tips: {
          prompt_format: `<lora:${name}:0.7>`,
          recommended_weight_range: "0.5 - 0.8",
          notes: [
            "在提示词中加入 LoRA 的触发词（如果有）",
            "权重过高(>0.9)可能导致过拟合",
            "多个 LoRA 同时使用时，降低各自权重",
          ],
        },
      };
    }
  );

  registerTool(
    {
      name: "sd_analyze_prompt",
      description: "分析提示词结构，给出优化建议。帮助改善生成质量。",
      parameters: {
        type: "object",
        properties: {
          prompt: { type: "string", description: "要分析的提示词" },
          negative_prompt: { type: "string", description: "负向提示词（可选）" },
        },
        required: ["prompt"],
      },
    },
    async (params) => {
      const analysis = analyzePrompt(params.prompt as string);
      if (params.negative_prompt) {
        const negAnalysis = analyzePrompt(params.negative_prompt as string);
        return { prompt_analysis: analysis, negative_analysis: negAnalysis };
      }
      return { prompt_analysis: analysis };
    }
  );

  registerTool(
    {
      name: "sd_list_available_resources",
      description: "列出当前 SD WebUI 所有可用资源的概览：模型、LoRA、采样器等。",
      parameters: { type: "object", properties: {}, required: [] },
    },
    async () => {
      const [models, loras] = await Promise.allSettled([
        getModels(),
        getLoras(),
      ]);
      return {
        models: models.status === "fulfilled"
          ? (models.value as Array<{ title: string }>).map(m => m.title)
          : "不可用",
        loras: loras.status === "fulfilled"
          ? (loras.value as Array<{ name: string; alias: string }>).map(l => `${l.name} (${l.alias})`)
          : "不可用",
      };
    }
  );

  console.log("[sd-research] SD 研究工具注册完成");
}
