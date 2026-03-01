# 🫧 液态玻璃主题 — 设计灵感与 CSS 实现方案

> 设计灵魂：玻璃高透明 + 液体张力边缘高光 + 气泡像玻璃上的水珠一样清晰透彻。日常感。
> 
> 研究日期：2026-02-27

---

## 1. 背景素材参考（水珠/玻璃/透明质感）

> 注：Unsplash/Pexels/Pixabay 均有反爬保护，以下为手动整理的可用搜索直链和推荐关键词。

### Unsplash 推荐搜索

| 关键词 | 搜索链接 | 用途 |
|--------|----------|------|
| water droplets glass | https://unsplash.com/s/photos/water-droplets-on-glass | 玻璃水珠纹理 |
| glass texture transparent | https://unsplash.com/s/photos/glass-texture | 透明玻璃质感 |
| soap bubble | https://unsplash.com/s/photos/soap-bubble | 气泡彩虹光泽 |
| rain on window | https://unsplash.com/s/photos/rain-on-window | 雨滴窗户（日常感） |
| frosted glass | https://unsplash.com/s/photos/frosted-glass | 磨砂玻璃背景 |
| dew drops macro | https://unsplash.com/s/photos/dew-drops | 露珠微距（水珠张力） |
| glass of water refraction | https://unsplash.com/s/photos/water-refraction | 折射效果 |

### Pexels 推荐搜索

| 关键词 | 搜索链接 |
|--------|----------|
| water drops on glass | https://www.pexels.com/search/water%20drops%20glass/ |
| transparent glass texture | https://www.pexels.com/search/transparent%20glass/ |
| bubble macro | https://www.pexels.com/search/bubble%20macro/ |
| rain window bokeh | https://www.pexels.com/search/rain%20window/ |

### Pixabay 推荐搜索

| 关键词 | 搜索链接 |
|--------|----------|
| water droplets glass | https://pixabay.com/images/search/water%20droplets%20glass/ |
| soap bubble transparent | https://pixabay.com/images/search/soap%20bubble/ |
| glass surface texture | https://pixabay.com/images/search/glass%20surface/ |

### 🎯 选图建议

优先选择：
- **浅色/中性背景**上的水珠（而非深色），更贴合日常感
- **自然光线**下的玻璃质感（窗户、杯子、浴室镜面）
- **微距水珠**照片，能清晰看到水珠内部折射和边缘高光
- 避免过度饱和或 HDR 处理的图片

---

## 2. iOS 26 Liquid Glass 设计语言分析与 CSS 实现

### 2.1 Apple Liquid Glass 核心设计特征

iOS 26（2025 WWDC 发布）引入的 Liquid Glass 是 Apple 对 glassmorphism 的进化：

| 特征 | 描述 |
|------|------|
| **动态折射** | 背景内容通过玻璃层产生实时折射扭曲（不仅是模糊） |
| **边缘光晕** | 玻璃边缘有类似液体表面张力的高光带 |
| **深度感知** | 多层玻璃叠加时有明确的 z-axis 层次 |
| **色彩吸收** | 玻璃会微妙地吸收背景色调，而非完全中性 |
| **有机圆角** | 使用 continuous corner（连续曲率圆角），非标准 border-radius |

### 2.2 CSS 实现 — 基础 Glassmorphism

```css
/* 基础玻璃面板 */
.liquid-glass {
  background: rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(20px) saturate(180%);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 16px;
}
```

### 2.3 CSS 实现 — 进阶 Liquid Glass（模拟折射 + 边缘光）

```css
/* 液态玻璃 — 完整实现 */
.liquid-glass-advanced {
  position: relative;
  background: rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(24px) saturate(200%) brightness(1.05);
  -webkit-backdrop-filter: blur(24px) saturate(200%) brightness(1.05);
  border-radius: 20px;
  
  /* 边缘高光 — 模拟液体张力 */
  border: 1px solid rgba(255, 255, 255, 0.25);
  box-shadow:
    /* 外部柔和光晕 */
    0 8px 32px rgba(0, 0, 0, 0.08),
    /* 内部顶部高光（液体张力感） */
    inset 0 1px 0 rgba(255, 255, 255, 0.4),
    /* 内部底部微妙阴影 */
    inset 0 -1px 0 rgba(0, 0, 0, 0.05);
  
  /* 过渡动画 */
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

/* 悬停时增强光泽 */
.liquid-glass-advanced:hover {
  background: rgba(255, 255, 255, 0.12);
  box-shadow:
    0 12px 40px rgba(0, 0, 0, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.5),
    inset 0 -1px 0 rgba(0, 0, 0, 0.08);
  transform: translateY(-1px);
}
```

