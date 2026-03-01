import path from "path";
import fs from "fs";
import type { FileAttachment } from "./types.js";

// 内存缓存：文件 ID -> 文件名（加速查找，避免每次扫描目录）
const fileMap = new Map<string, string>();

/**
 * 确保数据目录存在：data/avatars、data/uploads、data/outputs
 */
export function ensureDataDirs(pluginRoot: string): void {
  const dirs = [
    "data", "data/uploads", "data/outputs", "data/avatars",
    "data/conversations", "data/characters", "data/personas",
    "data/regex", "data/worldinfo",
  ];
  for (const dir of dirs) {
    const full = path.join(pluginRoot, dir);
    if (!fs.existsSync(full)) {
      fs.mkdirSync(full, { recursive: true });
    }
  }
}

/**
 * 保存上传文件，返回 FileAttachment 信息。
 * 文件已由 multer 写入磁盘，这里只做元数据组装。
 * 文件 ID = 文件名去掉扩展名（文件名已含时间戳+随机串，天然唯一）。
 */
export function saveUpload(
  file: Express.Multer.File,
  pluginRoot: string
): FileAttachment {
  const id = path.basename(file.filename, path.extname(file.filename));
  fileMap.set(id, file.filename);

  return {
    id,
    name: file.originalname,
    type: file.mimetype,
    size: file.size,
    downloadUrl: `/api/files/${id}`,
    thumbUrl: file.mimetype.startsWith("image/")
      ? `/api/files/${id}/thumb`
      : undefined,
  };
}

/**
 * 根据文件 ID 返回完整磁盘路径。
 * 先查内存缓存，未命中则扫描 uploads 目录按前缀匹配。
 */
export function getFilePath(
  fileId: string,
  pluginRoot: string
): string | null {
  // 1. 内存缓存命中
  const cached = fileMap.get(fileId);
  if (cached) {
    const full = path.join(pluginRoot, "data", "uploads", cached);
    if (fs.existsSync(full)) return full;
    fileMap.delete(fileId); // 文件已删除，清理缓存
  }

  // 2. 扫描 uploads 目录
  const uploadsDir = path.join(pluginRoot, "data", "uploads");
  if (fs.existsSync(uploadsDir)) {
    const files = fs.readdirSync(uploadsDir);
    const match = files.find((f) => f.startsWith(fileId));
    if (match) {
      fileMap.set(fileId, match);
      return path.join(uploadsDir, match);
    }
  }

  // 3. 查 E:\AI\sd-output（SD 图片主存储）
  if (fs.existsSync(SD_OUTPUT_DIR)) {
    const files = fs.readdirSync(SD_OUTPUT_DIR);
    const match = files.find((f) => f.startsWith(fileId));
    if (match) {
      return path.join(SD_OUTPUT_DIR, match);
    }
  }

  // 4. fallback: 也查本地 outputs 目录（兼容旧图）
  const outputsDir = path.join(pluginRoot, "data", "outputs");
  if (fs.existsSync(outputsDir)) {
    const files = fs.readdirSync(outputsDir);
    const match = files.find((f) => f.startsWith(fileId));
    if (match) {
      return path.join(outputsDir, match);
    }
  }

  return null;
}

/**
 * 返回缩略图路径。
 * 简单方案：直接返回原图路径，前端通过 CSS 控制显示大小。
 * 如果未来需要真正的缩略图，可在此处集成 sharp。
 */
export function getThumbnailPath(
  fileId: string,
  pluginRoot: string
): string | null {
  return getFilePath(fileId, pluginRoot);
}

// SD 输出的外部存储目录
export const SD_OUTPUT_DIR = "E:\\AI\\sd-output";

/**
 * 将 base64 图片保存为 PNG 文件到 E:\AI\sd-output\。
 * 返回文件名（不含目录前缀）。
 */
export function saveSDOutput(base64Data: string, _pluginRoot: string): string {
  if (!fs.existsSync(SD_OUTPUT_DIR)) {
    fs.mkdirSync(SD_OUTPUT_DIR, { recursive: true });
  }

  const filename = `sd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.png`;

  // 去掉可能的 data:image/...;base64, 前缀
  const raw = base64Data.replace(/^data:image\/\w+;base64,/, "");
  fs.writeFileSync(path.join(SD_OUTPUT_DIR, filename), Buffer.from(raw, "base64"));

  return filename;
}
