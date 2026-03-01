/* chatSD v0.3 — conversations-ui.js */
(function () {
  "use strict";

  var C = window.ChatSD;
  var esc = C.utils.esc;
  var scrollToBottom = C.utils.scrollToBottom;
  var state = C.state;

  /**
   * load() — fetch conversation list from server
   */
  function load() {
    return fetch("/api/conversations")
      .then(function (res) { return res.json(); })
      .then(function (list) {
        state.conversations = list || [];
        render();
        if (state.conversations.length > 0) {
          var latest = state.conversations.sort(function (a, b) { return b.updatedAt - a.updatedAt; })[0];
          return switchTo(latest.id);
        }
      })
      .catch(function () { state.conversations = []; render(); });
  }

  /**
   * render() — render sidebar conversation list
   */
  function render() {
    var list = document.getElementById("conversationList");
    if (!list) return;

    var sorted = state.conversations.slice().sort(function (a, b) { return b.updatedAt - a.updatedAt; });
    var html = "";
    for (var i = 0; i < sorted.length; i++) {
      var c = sorted[i];
      html += '<div class="conv-item ' + (c.id === state.activeConvId ? "active" : "") + '" data-id="' + esc(c.id) + '">' +
        '<span class="conv-item-title">' + esc(c.title) + '</span>' +
        '<button class="conv-item-delete" onclick="event.stopPropagation();ChatSD.conversations.delete(\'' + esc(c.id) + '\')" title="删除">' +
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
        '</button>' +
      '</div>';
    }
    list.innerHTML = html;

    // Bind click events
    var items = list.querySelectorAll(".conv-item");
    for (var j = 0; j < items.length; j++) {
      (function (el) {
        el.addEventListener("click", function () {
          switchTo(el.dataset.id);
        });
      })(items[j]);
    }
  }

  /**
   * create() — create new conversation
   */
  function create() {
    return fetch("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    })
      .then(function (res) { return res.json(); })
      .then(function (conv) {
        state.conversations.push(conv);
        return switchTo(conv.id);
      })
      .catch(function (err) { console.error("[chatSD] Create conv failed:", err); });
  }

  /**
   * switchTo(convId) — switch active conversation
   */
  function switchTo(convId) {
    state.activeConvId = convId;
    C.chatRenderer.clearAll();
    render();

    // 自动切换到聊天视图
    var viewChat = document.getElementById("viewChat");
    var viewSettings = document.getElementById("viewSettings");
    var navChat = document.getElementById("navChat");
    var navSettings = document.getElementById("navSettings");
    if (viewChat && viewSettings) {
      viewChat.hidden = false;
      viewSettings.hidden = true;
      if (navChat) navChat.classList.add("active");
      if (navSettings) navSettings.classList.remove("active");
      state.currentView = "chat";
    }
    // 移动端关闭侧边栏
    var sidebar = document.getElementById("sidebar");
    if (sidebar) sidebar.classList.remove("open");

    return fetch("/api/conversations/" + convId + "/messages")
      .then(function (res) { return res.json(); })
      .then(function (msgs) {
        for (var i = 0; i < msgs.length; i++) {
          C.chatRenderer.addMessage(msgs[i], true);
        }
        scrollToBottom();
      })
      .catch(function (err) { console.error("[chatSD] Load conv messages failed:", err); });
  }

  /**
   * del(convId) — delete conversation
   */
  function del(convId) {
    if (!confirm("确定删除这个对话？")) return;
    fetch("/api/conversations/" + convId, { method: "DELETE" }).catch(function () {});
    state.conversations = state.conversations.filter(function (c) { return c.id !== convId; });
    if (state.activeConvId === convId) {
      state.activeConvId = null;
      C.chatRenderer.clearAll();
      if (state.conversations.length > 0) {
        var latest = state.conversations.sort(function (a, b) { return b.updatedAt - a.updatedAt; })[0];
        switchTo(latest.id);
      }
    }
    render();
  }

  // Keep window.__deleteConv for backward compat
  window.__deleteConv = function (id) { del(id); };

  C.conversations = {
    load: load,
    create: create,
    switchTo: switchTo,
    "delete": del,
    render: render
  };
})();