### 2.4 模拟连续曲率圆角（Squircle / Continuous Corner）

Apple 的圆角不是标准 `border-radius`，而是连续曲率（superellipse）。CSS 原生不支持，但可以用 SVG clip-path 或 `paint()` API 模拟：

```css
/* 方案 A：使用较大的 border-radius 近似 */
.squircle-approx {
  border-radius: 22% / 22%;
}

/* 方案 B：使用 SVG clip-path（精确但需要固定尺寸） */
.squircle-clip {
  clip-path: url(#squircle-shape);
}

/* 方案 C：CSS Houdini paint worklet（Chrome 支持） */
/* 需要注册 paint worklet，兼容性有限 */
```

对于聊天应用，推荐方案 A（`border-radius: 18px~24px`），足够接近且兼容性好。

---

## 3. 水珠气泡效果 — Border / Shadow / Highlight CSS 组合

### 3.1 单个水珠/气泡

```css
/* 玻璃上的水珠 — 清晰透彻 */
.water-droplet {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  position: relative;
  
  /* 水珠主体 — 极高透明度 */
  background: radial-gradient(
    circle at 30% 30%,
    rgba(255, 255, 255, 0.6) 0%,
    rgba(255, 255, 255, 0.15) 40%,
    rgba(255, 255, 255, 0.05) 100%
  );
  
  /* 背景模糊 — 折射效果 */
  backdrop-filter: blur(4px) saturate(120%);
  -webkit-backdrop-filter: blur(4px) saturate(120%);
  
  /* 边缘 — 液体表面张力 */
  border: 1px solid rgba(255, 255, 255, 0.35);
  
  /* 阴影组合 — 立体感 */
  box-shadow:
    /* 底部投影（水珠贴在玻璃上的阴影） */
    2px 4px 8px rgba(0, 0, 0, 0.1),
    /* 内部顶部高光（光源反射） */
    inset -2px -2px 6px rgba(255, 255, 255, 0.3),
    /* 内部底部折射光 */
    inset 1px 1px 3px rgba(255, 255, 255, 0.15);
}

/* 水珠上的高光点 */
.water-droplet::before {
  content: '';
  position: absolute;
  top: 15%;
  left: 20%;
  width: 30%;
  height: 25%;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(255, 255, 255, 0.9) 0%,
    rgba(255, 255, 255, 0) 100%
  );
  filter: blur(1px);
}

/* 水珠底部的聚光（折射造成的亮斑） */
.water-droplet::after {
  content: '';
  position: absolute;
  bottom: 8%;
  right: 15%;
  width: 20%;
  height: 15%;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.4);
  filter: blur(2px);
}
```

### 3.2 聊天气泡 — 水珠风格

```css
/* 聊天气泡 — 像玻璃上的水珠 */
.chat-bubble {
  position: relative;
  padding: 12px 16px;
  max-width: 70%;
  
  /* 有机圆角 — 不对称更自然 */
  border-radius: 20px 20px 20px 6px;
  
  /* 水珠般的透明主体 */
  background: linear-gradient(
    135deg,
    rgba(255, 255, 255, 0.25) 0%,
    rgba(255, 255, 255, 0.08) 100%
  );
  
  backdrop-filter: blur(16px) saturate(150%);
  -webkit-backdrop-filter: blur(16px) saturate(150%);
  
  /* 边缘高光 — 表面张力 */
  border: 1px solid rgba(255, 255, 255, 0.3);
  
  /* 立体阴影 */
  box-shadow:
    0 4px 16px rgba(0, 0, 0, 0.06),
    0 1px 3px rgba(0, 0, 0, 0.04),
    inset 0 1px 0 rgba(255, 255, 255, 0.4),
    inset 0 -0.5px 0 rgba(0, 0, 0, 0.05);
}

/* 对方的气泡 — 稍微不同的色调 */
.chat-bubble--other {
  border-radius: 20px 20px 6px 20px;
  background: linear-gradient(
    135deg,
    rgba(255, 255, 255, 0.18) 0%,
    rgba(255, 255, 255, 0.05) 100%
  );
}

/* 自己的气泡 — 带一点品牌色 */
.chat-bubble--self {
  background: linear-gradient(
    135deg,
    rgba(100, 180, 255, 0.2) 0%,
    rgba(100, 180, 255, 0.06) 100%
  );
  border-color: rgba(100, 180, 255, 0.25);
}
```

