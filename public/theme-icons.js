/* chatSD v0.3 — theme-icons.js */
(function () {
  "use strict";
  var C = window.ChatSD;

  // SVG 图标定义
  var icons = {
    // 默认发送箭头
    "default-send": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>',

    // 虎爪 - 握拳（无输入）：爪尖收起的拳状爪子
    "fur-fist": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 14c0-2 1-6 1-8a1.5 1.5 0 0 1 3 0v5"/><path d="M12 11V5.5a1.5 1.5 0 0 1 3 0V11"/><path d="M15 11V7a1.5 1.5 0 0 1 3 0v5"/><path d="M8 14H7a2 2 0 0 0-2 2v0a5 5 0 0 0 5 5h4a5 5 0 0 0 5-5v-2a1.5 1.5 0 0 0-3 0"/><path d="M8 14v-2a1.5 1.5 0 0 0-3 0v4"/></svg>',

    // 虎爪 - 张开（有输入）：爪尖伸出，准备抓取
    "fur-open": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 10V6a1.5 1.5 0 0 1 3 0v1"/><path d="M9 7V4a1.5 1.5 0 0 1 3 0v4"/><path d="M12 8V3a1.5 1.5 0 0 1 3 0v6"/><path d="M15 9V5a1.5 1.5 0 0 1 3 0v7c0 4-3 8-7 8h-1a6 6 0 0 1-6-6v-3a1.5 1.5 0 0 1 3 0v2"/><line x1="6" y1="4" x2="5" y2="2"/><line x1="9" y1="2.5" x2="8.5" y2="0.5"/><line x1="15" y1="1.5" x2="15.5" y2="0"/><line x1="18" y1="3.5" x2="19" y2="1.5"/></svg>',

    // 橡皮擦（无输入）：倾斜的长方形橡皮擦
    "stripe-eraser": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18.5 3.5L22 7l-12.5 12.5L2 22l2.5-7.5L18.5 3.5z"/><line x1="14" y1="6" x2="20" y2="12"/><line x1="7" y1="17" x2="3" y2="21"/><path d="M2 22h6"/></svg>',

    // 铅笔书写（有输入）：倾斜铅笔，笔尖朝下
    "stripe-pencil": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/><line x1="15" y1="5" x2="19" y2="9"/><line x1="2" y1="22" x2="8" y2="22"/></svg>'
  };

  // 铅笔书写动画 CSS（注入一次）
  var styleEl = document.createElement("style");
  styleEl.textContent =
    '@keyframes pencil-write{0%,100%{transform:rotate(-2deg)}50%{transform:rotate(2deg)}}' +
    '[data-theme="stripe-grid"] .send-btn:not(:disabled) svg{animation:pencil-write 0.8s ease-in-out infinite}' +
    '[data-theme="stripe-grid"] .send-btn:disabled svg{animation:none}';
  document.head.appendChild(styleEl);

  function getTheme() {
    return document.body.getAttribute("data-theme") || "";
  }

  function updateSendIcon(hasInput) {
    var sendBtn = document.getElementById("sendBtn");
    if (!sendBtn) return;
    var theme = getTheme();
    var key = "default-send";

    if (theme === "fur-pattern") {
      key = hasInput ? "fur-open" : "fur-fist";
    } else if (theme === "stripe-grid") {
      key = hasInput ? "stripe-pencil" : "stripe-eraser";
    }

    sendBtn.innerHTML = icons[key] || icons["default-send"];
  }

  C.themeIcons = {
    update: updateSendIcon,
    icons: icons
  };
})();
