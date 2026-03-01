// ===== ChatSD v0.4 宏替换引擎 =====

export interface MacroContext {
  charName?: string;
  userName?: string;
  charDescription?: string;
  charPersonality?: string;
  scenario?: string;
  mesExample?: string;
  systemPrompt?: string;
  jailbreak?: string;
  sdModels?: string;
  sdLoras?: string;
  idleDuration?: string;
  custom?: Record<string, string>;
}

const WEEKDAYS = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
const MAX_RECURSION = 3;

/** 处理 {{random::a::b::c}} */
function handleRandom(options: string[]): string {
  if (options.length === 0) return "";
  return options[Math.floor(Math.random() * options.length)];
}

/** 处理 {{roll:NdM}} */
function handleRoll(expr: string): string {
  const match = expr.match(/^(\d+)d(\d+)$/i);
  if (!match) return `{{roll:${expr}}}`;
  const count = Math.min(parseInt(match[1], 10), 100);
  const sides = parseInt(match[2], 10);
  if (count <= 0 || sides <= 0) return "0";
  let total = 0;
  for (let i = 0; i < count; i++) {
    total += Math.floor(Math.random() * sides) + 1;
  }
  return String(total);
}

/** 单次宏替换 */
function replaceOnce(text: string, ctx: MacroContext): string {
  const now = new Date();

  // 简单宏映射
  const simpleMap: Record<string, string | undefined> = {
    char: ctx.charName,
    user: ctx.userName,
    description: ctx.charDescription,
    personality: ctx.charPersonality,
    scenario: ctx.scenario,
    mes_example: ctx.mesExample,
    original: ctx.systemPrompt ?? ctx.jailbreak,
    sd_models: ctx.sdModels,
    sd_loras: ctx.sdLoras,
    idle_duration: ctx.idleDuration,
    time: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
    date: now.toISOString().slice(0, 10),
    weekday: WEEKDAYS[now.getDay()],
    isotime: now.toISOString(),
    isodate: now.toISOString().slice(0, 10),
  };

  // 添加自定义宏
  if (ctx.custom) {
    for (const [k, v] of Object.entries(ctx.custom)) {
      simpleMap[k] = v;
    }
  }

  // 先处理 {{random::...}} 和 {{roll:...}}
  let result = text.replace(/\{\{random::([^}]*)\}\}/gi, (_match, inner: string) => {
    const options = inner.split("::").map(s => s.trim());
    return handleRandom(options);
  });

  result = result.replace(/\{\{roll:([^}]+)\}\}/gi, (_match, expr: string) => {
    return handleRoll(expr.trim());
  });

  // 处理简单宏 {{xxx}}
  result = result.replace(/\{\{([a-z_]+)\}\}/gi, (_match, key: string) => {
    const lower = key.toLowerCase();
    const value = simpleMap[lower];
    // 未匹配的宏保留原样
    return value !== undefined ? value : `{{${key}}}`;
  });

  return result;
}

/**
 * 宏替换引擎入口
 * 支持嵌套宏，最多递归 MAX_RECURSION 次
 */
export function replaceMacros(text: string, context: MacroContext): string {
  let result = text;
  for (let i = 0; i < MAX_RECURSION; i++) {
    const replaced = replaceOnce(result, context);
    if (replaced === result) break; // 无变化，提前退出
    result = replaced;
  }
  return result;
}