### 3.3 输入框 — 液态玻璃风格

```css
.liquid-input {
  padding: 12px 20px;
  border-radius: 24px;
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1.5px solid rgba(255, 255, 255, 0.2);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.25),
    inset 0 -1px 0 rgba(0, 0, 0, 0.05),
    0 2px 8px rgba(0, 0, 0, 0.04);
  color: rgba(0, 0, 0, 0.8);
  outline: none;
  transition: all 0.25s ease;
}

.liquid-input:focus {
  border-color: rgba(100, 180, 255, 0.4);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.3),
    0 0 0 3px rgba(100, 180, 255, 0.1),
    0 4px 12px rgba(0, 0, 0, 0.06);
}

.liquid-input::placeholder {
  color: rgba(0, 0, 0, 0.35);
}
```

### 3.4 导航栏 / 工具栏

```css
.liquid-navbar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 100;
  padding: 8px 16px;
  
  background: rgba(255, 255, 255, 0.6);
  backdrop-filter: blur(30px) saturate(180%);
  -webkit-backdrop-filter: blur(30px) saturate(180%);
  
  border-bottom: 0.5px solid rgba(255, 255, 255, 0.3);
  box-shadow:
    0 1px 3px rgba(0, 0, 0, 0.04),
    0 4px 12px rgba(0, 0, 0, 0.02);
}
```

---

## 4. 高透明度下保持可读性的技巧

### 4.1 核心原则

| 技巧 | 说明 |
|------|------|
| **足够的模糊值** | `backdrop-filter: blur()` 至少 12px~20px，让背景内容不干扰文字 |
| **半透明底色** | 即使追求透明，也要有 `rgba(255,255,255, 0.05~0.15)` 的底色 |
| **文字阴影** | 微妙的 `text-shadow` 增加对比度而不破坏美感 |
| **边框分隔** | 半透明边框帮助区分层次 |
| **饱和度增强** | `saturate(150%~200%)` 让模糊背景更鲜明，文字更突出 |

### 4.2 文字可读性 CSS

```css
/* 在高透明背景上的文字 */
.liquid-text {
  color: rgba(0, 0, 0, 0.8);
  /* 极微妙的文字阴影 — 增加对比但不可见 */
  text-shadow: 0 0 1px rgba(255, 255, 255, 0.5);
  /* 或者用更强的方案 */
  /* text-shadow: 0 0.5px 1px rgba(255, 255, 255, 0.8); */
}

/* 暗色模式下 */
.dark .liquid-text {
  color: rgba(255, 255, 255, 0.9);
  text-shadow: 0 0 2px rgba(0, 0, 0, 0.3);
}
```

### 4.3 动态对比度适配

```css
/* 使用 CSS 变量实现主题切换 */
:root {
  --glass-bg: rgba(255, 255, 255, 0.12);
  --glass-border: rgba(255, 255, 255, 0.25);
  --glass-text: rgba(0, 0, 0, 0.8);
  --glass-text-secondary: rgba(0, 0, 0, 0.5);
  --glass-blur: 20px;
  --glass-highlight: rgba(255, 255, 255, 0.4);
}

/* 当背景较暗时自动调整 */
@media (prefers-color-scheme: dark) {
  :root {
    --glass-bg: rgba(255, 255, 255, 0.06);
    --glass-border: rgba(255, 255, 255, 0.12);
    --glass-text: rgba(255, 255, 255, 0.9);
    --glass-text-secondary: rgba(255, 255, 255, 0.55);
    --glass-blur: 24px;
    --glass-highlight: rgba(255, 255, 255, 0.15);
  }
}
```

