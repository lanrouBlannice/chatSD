# 🐯 虎皮斑纹主题 — UI/UX 视觉研究报告

> 设计灵魂：二次元风格 + Q版老虎元素装饰 + 可爱花纹
> 不是写实老虎，是萌系、Q弹的老虎元素

---

## 一、配色方案

### 主色板：「暖橘奶糖」

| 角色 | 色值 | 用途 |
|------|------|------|
| 🟠 虎橘 (主色) | `#FF8C42` | 气泡背景、按钮、强调色 |
| 🟠 浅橘 | `#FFB347` | 悬停态、渐变过渡 |
| ⚫ 虎纹黑 | `#3D2B1F` | 斑纹、文字、深色元素 |
| 🟤 巧克力棕 | `#5C3D2E` | 次要文字、边框 |
| 🤍 奶白 | `#FFF8F0` | 主背景、对方气泡 |
| 🩷 腮红粉 | `#FFD4C4` | 装饰、通知徽章 |
| 🟡 奶油黄 | `#FFF3CD` | 高亮、提示背景 |
| 🟢 抹茶绿 (点缀) | `#A8D8A8` | 在线状态、成功提示 |

### CSS 变量定义

```css
:root {
  /* 虎皮主题色 */
  --tiger-orange: #FF8C42;
  --tiger-orange-light: #FFB347;
  --tiger-orange-pale: #FFE0C0;
  --tiger-dark: #3D2B1F;
  --tiger-brown: #5C3D2E;
  --tiger-cream: #FFF8F0;
  --tiger-blush: #FFD4C4;
  --tiger-butter: #FFF3CD;
  --tiger-mint: #A8D8A8;

  /* 语义色 */
  --bg-primary: var(--tiger-cream);
  --bg-bubble-self: var(--tiger-orange);
  --bg-bubble-other: #FFFFFF;
  --text-primary: var(--tiger-dark);
  --text-secondary: var(--tiger-brown);
  --text-on-orange: #FFFFFF;
  --border-soft: rgba(61, 43, 31, 0.1);
  --shadow-warm: rgba(255, 140, 66, 0.2);
}
```

---

## 二、Q版虎纹背景 — 纯 CSS 实现

### 方案 A：圆润斑点虎纹（推荐）

不是写实的锯齿虎纹，而是圆润的、像饼干上的巧克力斑点一样的 Q 版虎纹。

```css
.tiger-pattern-bg {
  background-color: var(--tiger-cream);
  background-image:
    /* 大圆斑 */
    radial-gradient(ellipse 18px 12px at 20% 30%, rgba(61,43,31,0.06) 0%, transparent 100%),
    radial-gradient(ellipse 22px 10px at 65% 15%, rgba(61,43,31,0.05) 0%, transparent 100%),
    radial-gradient(ellipse 15px 20px at 80% 60%, rgba(61,43,31,0.06) 0%, transparent 100%),
    radial-gradient(ellipse 20px 14px at 35% 75%, rgba(61,43,31,0.05) 0%, transparent 100%),
    radial-gradient(ellipse 16px 22px at 50% 45%, rgba(61,43,31,0.04) 0%, transparent 100%);
}
```

### 方案 B：重复条纹虎纹（更规律）

用 `repeating-linear-gradient` 做出柔和的、间距较大的虎纹条纹：

```css
.tiger-stripes-soft {
  background-color: var(--tiger-cream);
  background-image:
    repeating-linear-gradient(
      -45deg,
      transparent,
      transparent 30px,
      rgba(255, 140, 66, 0.06) 30px,
      rgba(255, 140, 66, 0.06) 34px,
      transparent 34px,
      transparent 50px
    ),
    repeating-linear-gradient(
      45deg,
      transparent,
      transparent 40px,
      rgba(61, 43, 31, 0.04) 40px,
      rgba(61, 43, 31, 0.04) 43px,
      transparent 43px,
      transparent 60px
    );
}
```

### 方案 C：SVG 内联虎纹 pattern（最灵活）

```css
.tiger-pattern-svg {
  background-color: var(--tiger-cream);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cellipse cx='30' cy='25' rx='12' ry='6' fill='%233D2B1F' opacity='0.05' transform='rotate(-30 30 25)'/%3E%3Cellipse cx='80' cy='50' rx='10' ry='5' fill='%233D2B1F' opacity='0.04' transform='rotate(20 80 50)'/%3E%3Cellipse cx='50' cy='85' rx='14' ry='5' fill='%233D2B1F' opacity='0.05' transform='rotate(-15 50 85)'/%3E%3Cellipse cx='100' cy='100' rx='8' ry='4' fill='%233D2B1F' opacity='0.03' transform='rotate(40 100 100)'/%3E%3C/svg%3E");
  background-repeat: repeat;
  background-size: 120px 120px;
}
```

