/* chatSD v0.3 — utils.js */
(function () {
  "use strict";

  window.ChatSD = window.ChatSD || {};

  function esc(s) {
    var d = document.createElement("div");
    d.textContent = s;
    return d.innerHTML;
  }

  function renderMarkdown(text) {
    return text
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/```([\s\S]*?)```/g, function (_, code) {
        return '<pre><code>' + code.trim() + '</code></pre>';
      })
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      .replace(/\n/g, "<br>");
  }

  function formatSize(bytes) {
    if (!bytes) return "";
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  }

  function getExt(name) {
    var i = name.lastIndexOf(".");
    return i > 0 ? name.slice(i + 1) : "";
  }

  function scrollToBottom() {
    var w = document.getElementById("messagesWrapper");
    if (w) requestAnimationFrame(function () { w.scrollTop = w.scrollHeight; });
  }

  function generateId() {
    return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  }

  var $ = function (s) { return document.querySelector(s); };

  window.ChatSD.utils = {
    esc: esc,
    renderMarkdown: renderMarkdown,
    formatSize: formatSize,
    getExt: getExt,
    scrollToBottom: scrollToBottom,
    generateId: generateId,
    $: $
  };
})();
