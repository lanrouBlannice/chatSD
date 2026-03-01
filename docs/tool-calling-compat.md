# LLM Tool Calling / Function Calling 兼容性对比

> 最后更新: 2026-02-27
> 研究范围: OpenAI GPT, Anthropic Claude, Google Gemini, xAI Grok, 智谱 GLM, DeepSeek, Moonshot KIMI

---

## 一、各模型 tools 请求格式对比

### 1. OpenAI GPT (GPT-4o / GPT-4.1 / GPT-5)

**tools 参数结构:**
```json
{
  "tools": [
    {
      "type": "function",
      "function": {
        "name": "get_weather",
        "description": "Get weather info",
        "parameters": {
          "type": "object",
          "properties": {
            "location": { "type": "string" }
          },
          "required": ["location"]
        }
      }
    }
  ]
}
```

- Schema 字段名: `function.parameters` (标准 JSON Schema)
- 顶层无 `name` 字段，`name` 在 `function` 对象内
- `type: "function"` 必须

**tool_choice 格式:**
```json
// 字符串形式
"tool_choice": "auto"       // 模型自行决定
"tool_choice": "none"       // 禁止调用
"tool_choice": "required"   // 必须调用某个工具

// 对象形式 - 指定具体函数
"tool_choice": {
  "type": "function",
  "function": { "name": "get_weather" }
}
```

**tool_calls 响应格式:**
```json
{
  "choices": [{
    "message": {
      "role": "assistant",
      "content": null,
      "tool_calls": [
        {
          "id": "call_abc123",
          "type": "function",
          "function": {
            "name": "get_weather",
            "arguments": "{\"location\": \"Beijing\"}"
          }
        }
      ]
    },
    "finish_reason": "tool_calls"
  }]
}
```

**tool 结果回传格式:**
```json
{
  "role": "tool",
  "tool_call_id": "call_abc123",
  "content": "晴天, 25°C"
}
```

**流式 SSE delta 格式:**
```json
{
  "choices": [{
    "delta": {
      "tool_calls": [{
        "index": 0,
        "id": "call_abc123",        // 仅首个 chunk 有
        "type": "function",          // 仅首个 chunk 有
        "function": {
          "name": "get_weather",     // 仅首个 chunk 有
          "arguments": "{\"loc"      // 逐步拼接
        }
      }]
    }
  }]
}
```

---

### 2. Anthropic Claude (Claude 3.5 / Claude 4)

**tools 参数结构:**
```json
{
  "tools": [
    {
      "name": "get_weather",
      "description": "Get weather info",
      "input_schema": {
        "type": "object",
        "properties": {
          "location": { "type": "string" }
        },
        "required": ["location"]
      }
    }
  ]
}
```

- ⚠️ Schema 字段名: `input_schema`（不是 `parameters`！）
- ⚠️ 顶层直接有 `name`（没有 `function` 包装层，也没有 `type: "function"`）
- 这是与 OpenAI 格式最大的差异

**tool_choice 格式:**
```json
// 对象形式（不支持纯字符串！）
"tool_choice": { "type": "auto" }
"tool_choice": { "type": "any" }        // 等价于 OpenAI 的 "required"
"tool_choice": { "type": "tool", "name": "get_weather" }  // 指定工具
// 注意: 没有 "none"，不传 tools 即可
```

**tool_use 响应格式 (非 OpenAI 兼容):**
```json
{
  "content": [
    {
      "type": "text",
      "text": "Let me check..."
    },
    {
      "type": "tool_use",
      "id": "toolu_abc123",
      "name": "get_weather",
      "input": {
        "location": "Beijing"
      }
    }
  ],
  "stop_reason": "tool_use"
}
```

- ⚠️ 响应中工具调用在 `content` 数组内，类型为 `tool_use`
- ⚠️ 参数字段是 `input`（不是 `arguments`），且是已解析的对象（不是 JSON 字符串）
- ⚠️ `stop_reason` 而非 `finish_reason`

**tool 结果回传格式:**
```json
{
  "role": "user",
  "content": [
    {
      "type": "tool_result",
      "tool_use_id": "toolu_abc123",
      "content": "晴天, 25°C"
    }
  ]
}
```
- ⚠️ 角色是 `user`（不是 `tool`）