---

## 三、Q版老虎装饰元素 — 内联 SVG

### 🐾 虎爪印

```html
<svg class="tiger-paw" width="24" height="24" viewBox="0 0 24 24" fill="none">
  <!-- 主掌垫 -->
  <ellipse cx="12" cy="16" rx="5" ry="4" fill="#FF8C42"/>
  <!-- 四个趾垫 -->
  <circle cx="7" cy="10" r="2.5" fill="#FF8C42"/>
  <circle cx="10.5" cy="8" r="2.2" fill="#FF8C42"/>
  <circle cx="13.5" cy="8" r="2.2" fill="#FF8C42"/>
  <circle cx="17" cy="10" r="2.5" fill="#FF8C42"/>
</svg>
```

### 🐯 Q版虎耳朵（用于头像装饰/标题装饰）

```html
<svg class="tiger-ears" width="80" height="40" viewBox="0 0 80 40" fill="none">
  <!-- 左耳外 -->
  <path d="M5 38 Q8 5 25 12 Q18 25 15 38Z" fill="#FF8C42"/>
  <!-- 左耳内 -->
  <path d="M10 34 Q12 12 22 16 Q17 24 15 34Z" fill="#FFD4C4"/>
  <!-- 右耳外 -->
  <path d="M75 38 Q72 5 55 12 Q62 25 65 38Z" fill="#FF8C42"/>
  <!-- 右耳内 -->
  <path d="M70 34 Q68 12 58 16 Q63 24 65 34Z" fill="#FFD4C4"/>
</svg>
```

### 🐯 Q版虎脸 Emoji（用于空状态/加载页）

```html
<svg class="tiger-face-cute" width="64" height="64" viewBox="0 0 64 64" fill="none">
  <!-- 脸 -->
  <circle cx="32" cy="36" r="24" fill="#FFB347"/>
  <!-- 耳朵 -->
  <circle cx="12" cy="16" r="10" fill="#FF8C42"/>
  <circle cx="12" cy="16" r="6" fill="#FFD4C4"/>
  <circle cx="52" cy="16" r="10" fill="#FF8C42"/>
  <circle cx="52" cy="16" r="6" fill="#FFD4C4"/>
  <!-- 虎纹 -->
  <path d="M20 28 Q22 24 24 28" stroke="#3D2B1F" stroke-width="2" stroke-linecap="round" fill="none"/>
  <path d="M28 22 Q30 18 32 22" stroke="#3D2B1F" stroke-width="2" stroke-linecap="round" fill="none"/>
  <path d="M40 28 Q42 24 44 28" stroke="#3D2B1F" stroke-width="2" stroke-linecap="round" fill="none"/>
  <path d="M32 22 Q34 18 36 22" stroke="#3D2B1F" stroke-width="2" stroke-linecap="round" fill="none"/>
  <!-- 眼睛 -->
  <circle cx="24" cy="36" r="3" fill="#3D2B1F"/>
  <circle cx="25" cy="35" r="1" fill="white"/>
  <circle cx="40" cy="36" r="3" fill="#3D2B1F"/>
  <circle cx="41" cy="35" r="1" fill="white"/>
  <!-- 鼻子 -->
  <ellipse cx="32" cy="42" rx="3" ry="2" fill="#FF8C42"/>
  <!-- 嘴 -->
  <path d="M28 45 Q32 49 36 45" stroke="#3D2B1F" stroke-width="1.5" stroke-linecap="round" fill="none"/>
  <!-- 胡须 -->
  <line x1="8" y1="38" x2="18" y2="40" stroke="#3D2B1F" stroke-width="1" opacity="0.5"/>
  <line x1="8" y1="42" x2="18" y2="42" stroke="#3D2B1F" stroke-width="1" opacity="0.5"/>
  <line x1="46" y1="40" x2="56" y2="38" stroke="#3D2B1F" stroke-width="1" opacity="0.5"/>
  <line x1="46" y1="42" x2="56" y2="42" stroke="#3D2B1F" stroke-width="1" opacity="0.5"/>
</svg>
```

### 🐯 虎尾巴（用于侧边栏/分隔线装饰）

