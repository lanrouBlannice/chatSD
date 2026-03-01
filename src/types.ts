// ===== ChatSD v0.4 类型定义 =====

// WebSocket 消息类型
export type WSMessageType =
  | "chat:message"
  | "chat:stream"
  | "chat:delete"
  | "chat:typing"
  | "chat:history"
  | "sd:progress"
  | "sd:complete"
  | "sd:error"
  | "file:send"
  | "file:received"
  | "status:sd"
  | "status:connected"
  | "conv:created"
  | "agent:thinking"
  | "agent:tool_call"
  | "agent:tool_result"
  | "agent:phase";

export interface WSMessage {
  type: WSMessageType;
  data: unknown;
  timestamp: number;
}

// ===== 文件附件 =====
export interface FileAttachment {
  id: string;
  name: string;
  type: string; // MIME type
  size: number;
  thumbUrl?: string;
  downloadUrl: string;
}

// ===== SD 相关 =====
export interface SDCommand {
  action: "txt2img" | "img2img";
  prompt: string;
  negative_prompt?: string;
  steps?: number;
  sampler_name?: string;
  scheduler?: string;
  width?: number;
  height?: number;
  batch_size?: number;
  n_iter?: number;
  cfg_scale?: number;
  seed?: number;
  init_images?: string[];
  denoising_strength?: number;
  override_settings?: Record<string, unknown>;
  alwayson_scripts?: Record<string, unknown>;
}

export interface SDProgress {
  progress: number; // 0-1
  eta_relative: number;
  state: {
    skipped: boolean;
    interrupted: boolean;
    job: string;
    job_count: number;
    job_timestamp: string;
    job_no: number;
    sampling_step: number;
    sampling_steps: number;
  };
  current_image?: string; // base64 preview
}

export interface SDCard {
  status: "generating" | "completed" | "error";
  progress?: number;
  step?: number;
  totalSteps?: number;
  images?: string[];
  params?: SDCommand;
  error?: string;
}

// ===== SD 结果持久化 =====
export interface SDResult {
  cardId: string;
  images: string[]; // URL paths
  params: SDCommand;
  actualParams?: Record<string, unknown>;
}

// ===== 聊天消息 =====
export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  files?: FileAttachment[];
  sdCard?: SDCard;
}

export interface ChatRecord {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  files?: unknown[];
  sdResult?: SDResult;
}

// ===== 会话 =====
export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
}

// ===== 预设系统 =====
export interface PresetEntry {
  id: string;
  name: string;
  role: "system" | "user" | "assistant";
  content: string;
  position: "top" | "before_chat" | "in_chat" | "after_chat";
  depth?: number;
  enabled: boolean;
  marker?: boolean; // 占位符（如 chatHistory）
  injection_position?: number; // 0=relative(depth from end), 1=absolute
  injection_depth?: number;    // SillyTavern depth: how many messages from the end
}

export interface Preset {
  name: string;
  version: number;
  entries: PresetEntry[];
}

// ===== OpenAI 兼容消息 =====
export interface OpenAIMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

// ===== 流式消息 =====
export interface StreamChunk {
  type: "stream:token" | "stream:end" | "stream:error";
  content?: string;
  messageId?: string;
  conversationId?: string;
}

// ===== API 端点配置 =====
export interface ApiEndpoint {
  id: string;
  name: string;
  apiUrl: string;
  apiKey: string;
  modelName: string;
}

// ===== 动态配置 =====
export interface RuntimeConfig {
  apiUrl: string;
  apiKey: string;
  modelName: string;
  sdApiUrl: string;
  port: number;
  endpoints: ApiEndpoint[];
  activeEndpointId: string;
  activeCharacterId: string;
  activePersonaId: string;
  activePresetFile: string;
}

// ===== Character Card V2 (SillyTavern 兼容) =====
export interface CharacterCardV2 {
  spec: "chara_card_v2";
  spec_version: "2.0";
  data: CharacterData;
}

