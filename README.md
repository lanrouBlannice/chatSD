# ChatSD

一个集成了 Stable Diffusion 绘图能力的 AI 聊天前端，支持 SillyTavern 风格的预设系统、角色卡、世界书等功能。

## 特性

- **OpenAI 兼容 API** — 支持任意 OpenAI 格式的模型服务（OpenAI、Claude、Gemini、本地模型等），通过中转站也能用
- **多端点管理** — 配置多个 API 端点，随时切换
- **Stable Diffusion 集成** — AI 可通过工具调用自主生成图片（txt2img / img2img），支持 ControlNet、ADetailer、HiRes Fix
- **智能体工具系统** — 双模式：原生 function calling + 提示词模拟 fallback，自动适配不同模型
- **SillyTavern 兼容预设** — top / marker / after_chat 三段式提示词编排，拖拽排序
- **角色卡 V2** — 兼容 SillyTavern Character Card V2 格式
- **用户角色 (Persona)** — 自定义用户身份描述
- **正则引擎** — 对 AI 输出 / 用户输入进行正则替换处理
- **世界书 (World Info)** — 关键词触发的上下文注入，支持递归扫描
- **宏替换** — `{{char}}`、`{{user}}`、`{{time}}` 等动态变量
- **多会话管理** — 创建、切换、删除独立对话
- **WebSocket 实时通信** — 流式输出、SD 进度实时推送
- **模型自动适配** — 根据模型名称自动选择最佳工具调用模式（Claude、Gemini、GPT、Qwen 等）

## 快速开始

### 环境要求

- Node.js 18+
- （可选）Stable Diffusion WebUI，开启 `--api` 参数

### 安装

```bash
npm install
npx tsc
```

或者直接运行 `build.bat`（Windows）。

### 启动

```bash
npm start
```

或者直接运行 `start.bat`（Windows），会自动安装依赖、编译并打开浏览器。

启动后访问 `http://127.0.0.1:4342`。

### 开发模式

```bash
npm run dev
```

修改代码后自动重启。

## 配置

### 首次使用

启动后在浏览器中打开设置页面，填写：

1. **API 地址** — 你的 OpenAI 兼容 API 地址（如 `https://api.openai.com/v1`）
2. **API Key** — 对应的密钥
3. **模型名称** — 如 `gpt-4o`、`claude-sonnet-4-20250514`、`gemini-2.0-flash` 等

### 多端点

在设置中可以添加多个 API 端点，每个端点独立配置地址、密钥和模型，方便在不同服务之间切换。

### Stable Diffusion

确保 SD WebUI 以 `--api` 参数启动，默认地址 `http://127.0.0.1:7860`。在设置中可修改 SD API 地址。

连接成功后，AI 在对话中可以自主调用绘图工具。可用的 SD 工具包括：

| 工具 | 说明 |
|------|------|
| `sd_txt2img` | 文生图 |
| `sd_img2img` | 图生图 |
| `sd_models` | 查询可用模型 |
| `sd_loras` | 查询可用 LoRA |
| `sd_samplers` | 查询采样器 |
| `sd_status` | 检查 SD 连接状态 |

### 环境变量

也可以通过环境变量或 `.env` 文件配置（参考 `.env.example`）：

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `CHATSD_PORT` | 服务端口 | `4342` |
| `GATEWAY_URL` | OpenClaw Gateway 地址（可选） | — |
| `GATEWAY_TOKEN` | Gateway 认证令牌（可选） | — |
| `SD_API_URL` | SD WebUI API 地址 | `http://127.0.0.1:7860` |

### 端口修改

默认端口 4342，可通过环境变量 `CHATSD_PORT` 或在设置页面中修改。

## 预设系统

ChatSD 的预设系统参考了 SillyTavern 的设计：

- **条目位置**：`top`（系统提示词顶部）、`before_chat`（聊天记录前）、`in_chat`（聊天记录中，按 depth 插入）、`after_chat`（聊天记录后）
- **拖拽排序**：条目顺序即消息顺序，所见即所得
- **Marker**：`chatHistory` 占位符标记聊天记录的插入位置
- 支持导入 / 导出预设文件

## 项目结构

```
chatsd/
├── src/                    # TypeScript 后端源码
│   ├── server.ts           # 入口
│   ├── agent-loop.ts       # 智能体循环（工具调用）
│   ├── model-compat.ts     # 模型适配层
│   ├── gateway-client.ts   # LLM API 通信
│   ├── preset-manager.ts   # 预设管理
│   ├── character-manager.ts # 角色卡管理
│   ├── persona-manager.ts  # 用户角色管理
│   ├── regex-engine.ts     # 正则引擎
│   ├── world-info.ts       # 世界书
│   ├── macro-engine.ts     # 宏替换
│   ├── conversation-store.ts # 会话存储
│   ├── ws-handler.ts       # WebSocket 处理
│   └── tools/              # 智能体工具
│       ├── sd-tools.ts     # SD 绘图工具
│       ├── sd-research.ts  # SD 研究工具
│       └── web-search.ts   # 网页搜索工具
├── public/                 # 前端静态文件
├── data/                   # 运行时数据（自动生成）
│   ├── config.json         # 配置文件
│   ├── presets/            # 预设文件
│   ├── characters/         # 角色卡
│   ├── conversations/      # 对话记录
│   ├── personas/           # 用户角色
│   ├── regex/              # 正则规则
│   ├── worldinfo/          # 世界书
│   └── outputs/            # SD 输出图片
├── package.json
├── tsconfig.json
└── .env.example
```