```html
<svg class="tiger-tail" width="120" height="40" viewBox="0 0 120 40" fill="none">
  <path d="M0 20 Q20 5 40 20 Q60 35 80 20 Q100 5 120 15"
        stroke="#FF8C42" stroke-width="6" stroke-linecap="round" fill="none"/>
  <!-- 虎纹条纹 -->
  <path d="M25 12 Q28 18 25 22" stroke="#3D2B1F" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  <path d="M50 25 Q53 31 50 35" stroke="#3D2B1F" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  <path d="M75 10 Q78 16 75 20" stroke="#3D2B1F" stroke-width="2.5" stroke-linecap="round" fill="none"/>
  <path d="M100 12 Q103 18 100 22" stroke="#3D2B1F" stroke-width="2.5" stroke-linecap="round" fill="none"/>
</svg>
```

---

## 四、外部素材资源

### SVGRepo — 免费开源 SVG（MIT / PD License）

以下素材均来自 SVGRepo，可免费商用。

#### 🐯 老虎相关

| 素材名 | 风格 | 许可 | 直链 |
|--------|------|------|------|
| Tiger Face (Emoji风) | Multicolor | MIT | `https://www.svgrepo.com/download/402808/tiger-face.svg` |
| Tiger Face (Emoji Mono) | Mono | MIT | `https://www.svgrepo.com/download/404230/tiger-face.svg` |
| Tiger (卡通全身) | Multicolor | CC0 | `https://www.svgrepo.com/download/500104/tiger.svg` |
| Tiger (圆润卡通) | Multicolor | CC0 | `https://www.svgrepo.com/download/493810/tiger.svg` |
| Tiger (Q版插画) | Multicolor | CC0 | `https://www.svgrepo.com/download/436043/tiger.svg` |
| Tiger Face (表情包风) | Multicolor | CC0 | `https://www.svgrepo.com/download/407625/tiger-face.svg` |
| Tiger (可爱简笔) | Multicolor | CC0 | `https://www.svgrepo.com/download/289065/tiger.svg` |
| Tiger (胖虎) | Multicolor | CC0 | `https://www.svgrepo.com/download/232666/tiger.svg` |
| Tiger (萌系) | Multicolor | CC0 | `https://www.svgrepo.com/download/191411/tiger.svg` |
| Tiger (圆脸虎) | Multicolor | CC0 | `https://www.svgrepo.com/download/120865/tiger.svg` |
| Tiger (简约虎) | Multicolor | CC0 | `https://www.svgrepo.com/download/81627/tiger.svg` |
| Tiger (坐姿虎) | Multicolor | CC0 | `https://www.svgrepo.com/download/46187/tiger.svg` |
| Tiger Illustration 2 | Mono | PD | `https://www.svgrepo.com/download/481472/tiger-illustration-2.svg` |
| Tiger Face Dark | Mono | MIT | `https://www.svgrepo.com/download/328009/tiger-face-dark.svg` |
| Tiger Face Light | Mono | MIT | `https://www.svgrepo.com/download/328003/tiger-face-light.svg` |
| Animal Tiger Tigers | Multicolor | CC0 | `https://www.svgrepo.com/download/429756/animal-tiger-tigers.svg` |

#### 🐾 爪印相关

| 素材名 | 风格 | 直链 |
|--------|------|------|
| Paw (实心) | Filled | `https://www.svgrepo.com/download/535556/paw.svg` |
| Paw Print (经典) | Outlined | `https://www.svgrepo.com/download/170504/paw-print.svg` |
| Paw Heart (爱心爪) | Filled | `https://www.svgrepo.com/download/321202/paw-heart.svg` |
| Paw Prints (多爪印) | Multicolor | `https://www.svgrepo.com/download/406851/paw-prints.svg` |
| Paw Print Fill | Filled | `https://www.svgrepo.com/download/364732/paw-print-fill.svg` |
| Paw Print Bold | Bold | `https://www.svgrepo.com/download/362941/paw-print-bold.svg` |
| Paw Footprint | Filled | `https://www.svgrepo.com/download/143628/paw-footprint.svg` |
| Badge Cat Paw | Multicolor | `https://www.svgrepo.com/download/419072/badge-cat-paw.svg` |

### 推荐搜索页面（需浏览器访问）

- SVGRepo 老虎彩色: `https://www.svgrepo.com/vectors/tiger/multicolor/`
- SVGRepo 爪印: `https://www.svgrepo.com/vectors/paw/`
- Pixabay 卡通虎: `https://pixabay.com/vectors/search/cute%20tiger%20cartoon/`
- Flaticon 可爱老虎: `https://www.flaticon.com/search?word=cute+tiger`