### 4.4 降级方案（不支持 backdrop-filter 时）

```css
.liquid-glass {
  /* 降级：使用更不透明的背景 */
  background: rgba(255, 255, 255, 0.85);
}

@supports (backdrop-filter: blur(1px)) {
  .liquid-glass {
    /* 支持时：使用高透明 + 模糊 */
    background: rgba(255, 255, 255, 0.12);
    backdrop-filter: blur(20px) saturate(180%);
  }
}
```

### 4.5 性能优化

```css
/* 对频繁滚动的区域减少模糊开销 */
.liquid-glass {
  will-change: backdrop-filter;
  /* 或者在滚动时临时降低模糊 */
  contain: paint;
}

/* 减少重绘：固定位置元素用 transform 提升到 GPU 层 */
.liquid-navbar {
  transform: translateZ(0);
}
```

---

## 5. 配色方案建议

### 5.1 🌊 「清晨露水」— 默认浅色主题

日常感、清新、自然光。

```css
:root[data-theme="morning-dew"] {
  /* 背景 */
  --bg-primary: #f0f4f8;          /* 浅灰蓝 — 像清晨的天空 */
  --bg-gradient: linear-gradient(
    160deg, #e8edf5 0%, #f5f0eb 50%, #edf2f7 100%
  );
  
  /* 玻璃层 */
  --glass-bg: rgba(255, 255, 255, 0.15);
  --glass-border: rgba(255, 255, 255, 0.35);
  --glass-shadow: rgba(100, 120, 150, 0.08);
  
  /* 文字 */
  --text-primary: rgba(30, 40, 60, 0.85);
  --text-secondary: rgba(30, 40, 60, 0.5);
  
  /* 强调色 — 水的蓝 */
  --accent: rgba(80, 160, 240, 0.8);
  --accent-glass: rgba(80, 160, 240, 0.15);
  
  /* 气泡高光 */
  --highlight: rgba(255, 255, 255, 0.5);
  --highlight-edge: rgba(255, 255, 255, 0.3);
}
```

### 5.2 🌙 「月光水面」— 暗色主题

安静、深邃、月光在水面的反射。

```css
:root[data-theme="moonlit-water"] {
  --bg-primary: #0f1419;
  --bg-gradient: linear-gradient(
    160deg, #0d1117 0%, #161b22 50%, #0f1419 100%
  );
  
  --glass-bg: rgba(255, 255, 255, 0.04);
  --glass-border: rgba(255, 255, 255, 0.08);
  --glass-shadow: rgba(0, 0, 0, 0.3);
  
  --text-primary: rgba(230, 237, 243, 0.9);
  --text-secondary: rgba(230, 237, 243, 0.45);
  
  --accent: rgba(100, 180, 255, 0.7);
  --accent-glass: rgba(100, 180, 255, 0.1);
  
  --highlight: rgba(255, 255, 255, 0.12);
  --highlight-edge: rgba(255, 255, 255, 0.06);
}
```

### 5.3 🌸 「雨后花园」— 暖色变体

温暖、柔和、雨后阳光透过水珠。

```css
:root[data-theme="rain-garden"] {
  --bg-primary: #faf5f0;
  --bg-gradient: linear-gradient(
    160deg, #f5ede4 0%, #faf5f0 50%, #f0ece8 100%
  );
  
  --glass-bg: rgba(255, 248, 240, 0.18);
  --glass-border: rgba(255, 240, 220, 0.3);
  --glass-shadow: rgba(160, 120, 80, 0.06);
  
  --text-primary: rgba(60, 40, 20, 0.85);
  --text-secondary: rgba(60, 40, 20, 0.45);
  
  --accent: rgba(220, 140, 100, 0.75);
  --accent-glass: rgba(220, 140, 100, 0.12);
  
  --highlight: rgba(255, 250, 240, 0.5);
  --highlight-edge: rgba(255, 240, 220, 0.3);
}
```