**流式 SSE 格式 (event-based):**
```json
// content_block_start
{"type": "content_block_start", "index": 1, "content_block": {"type": "tool_use", "id": "toolu_abc123", "name": "get_weather", "input": {}}}

// content_block_delta (逐步拼接 input JSON)
{"type": "content_block_delta", "index": 1, "delta": {"type": "input_json_delta", "partial_json": "{\"loc"}}

// content_block_stop
{"type": "content_block_stop", "index": 1}
```
- ⚠️ 完全不同于 OpenAI 的 SSE 格式，使用事件类型而非 choices[].delta

---

### 3. Google Gemini (Gemini 2.5 / 3.x)

**原生 API tools 参数结构:**
```json
{
  "tools": [{
    "function_declarations": [
      {
        "name": "get_weather",
        "description": "Get weather info",
        "parameters": {
          "type": "OBJECT",
          "properties": {
            "location": { "type": "STRING" }
          },
          "required": ["location"]
        }
      }
    ]
  }]
}
```

- ⚠️ Schema 字段名: `parameters`（同 OpenAI），但类型值大写: `"OBJECT"`, `"STRING"` 等
- ⚠️ 外层包装为 `function_declarations` 数组（不是直接的 tool 对象）
- ⚠️ 没有 `type: "function"` 包装

**tool_config (等价于 tool_choice):**
```json
"tool_config": {
  "function_calling_config": {
    "mode": "AUTO"           // AUTO | ANY | NONE
    // 可选: 指定允许的函数
    "allowed_function_names": ["get_weather"]
  }
}
```
- ⚠️ 字段名完全不同: `tool_config.function_calling_config.mode`

**响应格式 (原生 API):**
```json
{
  "candidates": [{
    "content": {
      "parts": [
        {
          "functionCall": {
            "name": "get_weather",
            "args": { "location": "Beijing" }
          }
        }
      ],
      "role": "model"
    },
    "finishReason": "STOP"
  }]
}
```
- ⚠️ `functionCall` (camelCase)，参数字段是 `args`（已解析对象）
- ⚠️ 角色是 `model`（不是 `assistant`）

**tool 结果回传:**
```json
{
  "role": "user",
  "parts": [{
    "functionResponse": {
      "name": "get_weather",
      "response": { "result": "晴天, 25°C" }
    }
  }]
}
```

**Gemini OpenAI 兼容端点 (`/v1beta/openai/`):**
Google 提供了 OpenAI 兼容的端点，使用标准 OpenAI 格式。但原生 API 格式差异巨大。

---

### 4. xAI Grok (Grok-2 / Grok-3)

**tools 参数结构:** 与 OpenAI 完全一致
```json
{
  "tools": [
    {
      "type": "function",
      "function": {
        "name": "get_weather",
        "description": "Get weather info",
        "parameters": {
          "type": "object",
          "properties": {
            "location": { "type": "string" }
          },
          "required": ["location"]
        }
      }
    }
  ]
}
```

**tool_choice:** 与 OpenAI 一致
```json
"tool_choice": "auto" | "none" | "required"
"tool_choice": { "type": "function", "function": { "name": "xxx" } }
```

**响应格式:** 与 OpenAI 一致（`tool_calls`, `finish_reason: "tool_calls"` 等）

**流式格式:** 与 OpenAI 一致

> xAI 官方声明 API 兼容 OpenAI 格式，可直接使用 OpenAI SDK。

---

### 5. 智谱 GLM (GLM-4 / GLM-4-Plus)

**tools 参数结构:** 与 OpenAI 基本一致
```json
{
  "tools": [
    {
      "type": "function",
      "function": {
        "name": "get_weather",
        "description": "Get weather info",
        "parameters": {
          "type": "object",
          "properties": {
            "location": { "type": "string" }
          },
          "required": ["location"]
        }
      }
    }
  ]
}
```

**tool_choice 格式:**
```json
"tool_choice": "auto" | "none"
// 指定工具:
"tool_choice": { "type": "function", "function": { "name": "get_weather" } }
```

**特殊内置工具:**
智谱支持内置工具类型（非标准）:
```json
{
  "tools": [
    { "type": "web_search", "web_search": { "enable": true } },
    { "type": "retrieval", "retrieval": { "knowledge_id": "xxx" } },
    { "type": "code_interpreter", "code_interpreter": { "sandbox": "none" } }
  ]
}
```

