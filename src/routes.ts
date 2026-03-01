// ===== ChatSD v0.4 API 路由 =====
import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import type { Request, Response } from "express";
import { getConfig, updateConfig } from "./config.js";
import {
  loadConvIndex,
  loadConvMessages,
  createConversation,
  deleteConversation,
  deleteMessageFromConv,
} from "./conversation-store.js";
import {
  saveUpload,
  getFilePath,
  getThumbnailPath,
} from "./file-manager.js";
import {
  loadPresets,
  savePreset,
  deletePreset,
} from "./preset-manager.js";
import { executeSDCommand } from "./sd-protocol.js";
import { checkSDStatus, getModels, getSamplers, getSchedulers, getOptions, getControlNetModels, getControlNetModules, getADetailerModels } from "./sd-api.js";
import { loadCharacterList, loadCharacter, saveCharacter, deleteCharacter, createCharacter, importCharacterFromJSON, exportCharacter } from "./character-manager.js";
import { loadPersonaList, loadPersona, savePersona, deletePersona, createPersona } from "./persona-manager.js";
import { loadRegexRules, saveRegexRule, deleteRegexRule, createRegexRule } from "./regex-engine.js";
import { loadWorldInfoList, loadWorldInfoBook, saveWorldInfoBook, deleteWorldInfoBook, createWorldInfoBook } from "./world-info.js";
import { getToolDefinitions } from "./tool-registry.js";
import type { Preset, RuntimeConfig, SDCommand, CharacterCardV2, RegexRule } from "./types.js";

/** Helper: safely extract a route param as string */
function param(req: Request, name: string): string {
  const v = req.params[name];
  return Array.isArray(v) ? v[0] : v;
}

/**
 * 创建并返回所有 API 路由
 */
