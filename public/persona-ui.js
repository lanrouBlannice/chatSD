/* chatSD v0.4 — persona-ui.js (完整用户角色管理) */
(function () {
  "use strict";

  var C = window.ChatSD;
  var esc = C.utils.esc;

  var personas = [];
  var activePersonaId = null;
  var editingId = null; // null=列表, "new"=新建, 其他=编辑

  function load(cb) {
    fetch("/api/personas").then(function (r) { return r.json(); }).then(function (data) {
      personas = Array.isArray(data) ? data : (data.personas || []);
      fetch("/api/config").then(function (r) { return r.json(); }).then(function (cfg) {
        activePersonaId = cfg.activePersonaId || null;
        render();
        if (cb) cb();
      }).catch(function () { render(); if (cb) cb(); });
    }).catch(function (e) { console.error("[persona-ui] load error:", e); });
  }

  function render() {
    var panel = document.getElementById("personaPanel");
    if (!panel) return;
    if (editingId !== null) { renderEditor(panel); } else { renderList(panel); }
  }

  function renderList(panel) {
    var html = '<div class="persona-list">';
    if (personas.length === 0) {
      html += '<div class="panel-empty">暂无用户角色，创建一个来定义你的身份</div>';
    }
    for (var i = 0; i < personas.length; i++) {
      var p = personas[i];
      var isActive = p.id === activePersonaId;
      html += '<div class="persona-item' + (isActive ? ' active' : '') + '">'
        + '<div class="persona-info">'
        + '<div class="persona-name">' + esc(p.name || '未命名') + '</div>'
        + '<div class="persona-desc">' + esc((p.description || '').slice(0, 80)) + '</div>'
        + '</div>'
        + '<div class="persona-actions">'
        + (isActive ? '<span class="char-active-badge">当前</span>' : '<button class="btn btn-secondary btn-sm persona-activate-btn" data-id="' + esc(p.id) + '">激活</button>')
        + '<button class="btn btn-secondary btn-sm persona-edit-btn" data-id="' + esc(p.id) + '">编辑</button>'
        + '<button class="btn btn-secondary btn-sm persona-delete-btn" data-id="' + esc(p.id) + '">✕</button>'
        + '</div></div>';
    }
    html += '</div>';
    html += '<div class="persona-toolbar">'
      + '<button class="btn btn-secondary btn-sm" id="createPersonaBtn">＋ 新建用户角色</button>'
      + '</div>';
    panel.innerHTML = html;
    bindListEvents();
  }

  function bindListEvents() {
    var panel = document.getElementById("personaPanel");
    if (!panel) return;
    panel.querySelectorAll(".persona-activate-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) { e.stopPropagation(); activatePersona(this.getAttribute("data-id")); });
    });
    panel.querySelectorAll(".persona-edit-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) { e.stopPropagation(); editingId = this.getAttribute("data-id"); render(); });
    });
    panel.querySelectorAll(".persona-delete-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        if (confirm("确定删除该用户角色？")) deletePersona(this.getAttribute("data-id"));
      });
    });
    var createBtn = document.getElementById("createPersonaBtn");
    if (createBtn) createBtn.addEventListener("click", function () { editingId = "new"; render(); });
  }

  function renderEditor(panel) {
    var isNew = editingId === "new";
    var p = {};
    if (!isNew) {
      var found = personas.find(function (x) { return x.id === editingId; });
      if (found) p = found;
    }

    var html = '<div class="char-editor">';
    html += '<div class="char-editor-header">'
      + '<button class="btn btn-secondary btn-sm" id="personaEditorBack">← 返回列表</button>'
      + '<span class="char-editor-title">' + (isNew ? '新建用户角色' : '编辑: ' + esc(p.name || '')) + '</span>'
      + '</div>';

    html += '<div class="char-editor-section"><div class="char-editor-section-title">用户信息</div>';
    html += '<div class="char-field"><label>名称</label>'
      + '<input type="text" id="personaName" class="settings-input" value="' + esc(p.name || '') + '" placeholder="你的角色名"></div>';
    html += '<div class="char-field"><label>描述</label>'
      + '<textarea id="personaDesc" class="settings-input char-textarea" rows="6" placeholder="描述你的身份、外貌、性格等信息\n这些信息会作为 [用户信息] 注入到对话中\n支持宏: {{char}}, {{user}}">' + esc(p.description || '') + '</textarea></div>';
    html += '</div>';

    html += '<div class="char-editor-footer">'
      + '<button class="btn btn-secondary" id="personaEditorCancel">取消</button>'
      + '<button class="btn btn-primary" id="personaEditorSave">' + (isNew ? '创建' : '保存') + '</button>'
      + '</div></div>';

    panel.innerHTML = html;

    document.getElementById("personaEditorBack").addEventListener("click", function () { editingId = null; render(); });
    document.getElementById("personaEditorCancel").addEventListener("click", function () { editingId = null; render(); });
    document.getElementById("personaEditorSave").addEventListener("click", function () {
      var name = document.getElementById("personaName").value.trim();
      var desc = document.getElementById("personaDesc").value.trim();
      if (!name) { alert("名称不能为空"); return; }

      if (isNew) {
        fetch("/api/personas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name, description: desc })
        }).then(function (r) { if (r.ok) { editingId = null; load(); } })
          .catch(function (e) { alert("创建失败"); });
      } else {
        var updated = Object.assign({}, p, { name: name, description: desc });
        fetch("/api/personas/" + encodeURIComponent(editingId), {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updated)
        }).then(function (r) { if (r.ok) { editingId = null; load(); } })
          .catch(function (e) { alert("保存失败"); });
      }
    });
  }

  function activatePersona(id) {
    fetch("/api/active/persona", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: id })
    }).then(function (r) { if (r.ok) { activePersonaId = id; render(); } })
      .catch(function (e) { console.error("[persona-ui] activate error:", e); });
  }

  function deletePersona(id) {
    fetch("/api/personas/" + encodeURIComponent(id), { method: "DELETE" })
      .then(function (r) { if (r.ok) load(); })
      .catch(function (e) { console.error("[persona-ui] delete error:", e); });
  }

  function init() { load(); }
  C.personaUI = { init: init, render: render, load: load };
})();
