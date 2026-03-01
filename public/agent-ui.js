/* chatSD v0.4 — agent-ui.js
 * 智能体思考过程实时展示（折叠气泡）
 */
(function () {
  "use strict";

  var C = window.ChatSD;
  var esc = C.utils.esc;

  // 活跃的 agent phase 追踪: messageId -> { el, phases[] }
  var activeAgents = {};

  /**
   * 创建或获取 agent 思考气泡容器
   */
  function getOrCreateAgentBubble(messageId) {
    if (activeAgents[messageId]) return activeAgents[messageId];

    // 找到对应消息的 msg-body
    var msgEl = document.querySelector('[data-msg-id="' + messageId + '"]');
    if (!msgEl) {
      // 消息还没渲染，找流式消息
      var streamEl = C.streamRenderer && C.streamRenderer.getStreamEl(messageId);
      if (streamEl) msgEl = streamEl;
    }

    var container;
    if (msgEl) {
      var msgBody = msgEl.querySelector(".msg-body");
      if (msgBody) {
        container = document.createElement("div");
        container.className = "agent-thinking-container";
        container.dataset.msgId = messageId;
        // 插入到 msg-bubble 之前
        var bubble = msgBody.querySelector(".msg-bubble");
        if (bubble) {
          msgBody.insertBefore(container, bubble);
        } else {
          msgBody.prepend(container);
        }
      }
    }

    if (!container) {
      // fallback: 在消息容器末尾创建临时容器
      var messagesContainer = document.getElementById("messagesContainer");
      container = document.createElement("div");
      container.className = "agent-thinking-container";
      container.dataset.msgId = messageId;
      messagesContainer.appendChild(container);
    }

    var record = { el: container, phases: [], collapsed: true };
    activeAgents[messageId] = record;

    // 渲染初始折叠结构
    renderAgentBubble(record);
    return record;
  }

  /**
   * 渲染 agent 思考气泡
   */
  function renderAgentBubble(record) {
    var phases = record.phases;
    if (phases.length === 0) return;

    var latest = phases[phases.length - 1];
    var icon = getPhaseIcon(latest.phase);
    var isComplete = latest.phase === "complete";

    var html = '<div class="agent-bubble ' + (isComplete ? "complete" : "active") + '">';
    html += '<div class="agent-bubble-header" onclick="ChatSD.agentUI.toggle(\'' + esc(record.el.dataset.msgId) + '\')">';
    html += '<span class="agent-icon">' + icon + '</span>';
    html += '<span class="agent-summary">' + esc(latest.summary || "思考中...") + '</span>';
    if (!isComplete) {
      html += '<span class="agent-spinner"></span>';
    }
    html += '<span class="agent-toggle">' + (record.collapsed ? "▶" : "▼") + '</span>';
    html += '</div>';

    if (!record.collapsed) {
      html += '<div class="agent-bubble-details">';
      for (var i = 0; i < phases.length; i++) {
        var p = phases[i];
        var pIcon = getPhaseIcon(p.phase);
        var time = new Date(p.timestamp);
        var timeStr = String(time.getHours()).padStart(2, "0") + ":" +
                      String(time.getMinutes()).padStart(2, "0") + ":" +
                      String(time.getSeconds()).padStart(2, "0");
        html += '<div class="agent-phase-item phase-' + esc(p.phase) + '">';
        html += '<span class="phase-icon">' + pIcon + '</span>';
        html += '<span class="phase-text">' + esc(p.summary || p.phase) + '</span>';
        html += '<span class="phase-time">' + timeStr + '</span>';
        html += '</div>';
      }
      html += '</div>';
    }

    html += '</div>';
    record.el.innerHTML = html;
  }

  function getPhaseIcon(phase) {
    switch (phase) {
      case "thinking": return "🧠";
      case "tool_call": return "🔧";
      case "tool_result": return "📋";
      case "generating": return "✍️";
      case "complete": return "✅";
      default: return "⚙️";
    }
  }

  /**
   * 处理 agent:phase 事件
   */
  function handlePhase(data) {
    if (!data || !data.messageId) return;
    var record = getOrCreateAgentBubble(data.messageId);
    record.phases.push({
      phase: data.phase,
      tool: data.tool,
      summary: data.summary,
      timestamp: data.timestamp || Date.now()
    });
    renderAgentBubble(record);

    // 自动滚动
    C.utils.scrollToBottom();
  }

  /**
   * 切换折叠/展开
   */
  function toggle(messageId) {
    var record = activeAgents[messageId];
    if (!record) return;
    record.collapsed = !record.collapsed;
    renderAgentBubble(record);
  }

  /**
   * 清理已完成的 agent 记录
   */
  function cleanup(messageId) {
    if (activeAgents[messageId]) {
      delete activeAgents[messageId];
    }
  }

  // 注册 WS 事件处理
  C.ws.onMessage("agent:phase", function (data) {
    handlePhase(data);
  });

  C.agentUI = {
    handlePhase: handlePhase,
    toggle: toggle,
    cleanup: cleanup
  };
})();