export function createRoutes(projectRoot: string, broadcastFn: (type: string, data: unknown) => void): Router {
  const router = Router();

  const uploadDir = path.join(projectRoot, "data", "uploads");
  const avatarDir = path.join(projectRoot, "data", "avatars");

  // === Multer 配置 ===
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname);
      const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
      cb(null, name);
    },
  });
  const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });

  const avatarStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, avatarDir),
    filename: (req, file, cb) => {
      const who = param(req, "who");
      const ext = path.extname(file.originalname);
      cb(null, `${who}${ext}`);
    },
  });
  const avatarUpload = multer({ storage: avatarStorage });

  // === 会话路由 ===

  router.get("/api/conversations", (_req: Request, res: Response) => {
    res.json(loadConvIndex());
  });

  router.post("/api/conversations", (req: Request, res: Response) => {
    const conv = createConversation(req.body?.title);
    res.json(conv);
  });

  router.delete("/api/conversations/:id", (req: Request, res: Response) => {
    if (deleteConversation(param(req, "id"))) {
      res.json({ ok: true });
    } else {
      res.status(404).json({ error: "Not found" });
    }
  });

  router.get("/api/conversations/:id/messages", (req: Request, res: Response) => {
    res.json(loadConvMessages(param(req, "id")));
  });

  router.delete("/api/conversations/:convId/messages/:msgId", (req: Request, res: Response) => {
    const convId = param(req, "convId");
    const msgId = param(req, "msgId");
    if (deleteMessageFromConv(convId, msgId)) {
      broadcastFn("chat:delete", { id: msgId });
      res.json({ ok: true });
    } else {
      res.status(404).json({ error: "Not found" });
    }
  });

  // === 文件路由 ===

  router.post("/api/upload", upload.single("file"), (req: Request, res: Response) => {
    if (!req.file) {
      res.status(400).json({ error: "No file" });
      return;
    }
    const fileInfo = saveUpload(req.file, projectRoot);
    console.log(`[routes] 文件上传: ${fileInfo.name}`);
    res.json(fileInfo);
  });

  router.get("/api/files/:id", (req: Request, res: Response) => {
    const fileId = param(req, "id");
    const filePath = getFilePath(fileId, projectRoot);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.sendFile(filePath);
  });

  router.delete("/api/files/:id", (req: Request, res: Response) => {
    const fileId = param(req, "id");
    const filePath = getFilePath(fileId, projectRoot);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    try {
      fs.unlinkSync(filePath);
      res.json({ ok: true });
    } catch (err) {
      console.error("[routes] 删除文件失败:", err);
      res.status(500).json({ error: "Delete failed" });
    }
  });

  router.get("/api/files/:id/thumb", (req: Request, res: Response) => {
    const fileId = param(req, "id");
    const thumbPath = getThumbnailPath(fileId, projectRoot);
    if (thumbPath && fs.existsSync(thumbPath)) {
      res.sendFile(thumbPath);
      return;
    }
    const filePath = getFilePath(fileId, projectRoot);
    if (filePath && fs.existsSync(filePath)) {
      res.sendFile(filePath);
      return;
    }
    res.status(404).json({ error: "Not found" });
  });

  // === 头像路由 ===

  router.get("/api/avatar/:who", (req: Request, res: Response) => {
    const who = param(req, "who");
    try {
      const files = fs.existsSync(avatarDir) ? fs.readdirSync(avatarDir) : [];
      const match = files.find((f) => f.startsWith(who + "."));
      if (match) {
        res.sendFile(path.join(avatarDir, match));
        return;
      }
    } catch (err) {
      console.error("[routes] 读取头像目录失败:", err);
    }
    if (who === "ai") {
      const defaultAvatar = path.resolve("C:\\Users\\林健\\clawd\\avatars\\openclaw.png");
      if (fs.existsSync(defaultAvatar)) {
        res.sendFile(defaultAvatar);
        return;
      }
    }
    res.status(404).json({ error: "No avatar" });
  });

  router.post("/api/avatar/:who", avatarUpload.single("avatar"), (req: Request, res: Response) => {
    if (!req.file) {
      res.status(400).json({ error: "No file" });
      return;
    }
    const who = param(req, "who");
    console.log(`[routes] 头像更新: ${who}`);
    res.json({ ok: true, path: `/api/avatar/${who}` });
  });

  // === SD 输出路由（从 E:\AI\sd-output 读取） ===

  router.get("/api/outputs/:filename", (req: Request, res: Response) => {
    const filename = param(req, "filename");
    // 优先从 E 盘读取，fallback 到本地 data/outputs
    let filePath = path.join("E:\\AI\\sd-output", filename);
    if (!fs.existsSync(filePath)) {
      filePath = path.join(projectRoot, "data", "outputs", filename);
    }
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.setHeader("Content-Type", "image/png");
    res.sendFile(filePath);
  });

  router.get("/api/outputs/:filename/download", (req: Request, res: Response) => {
    const filename = param(req, "filename");
    let filePath = path.join("E:\\AI\\sd-output", filename);
    if (!fs.existsSync(filePath)) {
      filePath = path.join(projectRoot, "data", "outputs", filename);
    }
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.sendFile(filePath);
  });

  // === 预设路由 ===

  router.get("/api/presets", (_req: Request, res: Response) => {
    try {
      const presets = loadPresets();
      res.json(presets);
    } catch {
      res.status(500).json({ error: "Failed to load presets" });
    }
  });

  router.post("/api/presets", (req: Request, res: Response) => {
    try {
      const { filename, preset } = req.body as { filename: string; preset: Preset };
      if (!filename || !preset) {
        res.status(400).json({ error: "Missing filename or preset" });
        return;
      }
      savePreset(filename, preset);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Failed to save preset" });
    }
  });

  router.put("/api/presets/:filename", (req: Request, res: Response) => {
    try {
      const preset = req.body as Preset;
      if (!preset || !preset.name) {
        res.status(400).json({ error: "Invalid preset data" });
        return;
      }
      savePreset(param(req, "filename"), preset);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Failed to update preset" });
    }
  });

  router.delete("/api/presets/:filename", (req: Request, res: Response) => {
    if (deletePreset(param(req, "filename"))) {
      res.json({ ok: true });
    } else {
      res.status(404).json({ error: "Preset not found" });
    }
  });

  // === SD 信息路由（供 AI 和前端获取 Lora、模型等） ===

  router.get("/api/sd/status", async (_req: Request, res: Response) => {
    try {
      const online = await checkSDStatus();
      res.json({ online });
    } catch {
      res.json({ online: false });
    }
  });

  router.get("/api/sd/models", async (_req: Request, res: Response) => {
    try {
      const models = await getModels();
      res.json(models);
    } catch (err) {
      res.status(502).json({ error: "SD API 不可用", detail: String(err) });
    }
  });

  router.get("/api/sd/samplers", async (_req: Request, res: Response) => {
    try {
      const samplers = await getSamplers();
      res.json(samplers);
    } catch (err) {
      res.status(502).json({ error: "SD API 不可用", detail: String(err) });
    }
  });

  router.get("/api/sd/schedulers", async (_req: Request, res: Response) => {
    try {
      const schedulers = await getSchedulers();
      res.json(schedulers);
    } catch (err) {
      res.status(502).json({ error: "SD API 不可用", detail: String(err) });
    }
  });

  router.get("/api/sd/options", async (_req: Request, res: Response) => {
    try {
      const options = await getOptions();
      res.json({
        current_model: options.sd_model_checkpoint,
        clip_skip: options.CLIP_stop_at_last_layers,
        eta_noise_seed_delta: options.eta_noise_seed_delta,
      });
    } catch (err) {
      res.status(502).json({ error: "SD API 不可用", detail: String(err) });
    }
  });

  router.get("/api/sd/loras", async (_req: Request, res: Response) => {
    try {
      const loraRes = await fetch(`${getConfig().sdApiUrl}/sdapi/v1/loras`);
      if (!loraRes.ok) throw new Error(`${loraRes.status}`);
      const loras = await loraRes.json() as Array<{ name: string; alias: string; path: string }>;
      res.json(loras);
    } catch (err) {
      res.status(502).json({ error: "SD API 不可用", detail: String(err) });
    }
  });

  // === SD 重新生成路由 ===

  router.post("/api/regenerate", async (req: Request, res: Response) => {
    try {
      const { command, messageId } = req.body as { command?: SDCommand; messageId?: string };
      if (!command) {
        res.status(400).json({ error: "Missing SD command" });
        return;
      }
      const cardId = `sd-${Date.now()}`;
      res.json({ ok: true, cardId });
      executeSDCommand(command, messageId || cardId, console).catch((err) => {
        console.error("[routes] SD 重新生成失败:", err);
      });
    } catch {
      res.status(500).json({ error: "Failed to regenerate" });
    }
  });

  // === 动态配置路由 ===

  router.get("/api/config", (_req: Request, res: Response) => {
    const config = getConfig();
    res.json({
      apiUrl: config.apiUrl,
      apiKey: config.apiKey ? "***" : "",
      modelName: config.modelName,
      sdApiUrl: config.sdApiUrl,
      port: config.port,
      endpoints: (config.endpoints || []).map(ep => ({
        ...ep,
        apiKey: ep.apiKey ? "***" : "",
      })),
      activeEndpointId: config.activeEndpointId || "",
    });
  });

  router.put("/api/config", (req: Request, res: Response) => {
    try {
      const updates = req.body as Partial<{
        apiUrl: string;
        apiKey: string;
        modelName: string;
        sdApiUrl: string;
        activeEndpointId: string;
      }>;
      const allowed: Partial<RuntimeConfig> = {};
      if (updates.apiUrl !== undefined) allowed.apiUrl = updates.apiUrl;
      if (updates.apiKey !== undefined) allowed.apiKey = updates.apiKey;
      if (updates.modelName !== undefined) allowed.modelName = updates.modelName;
      if (updates.sdApiUrl !== undefined) allowed.sdApiUrl = updates.sdApiUrl;

      // 切换活跃端点
      if (updates.activeEndpointId !== undefined) {
        const config = getConfig();
        const ep = (config.endpoints || []).find(e => e.id === updates.activeEndpointId);
        if (ep) {
          allowed.activeEndpointId = ep.id;
          allowed.apiUrl = ep.apiUrl;
          allowed.apiKey = ep.apiKey;
          allowed.modelName = ep.modelName;
        }
      }

      updateConfig(allowed);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Failed to update config" });
    }
  });

  // === API 连接测试路由（走后端代理，使用服务端存储的密钥） ===

  router.post("/api/test-connection", async (_req: Request, res: Response) => {
    try {
      const config = getConfig();
      const testUrl = `${config.apiUrl}/models`;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (config.apiKey) headers["Authorization"] = `Bearer ${config.apiKey}`;

      const resp = await fetch(testUrl, { method: "GET", headers, signal: AbortSignal.timeout(10000) });
      if (resp.ok) {
        res.json({ ok: true, status: resp.status });
      } else {
        const body = await resp.text().catch(() => "");
        res.json({ ok: false, status: resp.status, error: body.slice(0, 200) });
      }
    } catch (err) {
      res.json({ ok: false, status: 0, error: String(err) });
    }
  });

  // === 获取 LLM 可用模型列表（走后端代理） ===

  router.get("/api/llm/models", async (_req: Request, res: Response) => {
    try {
      const config = getConfig();
      const modelsUrl = `${config.apiUrl}/models`;
      const headers: Record<string, string> = {};
      if (config.apiKey) headers["Authorization"] = `Bearer ${config.apiKey}`;

      const resp = await fetch(modelsUrl, { method: "GET", headers, signal: AbortSignal.timeout(15000) });
      if (!resp.ok) {
        const body = await resp.text().catch(() => "");
        res.status(resp.status).json({ error: `API 返回 ${resp.status}`, detail: body.slice(0, 200) });
        return;
      }

      const json = await resp.json() as { data?: Array<{ id: string; owned_by?: string; created?: number }> };
      // OpenAI 格式: { data: [{ id, owned_by, ... }] }
      // 有些中转站直接返回数组
      let models: Array<{ id: string; owned_by?: string }> = [];
      if (Array.isArray(json)) {
        models = (json as Array<{ id: string }>).map(m => ({ id: typeof m === "string" ? m : m.id }));
      } else if (json.data && Array.isArray(json.data)) {
        models = json.data.map(m => ({ id: m.id, owned_by: m.owned_by }));
      }

      // 按 id 排序
      models.sort((a, b) => a.id.localeCompare(b.id));
      res.json({ models });
    } catch (err) {
      res.status(502).json({ error: "获取模型列表失败", detail: String(err) });
    }
  });

  // === API 端点管理路由 ===

  router.get("/api/endpoints", (_req: Request, res: Response) => {
    const config = getConfig();
    res.json({
      endpoints: (config.endpoints || []).map(ep => ({
        ...ep,
        apiKey: ep.apiKey ? "***" : "",
      })),
      activeEndpointId: config.activeEndpointId || "",
    });
  });

  router.post("/api/endpoints", (req: Request, res: Response) => {
    try {
      const { name, apiUrl, apiKey, modelName } = req.body as {
        name?: string; apiUrl?: string; apiKey?: string; modelName?: string;
      };
      if (!name || !apiUrl) {
        res.status(400).json({ error: "name and apiUrl required" });
        return;
      }
      const config = getConfig();
      const endpoints = config.endpoints || [];
      const newEp = {
        id: `ep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim(),
        apiUrl: apiUrl.trim(),
        apiKey: (apiKey || "").trim(),
        modelName: (modelName || "gpt-4o").trim(),
      };
      endpoints.push(newEp);
      updateConfig({ endpoints });
      res.json(newEp);
    } catch {
      res.status(500).json({ error: "Failed to add endpoint" });
    }
  });

  router.put("/api/endpoints/:id", (req: Request, res: Response) => {
    try {
      const epId = param(req, "id");
      const config = getConfig();
      const endpoints = config.endpoints || [];
      const ep = endpoints.find(e => e.id === epId);
      if (!ep) { res.status(404).json({ error: "Not found" }); return; }

      const { name, apiUrl, apiKey, modelName } = req.body as {
        name?: string; apiUrl?: string; apiKey?: string; modelName?: string;
      };
      if (name !== undefined) ep.name = name.trim();
      if (apiUrl !== undefined) ep.apiUrl = apiUrl.trim();
      if (apiKey !== undefined && apiKey !== "***") ep.apiKey = apiKey.trim();
      if (modelName !== undefined) ep.modelName = modelName.trim();

      // 如果修改的是当前活跃端点，同步更新主配置
      const updates: Partial<RuntimeConfig> = { endpoints };
      if (config.activeEndpointId === epId) {
        updates.apiUrl = ep.apiUrl;
        updates.apiKey = ep.apiKey;
        updates.modelName = ep.modelName;
      }
      updateConfig(updates);
      res.json({ ...ep, apiKey: ep.apiKey ? "***" : "" });
    } catch {
      res.status(500).json({ error: "Failed to update endpoint" });
    }
  });

  router.delete("/api/endpoints/:id", (req: Request, res: Response) => {
    try {
      const epId = param(req, "id");
      const config = getConfig();
      let endpoints = config.endpoints || [];
      const before = endpoints.length;
      endpoints = endpoints.filter(e => e.id !== epId);
      if (endpoints.length === before) { res.status(404).json({ error: "Not found" }); return; }
      const updates: Partial<RuntimeConfig> = { endpoints };
      if (config.activeEndpointId === epId) {
        updates.activeEndpointId = "";
      }
      updateConfig(updates);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Failed to delete endpoint" });
    }
  });

  // ===== 角色卡路由 =====

  router.get("/api/characters", (_req: Request, res: Response) => {
    try {
      res.json(loadCharacterList());
    } catch { res.status(500).json({ error: "Failed to load characters" }); }
  });

  router.get("/api/characters/:id", (req: Request, res: Response) => {
    const card = loadCharacter(param(req, "id"));
    if (card) res.json(card);
    else res.status(404).json({ error: "Not found" });
  });

  router.post("/api/characters", (req: Request, res: Response) => {
    try {
      const result = createCharacter(req.body);
      if (result) res.json(result);
      else res.status(500).json({ error: "Failed to create character" });
    } catch { res.status(500).json({ error: "Failed to create character" }); }
  });

  router.post("/api/characters/import", (req: Request, res: Response) => {
    try {
      const result = importCharacterFromJSON(req.body);
      if (result) res.json(result);
      else res.status(400).json({ error: "Invalid character data" });
    } catch { res.status(500).json({ error: "Failed to import character" }); }
  });

  router.put("/api/characters/:id", (req: Request, res: Response) => {
    try {
      const card = req.body as CharacterCardV2;
      if (saveCharacter(param(req, "id"), card)) res.json({ ok: true });
      else res.status(500).json({ error: "Failed to save" });
    } catch { res.status(500).json({ error: "Failed to save character" }); }
  });

  router.delete("/api/characters/:id", (req: Request, res: Response) => {
    if (deleteCharacter(param(req, "id"))) res.json({ ok: true });
    else res.status(404).json({ error: "Not found" });
  });

  router.get("/api/characters/:id/export", (req: Request, res: Response) => {
    const card = exportCharacter(param(req, "id"));
    if (card) {
      res.setHeader("Content-Disposition", `attachment; filename="${card.data.name || "character"}.json"`);
      res.json(card);
    } else res.status(404).json({ error: "Not found" });
  });

  // ===== 用户角色路由 =====

  router.get("/api/personas", (_req: Request, res: Response) => {
    try { res.json(loadPersonaList()); }
    catch { res.status(500).json({ error: "Failed to load personas" }); }
  });

  router.get("/api/personas/:id", (req: Request, res: Response) => {
    const p = loadPersona(param(req, "id"));
    if (p) res.json(p);
    else res.status(404).json({ error: "Not found" });
  });

  router.post("/api/personas", (req: Request, res: Response) => {
    try {
      const { name, description } = req.body as { name?: string; description?: string };
      if (!name) { res.status(400).json({ error: "name required" }); return; }
      const p = createPersona(name, description || "");
      if (p) res.json(p);
      else res.status(500).json({ error: "Failed to create persona" });
    } catch { res.status(500).json({ error: "Failed to create persona" }); }
  });

  router.put("/api/personas/:id", (req: Request, res: Response) => {
    try {
      if (savePersona(req.body)) res.json({ ok: true });
      else res.status(500).json({ error: "Failed to save" });
    } catch { res.status(500).json({ error: "Failed to save persona" }); }
  });

  router.delete("/api/personas/:id", (req: Request, res: Response) => {
    if (deletePersona(param(req, "id"))) res.json({ ok: true });
    else res.status(404).json({ error: "Not found" });
  });

  // ===== 正则规则路由 =====

  router.get("/api/regex", (_req: Request, res: Response) => {
    try { res.json(loadRegexRules()); }
    catch { res.status(500).json({ error: "Failed to load regex rules" }); }
  });

  router.post("/api/regex", (req: Request, res: Response) => {
    try {
      const rule = createRegexRule(req.body);
      res.json(rule);
    } catch { res.status(500).json({ error: "Failed to create regex rule" }); }
  });

  router.put("/api/regex/:id", (req: Request, res: Response) => {
    try {
      saveRegexRule(req.body as RegexRule);
      res.json({ ok: true });
    } catch { res.status(500).json({ error: "Failed to save regex rule" }); }
  });

  router.delete("/api/regex/:id", (req: Request, res: Response) => {
    if (deleteRegexRule(param(req, "id"))) res.json({ ok: true });
    else res.status(404).json({ error: "Not found" });
  });

  // ===== 世界书路由 =====

  router.get("/api/worldinfo", (_req: Request, res: Response) => {
    try { res.json(loadWorldInfoList()); }
    catch { res.status(500).json({ error: "Failed to load world info" }); }
  });

  router.get("/api/worldinfo/:id", (req: Request, res: Response) => {
    const book = loadWorldInfoBook(param(req, "id"));
    if (book) res.json(book);
    else res.status(404).json({ error: "Not found" });
  });

  router.post("/api/worldinfo", (req: Request, res: Response) => {
    try {
      const { name } = req.body as { name?: string };
      const book = createWorldInfoBook(name || "新世界书");
      res.json(book);
    } catch { res.status(500).json({ error: "Failed to create world info" }); }
  });

  router.put("/api/worldinfo/:id", (req: Request, res: Response) => {
    try {
      saveWorldInfoBook(req.body);
      res.json({ ok: true });
    } catch { res.status(500).json({ error: "Failed to save world info" }); }
  });

  router.delete("/api/worldinfo/:id", (req: Request, res: Response) => {
    if (deleteWorldInfoBook(param(req, "id"))) res.json({ ok: true });
    else res.status(404).json({ error: "Not found" });
  });

  // ===== SD 扩展路由 (ControlNet / ADetailer) =====

  router.get("/api/sd/controlnet/models", async (_req: Request, res: Response) => {
    try { res.json(await getControlNetModels()); }
    catch (err) { res.status(502).json({ error: "ControlNet API 不可用", detail: String(err) }); }
  });

  router.get("/api/sd/controlnet/modules", async (_req: Request, res: Response) => {
    try { res.json(await getControlNetModules()); }
    catch (err) { res.status(502).json({ error: "ControlNet API 不可用", detail: String(err) }); }
  });

  router.get("/api/sd/adetailer/models", async (_req: Request, res: Response) => {
    try { res.json(await getADetailerModels()); }
    catch (err) { res.status(502).json({ error: "ADetailer API 不可用", detail: String(err) }); }
  });

  // ===== 智能体工具信息路由 =====

  router.get("/api/agent/tools", (_req: Request, res: Response) => {
    try { res.json(getToolDefinitions()); }
    catch { res.status(500).json({ error: "Failed to get tools" }); }
  });

  // ===== 活跃角色/Persona 切换路由 =====

  router.put("/api/active/character", (req: Request, res: Response) => {
    try {
      const { id } = req.body as { id: string };
      updateConfig({ activeCharacterId: id || "" });
      res.json({ ok: true, activeCharacterId: id });
    } catch { res.status(500).json({ error: "Failed to set active character" }); }
  });

  router.put("/api/active/persona", (req: Request, res: Response) => {
    try {
      const { id } = req.body as { id: string };
      updateConfig({ activePersonaId: id || "" });
      res.json({ ok: true, activePersonaId: id });
    } catch { res.status(500).json({ error: "Failed to set active persona" }); }
  });

  router.put("/api/active/preset", (req: Request, res: Response) => {
    try {
      const { filename } = req.body as { filename: string };
      updateConfig({ activePresetFile: filename || "default.json" });
      res.json({ ok: true, activePresetFile: filename });
    } catch { res.status(500).json({ error: "Failed to set active preset" }); }
  });

  return router;
}