**响应格式:** 与 OpenAI 基本一致
```json
{
  "choices": [{
    "message": {
      "role": "assistant",
      "tool_calls": [{
        "id": "call_xxx",
        "type": "function",
        "function": {
          "name": "get_weather",
          "arguments": "{\"location\": \"Beijing\"}"
        }
      }]
    },
    "finish_reason": "tool_calls"
  }]
}
```

**流式格式:** 与 OpenAI 基本一致

> 智谱声明兼容 OpenAI 接口格式，可使用 OpenAI SDK。

---

### 6. DeepSeek (DeepSeek-V3 / DeepSeek-R1)

**tools 参数结构:** 与 OpenAI 完全一致
```json
{
  "tools": [
    {
      "type": "function",
      "function": {
        "name": "get_weather",
        "description": "Get weather info",
        "parameters": {
          "type": "object",
          "properties": {
            "location": { "type": "string" }
          },
          "required": ["location"]
        }
      }
    }
  ]
}
```

**tool_choice:** 与 OpenAI 一致
```json
"tool_choice": "auto" | "none" | "required"
"tool_choice": { "type": "function", "function": { "name": "xxx" } }
```

**响应格式:** 与 OpenAI 一致

**流式格式:** 与 OpenAI 一致

**特殊功能:**
- 支持 `strict: true` 模式（Beta，需使用 `api.deepseek.com/beta` 端点）
- strict 模式下需要 `additionalProperties: false` 且所有属性必须在 `required` 中

> DeepSeek 官方声明完全兼容 OpenAI API 格式。

---

### 7. Moonshot KIMI (moonshot-v1)

**tools 参数结构:** 与 OpenAI 一致
```json
{
  "tools": [
    {
      "type": "function",
      "function": {
        "name": "get_weather",
        "description": "Get weather info",
        "parameters": {
          "type": "object",
          "properties": {
            "location": { "type": "string" }
          },
          "required": ["location"]
        }
      }
    }
  ]
}
```

**tool_choice:** 与 OpenAI 一致
```json
"tool_choice": "auto" | "none"
"tool_choice": { "type": "function", "function": { "name": "xxx" } }
```

**响应格式:** 与 OpenAI 一致

**流式格式:** 与 OpenAI 一致

> Moonshot 声明兼容 OpenAI 接口格式。

---

## 二、核心差异对比表

| 维度 | OpenAI GPT | Anthropic Claude | Google Gemini (原生) | xAI Grok | 智谱 GLM | DeepSeek | Moonshot KIMI |
|------|-----------|-----------------|-------------------|----------|---------|----------|--------------|
| **Schema 字段名** | `parameters` | ⚠️ `input_schema` | `parameters` (大写类型) | `parameters` | `parameters` | `parameters` | `parameters` |
| **工具包装层** | `{type:"function", function:{...}}` | ⚠️ 无包装，顶层直接 `{name, input_schema}` | ⚠️ `{function_declarations:[...]}` | 同 OpenAI | 同 OpenAI | 同 OpenAI | 同 OpenAI |
| **tool_choice 格式** | 字符串 `"auto"` 或对象 | ⚠️ 仅对象 `{"type":"auto"}` | ⚠️ `tool_config.function_calling_config.mode` | 同 OpenAI | 同 OpenAI | 同 OpenAI | 同 OpenAI |
| **tool_choice 禁用** | `"none"` | 不传 tools | `"NONE"` | `"none"` | `"none"` | `"none"` | `"none"` |
| **tool_choice 强制** | `"required"` | `{"type":"any"}` | `"ANY"` | `"required"` | N/A | `"required"` | N/A |
| **响应中参数字段** | `arguments` (JSON 字符串) | ⚠️ `input` (已解析对象) | ⚠️ `args` (已解析对象) | `arguments` (JSON 字符串) | `arguments` (JSON 字符串) | `arguments` (JSON 字符串) | `arguments` (JSON 字符串) |
| **响应位置** | `message.tool_calls[]` | ⚠️ `content[].type="tool_use"` | ⚠️ `content.parts[].functionCall` | `message.tool_calls[]` | `message.tool_calls[]` | `message.tool_calls[]` | `message.tool_calls[]` |
| **finish_reason** | `"tool_calls"` | ⚠️ `stop_reason: "tool_use"` | ⚠️ `"STOP"` | `"tool_calls"` | `"tool_calls"` | `"tool_calls"` | `"tool_calls"` |
| **结果回传角色** | `role: "tool"` | ⚠️ `role: "user"` + `type: "tool_result"` | ⚠️ `role: "user"` + `functionResponse` | `role: "tool"` | `role: "tool"` | `role: "tool"` | `role: "tool"` |
| **tool_call_id 字段** | `tool_call_id` | `tool_use_id` | 无 (按 name 匹配) | `tool_call_id` | `tool_call_id` | `tool_call_id` | `tool_call_id` |
| **流式 delta 格式** | `choices[].delta.tool_calls[]` | ⚠️ `content_block_start/delta/stop` 事件 | ⚠️ 原生格式完全不同 | 同 OpenAI | 同 OpenAI | 同 OpenAI | 同 OpenAI |
| **OpenAI 兼容性** | ✅ 原生 | ❌ 完全不同 | ⚠️ 有兼容端点 | ✅ 完全兼容 | ✅ 基本兼容 | ✅ 完全兼容 | ✅ 完全兼容 |

