// ===== ChatSD v0.4 工具注册表 =====
import type { ToolDefinition, ToolCall, ToolResult, OpenAITool } from "./types.js";

export type ToolHandler = (params: Record<string, unknown>) => Promise<unknown>;

interface RegisteredTool {
  definition: ToolDefinition;
  handler: ToolHandler;
}

const registry = new Map<string, RegisteredTool>();

/** 注册一个工具 */
export function registerTool(def: ToolDefinition, handler: ToolHandler): void {
  registry.set(def.name, { definition: def, handler });
  console.log(`[tools] 注册工具: ${def.name}`);
}

/** 注销工具 */
export function unregisterTool(name: string): void {
  registry.delete(name);
}

/** 获取所有已注册工具的定义 */
export function getToolDefinitions(): ToolDefinition[] {
  return Array.from(registry.values()).map(t => t.definition);
}

/** 转换为 OpenAI function calling 格式（兼容各种中转站） */
export function getOpenAITools(): OpenAITool[] {
  return Array.from(registry.values()).map(t => {
    const params: Record<string, unknown> = { ...t.definition.parameters };
    // 确保 type 字段存在
    if (!params.type) params.type = "object";
    // 确保 properties 存在（OpenAI 规范要求）
    if (!params.properties) params.properties = {};
    // 移除空的 required 数组（某些中转站/Anthropic 转换器对此有 bug）
    if (Array.isArray(params.required) && params.required.length === 0) {
      delete params.required;
    }
    return {
      type: "function" as const,
      function: {
        name: t.definition.name,
        description: t.definition.description,
        parameters: params,
      },
    };
  });
}

/** 执行工具调用 */
export async function executeTool(call: ToolCall): Promise<ToolResult> {
  const start = Date.now();
  const tool = registry.get(call.tool);

  if (!tool) {
    return {
      id: call.id,
      tool: call.tool,
      result: null,
      error: `未知工具: ${call.tool}`,
      durationMs: Date.now() - start,
    };
  }

  try {
    const result = await tool.handler(call.params);
    return {
      id: call.id,
      tool: call.tool,
      result,
      durationMs: Date.now() - start,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error(`[tools] 工具 ${call.tool} 执行失败:`, errMsg);
    return {
      id: call.id,
      tool: call.tool,
      result: null,
      error: errMsg,
      durationMs: Date.now() - start,
    };
  }
}

/** 检查工具是否已注册 */
export function hasTool(name: string): boolean {
  return registry.has(name);
}

/** 获取工具数量 */
export function getToolCount(): number {
  return registry.size;
}
