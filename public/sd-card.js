/* chatSD v0.3 — sd-card.js */
(function () {
  "use strict";

  var C = window.ChatSD;
  var esc = C.utils.esc;
  var scrollToBottom = C.utils.scrollToBottom;
  var state = C.state;

  /**
   * Pending SD cards: when sd:progress arrives before chat:message renders the
   * target bubble, we queue the card here keyed by messageId.  Once addMessage
   * creates the DOM element, it calls sdCard.attachPending(messageId) to flush.
   */
  var pendingCards = {}; // messageId -> [cardElement, ...]

  /**
   * createProgress(cardId, messageId, data)
   * Creates a progress card inside the target AI message's .msg-body.
   * Always inserts into the target message bubble (never standalone).
   * If the target message DOM doesn't exist yet, queues for later attachment.
   */
  function createProgress(cardId, messageId, data) {
    var card = document.createElement("div");
    card.className = "sd-card generating";
    card.dataset.cardId = cardId;
    card.innerHTML =
      '<div class="sd-progress-bar"><div class="sd-progress-fill"></div></div>' +
      '<div class="sd-progress-info">' +
        '<span class="sd-pct">0%</span>' +
        '<span class="sd-step">Step 0/' + (data.totalSteps || "?") + '</span>' +
      '</div>';

    state.sdCards[cardId] = card;

    var container = document.getElementById("messagesContainer");
    var msgBody = null;

    if (messageId) {
      var msgEl = container.querySelector('[data-msg-id="' + messageId + '"] .msg-body');
      if (msgEl) msgBody = msgEl;
    }

    if (!msgBody && !messageId) {
      // No messageId — fallback to last AI message
      var msgs = container.querySelectorAll(".message-ai .msg-body");
      if (msgs.length > 0) msgBody = msgs[msgs.length - 1];
    }

    if (msgBody) {
      var timeEl = msgBody.querySelector(".msg-time");
      msgBody.insertBefore(card, timeEl);
      scrollToBottom();
    } else if (messageId) {
      // Target message not rendered yet — queue for later
      if (!pendingCards[messageId]) pendingCards[messageId] = [];
      pendingCards[messageId].push(card);
    } else {
      container.appendChild(card);
      scrollToBottom();
    }

    return card;
  }

  /**
   * attachPending(messageId) — called by chat-renderer after a message element
   * is added to the DOM.  Flushes any queued SD cards into the bubble.
   */
  function attachPending(messageId) {
    var cards = pendingCards[messageId];
    if (!cards || cards.length === 0) return;
    delete pendingCards[messageId];

    var container = document.getElementById("messagesContainer");
    var msgBody = container.querySelector('[data-msg-id="' + messageId + '"] .msg-body');
    if (!msgBody) return;

    var timeEl = msgBody.querySelector(".msg-time");
    for (var i = 0; i < cards.length; i++) {
      msgBody.insertBefore(cards[i], timeEl);
    }
    scrollToBottom();
  }

  /**
   * updateProgress(cardId, data)
   */
  function updateProgress(cardId, data) {
    var card = state.sdCards[cardId];
    if (!card) {
      // Auto-create if not exists — pass messageId so card lands in the right bubble
      card = createProgress(cardId, data.messageId || null, data);
    }

    var pct = Math.round((data.progress || 0) * 100);
    var fill = card.querySelector(".sd-progress-fill");
    var pctEl = card.querySelector(".sd-pct");
    var stepEl = card.querySelector(".sd-step");
    if (fill) fill.style.width = pct + "%";
    if (pctEl) pctEl.textContent = pct + "%";
    if (stepEl) stepEl.textContent = "Step " + (data.step || 0) + "/" + (data.totalSteps || "?");

    if (data.currentImage) {
      var preview = card.querySelector(".sd-preview-image");
      if (!preview) {
        preview = document.createElement("img");
        preview.className = "sd-preview-image";
        card.insertBefore(preview, card.firstChild);
      }
      preview.src = "data:image/png;base64," + data.currentImage;
    }
    scrollToBottom();
  }

  /**
   * complete(cardId, data) — show final images after 1.2s delay + editable params + regenerate button
   */
  function complete(cardId, data) {
    var card = state.sdCards[cardId];
    var messageId = data.messageId || null;

    if (!card) {
      card = createProgress(cardId, messageId, data);
    }

    // If card is not in DOM yet, force-attach into target message bubble
    if (!card.parentNode) {
      var container = document.getElementById("messagesContainer");
      var msgBody = null;
      if (messageId) {
        msgBody = container.querySelector('[data-msg-id="' + messageId + '"] .msg-body');
      }
      if (!msgBody) {
        var msgs = container.querySelectorAll(".message-ai .msg-body");
        if (msgs.length > 0) msgBody = msgs[msgs.length - 1];
      }
      if (msgBody) {
        var timeEl = msgBody.querySelector(".msg-time");
        msgBody.insertBefore(card, timeEl);
      } else {
        container.appendChild(card);
      }
    }

    // Show 100% progress first
    var fill = card.querySelector(".sd-progress-fill");
    var pctEl = card.querySelector(".sd-pct");
    if (fill) fill.style.width = "100%";
    if (pctEl) pctEl.textContent = "100%";

    // Delay 1.2s before revealing final images
    setTimeout(function () {
      _renderCompleteCard(card, cardId, data);
      scrollToBottom();
    }, 1200);
  }

  /**
   * _renderCompleteCard — internal: render final images + params into card
   */
  function _renderCompleteCard(card, cardId, data) {
    card.className = "sd-card completed";

    // Store full command data for regeneration
    card._sdData = data;

    var html = '<div class="sd-images">';
    var images = data.images || [];
    for (var i = 0; i < images.length; i++) {
      var imgUrl = images[i];
      html += '<div class="sd-image-item" onclick="window.__lightbox(\'' + esc(imgUrl) + '\')">' +
        '<img src="' + esc(imgUrl) + '" alt="SD Output" loading="lazy">' +
        '<div class="sd-image-actions">' +
          '<button class="sd-download-btn" onclick="event.stopPropagation();ChatSD.lightbox.download(\'' + esc(imgUrl) + '\',\'sd-output.png\')" title="下载">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>' +
          '</button>' +
        '</div>' +
      '</div>';
    }
    html += '</div>';

    var p = data.params || {};
    var ap = data.actualParams || {};
    var seed = ap.seed != null ? ap.seed : (p.seed != null ? p.seed : "?");

    html += renderEditableParams(p, ap, cardId, seed);

    card.innerHTML = html;
    scrollToBottom();
  }

  /**
   * renderEditableParams(params, actualParams, cardId, seed)
   */
  function renderEditableParams(p, ap, cardId, seed) {
    var fields = [
      { key: "sampler_name", label: "采样器", type: "text" },
      { key: "scheduler", label: "调度器", type: "text" },
      { key: "steps", label: "步数", type: "number" },
      { key: "width", label: "宽度", type: "number" },
      { key: "height", label: "高度", type: "number" },
      { key: "cfg_scale", label: "CFG", type: "number" },
      { key: "batch_size", label: "批次大小", type: "number" },
      { key: "n_iter", label: "迭代次数", type: "number" },
      { key: "seed", label: "Seed", type: "number" },
      { key: "action", label: "动作", type: "text" }
    ];

    var html = '<details class="sd-params">' +
      '<summary class="sd-params-toggle">' +
        '<svg class="toggle-arrow" width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>' +
        '<span>生成参数</span>' +
        '<span class="seed-badge">seed: ' + esc(String(seed)) + '</span>' +
      '</summary>' +
      '<div class="sd-params-grid" data-card-id="' + esc(cardId) + '">';

    for (var i = 0; i < fields.length; i++) {
      var f = fields[i];
      var val = ap[f.key] != null ? ap[f.key] : (p[f.key] != null ? p[f.key] : "");
      html += '<div class="sd-param">' +
        '<label>' + esc(f.label) + '</label>' +
        '<input class="sd-param-input" data-param="' + f.key + '" type="' + f.type + '" value="' + esc(String(val)) + '">' +
      '</div>';
    }

    html += '</div>' +
      '<div class="sd-params-actions">' +
        '<button class="btn btn-primary btn-sm sd-regenerate-btn" onclick="ChatSD.sdCard.regenerate(\'' + esc(cardId) + '\')">🔄 再来一次</button>' +
      '</div>' +
    '</details>';

    return html;
  }

  /**
   * error(cardId, data)
   */
  function error(cardId, data) {
    var card = state.sdCards[cardId];
    if (!card) {
      card = createProgress(cardId, data.messageId || null, data);
    }
    card.className = "sd-card error";
    card.innerHTML = '<div class="sd-error-msg">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg> ' +
      esc(data.error || "生成失败") +
    '</div>';
  }

  /**
   * regenerate(cardId) — read edited params, build a proper SDCommand, POST /api/regenerate
   */
  function regenerate(cardId) {
    var grid = document.querySelector('.sd-params-grid[data-card-id="' + cardId + '"]');
    if (!grid) return;

    // Get the original SD data stored on the card element
    var card = state.sdCards[cardId];
    var originalParams = (card && card._sdData && card._sdData.params) || {};

    // Read edited values from the param inputs
    var inputs = grid.querySelectorAll(".sd-param-input");
    var overrides = {};
    for (var i = 0; i < inputs.length; i++) {
      var inp = inputs[i];
      var key = inp.dataset.param;
      var val = inp.value;
      if (inp.type === "number") {
        val = parseFloat(val);
        if (isNaN(val)) continue;
      }
      overrides[key] = val;
    }

    // Merge: start from original params, apply user overrides
    var command = {};
    // Copy all original params
    for (var k in originalParams) {
      if (originalParams.hasOwnProperty(k)) command[k] = originalParams[k];
    }
    // Apply overrides from the editable fields
    for (var k2 in overrides) {
      if (overrides.hasOwnProperty(k2)) command[k2] = overrides[k2];
    }

    // Ensure action is set (default to txt2img)
    if (!command.action) command.action = "txt2img";

    // Use -1 seed for random unless user explicitly set one
    if (command.seed === undefined || command.seed === null) command.seed = -1;

    var btn = grid.parentElement.querySelector(".sd-regenerate-btn");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ 生成中..."; }

    console.log("[chatSD] Regenerate command:", JSON.stringify(command));

    fetch("/api/regenerate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command: command, messageId: cardId, conversationId: state.activeConvId })
    }).then(function (res) {
      if (!res.ok) throw new Error("Regenerate failed: " + res.status);
      return res.json();
    }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = "🔄 再来一次"; }
    }).catch(function (err) {
      console.error("[chatSD] Regenerate error:", err);
      if (btn) { btn.disabled = false; btn.textContent = "🔄 再来一次"; }
    });
  }

  C.sdCard = {
    createProgress: createProgress,
    attachPending: attachPending,
    updateProgress: updateProgress,
    complete: complete,
    error: error,
    renderEditableParams: renderEditableParams,
    regenerate: regenerate
  };
})();