---

## 五、气泡样式 — Q弹动画

### 基础气泡

```css
.chat-bubble {
  max-width: 70%;
  padding: 12px 16px;
  border-radius: 18px;
  position: relative;
  animation: bubble-pop 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
  box-shadow: 0 2px 8px var(--shadow-warm);
  font-size: 15px;
  line-height: 1.6;
  word-break: break-word;
}

/* 自己的消息 — 虎橘色 */
.chat-bubble--self {
  background: linear-gradient(135deg, var(--tiger-orange), var(--tiger-orange-light));
  color: var(--text-on-orange);
  border-bottom-right-radius: 4px;
  margin-left: auto;
}

/* 对方的消息 — 白色 */
.chat-bubble--other {
  background: var(--bg-bubble-other);
  color: var(--text-primary);
  border-bottom-left-radius: 4px;
  border: 1px solid var(--border-soft);
}
```

### Q弹入场动画

```css
@keyframes bubble-pop {
  0% {
    opacity: 0;
    transform: scale(0.6) translateY(10px);
  }
  50% {
    transform: scale(1.05) translateY(-2px);
  }
  100% {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}

/* 按压反馈 — 果冻效果 */
.chat-bubble:active {
  animation: jelly 0.4s ease;
}

@keyframes jelly {
  0% { transform: scale(1); }
  25% { transform: scale(0.95, 1.05); }
  50% { transform: scale(1.05, 0.95); }
  75% { transform: scale(0.98, 1.02); }
  100% { transform: scale(1); }
}
```

### 虎爪印装饰气泡尾巴

```css
.chat-bubble--self::after {
  content: '';
  position: absolute;
  bottom: 0;
  right: -6px;
  width: 16px;
  height: 16px;
  background: var(--tiger-orange-light);
  border-radius: 0 0 0 12px;
  clip-path: polygon(0 0, 100% 0, 0 100%);
}
```

---

## 六、字体与排版建议

### 推荐字体栈

```css
/* 中文优先 — 圆润可爱风 */
.tiger-theme {
  font-family:
    "Noto Sans SC",        /* Google 免费，圆润 */
    "PingFang SC",         /* macOS/iOS 内置 */
    "Microsoft YaHei UI",  /* Windows 内置 */
    "Hiragino Sans GB",    /* macOS 备选 */
    sans-serif;
}

/* 标题/装饰文字 — 更可爱 */
.tiger-theme-title {
  font-family:
    "ZCOOL KuaiLe",        /* Google Fonts 免费，Q弹手写风 */
    "Noto Sans SC",
    sans-serif;
}

/* 英文/数字 — 圆润 */
.tiger-theme-en {
  font-family:
    "Nunito",              /* Google Fonts 免费，圆润 */
    "Quicksand",           /* 备选，也很圆 */
    sans-serif;
}
```

### Google Fonts 引入

```html
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@300;400;500;700&family=ZCOOL+KuaiLe&family=Nunito:wght@400;600;700&display=swap" rel="stylesheet">
```

### 排版规范

```css
.tiger-theme {
  /* 正文 */
  font-size: 15px;
  line-height: 1.7;
  letter-spacing: 0.02em;

  /* 标题 */
  --heading-weight: 700;
  --heading-spacing: 0.04em;
}

/* 时间戳 */
.chat-timestamp {
  font-size: 11px;
  color: var(--tiger-brown);
  opacity: 0.6;
  font-weight: 300;
}

/* 用户名 */
.chat-username {
  font-size: 13px;
  font-weight: 600;
  color: var(--tiger-orange);
}
```

---

## 七、特殊 UI 组件

### 虎爪印加载动画

```css
.tiger-loading {
  display: flex;
  gap: 8px;
  padding: 12px 20px;
}

.tiger-loading .paw {
  width: 12px;
  height: 12px;
  background: var(--tiger-orange);
  border-radius: 50%;
  animation: paw-bounce 1.4s ease-in-out infinite;
}

.tiger-loading .paw:nth-child(2) { animation-delay: 0.2s; }
.tiger-loading .paw:nth-child(3) { animation-delay: 0.4s; }

@keyframes paw-bounce {
  0%, 80%, 100% {
    transform: scale(0.6);
    opacity: 0.4;
  }
  40% {
    transform: scale(1);
    opacity: 1;
  }
}
```

### 虎纹分隔线

