// ===== ChatSD v0.4 正则替换引擎 (ST 兼容) =====
import fs from "fs";
import path from "path";
import type { RegexRule, RegexPlacement } from "./types.js";

const REGEX_DIR = "data/regex";
let projectRoot = "";

export function initRegexEngine(root: string): void {
  projectRoot = root;
  const dir = path.join(root, REGEX_DIR);
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  } catch (err) {
    console.error("[regex] 初始化目录失败:", err);
  }
}

/** 加载所有正则规则 */
export function loadRegexRules(): RegexRule[] {
  const dir = path.join(projectRoot, REGEX_DIR);
  const rules: RegexRule[] = [];
  try {
    if (!fs.existsSync(dir)) return rules;
    const files = fs.readdirSync(dir).filter(f => f.endsWith(".json"));
    for (const file of files) {
      try {
        const raw = fs.readFileSync(path.join(dir, file), "utf-8");
        const rule = JSON.parse(raw) as RegexRule;
        rules.push(rule);
      } catch (err) {
        console.error(`[regex] 加载规则 ${file} 失败:`, err);
      }
    }
  } catch (err) {
    console.error("[regex] 读取规则目录失败:", err);
  }
  return rules;
}

/** 保存正则规则 */
export function saveRegexRule(rule: RegexRule): void {
  const dir = path.join(projectRoot, REGEX_DIR);
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, `${rule.id}.json`);
    fs.writeFileSync(filePath, JSON.stringify(rule, null, 2), "utf-8");
  } catch (err) {
    console.error(`[regex] 保存规则 ${rule.id} 失败:`, err);
  }
}

/** 删除正则规则 */
export function deleteRegexRule(id: string): boolean {
  const filePath = path.join(projectRoot, REGEX_DIR, `${id}.json`);
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return true;
    }
  } catch (err) {
    console.error(`[regex] 删除规则 ${id} 失败:`, err);
  }
  return false;
}

/** 创建新正则规则 */
export function createRegexRule(partial: Partial<RegexRule>): RegexRule {
  const rule: RegexRule = {
    id: `regex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: partial.name || "新规则",
    enabled: partial.enabled ?? true,
    find_regex: partial.find_regex || "",
    replace_string: partial.replace_string || "",
    placement: partial.placement || ["ai_output"],
    flags: partial.flags || "gi",
    trim_strings: partial.trim_strings,
    min_depth: partial.min_depth,
    max_depth: partial.max_depth,
  };
  saveRegexRule(rule);
  return rule;
}

/**
 * 对文本应用所有匹配 placement 的正则规则
 * @param text 输入文本
 * @param placement 当前上下文的 placement 类型
 * @param depth 可选，消息深度（从末尾算起，0=最新）
 */
export function applyRegex(
  text: string,
  placement: RegexPlacement,
  depth?: number
): string {
  const rules = loadRegexRules().filter(r => r.enabled);
  let result = text;

  for (const rule of rules) {
    // 检查 placement 是否匹配
    if (!rule.placement.includes(placement)) continue;

    // 检查深度范围
    if (depth !== undefined) {
      if (rule.min_depth !== undefined && depth < rule.min_depth) continue;
      if (rule.max_depth !== undefined && depth > rule.max_depth) continue;
    }

    try {
      const regex = new RegExp(rule.find_regex, rule.flags || "gi");
      result = result.replace(regex, rule.replace_string);
    } catch (err) {
      console.error(`[regex] 规则 "${rule.name}" 执行失败:`, err);
    }
  }

  // 应用 trim_strings
  for (const rule of rules) {
    if (!rule.placement.includes(placement)) continue;
    if (rule.trim_strings && rule.trim_strings.length > 0) {
      for (const trim of rule.trim_strings) {
        try {
          while (result.includes(trim)) {
            result = result.replace(trim, "");
          }
        } catch {
          // ignore
        }
      }
    }
  }

  return result;
}
