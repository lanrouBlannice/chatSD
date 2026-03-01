/* chatSD v0.4 — ws-client.js
 * WebSocket 客户端：心跳保活 + 快速重连 + 页面可见性感知
 */
(function () {
  "use strict";

  var C = window.ChatSD;
  C.state = C.state || {};

  // === Shared state ===
  var state = C.state;
  state.ws = null;
  state.connected = false;
  state.messages = [];
  state.pendingFiles = [];
  state.sdCards = {};
  state.conversations = [];
  state.activeConvId = null;
  state.settings = null;
  state.activePreset = null;
  state.reconnectTimer = null;
  state.reconnectDelay = 1000;
  state.avatarTarget = null;
  state.currentView = "chat";

  // === 心跳配置 ===
  var HEARTBEAT_INTERVAL = 15000; // 15秒发一次 ping
  var HEARTBEAT_TIMEOUT = 10000;  // 10秒没收到 pong 就认为断了
  var heartbeatTimer = null;
  var heartbeatTimeoutTimer = null;

  // === Message handlers registry ===
  var handlers = {};

  function onMessage(type, fn) {
    if (!handlers[type]) handlers[type] = [];
    handlers[type].push(fn);
  }

  function dispatch(msg) {
    console.log("[chatSD dispatch]", msg.type, "handlers:", handlers[msg.type] ? handlers[msg.type].length : 0);
    var fns = handlers[msg.type];
    if (fns) {
      for (var i = 0; i < fns.length; i++) {
        try { fns[i](msg.data, msg); } catch (e) { console.error("[chatSD] handler error:", e); }
      }
    }
  }

  // === 心跳 ===
  function startHeartbeat() {
    stopHeartbeat();
    heartbeatTimer = setInterval(function () {
      if (state.ws && state.ws.readyState === WebSocket.OPEN) {
        try {
          state.ws.send(JSON.stringify({ type: "ping", timestamp: Date.now() }));
        } catch (e) { /* ignore */ }

        // 设置超时检测
        heartbeatTimeoutTimer = setTimeout(function () {
          console.warn("[chatSD] 心跳超时，强制重连");
          if (state.ws) {
            try { state.ws.close(); } catch (e) { /* ignore */ }
          }
        }, HEARTBEAT_TIMEOUT);
      }
    }, HEARTBEAT_INTERVAL);
  }

  function stopHeartbeat() {
    if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
    if (heartbeatTimeoutTimer) { clearTimeout(heartbeatTimeoutTimer); heartbeatTimeoutTimer = null; }
  }

  function resetHeartbeatTimeout() {
    // 收到任何消息都重置超时（说明连接还活着）
    if (heartbeatTimeoutTimer) {
      clearTimeout(heartbeatTimeoutTimer);
      heartbeatTimeoutTimer = null;
    }
  }

  // === WebSocket ===
  function connect() {
    // 清理旧连接
    if (state.ws) {
      try { state.ws.onclose = null; state.ws.close(); } catch (e) { /* ignore */ }
    }

    var proto = location.protocol === "https:" ? "wss:" : "ws:";
    var url = proto + "//" + location.host + "/ws";
    var ws = new WebSocket(url);
    state.ws = ws;

    ws.onopen = function () {
      state.connected = true;
      state.reconnectDelay = 1000;
      console.log("[chatSD] WebSocket connected");
      startHeartbeat();
    };

    ws.onmessage = function (e) {
      resetHeartbeatTimeout();
      try {
        var msg = JSON.parse(e.data);
        console.log("[chatSD ws]", msg.type, msg.data);
        // 忽略 pong 消息
        if (msg.type === "pong") return;
        dispatch(msg);
      } catch (err) {
        console.error("[chatSD] Bad WS message:", err);
      }
    };

    ws.onclose = function () {
      state.connected = false;
      stopHeartbeat();
      var dot = document.getElementById("sdStatusDot");
      var txt = document.getElementById("sdStatusText");
      if (dot) dot.className = "sd-status-dot";
      if (txt) txt.textContent = "重连中...";
      scheduleReconnect();
    };

    ws.onerror = function () {
      try { ws.close(); } catch (e) { /* ignore */ }
    };
  }

  function scheduleReconnect() {
    if (state.reconnectTimer) return;
    console.log("[chatSD] 将在 " + state.reconnectDelay + "ms 后重连");
    state.reconnectTimer = setTimeout(function () {
      state.reconnectTimer = null;
      connect();
    }, state.reconnectDelay);
    // 指数退避：1s → 1.5s → 2.25s → ... 最大 5s
    state.reconnectDelay = Math.min(state.reconnectDelay * 1.5, 5000);
  }

  function send(type, data) {
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
      state.ws.send(JSON.stringify({ type: type, data: data, timestamp: Date.now() }));
    }
  }

  // === 页面可见性感知 ===
  // 标签页切回来时，如果连接断了就立即重连
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      if (!state.connected || !state.ws || state.ws.readyState !== WebSocket.OPEN) {
        console.log("[chatSD] 标签页恢复可见，立即重连");
        // 清除现有的重连定时器，立即重连
        if (state.reconnectTimer) {
          clearTimeout(state.reconnectTimer);
          state.reconnectTimer = null;
        }
        state.reconnectDelay = 1000;
        connect();
      }
    }
  });

  C.ws = {
    connect: connect,
    send: send,
    onMessage: onMessage
  };
})();