```css
.tiger-divider {
  height: 3px;
  border: none;
  background: repeating-linear-gradient(
    90deg,
    var(--tiger-orange) 0px,
    var(--tiger-orange) 12px,
    var(--tiger-dark) 12px,
    var(--tiger-dark) 16px,
    var(--tiger-orange) 16px,
    var(--tiger-orange) 28px,
    transparent 28px,
    transparent 36px
  );
  border-radius: 2px;
  opacity: 0.3;
  margin: 16px 0;
}
```

### 虎耳朵头像框

```css
.avatar-tiger {
  position: relative;
  display: inline-block;
}

.avatar-tiger img {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 2px solid var(--tiger-orange);
}

.avatar-tiger::before,
.avatar-tiger::after {
  content: '';
  position: absolute;
  top: -8px;
  width: 16px;
  height: 16px;
  background: var(--tiger-orange);
  border-radius: 50% 50% 50% 0;
}

.avatar-tiger::before {
  left: 2px;
  transform: rotate(-30deg);
}

.avatar-tiger::after {
  right: 2px;
  transform: rotate(30deg);
  border-radius: 50% 50% 0 50%;
}
```

### 输入框样式

```css
.chat-input-tiger {
  background: var(--tiger-cream);
  border: 2px solid var(--tiger-orange-pale);
  border-radius: 24px;
  padding: 12px 20px;
  font-size: 15px;
  color: var(--text-primary);
  transition: all 0.3s ease;
  outline: none;
}

.chat-input-tiger:focus {
  border-color: var(--tiger-orange);
  box-shadow: 0 0 0 4px rgba(255, 140, 66, 0.15);
}

.chat-input-tiger::placeholder {
  color: var(--tiger-brown);
  opacity: 0.4;
}
```

---

## 八、完整页面背景组合

### 推荐方案：虎纹 + 爪印散落

```css
.chat-container {
  background-color: var(--tiger-cream);
  background-image:
    /* 散落的爪印（用 SVG 内联） */
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cellipse cx='12' cy='16' rx='5' ry='4' fill='%23FF8C42' opacity='0.06'/%3E%3Ccircle cx='7' cy='10' r='2.5' fill='%23FF8C42' opacity='0.06'/%3E%3Ccircle cx='10.5' cy='8' r='2.2' fill='%23FF8C42' opacity='0.06'/%3E%3Ccircle cx='13.5' cy='8' r='2.2' fill='%23FF8C42' opacity='0.06'/%3E%3Ccircle cx='17' cy='10' r='2.5' fill='%23FF8C42' opacity='0.06'/%3E%3C/svg%3E"),
    /* 柔和虎纹条 */
    repeating-linear-gradient(
      -45deg,
      transparent,
      transparent 40px,
      rgba(61, 43, 31, 0.02) 40px,
      rgba(61, 43, 31, 0.02) 43px,
      transparent 43px,
      transparent 60px
    );
  background-size: 200px 200px, auto;
}
```

---

## 九、设计原则总结

1. **圆润 > 锐利** — 所有圆角至少 12px，气泡 18px，按钮 24px
2. **透明度控制** — 背景装饰元素 opacity 控制在 0.03-0.08，不抢内容
3. **暖色为主** — 橘+奶白+棕 占 90%，黑色只用于文字和极少装饰
4. **动画克制** — 入场动画 0.3s 内完成，不做持续动画（省电+不晃眼）
5. **Q版不幼稚** — 装饰元素点到为止，不要满屏都是老虎，留白很重要
6. **可访问性** — 橘色上的白字对比度需 ≥ 4.5:1，深橘 `#E07030` 备选
7. **外部素材优先用 SVG** — 矢量无损缩放，文件小，可改色

---

## 十、实施优先级

| 优先级 | 组件 | 方案 |
|--------|------|------|
| P0 | 配色变量 | CSS 变量系统 |
| P0 | 气泡样式 | 渐变橘 + 白色 + Q弹动画 |
| P0 | 字体 | Noto Sans SC + Nunito |
| P1 | 背景虎纹 | 方案 C (SVG pattern) |
| P1 | 输入框 | 圆角 + 橘色聚焦 |
| P2 | 虎爪印加载 | CSS 动画 |
| P2 | 头像虎耳朵 | CSS 伪元素 |
| P3 | 虎脸空状态 | 内联 SVG |
| P3 | 虎尾巴分隔线 | 内联 SVG |
| P3 | 外部 SVG 素材 | SVGRepo 下载集成 |