### 5.4 🧊 「冰川蓝」— 冷色变体

纯净、通透、冰面上的水珠。

```css
:root[data-theme="glacier"] {
  --bg-primary: #e8f4f8;
  --bg-gradient: linear-gradient(
    160deg, #dceef5 0%, #e8f4f8 50%, #e0edf5 100%
  );
  
  --glass-bg: rgba(220, 240, 255, 0.15);
  --glass-border: rgba(200, 230, 255, 0.3);
  --glass-shadow: rgba(60, 100, 140, 0.06);
  
  --text-primary: rgba(20, 40, 60, 0.85);
  --text-secondary: rgba(20, 40, 60, 0.45);
  
  --accent: rgba(60, 140, 200, 0.75);
  --accent-glass: rgba(60, 140, 200, 0.12);
  
  --highlight: rgba(230, 245, 255, 0.5);
  --highlight-edge: rgba(200, 235, 255, 0.3);
}
```

---

## 6. 完整组件速查表

### 关键 CSS 属性组合

| 组件 | backdrop-filter | background | border | box-shadow |
|------|----------------|------------|--------|------------|
| 聊天气泡 | `blur(16px) saturate(150%)` | `rgba(255,255,255, 0.08~0.25)` | `1px solid rgba(255,255,255, 0.3)` | 外投影 + inset 顶部高光 |
| 导航栏 | `blur(30px) saturate(180%)` | `rgba(255,255,255, 0.6)` | `0.5px solid rgba(255,255,255, 0.3)` | 极浅投影 |
| 输入框 | `blur(12px)` | `rgba(255,255,255, 0.1)` | `1.5px solid rgba(255,255,255, 0.2)` | inset 双向高光 |
| 侧边栏 | `blur(24px) saturate(160%)` | `rgba(255,255,255, 0.06)` | `1px solid rgba(255,255,255, 0.1)` | 大范围柔和投影 |
| 弹窗/模态 | `blur(32px) saturate(200%)` | `rgba(255,255,255, 0.15)` | `1px solid rgba(255,255,255, 0.2)` | 多层投影 + 内高光 |

### 水珠效果的三要素

1. **高光点**（`::before` 伪元素）— 模拟光源在水珠表面的反射
2. **边缘高光**（`border` + `inset box-shadow`）— 模拟液体表面张力
3. **底部折射光**（`::after` 伪元素或 `radial-gradient`）— 水珠聚光效果

---

## 7. 参考资源

| 资源 | 链接 | 说明 |
|------|------|------|
| MDN backdrop-filter | https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter | 官方文档 |
| Glass UI 库 | https://ui.glass/ | Glassmorphism CSS 组件库 |
| Glassmorphism Generator | https://hype4.academy/tools/glassmorphism-generator | 在线生成器 |
| Fancy Border Radius | https://9elements.github.io/fancy-border-radius/ | 有机圆角生成器 |
| freeCodeCamp Glassmorphism | https://www.freecodecamp.org/news/glassmorphism-design-effect-with-html-css/ | 入门教程 |
| Can I Use backdrop-filter | https://caniuse.com/css-backdrop-filter | 浏览器兼容性 |
| Apple HIG Materials | https://developer.apple.com/design/human-interface-guidelines/materials | Apple 材质设计指南 |

---

## 8. 实施建议

1. **先做浅色主题**（清晨露水），这是最容易实现且效果最好的
2. **背景很重要** — 液态玻璃效果依赖背景内容，纯色背景上效果会很弱；建议使用渐变或带纹理的背景
3. **模糊值分层** — 不同层级的组件使用不同的 blur 值（导航 30px > 气泡 16px > 按钮 8px）
4. **动画要克制** — 水珠的感觉是安静的，过渡用 `ease` 或 `cubic-bezier(0.4, 0, 0.2, 1)`，时长 200~300ms
5. **测试真实场景** — 在有聊天内容滚动的情况下测试 backdrop-filter 性能，必要时对列表项降级
6. **border-radius 统一** — 全局使用 16px~24px 的圆角，保持一致的「水珠」语言
