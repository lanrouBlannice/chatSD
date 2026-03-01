/* chatSD v0.4 — character-ui.js (完整角色卡管理) */
(function () {
  "use strict";

  var C = window.ChatSD;
  var esc = C.utils.esc;

  var characters = [];
  var activeCharId = null;
  var editingId = null; // null=列表模式, "new"=新建, 其他=编辑

  function load(cb) {
    fetch("/api/characters").then(function (r) { return r.json(); }).then(function (data) {
      characters = Array.isArray(data) ? data : (data.characters || []);
      // 获取当前活跃角色
      fetch("/api/config").then(function (r) { return r.json(); }).then(function (cfg) {
        activeCharId = cfg.activeCharacterId || null;
        render();
        if (cb) cb();
      }).catch(function () { render(); if (cb) cb(); });
    }).catch(function (e) { console.error("[character-ui] load error:", e); });
  }

  function render() {
    var panel = document.getElementById("characterPanel");
    if (!panel) return;

    if (editingId !== null) {
      renderEditor(panel);
    } else {
      renderList(panel);
    }
  }

  // ===== 列表视图 =====
  function renderList(panel) {
    var html = '<div class="char-list">';
    if (characters.length === 0) {
      html += '<div class="panel-empty">暂无角色卡，点击下方按钮创建或导入</div>';
    }
    for (var i = 0; i < characters.length; i++) {
      var ch = characters[i];
      var isActive = ch.id === activeCharId;
      html += '<div class="char-card' + (isActive ? ' active' : '') + '" data-id="' + esc(ch.id) + '">'
        + '<div class="char-card-left">'
        + '<div class="char-avatar-small"><img src="/api/files/' + esc(ch.id) + '-avatar" onerror="this.style.display=\'none\';this.parentElement.textContent=\'🎭\'" alt=""></div>'
        + '<div class="char-card-info">'
        + '<div class="char-name">' + esc(ch.name || '未命名') + '</div>'
        + '<div class="char-meta">' + (ch.creator ? 'by ' + esc(ch.creator) : '') + '</div>'
        + '</div></div>'
        + '<div class="char-card-right">'
        + (isActive ? '<span class="char-active-badge">当前</span>' : '<button class="btn btn-secondary btn-sm char-activate-btn" data-id="' + esc(ch.id) + '">激活</button>')
        + '<button class="btn btn-secondary btn-sm char-edit-btn" data-id="' + esc(ch.id) + '">编辑</button>'
        + '<button class="btn btn-secondary btn-sm char-delete-btn" data-id="' + esc(ch.id) + '">✕</button>'
        + '</div></div>';
    }
    html += '</div>';
    html += '<div class="char-toolbar">'
      + '<button class="btn btn-secondary btn-sm" id="createCharBtn">＋ 新建角色</button>'
      + '<button class="btn btn-secondary btn-sm" id="importCharBtn">📥 导入 JSON</button>'
      + '<input type="file" id="charFileInput" accept=".json,.png" hidden>'
      + '</div>';

    panel.innerHTML = html;
    bindListEvents();
  }

  function bindListEvents() {
    var panel = document.getElementById("characterPanel");
    if (!panel) return;

    panel.querySelectorAll(".char-activate-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        activateChar(this.getAttribute("data-id"));
      });
    });
    panel.querySelectorAll(".char-edit-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        editingId = this.getAttribute("data-id");
        render();
      });
    });
    panel.querySelectorAll(".char-delete-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        if (confirm("确定删除该角色？")) deleteChar(this.getAttribute("data-id"));
      });
    });
    var createBtn = document.getElementById("createCharBtn");
    if (createBtn) createBtn.addEventListener("click", function () { editingId = "new"; render(); });
    var importBtn = document.getElementById("importCharBtn");
    var fileInput = document.getElementById("charFileInput");
    if (importBtn && fileInput) {
      importBtn.addEventListener("click", function () { fileInput.click(); });
      fileInput.addEventListener("change", function () {
        if (!this.files.length) return;
        importChar(this.files[0]);
        this.value = "";
      });
    }
  }

  // ===== 编辑器视图 =====
  function renderEditor(panel) {
    var isNew = editingId === "new";
    var card = null;

    if (!isNew) {
      // 加载完整角色数据
      fetch("/api/characters/" + encodeURIComponent(editingId))
        .then(function (r) { return r.json(); })
        .then(function (data) { renderEditorForm(panel, data, false); })
        .catch(function () { renderEditorForm(panel, null, true); });
      panel.innerHTML = '<div class="panel-loading">加载中...</div>';
      return;
    }

    renderEditorForm(panel, null, true);
  }

  function renderEditorForm(panel, cardData, isNew) {
    var d = cardData ? (cardData.data || cardData) : {};
    var html = '<div class="char-editor">';
    html += '<div class="char-editor-header">'
      + '<button class="btn btn-secondary btn-sm" id="charEditorBack">← 返回列表</button>'
      + '<span class="char-editor-title">' + (isNew ? '新建角色' : '编辑: ' + esc(d.name || '')) + '</span>'
      + '</div>';

    // 头像区域
    html += '<div class="char-editor-avatar-row">'
      + '<div class="char-editor-avatar" id="charAvatarPreview">'
      + (isNew ? '🎭' : '<img src="/api/files/' + esc(editingId) + '-avatar" onerror="this.parentElement.textContent=\'🎭\'" alt="">')
      + '</div>'
      + '<div class="char-editor-avatar-actions">'
      + '<label class="btn btn-secondary btn-sm" tabindex="0">选择头像 <input type="file" id="charAvatarInput" accept="image/*" hidden></label>'
      + '</div></div>';

    // 基本信息
    html += '<div class="char-editor-section"><div class="char-editor-section-title">基本信息</div>';
    html += field("charName", "角色名称", d.name || "", "text", "角色的名字");
    html += field("charCreator", "创建者", d.creator || "", "text", "你的名字（可选）");
    html += field("charVersion", "版本", d.character_version || "1.0", "text", "版本号");
    html += fieldTags("charTags", "标签", d.tags || []);
    html += '</div>';

    // 角色设定
    html += '<div class="char-editor-section"><div class="char-editor-section-title">角色设定</div>';
    html += textarea("charDescription", "描述 (Description)", d.description || "", "角色的外貌、背景、身份等详细描述", 5);
    html += textarea("charPersonality", "性格 (Personality)", d.personality || "", "角色的性格特征", 3);
    html += textarea("charScenario", "场景 (Scenario)", d.scenario || "", "对话发生的场景/背景设定", 3);
    html += '</div>';

    // 对话设定
    html += '<div class="char-editor-section"><div class="char-editor-section-title">对话设定</div>';
    html += textarea("charFirstMes", "开场白 (First Message)", d.first_mes || "", "角色的第一条消息，激活对话时自动发送", 4);
    html += textarea("charMesExample", "对话示例 (Message Examples)", d.mes_example || "", "示例对话，帮助 AI 理解角色说话风格\n格式: <START>\\n{{char}}: ...\\n{{user}}: ...", 5);
    html += '</div>';

    // 高级设定
    html += '<div class="char-editor-section"><div class="char-editor-section-title">高级设定（覆盖预设）</div>';
    html += textarea("charSystemPrompt", "System Prompt", d.system_prompt || "", "覆盖预设的系统提示词（留空则使用预设）\n支持宏: {{char}}, {{user}}, {{original}}", 4);
    html += textarea("charPostHistory", "Post History Instructions (越狱)", d.post_history_instructions || "", "追加在聊天历史之后的指令\n支持宏: {{char}}, {{user}}, {{original}}", 4);
    html += textarea("charCreatorNotes", "创建者备注", d.creator_notes || "", "给使用者的说明（不会发送给 AI）", 3);
    html += '</div>';

    // 备选开场白
    html += '<div class="char-editor-section"><div class="char-editor-section-title">备选开场白</div>';
    html += '<div id="charAltGreetings">';
    var alts = d.alternate_greetings || [];
    for (var i = 0; i < alts.length; i++) {
      html += '<div class="char-alt-greeting">'
        + '<textarea class="settings-input char-alt-textarea" data-idx="' + i + '" rows="3">' + esc(alts[i]) + '</textarea>'
        + '<button class="btn btn-secondary btn-sm char-remove-alt" data-idx="' + i + '">✕</button>'
        + '</div>';
    }
    html += '</div>';
    html += '<button class="btn btn-secondary btn-sm" id="charAddAltGreeting">＋ 添加备选开场白</button>';
    html += '</div>';

    // 保存按钮
    html += '<div class="char-editor-footer">'
      + '<button class="btn btn-secondary" id="charEditorCancel">取消</button>'
      + '<button class="btn btn-primary" id="charEditorSave">' + (isNew ? '创建角色' : '保存修改') + '</button>'
      + '</div>';

    html += '</div>';
    panel.innerHTML = html;
    bindEditorEvents(isNew);
  }

  function field(id, label, value, type, placeholder) {
    return '<div class="char-field"><label>' + esc(label) + '</label>'
      + '<input type="' + type + '" id="' + id + '" class="settings-input" value="' + esc(value) + '" placeholder="' + esc(placeholder || '') + '"></div>';
  }

  function textarea(id, label, value, placeholder, rows) {
    return '<div class="char-field"><label>' + esc(label) + '</label>'
      + '<textarea id="' + id + '" class="settings-input char-textarea" rows="' + (rows || 4) + '" placeholder="' + esc(placeholder || '') + '">' + esc(value) + '</textarea></div>';
  }

  function fieldTags(id, label, tags) {
    return '<div class="char-field"><label>' + esc(label) + '</label>'
      + '<input type="text" id="' + id + '" class="settings-input" value="' + esc((tags || []).join(", ")) + '" placeholder="逗号分隔的标签"></div>';
  }

  function bindEditorEvents(isNew) {
    var backBtn = document.getElementById("charEditorBack");
    var cancelBtn = document.getElementById("charEditorCancel");
    var saveBtn = document.getElementById("charEditorSave");
    var avatarInput = document.getElementById("charAvatarInput");
    var addAltBtn = document.getElementById("charAddAltGreeting");

    if (backBtn) backBtn.addEventListener("click", function () { editingId = null; render(); });
    if (cancelBtn) cancelBtn.addEventListener("click", function () { editingId = null; render(); });

    if (avatarInput) {
      avatarInput.addEventListener("change", function () {
        var file = this.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function (e) {
          var preview = document.getElementById("charAvatarPreview");
          if (preview) preview.innerHTML = '<img src="' + e.target.result + '" alt="Preview">';
        };
        reader.readAsDataURL(file);
      });
    }

    if (addAltBtn) {
      addAltBtn.addEventListener("click", function () {
        var container = document.getElementById("charAltGreetings");
        if (!container) return;
        var idx = container.children.length;
        var div = document.createElement("div");
        div.className = "char-alt-greeting";
        div.innerHTML = '<textarea class="settings-input char-alt-textarea" data-idx="' + idx + '" rows="3" placeholder="备选开场白..."></textarea>'
          + '<button class="btn btn-secondary btn-sm char-remove-alt" data-idx="' + idx + '">✕</button>';
        container.appendChild(div);
        div.querySelector(".char-remove-alt").addEventListener("click", function () { div.remove(); });
      });
    }

    // 移除备选开场白按钮
    document.querySelectorAll(".char-remove-alt").forEach(function (btn) {
      btn.addEventListener("click", function () { this.parentElement.remove(); });
    });

    if (saveBtn) {
      saveBtn.addEventListener("click", function () { saveEditor(isNew); });
    }
  }

  function saveEditor(isNew) {
    var val = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ""; };

    // 收集备选开场白
    var altGreetings = [];
    document.querySelectorAll(".char-alt-textarea").forEach(function (ta) {
      var v = ta.value.trim();
      if (v) altGreetings.push(v);
    });

    var tags = val("charTags").split(",").map(function (s) { return s.trim(); }).filter(function (s) { return s; });

    var charData = {
      name: val("charName") || "未命名角色",
      description: val("charDescription"),
      personality: val("charPersonality"),
      scenario: val("charScenario"),
      first_mes: val("charFirstMes"),
      mes_example: val("charMesExample"),
      system_prompt: val("charSystemPrompt"),
      post_history_instructions: val("charPostHistory"),
      creator_notes: val("charCreatorNotes"),
      creator: val("charCreator"),
      character_version: val("charVersion") || "1.0",
      tags: tags,
      alternate_greetings: altGreetings,
      extensions: {}
    };

    var card = { spec: "chara_card_v2", spec_version: "2.0", data: charData };

    var url, method;
    if (isNew) {
      url = "/api/characters";
      method = "POST";
    } else {
      url = "/api/characters/" + encodeURIComponent(editingId);
      method = "PUT";
    }

    fetch(url, {
      method: method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(isNew ? charData : card)
    }).then(function (r) {
      if (r.ok) return r.json();
      throw new Error("保存失败");
    }).then(function (result) {
      // 上传头像
      var avatarInput = document.getElementById("charAvatarInput");
      if (avatarInput && avatarInput.files.length > 0) {
        var charId = isNew ? (result.id || result.card && result.card.id) : editingId;
        if (charId) {
          var form = new FormData();
          form.append("avatar", avatarInput.files[0]);
          fetch("/api/avatar/" + encodeURIComponent(charId), { method: "POST", body: form }).catch(function () {});
        }
      }
      editingId = null;
      load();
    }).catch(function (e) {
      alert("保存失败: " + e.message);
      console.error("[character-ui] save error:", e);
    });
  }

  // ===== 操作 =====
  function activateChar(id) {
    fetch("/api/active/character", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: id })
    }).then(function (r) {
      if (r.ok) { activeCharId = id; render(); }
    }).catch(function (e) { console.error("[character-ui] activate error:", e); });
  }

  function deleteChar(id) {
    fetch("/api/characters/" + encodeURIComponent(id), { method: "DELETE" })
      .then(function (r) { if (r.ok) load(); })
      .catch(function (e) { console.error("[character-ui] delete error:", e); });
  }

  function importChar(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        fetch("/api/characters/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data)
        }).then(function (r) { if (r.ok) load(); })
          .catch(function (e) { console.error("[character-ui] import error:", e); });
      } catch (e) { alert("JSON 解析失败"); }
    };
    reader.readAsText(file);
  }

  function init() { load(); }

  C.characterUI = { init: init, render: render, load: load };
})();
