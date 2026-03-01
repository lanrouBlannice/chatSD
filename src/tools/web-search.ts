// ===== ChatSD v0.4 浏览器搜索工具 =====
import { registerTool } from "../tool-registry.js";

/** 使用 Bing 搜索（国内可访问） */
async function bingSearch(query: string, maxResults: number = 5): Promise<Array<{ title: string; url: string; snippet: string }>> {
  const url = `https://cn.bing.com/search?q=${encodeURIComponent(query)}&count=${maxResults + 5}`;
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`搜索失败: ${res.status}`);
    const html = await res.text();

    const results: Array<{ title: string; url: string; snippet: string }> = [];

    // 解析 Bing 搜索结果 - b_algo 是主要结果容器
    const blockRegex = /<li\s+class="b_algo"[^>]*>([\s\S]*?)<\/li>/gi;
    let block;
    while ((block = blockRegex.exec(html)) !== null && results.length < maxResults) {
      const content = block[1];

      // 提取链接和标题
      const linkMatch = content.match(/<h2><a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a><\/h2>/i);
      if (!linkMatch) continue;

      const resultUrl = linkMatch[1];
      const title = linkMatch[2].replace(/<[^>]*>/g, "").trim();

      // 提取摘要
      let snippet = "";
      const snippetMatch = content.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
      if (snippetMatch) {
        snippet = snippetMatch[1].replace(/<[^>]*>/g, "").trim();
      }

      if (title && resultUrl) {
        results.push({ title, url: resultUrl, snippet });
      }
    }

    // fallback: 更宽松的解析
    if (results.length === 0) {
      const looseRegex = /<a[^>]*href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
      let match;
      const seen = new Set<string>();
      while ((match = looseRegex.exec(html)) !== null && results.length < maxResults) {
        const href = match[1];
        const text = match[2].replace(/<[^>]*>/g, "").trim();
        if (text && href && !seen.has(href) && !href.includes("bing.com") && !href.includes("microsoft.com")) {
          seen.add(href);
          results.push({ title: text, url: href, snippet: "" });
        }
      }
    }

    return results;
  } catch (err) {
    console.error("[web-search] Bing 搜索失败:", err);
    throw err;
  }
}

/** DuckDuckGo 备用搜索（通过代理） */
async function duckduckgoSearchViaProxy(query: string, maxResults: number = 5): Promise<Array<{ title: string; url: string; snippet: string }>> {
  const proxyUrl = "http://127.0.0.1:7897";
  const { HttpsProxyAgent } = await import("https-proxy-agent" as string).catch(() => ({ HttpsProxyAgent: null }));

  const targetUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  try {
    const fetchOptions: any = {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
      signal: AbortSignal.timeout(15000),
    };

    // 如果有 https-proxy-agent，使用代理
    if (HttpsProxyAgent) {
      const agent = new HttpsProxyAgent(proxyUrl);
      fetchOptions.dispatcher = agent;
    }

    const res = await fetch(targetUrl, fetchOptions);
    if (!res.ok) throw new Error(`搜索失败: ${res.status}`);
    const html = await res.text();

    const results: Array<{ title: string; url: string; snippet: string }> = [];
    const resultRegex = /<a[^>]*class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;
    let match;
    while ((match = resultRegex.exec(html)) !== null && results.length < maxResults) {
      const rawUrl = match[1];
      const title = match[2].replace(/<[^>]*>/g, "").trim();
      const snippet = match[3].replace(/<[^>]*>/g, "").trim();
      const actualUrl = decodeURIComponent(rawUrl.replace(/.*uddg=/, "").replace(/&.*/, ""));
      if (title && actualUrl) {
        results.push({ title, url: actualUrl || rawUrl, snippet });
      }
    }
    return results;
  } catch (err) {
    console.error("[web-search] DuckDuckGo(proxy) 搜索失败:", err);
    throw err;
  }
}

/** 搜索入口：Bing 优先，失败后尝试 DuckDuckGo(代理) */
async function smartSearch(query: string, maxResults: number = 5): Promise<Array<{ title: string; url: string; snippet: string }>> {
  try {
    const results = await bingSearch(query, maxResults);
    if (results.length > 0) return results;
  } catch (err) {
    console.warn("[web-search] Bing 失败，尝试 DuckDuckGo(proxy)...");
  }

  try {
    return await duckduckgoSearchViaProxy(query, maxResults);
  } catch (err) {
    console.error("[web-search] 所有搜索引擎均失败");
    throw new Error("搜索失败：Bing 和 DuckDuckGo(proxy) 均不可用");
  }
}

/** 抓取网页文本内容 */
async function fetchWebContent(url: string, maxChars: number = 8000): Promise<string> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/") && !contentType.includes("application/json")) {
      return `[非文本内容: ${contentType}]`;
    }

    const html = await res.text();

    // 简单 HTML → 文本转换
    let text = html
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<nav[\s\S]*?<\/nav>/gi, "")
      .replace(/<header[\s\S]*?<\/header>/gi, "")
      .replace(/<footer[\s\S]*?<\/footer>/gi, "")
      .replace(/<\/?(p|div|br|h[1-6]|li|tr|blockquote)[^>]*>/gi, "\n")
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n)))
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]+/g, " ")
      .trim();

    if (text.length > maxChars) {
      text = text.slice(0, maxChars) + "\n...[内容已截断]";
    }

    return text;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error(`[web-fetch] 抓取 ${url} 失败:`, errMsg);
    throw new Error(`抓取失败: ${errMsg}`);
  }
}

/** 注册浏览器搜索和网页抓取工具 */
export function registerWebTools(): void {
  registerTool(
    {
      name: "web_search",
      description: "搜索互联网获取信息。用于查找角色设定、画风参考、LoRA 使用方法、提示词技巧等。",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "搜索关键词" },
          max_results: { type: "number", description: "最大结果数，默认5" },
        },
        required: ["query"],
      },
    },
    async (params) => {
      const query = params.query as string;
      const maxResults = (params.max_results as number) || 5;
      return await smartSearch(query, maxResults);
    }
  );

  registerTool(
    {
      name: "web_fetch",
      description: "抓取指定网页的文本内容。用于获取搜索结果的详细信息。",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "要抓取的网页 URL" },
          max_chars: { type: "number", description: "最大字符数，默认8000" },
        },
        required: ["url"],
      },
    },
    async (params) => {
      const url = params.url as string;
      const maxChars = (params.max_chars as number) || 8000;
      const content = await fetchWebContent(url, maxChars);
      return { url, content, length: content.length };
    }
  );

  console.log("[web-tools] 浏览器工具注册完成 (Bing + DuckDuckGo/proxy fallback)");
}
