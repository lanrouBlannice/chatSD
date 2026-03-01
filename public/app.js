/* chatSD v0.3 — app.js (main entry) */
(function () {
  "use strict";

  var C = window.ChatSD;
  var state = C.state;
  var esc = C.utils.esc;
  var scrollToBottom = C.utils.scrollToBottom;
  var $ = C.utils.$;

  // === UA-based mobile detection ===
  var isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  if (isMobile) document.body.classList.add("mobile");

  // === Load & apply settings ===
  C.settings.load();
  C.settings.apply();

  // === DOM refs ===
  var messagesWrapper = $("#messagesWrapper");
  var messageInput = $("#messageInput");
  var sendBtn = $("#sendBtn");
  var attachBtn = $("#attachBtn");
  var fileInput = $("#fileInput");
  var inputFiles = $("#inputFiles");
  var typingIndicator = $("#typingIndicator");
  var sdStatusDot = $("#sdStatusDot");
  var sdStatusText = $("#sdStatusText");
  var headerTitle = $("#headerTitle");
  var sidebarToggle = $("#sidebarToggle");
  var sidebar = $("#sidebar");
  var clearChatBtn = $("#clearChatBtn");
  var navChat = $("#navChat");
  var navSettings = $("#navSettings");
  var viewChat = $("#viewChat");
  var viewSettings = $("#viewSettings");
  var dragDropOverlay = $("#dragDropOverlay");
  var avatarModal = $("#avatarModal");
  var avatarModalClose = $("#avatarModalClose");
  var avatarPreview = $("#avatarPreview");
  var avatarFileInput = $("#avatarFileInput");
  var avatarCancelBtn = $("#avatarCancelBtn");
  var avatarSaveBtn = $("#avatarSaveBtn");

  // === View switching ===
  function switchView(view) {
    state.currentView = view;
    if (view === "chat") {
      viewChat.hidden = false;
      viewSettings.hidden = true;
      navChat.classList.add("active");
      navSettings.classList.remove("active");
    } else {
      viewChat.hidden = true;
      viewSettings.hidden = false;
      navChat.classList.remove("active");
      navSettings.classList.add("active");
    }
    sidebar.classList.remove("open");
  }

  navChat.addEventListener("click", function (e) { e.preventDefault(); switchView("chat"); });
  navSettings.addEventListener("click", function (e) { e.preventDefault(); switchView("settings"); });

  // === Typing indicator ===
  var typingTimeout;
  function showTyping() {
    typingIndicator.classList.add("visible");
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(hideTyping, 15000);
  }
  function hideTyping() {
    typingIndicator.classList.remove("visible");
    clearTimeout(typingTimeout);
  }

  // === WS message handlers ===
  C.ws.onMessage("status:connected", function (data) {
    sdStatusDot.className = "sd-status-dot online";
    sdStatusText.textContent = "在线";
    if (data && data.title) headerTitle.textContent = data.title;
  });

  C.ws.onMessage("conv:created", function (data) {
    if (data && data.id && !state.conversations.find(function (c) { return c.id === data.id; })) {
      state.conversations.push(data);
      C.conversations.render();
    }
  });

  C.ws.onMessage("chat:message", function (data) {
    var existing = document.querySelector('[data-msg-id="' + (data.id || "") + '"]');
    if (existing) {
      // Update existing bubble content (e.g. placeholder -> final)
      if (data.content) {
        var bubble = existing.querySelector(".msg-bubble");
        if (bubble) bubble.innerHTML = C.utils.renderMarkdown(data.content);
      }
      return;
    }
    C.chatRenderer.addMessage(data);
    if (!data.placeholder) hideTyping();
  });

  C.ws.onMessage("chat:update", function (data) {
    if (!data || !data.id) return;
    var el = document.querySelector('[data-msg-id="' + data.id + '"]');
    if (!el) return;
    var bubble = el.querySelector(".msg-bubble");
    if (bubble && data.content) {
      bubble.innerHTML = C.utils.renderMarkdown(data.content);
      C.utils.scrollToBottom();
    }
  });

  C.ws.onMessage("chat:stream", function (data) {
    if (!data) return;
    var msgId = data.messageId;
    if (!msgId) return;

    if (data.type === "stream:token" && data.content) {
      // Start stream if not already active
      if (!C.streamRenderer.isStreaming(msgId)) {
        var msgEl = document.querySelector('[data-msg-id="' + msgId + '"]');
        if (msgEl) C.streamRenderer.startStream(msgEl, msgId);
      }
      C.streamRenderer.appendToken(msgId, data.content);
    } else if (data.type === "stream:end") {
      if (C.streamRenderer.isStreaming(msgId)) {
        C.streamRenderer.endStream(msgId);
      }
    }
  });

  C.ws.onMessage("sd:progress", function (data) {
    console.log("[chatSD debug] sd:progress", JSON.stringify({cardId: data.cardId, messageId: data.messageId, status: data.status}));
    C.sdCard.updateProgress(data.cardId, data);
  });

  C.ws.onMessage("sd:complete", function (data) {
    console.log("[chatSD debug] sd:complete", JSON.stringify({cardId: data.cardId, messageId: data.messageId, images: (data.images||[]).length}));
    console.log("[chatSD debug] sdCards keys:", Object.keys(C.state.sdCards));
    var targetEl = document.querySelector('[data-msg-id="' + (data.messageId || "") + '"]');
    console.log("[chatSD debug] target msg DOM exists:", !!targetEl);
    C.sdCard.complete(data.cardId, data);
  });

  C.ws.onMessage("sd:error", function (data) {
    console.log("[chatSD debug] sd:error", JSON.stringify({cardId: data.cardId, messageId: data.messageId, error: data.error}));
    C.sdCard.error(data.cardId, data);
  });

  C.ws.onMessage("chat:typing", function () {
    showTyping();
  });

  C.ws.onMessage("chat:delete", function (data) {
    C.chatRenderer.removeMessage(data && data.id);
  });

  C.ws.onMessage("chat:clear", function () {
    C.chatRenderer.clearAll();
  });

  // === Send message ===
  function sendMessage() {
    var text = messageInput.value.trim();
    if (!text && !state.pendingFiles.length) return;
    var files = state.pendingFiles.map(function (f) {
      return { id: f.id, url: f.downloadUrl, mime: f.type, name: f.name };
    });
    C.chatRenderer.addMessage({
      id: "user-" + Date.now(), role: "user", content: text,
      timestamp: Date.now(), files: state.pendingFiles
    });
    C.ws.send("chat:message", { content: text, files: files, conversationId: state.activeConvId });
    messageInput.value = "";
    messageInput.style.height = "auto";
    state.pendingFiles = [];
    inputFiles.innerHTML = "";
    sendBtn.disabled = true;
    showTyping();
  }

  function updateSendBtn() {
    sendBtn.disabled = !messageInput.value.trim() && !state.pendingFiles.length;
    // 主题图标切换
    if (C.themeIcons && C.themeIcons.update) {
      C.themeIcons.update(!sendBtn.disabled);
    }
  }

  // === File upload ===
  function uploadFiles(fileList) {
    var _loop = function (i) {
      var file = fileList[i];
      var form = new FormData();
      form.append("file", file);
      fetch("/api/upload", { method: "POST", body: form })
        .then(function (res) {
          if (!res.ok) throw new Error("Upload failed");
          return res.json();
        })
        .then(function (info) {
          state.pendingFiles.push(info);
          renderPendingFiles();
          updateSendBtn();
        })
        .catch(function (err) { console.error("[chatSD] Upload error:", err); });
    };
    for (var i = 0; i < fileList.length; i++) _loop(i);
  }

  function renderPendingFiles() {
    var html = "";
    for (var i = 0; i < state.pendingFiles.length; i++) {
      var f = state.pendingFiles[i];
      var isImage = (f.type || f.mime || "").startsWith("image/") || /\.(png|jpg|jpeg|gif|webp|bmp)$/i.test(f.name);
      var thumbSrc = isImage ? (f.thumbUrl || f.downloadUrl || "") : "";
      html += '<div class="input-file-item">' +
        (thumbSrc ? '<img class="input-file-thumb" src="' + esc(thumbSrc) + '" alt="">' : '') +
        '<span class="input-file-name">' + esc(f.name) + '</span>' +
        '<button class="input-file-remove" onclick="window.__removePending(' + i + ')" aria-label="移除">' +
          '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
        '</button>' +
      '</div>';
    }
    inputFiles.innerHTML = html;
  }

  window.__removePending = function (i) {
    var f = state.pendingFiles[i];
    // Delete from server if it has an id
    if (f && f.id) {
      fetch("/api/files/" + encodeURIComponent(f.id), { method: "DELETE" }).catch(function () {});
    }
    state.pendingFiles.splice(i, 1);
    renderPendingFiles();
    updateSendBtn();
  };

  // === Event listeners ===

  // Send
  sendBtn.addEventListener("click", sendMessage);
  messageInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.ctrlKey) { e.preventDefault(); sendMessage(); }
  });
  messageInput.addEventListener("input", function () {
    messageInput.style.height = "auto";
    messageInput.style.height = Math.min(messageInput.scrollHeight, 120) + "px";
    updateSendBtn();
  });

  // File attach
  attachBtn.addEventListener("click", function () { fileInput.click(); });
  fileInput.addEventListener("change", function () {
    if (fileInput.files.length) uploadFiles(fileInput.files);
    fileInput.value = "";
  });

  // Drag & drop — only trigger for actual file drags, not preset reordering
  var dragCounter = 0;
  function isFileDrag(e) {
    return e.dataTransfer && e.dataTransfer.types && e.dataTransfer.types.indexOf("Files") !== -1;
  }
  document.addEventListener("dragenter", function (e) {
    e.preventDefault();
    if (!isFileDrag(e)) return;
    dragCounter++;
    if (dragCounter === 1) dragDropOverlay.hidden = false;
  });
  document.addEventListener("dragleave", function (e) {
    e.preventDefault();
    if (!isFileDrag(e)) return;
    dragCounter--;
    if (dragCounter <= 0) { dragCounter = 0; dragDropOverlay.hidden = true; }
  });
  document.addEventListener("dragover", function (e) { e.preventDefault(); });
  document.addEventListener("drop", function (e) {
    e.preventDefault();
    dragCounter = 0;
    dragDropOverlay.hidden = true;
    if (isFileDrag(e) && e.dataTransfer.files.length) {
      // Only upload if dropped on chat area or overlay, not on settings/preset area
      var target = e.target;
      var inSettings = false;
      while (target && target !== document.body) {
        if (target.id === "viewSettings" || (target.classList && target.classList.contains("preset-entries"))) {
          inSettings = true;
          break;
        }
        target = target.parentElement;
      }
      if (!inSettings) {
        uploadFiles(e.dataTransfer.files);
      }
    }
  });

  // Sidebar toggle (mobile)
  sidebarToggle.addEventListener("click", function () { sidebar.classList.toggle("open"); });
  document.addEventListener("click", function (e) {
    if (sidebar.classList.contains("open") && !sidebar.contains(e.target) && e.target !== sidebarToggle && !sidebarToggle.contains(e.target)) {
      sidebar.classList.remove("open");
    }
  });

  // ESC key — close lightbox / avatar modal / preset editor
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      var lb = document.getElementById("lightboxOverlay");
      if (lb && !lb.hidden) lb.hidden = true;
      if (avatarModal && !avatarModal.hidden) avatarModal.hidden = true;
      var pe = document.getElementById("presetEditorModal");
      if (pe) pe.remove();
    }
  });

  // New conversation
  var newConvBtn = document.getElementById("newConvBtn");
  if (newConvBtn) newConvBtn.addEventListener("click", function () { C.conversations.create(); });

  // Clear chat (delete current conversation)
  clearChatBtn.addEventListener("click", function () {
    if (!state.activeConvId) return;
    if (!confirm("确定清空当前对话？")) return;
    fetch("/api/conversations/" + state.activeConvId, { method: "DELETE" }).catch(function () {});
    state.conversations = state.conversations.filter(function (c) { return c.id !== state.activeConvId; });
    state.activeConvId = null;
    C.chatRenderer.clearAll();
    C.conversations.render();
    if (state.conversations.length > 0) {
      var latest = state.conversations.sort(function (a, b) { return b.updatedAt - a.updatedAt; })[0];
      C.conversations.switchTo(latest.id);
    }
  });

  // === Avatar upload ===
  document.querySelectorAll(".avatar-wrapper").forEach(function (el) {
    el.addEventListener("click", function () {
      state.avatarTarget = el.dataset.who;
      avatarPreview.innerHTML = "";
      avatarSaveBtn.disabled = true;
      avatarFileInput.value = "";
      avatarModal.hidden = false;
    });
  });
  avatarModalClose.addEventListener("click", function () { avatarModal.hidden = true; });
  avatarCancelBtn.addEventListener("click", function () { avatarModal.hidden = true; });
  avatarFileInput.addEventListener("change", function () {
    var file = avatarFileInput.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
      avatarPreview.innerHTML = '<img src="' + e.target.result + '" alt="Preview">';
      avatarSaveBtn.disabled = false;
    };
    reader.readAsDataURL(file);
  });
  avatarSaveBtn.addEventListener("click", function () {
    var file = avatarFileInput.files[0];
    if (!file || !state.avatarTarget) return;
    var form = new FormData();
    form.append("avatar", file);
    fetch("/api/avatar/" + state.avatarTarget, { method: "POST", body: form })
      .then(function (res) {
        if (res.ok) {
          var img = state.avatarTarget === "ai" ? $("#aiAvatar") : $("#userAvatar");
          img.src = "/api/avatar/" + state.avatarTarget + "?t=" + Date.now();
          avatarModal.hidden = true;
        }
      })
      .catch(function (err) { console.error("[chatSD] Avatar upload error:", err); });
  });

  // === Backward compat globals ===
  window.__showMsgMenu = function (e, msgId) { C.chatRenderer._showMsgMenu(e, msgId); };
  window.__copyMsg = function (msgId) { C.chatRenderer._copyMsg(msgId); };
  window.__deleteMsg = function (msgId) { C.chatRenderer._deleteMsg(msgId); };

  // === Init ===
  C.settings.initUI();
  C.presets.bindEvents();
  C.presets.renderUI();
  C.lightbox.init();
  C.conversations.load();
  if (C.characterUI) C.characterUI.init();
  if (C.personaUI) C.personaUI.init();
  if (C.regexUI) C.regexUI.init();
  if (C.worldInfoUI) C.worldInfoUI.init();
  C.ws.connect();

  C.app = { init: function () {} };
})();
