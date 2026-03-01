/* chatSD v0.3 — chat-renderer.js */
(function () {
  "use strict";

  var C = window.ChatSD;
  var esc = C.utils.esc;
  var renderMarkdown = C.utils.renderMarkdown;
  var formatSize = C.utils.formatSize;
  var getExt = C.utils.getExt;
  var scrollToBottom = C.utils.scrollToBottom;
  var state = C.state;

  function getContainer() {
    return document.getElementById("messagesContainer");
  }

  /**
   * addMessage(data, isHistory)
   */
  function addMessage(data, isHistory) {
    var welcome = document.getElementById("welcomeMessage");
    if (welcome) welcome.style.display = "none";

    var isUser = data.role === "user";
    var div = document.createElement("div");
    div.className = "message message-" + (isUser ? "user" : "ai");
    div.dataset.msgId = data.id || "";
    if (isHistory) div.style.animation = "none";

    var userAvatar = document.getElementById("userAvatar");
    var aiAvatar = document.getElementById("aiAvatar");
    var avatarSrc = isUser
      ? (userAvatar ? userAvatar.src : "")
      : (aiAvatar ? aiAvatar.src : "");

    var html = '<img class="msg-avatar" src="' + esc(avatarSrc) + '" alt="' + (isUser ? "User" : "AI") + '" onerror="this.style.display=\'none\'">';
    html += '<div class="msg-body">';
    html += '<div class="msg-bubble">' + renderMarkdown(data.content || "") + '</div>';
    html += '<div class="msg-actions-wrap"><button class="msg-actions-btn" onclick="ChatSD.chatRenderer._showMsgMenu(event,\'' + esc(data.id || "") + '\')">⋯</button></div>';

    if (data.files && data.files.length) {
      for (var i = 0; i < data.files.length; i++) {
        html += renderFileCard(data.files[i]);
      }
    }

    var time = new Date(data.timestamp || Date.now());
    var hh = String(time.getHours()).padStart(2, "0");
    var mm = String(time.getMinutes()).padStart(2, "0");
    html += '<span class="msg-time">' + hh + ':' + mm + '</span>';
    html += '</div>';

    div.innerHTML = html;
    getContainer().appendChild(div);

    // If history message has sdResult, render completed SD card inside bubble
    if (data.sdResult && !isUser) {
      var msgBody = div.querySelector(".msg-body");
      if (msgBody) {
        var timeEl = msgBody.querySelector(".msg-time");
        var cardEl = document.createElement("div");
        cardEl.className = "sd-card completed";
        var cardId = data.sdResult.cardId || C.utils.generateId();
        state.sdCards[cardId] = cardEl;

        // Store full SD data for regeneration (same as sdCard.complete does)
        cardEl._sdData = data.sdResult;

        // Build card HTML using sdCard.complete logic inline
        var sr = data.sdResult;
        var imgs = sr.images || [];
        var cardHtml = '<div class="sd-images">';
        for (var j = 0; j < imgs.length; j++) {
          cardHtml += '<div class="sd-image-item" onclick="window.__lightbox(\'' + esc(imgs[j]) + '\')">' +
            '<img src="' + esc(imgs[j]) + '" alt="SD Output" loading="lazy">' +
            '<div class="sd-image-actions">' +
              '<button class="sd-download-btn" onclick="event.stopPropagation();ChatSD.lightbox.download(\'' + esc(imgs[j]) + '\',\'sd-output.png\')" title="下载">' +
                '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>' +
              '</button>' +
            '</div>' +
          '</div>';
        }
        cardHtml += '</div>';

        var sp = sr.params || {};
        var sap = sr.actualParams || {};
        var sseed = sap.seed != null ? sap.seed : (sp.seed != null ? sp.seed : "?");
        cardHtml += C.sdCard.renderEditableParams(sp, sap, cardId, sseed);

        cardEl.innerHTML = cardHtml;
        msgBody.insertBefore(cardEl, timeEl);
      }
    }

    // Flush any SD cards that arrived before this message was rendered
    if (!isUser && data.id && C.sdCard && C.sdCard.attachPending) {
      C.sdCard.attachPending(data.id);
    }

    scrollToBottom();
    state.messages.push(data);
  }

  /**
   * renderFileCard(f)
   */
  function renderFileCard(f) {
    var url = f.downloadUrl || f.url || "";
    var name = f.name || "file";
    var mime = f.type || f.mime || "";
    var isImage = mime.startsWith("image/") || /\.(png|jpg|jpeg|gif|webp|bmp)$/i.test(name);
    var isVideo = mime.startsWith("video/") || /\.(mp4|webm|mov)$/i.test(name);

    if (isImage) {
      var thumbUrl = f.thumbUrl || url;
      return '<div class="file-card file-card-image" onclick="window.__lightbox(\'' + esc(url) + '\')">' +
        '<img src="' + esc(thumbUrl) + '" alt="' + esc(name) + '" loading="lazy">' +
        '<div class="file-download-btn" onclick="event.stopPropagation();ChatSD.lightbox.download(\'' + esc(url) + '\',\'' + esc(name) + '\')">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>' +
        '</div>' +
      '</div>';
    }

    if (isVideo) {
      return '<div class="file-card">' +
        '<video src="' + esc(url) + '" controls preload="metadata" style="width:100%;max-height:240px;display:block;border-radius:var(--radius-md) var(--radius-md) 0 0;"></video>' +
        '<div class="file-card-doc">' +
          '<div class="file-info"><span class="file-name">' + esc(name) + '</span><span class="file-meta">' + formatSize(f.size) + '</span></div>' +
          '<a class="file-download-btn" href="' + esc(url) + '" download="' + esc(name) + '" onclick="event.stopPropagation()">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>' +
          '</a>' +
        '</div>' +
      '</div>';
    }

    return '<div class="file-card file-card-doc">' +
      '<div class="file-icon">' +
        '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>' +
      '</div>' +
      '<div class="file-info"><span class="file-name">' + esc(name) + '</span><span class="file-meta">' + getExt(name).toUpperCase() + ' · ' + formatSize(f.size) + '</span></div>' +
      '<a class="file-download-btn" href="' + esc(url) + '" download="' + esc(name) + '">' +
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>' +
      '</a>' +
    '</div>';
  }

  /**
   * removeMessage(id)
   */
  function removeMessage(id) {
    if (!id) return;
    var el = getContainer().querySelector('[data-msg-id="' + id + '"]');
    if (el) {
      el.style.animation = "msg-out 0.2s ease forwards";
      setTimeout(function () { el.remove(); }, 200);
    }
    state.messages = state.messages.filter(function (m) { return m.id !== id; });
  }

  /**
   * clearAll()
   */
  function clearAll() {
    var container = getContainer();
    var welcome = document.getElementById("welcomeMessage");
    container.innerHTML = "";
    if (welcome) {
      container.appendChild(welcome);
      welcome.style.display = "";
    }
    state.messages = [];
    state.sdCards = {};
  }

  // === Message action menu ===
  var activeMsgMenu = null;

  function _showMsgMenu(e, msgId) {
    e.stopPropagation();
    _closeMsgMenu();
    var btn = e.currentTarget;
    btn.classList.add("active");
    var menu = document.createElement("div");
    menu.className = "msg-popup";
    menu.innerHTML =
      '<button onclick="ChatSD.chatRenderer._copyMsg(\'' + esc(msgId) + '\')">' +
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg> 复制' +
      '</button>' +
      '<button class="danger" onclick="ChatSD.chatRenderer._deleteMsg(\'' + esc(msgId) + '\')">' +
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg> 删除' +
      '</button>';
    btn.parentElement.appendChild(menu);
    activeMsgMenu = { menu: menu, btn: btn };
  }

  function _closeMsgMenu() {
    if (activeMsgMenu) {
      activeMsgMenu.menu.remove();
      activeMsgMenu.btn.classList.remove("active");
      activeMsgMenu = null;
    }
  }

  function _copyMsg(msgId) {
    _closeMsgMenu();
    var el = getContainer().querySelector('[data-msg-id="' + msgId + '"] .msg-bubble');
    if (el) {
      navigator.clipboard.writeText(el.textContent || "").catch(function () {});
    }
  }

  function _deleteMsg(msgId) {
    _closeMsgMenu();
    if (!state.activeConvId) return;
    fetch("/api/conversations/" + state.activeConvId + "/messages/" + encodeURIComponent(msgId), { method: "DELETE" }).catch(function () {});
    removeMessage(msgId);
  }

  // Close menu on outside click
  document.addEventListener("click", function (e) {
    if (activeMsgMenu && !activeMsgMenu.menu.contains(e.target) && !e.target.closest(".msg-actions-btn")) {
      _closeMsgMenu();
    }
  });

  C.chatRenderer = {
    addMessage: addMessage,
    removeMessage: removeMessage,
    clearAll: clearAll,
    renderFileCard: renderFileCard,
    _showMsgMenu: _showMsgMenu,
    _closeMsgMenu: _closeMsgMenu,
    _copyMsg: _copyMsg,
    _deleteMsg: _deleteMsg
  };
})();