---

## 三、中转站兼容性问题

### one-api / new-api 等中转站的已知问题

1. **Anthropic Claude 转换问题:**
   - `parameters` → `input_schema` 的转换是最常见的坑
   - `tool_choice` 字符串 → 对象格式转换
   - 响应中 `tool_use` → `tool_calls` 的映射
   - `input` (对象) → `arguments` (JSON 字符串) 的序列化
   - `stop_reason` → `finish_reason` 的映射
   - 结果回传 `role: "tool"` → `role: "user"` + `tool_result` 的转换
   - 流式事件格式完全不同，需要重新封装

2. **Google Gemini 转换问题:**
   - 原生 API 格式差异巨大，但 Google 提供了 `/v1beta/openai/` 兼容端点
   - 类型值大小写: `"object"` vs `"OBJECT"`
   - `function_declarations` 包装层
   - `functionCall` / `functionResponse` camelCase 命名

3. **智谱 GLM 特殊工具类型:**
   - `web_search`, `retrieval`, `code_interpreter` 等内置工具类型不在 OpenAI 标准中
   - 中转站通常忽略或透传这些类型

4. **DeepSeek strict 模式:**
   - `strict: true` 需要特殊端点 (`/beta`)
   - 中转站可能不支持路由到 beta 端点

5. **通用问题:**
   - `tool_call_id` 格式不统一（OpenAI 用 `call_xxx`，Claude 用 `toolu_xxx`）
   - 部分中转站不正确处理并行 tool_calls（多个工具同时调用）
   - 流式模式下 tool_calls 的 delta 拼接逻辑各中转站实现不一

---

## 四、统一兼容方案设计建议

### 核心思路: 以 OpenAI 格式为内部标准，按目标模型做出口转换

```
用户请求 (OpenAI 格式)
    │
    ▼
┌─────────────────────┐
│   统一入口层         │  ← 接收 OpenAI 格式的 tools/tool_choice
│   (Normalize)       │
└─────────┬───────────┘
          │
    ┌─────┴─────┐
    ▼           ▼
┌────────┐ ┌────────┐
│OpenAI  │ │Claude  │ ...  ← 按目标 provider 转换请求格式
│compat  │ │adapter │
└───┬────┘ └───┬────┘
    │          │
    ▼          ▼
  API 调用   API 调用
    │          │
    ▼          ▼
┌───────┐ ┌───────┐
│响应    │ │响应    │      ← 将各 provider 响应统一回 OpenAI 格式
│标准化  │ │标准化  │
└───┬───┘ └───┬───┘
    │          │
    └────┬─────┘
         ▼
   统一 OpenAI 格式响应
```

### 具体转换规则

#### A. 请求转换 (OpenAI → 目标)

**OpenAI → Claude:**
```javascript
function convertToolsForClaude(tools) {
  return tools.map(t => ({
    name: t.function.name,
    description: t.function.description,
    input_schema: t.function.parameters  // parameters → input_schema
  }));
}

function convertToolChoiceForClaude(toolChoice) {
  if (toolChoice === "auto") return { type: "auto" };
  if (toolChoice === "none") return undefined; // 不传 tools
  if (toolChoice === "required") return { type: "any" };
  if (toolChoice?.type === "function") {
    return { type: "tool", name: toolChoice.function.name };
  }
}
```