export interface CharacterData {
  name: string;
  description: string;
  personality: string;
  scenario: string;
  first_mes: string;
  mes_example: string;
  creator_notes: string;
  system_prompt: string;
  post_history_instructions: string;
  alternate_greetings: string[];
  character_book?: CharacterBook;
  tags: string[];
  creator: string;
  character_version: string;
  extensions: Record<string, unknown>;
}

// ===== Character Book / Lorebook =====
export interface CharacterBook {
  name?: string;
  description?: string;
  scan_depth?: number;
  token_budget?: number;
  recursive_scanning?: boolean;
  extensions: Record<string, unknown>;
  entries: CharacterBookEntry[];
}

export interface CharacterBookEntry {
  keys: string[];
  content: string;
  extensions: Record<string, unknown>;
  enabled: boolean;
  insertion_order: number;
  case_sensitive?: boolean;
  name?: string;
  priority?: number;
  id?: number;
  comment?: string;
  selective?: boolean;
  secondary_keys?: string[];
  constant?: boolean;
  position?: "before_char" | "after_char";
}

// ===== 用户角色 (Persona) =====
export interface Persona {
  id: string;
  name: string;
  description: string;
  avatar?: string;
  createdAt: number;
}

// ===== 正则规则 (ST Regex) =====
export type RegexPlacement =
  | "ai_output"
  | "user_input"
  | "slash_command"
  | "world_info"
  | "prompt";

export interface RegexRule {
  id: string;
  name: string;
  enabled: boolean;
  find_regex: string;
  replace_string: string;
  placement: RegexPlacement[];
  flags: string; // e.g. "gi"
  trim_strings?: string[];
  min_depth?: number;
  max_depth?: number;
}

// ===== 世界书 (World Info) =====
export interface WorldInfoBook {
  id: string;
  name: string;
  description?: string;
  scan_depth: number;
  token_budget: number;
  recursive_scanning: boolean;
  entries: WorldInfoEntry[];
}

export interface WorldInfoEntry {
  uid: number;
  keys: string[];
  secondary_keys?: string[];
  content: string;
  comment?: string;
  enabled: boolean;
  selective?: boolean;
  selective_logic?: number; // 0=AND_ANY, 1=NOT_ALL, 2=NOT_ANY, 3=AND_ALL
  constant?: boolean;
  position: "before_char" | "after_char" | "before_example" | "after_example";
  insertion_order: number;
  priority?: number;
  case_sensitive?: boolean;
  scan_depth?: number;
}

// ===== 智能体工具系统 =====
export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>; // JSON Schema
}

export interface ToolCall {
  id: string;
  tool: string;
  params: Record<string, unknown>;
}

export interface ToolResult {
  id: string;
  tool: string;
  result: unknown;
  error?: string;
  durationMs: number;
}

export interface AgentPhase {
  messageId: string;
  phase: "thinking" | "tool_call" | "tool_result" | "generating" | "complete";
  tool?: string;
  summary?: string;
  timestamp: number;
}

// ===== OpenAI Function Calling =====
export interface OpenAITool {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface OpenAIToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

export interface OpenAIMessageWithTools extends OpenAIMessage {
  tool_calls?: OpenAIToolCall[];
  tool_call_id?: string;
  name?: string;
}

// ===== ControlNet =====
export interface ControlNetUnit {
  enabled: boolean;
  module: string;       // preprocessor name
  model: string;        // controlnet model name
  weight?: number;
  resize_mode?: number;
  guidance_start?: number;
  guidance_end?: number;
  pixel_perfect?: boolean;
  input_image?: string; // base64
}

// ===== ADetailer =====
export interface ADetailerUnit {
  ad_model: string;
  ad_prompt?: string;
  ad_negative_prompt?: string;
  ad_confidence?: number;
  ad_denoising_strength?: number;
  ad_inpaint_only_masked?: boolean;
  ad_mask_blur?: number;
}

// ===== 扩展 SDCommand =====
export interface SDCommandV2 extends SDCommand {
  controlnet_units?: ControlNetUnit[];
  adetailer_units?: ADetailerUnit[];
  hr_enabled?: boolean;
  hr_scale?: number;
  hr_upscaler?: string;
  hr_second_pass_steps?: number;
  hr_denoising_strength?: number;
}
