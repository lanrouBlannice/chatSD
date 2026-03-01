/* chatSD v0.3 — preset-ui.js (server-backed, smooth drag) */
(function () {
  "use strict";

  var C = window.ChatSD;
  var esc = C.utils.esc;
  var state = C.state;

  var presetList = [];
  var activeFilename = localStorage.getItem("chatsd-active-preset-file") || "default.json";

  function setActiveFile(f) {
    activeFilename = f || "default.json";
    localStorage.setItem("chatsd-active-preset-file", activeFilename);
  }

  // === Server API ===

  function fetchPresets(cb) {
    fetch("/api/presets").then(function (r) { return r.json(); }).then(function (list) {
      presetList = list || [];
      if (cb) cb(presetList);
    }).catch(function (e) { console.error("[preset] fetch error:", e); });
  }

  function savePresetToServer(filename, preset, cb) {
    fetch("/api/presets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename: filename, preset: preset })
    }).then(function (r) { if (cb) cb(r.ok); }).catch(function () { if (cb) cb(false); });
  }

  function updatePresetOnServer(filename, preset, cb) {
    fetch("/api/presets/" + encodeURIComponent(filename), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(preset)
    }).then(function (r) { if (cb) cb(r.ok); }).catch(function () { if (cb) cb(false); });
  }

  function deletePresetOnServer(filename, cb) {
    fetch("/api/presets/" + encodeURIComponent(filename), { method: "DELETE" })
      .then(function (r) { if (cb) cb(r.ok); }).catch(function () { if (cb) cb(false); });
  }

  // === Helpers ===

  function findPreset(filename) {
    for (var i = 0; i < presetList.length; i++) {
      if (presetList[i].filename === filename) return presetList[i].preset;
    }
    return null;
  }

  function getActivePreset() { return findPreset(activeFilename); }

  // === Export / Import ===

  function exportPreset() {
    var preset = getActivePreset();
    if (!preset) return;
    var blob = new Blob([JSON.stringify(preset, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = (preset.name || "preset") + ".json";
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 200);
  }

  function importPreset(cb) {
    var input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.addEventListener("change", function () {
      var file = input.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (e) {
        try {
          var data = JSON.parse(e.target.result);
          if (!data.name || !data.entries) {
            alert("无效的预设文件：缺少 name 或 entries 字段");
            return;
          }
          var filename = data.name.replace(/[^a-zA-Z0-9\u4e00-\u9fff_-]/g, "_") + ".json";
          savePresetToServer(filename, data, function (ok) {
            if (ok) {
              setActiveFile(filename);
              fetchPresets(function () { renderUI(); });
              if (cb) cb(filename);
            } else { alert("导入失败"); }
          });
        } catch (err) { alert("JSON 解析失败：" + err.message); }
      };
      reader.readAsText(file);
    });
    input.click();
  }

  // === Smooth Drag & Drop ===

  var dragState = {
    dragging: false,
    dragEl: null,
    dragIdx: -1,
    placeholder: null,
    startY: 0,
    offsetY: 0,
    items: [],
    container: null
  };

  function initSmoothDrag(container) {
    container.addEventListener("pointerdown", onPointerDown);
  }

  function onPointerDown(e) {
    var handle = e.target.closest(".preset-entry-drag");
    if (!handle) return;
    var entry = handle.closest(".preset-entry");
    if (!entry) return;

    e.preventDefault();
    var container = entry.parentElement;
    var rect = entry.getBoundingClientRect();
    var containerRect = container.getBoundingClientRect();

    dragState.dragging = true;
    dragState.container = container;
    dragState.dragIdx = parseInt(entry.dataset.idx);
    dragState.startY = e.clientY;
    dragState.offsetY = e.clientY - rect.top;

    // 收集所有条目的位置
    var items = container.querySelectorAll(".preset-entry");
    dragState.items = [];
    for (var i = 0; i < items.length; i++) {
      var r = items[i].getBoundingClientRect();
      dragState.items.push({ el: items[i], top: r.top, height: r.height, midY: r.top + r.height / 2 });
    }

    // 创建拖拽元素的克隆
    dragState.dragEl = entry.cloneNode(true);
    dragState.dragEl.classList.add("preset-entry-dragging");
    dragState.dragEl.style.position = "fixed";
    dragState.dragEl.style.left = rect.left + "px";
    dragState.dragEl.style.top = rect.top + "px";
    dragState.dragEl.style.width = rect.width + "px";
    dragState.dragEl.style.zIndex = "9999";
    dragState.dragEl.style.pointerEvents = "none";
    dragState.dragEl.style.transition = "none";
    dragState.dragEl.style.boxShadow = "0 8px 32px rgba(0,0,0,0.3)";
    dragState.dragEl.style.opacity = "0.95";
    document.body.appendChild(dragState.dragEl);

    // 原位置留占位符
    entry.style.opacity = "0.2";
    entry.style.transition = "opacity 0.15s";
    dragState.placeholder = entry;

    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onPointerUp);
  }

  function onPointerMove(e) {
    if (!dragState.dragging || !dragState.dragEl) return;
    e.preventDefault();

    var newTop = e.clientY - dragState.offsetY;
    dragState.dragEl.style.top = newTop + "px";

    // 找到当前悬停位置对应的目标索引
    var targetIdx = dragState.dragIdx;
    for (var i = 0; i < dragState.items.length; i++) {
      if (i === dragState.dragIdx) continue;
      var item = dragState.items[i];
      if (e.clientY < item.midY && i < dragState.dragIdx) {
        targetIdx = i;
        break;
      }
      if (e.clientY > item.midY && i > dragState.dragIdx) {
        targetIdx = i;
      }
    }

    // 视觉反馈：其他条目让位
    for (var j = 0; j < dragState.items.length; j++) {
      if (j === dragState.dragIdx) continue;
      var el = dragState.items[j].el;
      var shift = 0;
      if (dragState.dragIdx < targetIdx) {
        // 向下拖：dragIdx+1 到 targetIdx 的元素上移
        if (j > dragState.dragIdx && j <= targetIdx) {
          shift = -dragState.items[dragState.dragIdx].height - 4;
        }
      } else if (dragState.dragIdx > targetIdx) {
        // 向上拖：targetIdx 到 dragIdx-1 的元素下移
        if (j >= targetIdx && j < dragState.dragIdx) {
          shift = dragState.items[dragState.dragIdx].height + 4;
        }
      }
      el.style.transform = "translateY(" + shift + "px)";
      el.style.transition = "transform 0.2s ease";
    }
  }

  function onPointerUp(e) {
    if (!dragState.dragging) return;
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerup", onPointerUp);

    // 计算最终目标索引
    var targetIdx = dragState.dragIdx;
    for (var i = 0; i < dragState.items.length; i++) {
      if (i === dragState.dragIdx) continue;
      var item = dragState.items[i];
      if (e.clientY < item.midY && i < dragState.dragIdx) {
        targetIdx = i;
        break;
      }
      if (e.clientY > item.midY && i > dragState.dragIdx) {
        targetIdx = i;
      }
    }

    // 清理 DOM
    if (dragState.dragEl && dragState.dragEl.parentNode) {
      dragState.dragEl.parentNode.removeChild(dragState.dragEl);
    }
    if (dragState.placeholder) {
      dragState.placeholder.style.opacity = "";
      dragState.placeholder.style.transition = "";
    }
    for (var j = 0; j < dragState.items.length; j++) {
      dragState.items[j].el.style.transform = "";
      dragState.items[j].el.style.transition = "";
    }

    dragState.dragging = false;
    dragState.dragEl = null;
    dragState.placeholder = null;

    // 如果位置变了，更新数据
    if (targetIdx !== dragState.dragIdx) {
      var preset = getActivePreset();
      if (preset && preset.entries) {
        var moved = preset.entries.splice(dragState.dragIdx, 1)[0];
        preset.entries.splice(targetIdx, 0, moved);
        updatePresetOnServer(activeFilename, preset, function () { renderUI(); });
      }
    }
  }

  // === UI Rendering ===

  function renderUI() {
    var entriesContainer = document.getElementById("presetEntries");
    var selectEl = document.getElementById("presetSelect");
    if (!selectEl || !entriesContainer) return;

    fetchPresets(function (list) {
      // 填充下拉框
      var html = "";
      for (var i = 0; i < list.length; i++) {
        var f = list[i].filename;
        var name = list[i].preset.name || f;
        html += '<option value="' + esc(f) + '"' + (f === activeFilename ? " selected" : "") + '>' + esc(name) + '</option>';
      }
      selectEl.innerHTML = html;

      // 渲染条目列表
      var preset = findPreset(activeFilename);
      if (!preset || !preset.entries) {
        entriesContainer.innerHTML = '<div style="color:var(--text-muted);font-size:12px;padding:8px;">无预设条目</div>';
        return;
      }

      var ehtml = "";
      for (var j = 0; j < preset.entries.length; j++) {
        var entry = preset.entries[j];
        var roleColors = { system: "#60a5fa", user: "#a78bfa", assistant: "#22c55e" };
        var roleColor = roleColors[entry.role] || "#888";
        var posLabel = entry.marker ? "📍 聊天记录" : (entry.injection_depth > 0 ? "⬇️ depth:" + entry.injection_depth : (entry.position === "after_chat" ? "⬇️ 后置" : ""));
        ehtml += '<div class="preset-entry" data-idx="' + j + '">' +
          '<span class="preset-entry-drag" title="拖拽排序">⠿</span>' +
          '<span class="preset-entry-order">' + (j + 1) + '</span>' +
          '<span class="preset-entry-name">' + esc(entry.name || "未命名") + '</span>' +
          '<span class="preset-entry-role" style="color:' + roleColor + ';background:' + roleColor + '18;padding:1px 6px;border-radius:4px;font-size:11px;">' + esc(entry.role) + '</span>' +
          (posLabel ? '<span class="preset-entry-pos" style="font-size:10px;color:var(--text-muted);">' + posLabel + '</span>' : '') +
          '<label class="preset-entry-toggle"><input type="checkbox" data-idx="' + j + '"' + (entry.enabled !== false ? " checked" : "") + '><span class="toggle-track"></span></label>' +
          '<button class="icon-btn" data-action="edit" data-idx="' + j + '" title="编辑" style="width:28px;height:28px;font-size:14px;">✏️</button>' +
          '<button class="icon-btn" data-action="del" data-idx="' + j + '" title="删除" style="width:28px;height:28px;font-size:14px;">🗑️</button>' +
        '</div>';
      }
      entriesContainer.innerHTML = ehtml;

      // 初始化平滑拖拽
      initSmoothDrag(entriesContainer);
    });
  }

  // === Event Binding ===

  function bindEvents() {
    var selectEl = document.getElementById("presetSelect");
    if (selectEl) {
      selectEl.addEventListener("change", function () {
        setActiveFile(selectEl.value);
        renderUI();
      });
    }

    var newBtn = document.getElementById("newPresetBtn");
    if (newBtn) {
      newBtn.addEventListener("click", function () {
        var name = prompt("预设名称：");
        if (!name || !name.trim()) return;
        var filename = name.trim().replace(/[^a-zA-Z0-9\u4e00-\u9fff_-]/g, "_") + ".json";
        var preset = { name: name.trim(), version: 1, entries: [] };
        savePresetToServer(filename, preset, function (ok) {
          if (ok) { setActiveFile(filename); fetchPresets(function () { renderUI(); }); }
        });
      });
    }

    var importBtn = document.getElementById("importPresetBtn");
    if (importBtn) {
      importBtn.addEventListener("click", function () { importPreset(); });
    }

    var exportBtn = document.getElementById("exportPresetBtn");
    if (exportBtn) {
      exportBtn.addEventListener("click", function () { exportPreset(); });
    }

    var addBtn = document.getElementById("addEntryBtn");
    if (addBtn) {
      addBtn.addEventListener("click", function () {
        buildEntryEditor(null, function (entry) {
          var preset = getActivePreset();
          if (!preset) return;
          entry.id = "entry-" + Date.now();
          preset.entries.push(entry);
          updatePresetOnServer(activeFilename, preset, function () { renderUI(); });
        });
      });
    }

    // 条目操作（事件委托）
    var entriesContainer = document.getElementById("presetEntries");
    if (entriesContainer) {
      entriesContainer.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-action]");
        if (!btn) return;
        var action = btn.dataset.action;
        var idx = parseInt(btn.dataset.idx);
        var preset = getActivePreset();
        if (!preset) return;

        if (action === "edit") {
          buildEntryEditor(preset.entries[idx], function (updated) {
            updated.id = preset.entries[idx].id || ("entry-" + Date.now());
            preset.entries[idx] = updated;
            updatePresetOnServer(activeFilename, preset, function () { renderUI(); });
          });
        } else if (action === "del") {
          if (!confirm("删除条目 \"" + (preset.entries[idx].name || "未命名") + "\"？")) return;
          preset.entries.splice(idx, 1);
          updatePresetOnServer(activeFilename, preset, function () { renderUI(); });
        }
      });

      entriesContainer.addEventListener("change", function (e) {
        if (e.target.type !== "checkbox" || e.target.dataset.idx == null) return;
        var idx = parseInt(e.target.dataset.idx);
        var preset = getActivePreset();
        if (!preset) return;
        preset.entries[idx].enabled = e.target.checked;
        updatePresetOnServer(activeFilename, preset, function () {});
      });
    }
  }

  // === Entry Editor Modal ===

  function buildEntryEditor(entry, onSave) {
    var isNew = !entry;
    entry = entry || { name: "", role: "system", content: "", position: "top", depth: 0, enabled: true, marker: false, injection_depth: 0 };

    var old = document.getElementById("presetEditorModal");
    if (old) old.remove();

    var hasDepth = entry.injection_depth > 0;

    var modal = document.createElement("div");
    modal.id = "presetEditorModal";
    modal.className = "modal-overlay";
    modal.innerHTML =
      '<div class="modal-content" style="max-width:520px;">' +
        '<div class="modal-header"><h3>' + (isNew ? "新建条目" : "编辑条目") + '</h3>' +
          '<button class="icon-btn" id="peClose" aria-label="关闭"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>' +
        '</div>' +
        '<div class="modal-body" style="align-items:stretch;">' +
          '<div class="settings-field"><label class="settings-sublabel">名称</label><input type="text" id="peName" class="settings-input" value="' + esc(entry.name) + '"></div>' +
          '<div class="settings-field"><label class="settings-sublabel">角色</label><select id="peRole" class="settings-input">' +
            '<option value="system"' + (entry.role === "system" ? " selected" : "") + '>system</option>' +
            '<option value="user"' + (entry.role === "user" ? " selected" : "") + '>user</option>' +
            '<option value="assistant"' + (entry.role === "assistant" ? " selected" : "") + '>assistant</option>' +
          '</select></div>' +
          '<div class="settings-field"><label class="settings-sublabel">位置</label><select id="pePosition" class="settings-input">' +
            '<option value="top"' + (entry.position === "top" ? " selected" : "") + '>顶部 (Top)</option>' +
            '<option value="after_chat"' + (entry.position === "after_chat" ? " selected" : "") + '>聊天记录之后 (After Chat / Jailbreak)</option>' +
          '</select></div>' +
          '<div class="settings-field"><label class="settings-sublabel">内容</label><textarea id="peContent" class="settings-input" rows="8" style="resize:vertical;font-family:var(--font-mono);font-size:13px;">' + esc(entry.content) + '</textarea></div>' +
          '<label style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text-secondary);"><input type="checkbox" id="peMarker"' + (entry.marker ? " checked" : "") + '> 标记为聊天记录插入点 (marker)</label>' +
          '<div class="settings-field" id="peDepthRow">' +
            '<label class="settings-sublabel">深度注入 (Depth)</label>' +
            '<div style="display:flex;align-items:center;gap:8px;">' +
              '<input type="checkbox" id="peUseDepth"' + (hasDepth ? " checked" : "") + '>' +
              '<span style="font-size:12px;color:var(--text-secondary);">启用</span>' +
              '<input type="number" id="peDepth" class="settings-input" style="width:80px;" min="0" max="999" value="' + (entry.injection_depth || 4) + '"' + (hasDepth ? "" : " disabled") + '>' +
              '<span style="font-size:11px;color:var(--text-muted);">条消息（从末尾算起）</span>' +
            '</div>' +
          '</div>' +
          '<p style="font-size:11px;color:var(--text-muted);margin:0;">宏: {{char}} {{user}} {{sd_models}} {{sd_loras}} 等。深度注入会将此条目插入到聊天历史中距末尾 N 条消息的位置。</p>' +
        '</div>' +
        '<div class="modal-footer">' +
          '<button class="btn btn-secondary" id="peCancel">取消</button>' +
          '<button class="btn btn-primary" id="peSave">保存</button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(modal);

    // Depth checkbox toggle
    var useDepthCb = document.getElementById("peUseDepth");
    var depthInput = document.getElementById("peDepth");
    useDepthCb.addEventListener("change", function () {
      depthInput.disabled = !useDepthCb.checked;
    });

    var close = function () { modal.remove(); };
    document.getElementById("peClose").addEventListener("click", close);
    document.getElementById("peCancel").addEventListener("click", close);
    modal.addEventListener("click", function (e) { if (e.target === modal) close(); });

    document.getElementById("peSave").addEventListener("click", function () {
      var depthEnabled = document.getElementById("peUseDepth").checked;
      var depthVal = parseInt(document.getElementById("peDepth").value) || 0;
      var updated = {
        id: entry.id || "",
        name: document.getElementById("peName").value.trim() || "未命名",
        role: document.getElementById("peRole").value,
        content: document.getElementById("peContent").value,
        position: document.getElementById("pePosition").value,
        enabled: entry.enabled !== false,
        marker: document.getElementById("peMarker").checked,
        injection_depth: depthEnabled ? depthVal : 0
      };
      close();
      if (onSave) onSave(updated);
    });
  }

  C.presets = {
    load: function (f) { return findPreset(f); },
    save: savePresetToServer,
    "delete": deletePresetOnServer,
    "import": importPreset,
    "export": exportPreset,
    renderUI: renderUI,
    bindEvents: bindEvents,
    buildEntryEditor: buildEntryEditor
  };
})();