**OpenAI → Gemini (原生):**
```javascript
function convertToolsForGemini(tools) {
  return [{
    function_declarations: tools.map(t => ({
      name: t.function.name,
      description: t.function.description,
      parameters: convertSchemaTypes(t.function.parameters) // 类型大写化
    }))
  }];
}

function convertToolChoiceForGemini(toolChoice) {
  const modeMap = { "auto": "AUTO", "none": "NONE", "required": "ANY" };
  if (typeof toolChoice === "string") {
    return { function_calling_config: { mode: modeMap[toolChoice] } };
  }
  if (toolChoice?.function?.name) {
    return {
      function_calling_config: {
        mode: "ANY",
        allowed_function_names: [toolChoice.function.name]
      }
    };
  }
}
```

#### B. 响应转换 (目标 → OpenAI)

**Claude → OpenAI:**
```javascript
function convertClaudeResponse(response) {
  const toolCalls = response.content
    .filter(c => c.type === "tool_use")
    .map(c => ({
      id: c.id,
      type: "function",
      function: {
        name: c.name,
        arguments: JSON.stringify(c.input)  // 对象 → JSON 字符串
      }
    }));

  const textContent = response.content
    .filter(c => c.type === "text")
    .map(c => c.text)
    .join("");

  return {
    choices: [{
      message: {
        role: "assistant",
        content: textContent || null,
        tool_calls: toolCalls.length > 0 ? toolCalls : undefined
      },
      finish_reason: response.stop_reason === "tool_use" ? "tool_calls" : "stop"
    }]
  };
}
```

**Gemini → OpenAI:**
```javascript
function convertGeminiResponse(response) {
  const candidate = response.candidates[0];
  const toolCalls = candidate.content.parts
    .filter(p => p.functionCall)
    .map((p, i) => ({
      id: `call_gemini_${Date.now()}_${i}`,  // Gemini 不提供 id，需生成
      type: "function",
      function: {
        name: p.functionCall.name,
        arguments: JSON.stringify(p.functionCall.args)
      }
    }));

  return {
    choices: [{
      message: {
        role: "assistant",
        content: textParts.join("") || null,
        tool_calls: toolCalls.length > 0 ? toolCalls : undefined
      },
      finish_reason: toolCalls.length > 0 ? "tool_calls" : "stop"
    }]
  };
}
```

#### C. 流式转换

**Claude SSE → OpenAI SSE:**
```javascript
// 需要状态机来跟踪当前 content_block
// content_block_start (type=tool_use) → 生成首个 delta chunk (含 id, name)
// content_block_delta (input_json_delta) → 生成后续 delta chunk (仅 arguments 片段)
// content_block_stop → 无需特殊处理
```

#### D. Tool 结果回传转换

**OpenAI → Claude:**
```javascript
// OpenAI 格式:
{ role: "tool", tool_call_id: "call_xxx", content: "result" }

// 转换为 Claude 格式:
{
  role: "user",
  content: [{
    type: "tool_result",
    tool_use_id: "call_xxx",  // tool_call_id → tool_use_id
    content: "result"
  }]
}
```

### 关键设计原则

1. **内部统一用 OpenAI 格式** — 它是事实标准，大多数国产模型都兼容
2. **仅对 Claude 和 Gemini 原生 API 做适配** — 其他模型直接透传
3. **生成稳定的 tool_call_id** — Gemini 不返回 id，需要自行生成并维护映射
4. **流式转换需要状态机** — Claude 的事件驱动流式格式需要缓冲和重组
5. **arguments 始终用 JSON 字符串** — 内部统一为字符串，发给 Claude 时再 parse 回对象
6. **错误处理要健壮** — 各模型对 malformed tools 的报错格式不同，需统一错误码

### 兼容性分级

| 级别 | 模型 | 工作量 |
|------|------|--------|
| 🟢 零适配 | DeepSeek, xAI Grok, Moonshot KIMI | 直接透传 |
| 🟡 轻度适配 | 智谱 GLM | 处理内置工具类型 |
| 🔴 重度适配 | Anthropic Claude | 请求/响应/流式全部需要转换 |
| 🔴 重度适配 | Google Gemini (原生) | 格式完全不同；可用兼容端点规避 |
| 🟡 轻度适配 | Google Gemini (OpenAI 兼容端点) | 基本兼容，少量差异 |
