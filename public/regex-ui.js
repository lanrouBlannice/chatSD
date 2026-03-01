/* chatSD v0.4 — regex-ui.js (ST 兼容正则管理，支持导入/导出/完整编辑器) */
(function () {
  "use strict";

  var C = window.ChatSD;
  var esc = C.utils.esc;

  var rules = [];
  var editingIdx = null; // null=列表, -1=新建, >=0=编辑

  // ST 兼容的 placement 值
  var PLACEMENTS = [
    { value: "user_input", label: "用户输入", desc: "用户发送的消息" },
    { value: "ai_output", label: "AI 输出", desc: "AI 生成的回复" },
    { value: "slash_command", label: "斜杠命令", desc: "斜杠命令消息" },
    { value: "world_info", label: "世界书", desc: "世界书条目内容" },
    { value: "prompt", label: "提示词", desc: "发送给 LLM 的提示词" }
  ];

  function load(cb) {
    fetch("/api/regex").then(function (r) { return r.json(); }).then(function (data) {
      rules = Array.isArray(data) ? data : [];
      render();
      if (cb) cb();
    }).catch(function (e) { console.error("[regex-ui] load error:", e); });
  }

  function render() {
    var panel = document.getElementById("regexPanel");
    if (!panel) return;
    if (editingIdx !== null) { renderEditor(panel); } else { renderList(panel); }
  }

  // ===== 列表视图 =====
  function renderList(panel) {
    var html = '<div class="regex-list">';
    if (rules.length === 0) {
      html += '<div class="panel-empty">暂无正则规则，可新建或从 SillyTavern 导入</div>';
    }
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      var placements = (r.placement || []).map(function (p) {
        var found = PLACEMENTS.find(function (x) { return x.value === p; });
        return found ? found.label : p;
      }).join(", ");
      var enabled = r.enabled !== false;
      html += '<div class="regex-item' + (enabled ? '' : ' disabled') + '">'
        + '<div class="regex-item-toggle">'
        + '<input type="checkbox" class="regex-enable-cb" data-idx="' + i + '"' + (enabled ? ' checked' : '') + '>'
        + '</div>'
        + '<div class="regex-info" data-idx="' + i + '">'
        + '<div class="regex-name">' + esc(r.name || r.scriptName || '未命名') + '</div>'
        + '<div class="regex-detail">'
        + '<span class="regex-find">/' + esc((r.find_regex || r.findRegex || '').slice(0, 40)) + '/</span>'
        + '<span class="regex-placement-tags">' + esc(placements || '无') + '</span>'
        + '</div></div>'
        + '<div class="regex-actions">'
        + '<button class="btn btn-secondary btn-sm regex-edit-btn" data-idx="' + i + '">编辑</button>'
        + '<button class="btn btn-secondary btn-sm regex-delete-btn" data-idx="' + i + '">✕</button>'
        + '</div></div>';
    }
    html += '</div>';
    html += '<div class="regex-toolbar">'
      + '<button class="btn btn-secondary btn-sm" id="createRegexBtn">＋ 新建规则</button>'
      + '<button class="btn btn-secondary btn-sm" id="importRegexBtn">📥 导入</button>'
      + '<button class="btn btn-secondary btn-sm" id="exportRegexBtn">📤 导出全部</button>'
      + '<input type="file" id="regexFileInput" accept=".json" hidden>'
      + '</div>';
    panel.innerHTML = html;
    bindListEvents();
  }

  function bindListEvents() {
    var panel = document.getElementById("regexPanel");
    if (!panel) return;

    panel.querySelectorAll(".regex-enable-cb").forEach(function (cb) {
      cb.addEventListener("change", function () {
        var idx = parseInt(this.getAttribute("data-idx"));
        if (rules[idx]) {
          rules[idx].enabled = this.checked;
          saveRule(rules[idx]);
        }
      });
    });
    panel.querySelectorAll(".regex-info").forEach(function (el) {
      el.addEventListener("click", function () { editingIdx = parseInt(this.getAttribute("data-idx")); render(); });
    });
    panel.querySelectorAll(".regex-edit-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) { e.stopPropagation(); editingIdx = parseInt(this.getAttribute("data-idx")); render(); });
    });
    panel.querySelectorAll(".regex-delete-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        var idx = parseInt(this.getAttribute("data-idx"));
        if (confirm("确定删除规则 \"" + (rules[idx].name || '') + "\"？")) deleteRule(idx);
      });
    });

    var createBtn = document.getElementById("createRegexBtn");
    if (createBtn) createBtn.addEventListener("click", function () { editingIdx = -1; render(); });

    var importBtn = document.getElementById("importRegexBtn");
    var fileInput = document.getElementById("regexFileInput");
    if (importBtn && fileInput) {
      importBtn.addEventListener("click", function () { fileInput.click(); });
      fileInput.addEventListener("change", function () {
        if (!this.files.length) return;
        importRules(this.files[0]);
        this.value = "";
      });
    }

    var exportBtn = document.getElementById("exportRegexBtn");
    if (exportBtn) exportBtn.addEventListener("click", exportRules);
  }

  // ===== 编辑器视图 =====
  function renderEditor(panel) {
    var isNew = editingIdx === -1;
    var r = isNew ? {
      name: "", find_regex: "", replace_string: "", placement: ["ai_output"],
      flags: "g", enabled: true, trim_strings: [], min_depth: null, max_depth: null,
      only_format_display: false, only_format_prompt: false, run_on_edit: false, substitute_regex: 0
    } : normalizeRule(rules[editingIdx] || {});

    var html = '<div class="char-editor">';
    html += '<div class="char-editor-header">'
      + '<button class="btn btn-secondary btn-sm" id="regexEditorBack">← 返回列表</button>'
      + '<span class="char-editor-title">' + (isNew ? '新建正则规则' : '编辑: ' + esc(r.name || '')) + '</span>'
      + '</div>';

    // 脚本名称
    html += '<div class="char-editor-section"><div class="char-editor-section-title">基本信息</div>';
    html += '<div class="char-field"><label>脚本名称</label>'
      + '<input type="text" id="regexName" class="settings-input" value="' + esc(r.name) + '" placeholder="给规则起个名字"></div>';

    // 查找正则
    html += '<div class="char-field"><label>查找正则 (Find Regex)</label>'
      + '<input type="text" id="regexFind" class="settings-input" style="font-family:\'JetBrains Mono\',monospace" value="' + esc(r.find_regex) + '" placeholder="/pattern/flags"></div>';

    // 替换字符串
    html += '<div class="char-field"><label>替换为 (Replace With)</label>'
      + '<textarea id="regexReplace" class="settings-input char-textarea" rows="3" placeholder="使用 {{match}} 引用匹配文本，$1 $2 引用捕获组">' + esc(r.replace_string) + '</textarea></div>';

    // Trim Out
    html += '<div class="char-field"><label>裁剪 (Trim Out)</label>'
      + '<textarea id="regexTrim" class="settings-input char-textarea" rows="2" placeholder="每行一个，从匹配结果中全局移除">' + esc((r.trim_strings || []).join("\n")) + '</textarea></div>';
    html += '</div>';

    // 影响范围 (Placement)
    html += '<div class="char-editor-section"><div class="char-editor-section-title">影响范围 (Affects)</div>';
    html += '<div class="regex-placement-grid">';
    for (var i = 0; i < PLACEMENTS.length; i++) {
      var p = PLACEMENTS[i];
      var checked = (r.placement || []).indexOf(p.value) >= 0;
      html += '<label class="regex-cb-label" title="' + esc(p.desc) + '">'
        + '<input type="checkbox" name="regex_placement" value="' + esc(p.value) + '"' + (checked ? ' checked' : '') + '>'
        + '<span>' + esc(p.label) + '</span></label>';
    }
    html += '</div>';

    // 深度范围
    html += '<div class="regex-depth-row">'
      + '<div class="char-field" style="flex:1"><label>最小深度</label>'
      + '<input type="number" id="regexMinDepth" class="settings-input" value="' + (r.min_depth != null ? r.min_depth : '') + '" placeholder="无限制" min="-1"></div>'
      + '<div class="char-field" style="flex:1"><label>最大深度</label>'
      + '<input type="number" id="regexMaxDepth" class="settings-input" value="' + (r.max_depth != null ? r.max_depth : '') + '" placeholder="无限制" min="0"></div>'
      + '</div>';
    html += '</div>';

    // 其他选项
    html += '<div class="char-editor-section"><div class="char-editor-section-title">其他选项</div>';
    html += '<div class="regex-options-grid">';
    html += cbOption("regexDisabled", "禁用", !r.enabled);
    html += cbOption("regexRunOnEdit", "编辑时运行", r.run_on_edit);
    html += cbOption("regexFormatDisplay", "仅修改显示", r.only_format_display);
    html += cbOption("regexFormatPrompt", "仅修改提示词", r.only_format_prompt);
    html += '</div>';

    // 宏替换模式
    html += '<div class="char-field"><label>查找正则中的宏替换</label>'
      + '<select id="regexSubstitute" class="settings-input">'
      + '<option value="0"' + (r.substitute_regex == 0 ? ' selected' : '') + '>不替换</option>'
      + '<option value="1"' + (r.substitute_regex == 1 ? ' selected' : '') + '>替换 (原始)</option>'
      + '<option value="2"' + (r.substitute_regex == 2 ? ' selected' : '') + '>替换 (转义)</option>'
      + '</select></div>';
    html += '</div>';

    // 测试区域
    html += '<div class="char-editor-section"><div class="char-editor-section-title">测试</div>';
    html += '<div class="regex-test-row">'
      + '<div class="char-field" style="flex:1"><label>输入</label>'
      + '<textarea id="regexTestInput" class="settings-input char-textarea" rows="2" placeholder="输入测试文本..."></textarea></div>'
      + '<div class="char-field" style="flex:1"><label>输出</label>'
      + '<textarea id="regexTestOutput" class="settings-input char-textarea" rows="2" readonly placeholder="结果"></textarea></div>'
      + '</div>';
    html += '<button class="btn btn-secondary btn-sm" id="regexTestBtn">▶ 测试</button>';
    html += '</div>';

    // 保存
    html += '<div class="char-editor-footer">'
      + '<button class="btn btn-secondary" id="regexEditorCancel">取消</button>'
      + '<button class="btn btn-primary" id="regexEditorSave">' + (isNew ? '创建' : '保存') + '</button>'
      + '</div></div>';

    panel.innerHTML = html;
    bindEditorEvents(isNew);
  }

  function cbOption(id, label, checked) {
    return '<label class="regex-cb-label"><input type="checkbox" id="' + id + '"' + (checked ? ' checked' : '') + '><span>' + esc(label) + '</span></label>';
  }

  function bindEditorEvents(isNew) {
    document.getElementById("regexEditorBack").addEventListener("click", function () { editingIdx = null; render(); });
    document.getElementById("regexEditorCancel").addEventListener("click", function () { editingIdx = null; render(); });

    document.getElementById("regexTestBtn").addEventListener("click", function () {
      var input = document.getElementById("regexTestInput").value;
      var find = document.getElementById("regexFind").value;
      var replace = document.getElementById("regexReplace").value;
      var output = document.getElementById("regexTestOutput");
      try {
        var regex = new RegExp(find, "g");
        output.value = input.replace(regex, replace);
      } catch (e) {
        output.value = "[错误] " + e.message;
      }
    });

    document.getElementById("regexEditorSave").addEventListener("click", function () {
      var val = function (id) { var el = document.getElementById(id); return el ? el.value : ""; };
      var cb = function (id) { var el = document.getElementById(id); return el ? el.checked : false; };

      var placements = [];
      document.querySelectorAll('input[name="regex_placement"]:checked').forEach(function (el) {
        placements.push(el.value);
      });

      var trimStr = val("regexTrim").split("\n").map(function (s) { return s.trim(); }).filter(function (s) { return s; });
      var minD = val("regexMinDepth"); var maxD = val("regexMaxDepth");

      var rule = {
        id: isNew ? ("regex-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6)) : rules[editingIdx].id,
        name: val("regexName") || "未命名规则",
        scriptName: val("regexName") || "未命名规则",
        find_regex: val("regexFind"),
        findRegex: val("regexFind"),
        replace_string: val("regexReplace"),
        replaceString: val("regexReplace"),
        placement: placements,
        flags: "g",
        enabled: !cb("regexDisabled"),
        disabled: cb("regexDisabled"),
        trim_strings: trimStr,
        trimStrings: trimStr,
        min_depth: minD !== "" ? parseInt(minD) : null,
        max_depth: maxD !== "" ? parseInt(maxD) : null,
        minDepth: minD !== "" ? parseInt(minD) : null,
        maxDepth: maxD !== "" ? parseInt(maxD) : null,
        run_on_edit: cb("regexRunOnEdit"),
        runOnEdit: cb("regexRunOnEdit"),
        only_format_display: cb("regexFormatDisplay"),
        only_format_prompt: cb("regexFormatPrompt"),
        markdownOnly: cb("regexFormatDisplay"),
        promptOnly: cb("regexFormatPrompt"),
        substitute_regex: parseInt(val("regexSubstitute")) || 0,
        substituteRegex: parseInt(val("regexSubstitute")) || 0
      };

      if (isNew) {
        fetch("/api/regex", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(rule)
        }).then(function (r) { if (r.ok) { editingIdx = null; load(); } })
          .catch(function (e) { alert("创建失败"); });
      } else {
        fetch("/api/regex/" + encodeURIComponent(rule.id), {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(rule)
        }).then(function (r) { if (r.ok) { editingIdx = null; load(); } })
          .catch(function (e) { alert("保存失败"); });
      }
    });
  }

  // ===== 导入/导出 =====
  function importRules(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        var imported = [];

        // 支持 ST 格式：数组或 { regex: [...] }
        if (Array.isArray(data)) {
          imported = data;
        } else if (data.regex && Array.isArray(data.regex)) {
          imported = data.regex;
        } else if (data.findRegex || data.find_regex) {
          imported = [data]; // 单条规则
        }

        var count = 0;
        var chain = Promise.resolve();
        imported.forEach(function (raw) {
          var rule = normalizeRule(raw);
          rule.id = "regex-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
          chain = chain.then(function () {
            return fetch("/api/regex", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(rule)
            }).then(function (r) { if (r.ok) count++; });
          });
        });
        chain.then(function () {
          alert("成功导入 " + count + " 条规则");
          load();
        });
      } catch (e) { alert("JSON 解析失败: " + e.message); }
    };
    reader.readAsText(file);
  }

  function exportRules() {
    var blob = new Blob([JSON.stringify(rules, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "chatsd-regex-rules.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  // ===== 工具函数 =====
  /** 将 ST 格式的正则规则标准化为 chatSD 格式 */
  function normalizeRule(raw) {
    // ST 用 findRegex/replaceString/scriptName，chatSD 用 find_regex/replace_string/name
    var placements = raw.placement || [];
    // ST 用数字 placement: [1,2,3,5,6]
    if (placements.length > 0 && typeof placements[0] === "number") {
      var map = { 1: "user_input", 2: "ai_output", 3: "slash_command", 5: "world_info", 6: "prompt" };
      placements = placements.map(function (n) { return map[n] || ("unknown_" + n); });
    }

    return {
      id: raw.id || ("regex-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6)),
      name: raw.name || raw.scriptName || "",
      scriptName: raw.scriptName || raw.name || "",
      find_regex: raw.find_regex || raw.findRegex || "",
      findRegex: raw.findRegex || raw.find_regex || "",
      replace_string: raw.replace_string || raw.replaceString || "",
      replaceString: raw.replaceString || raw.replace_string || "",
      placement: placements,
      flags: raw.flags || "g",
      enabled: raw.enabled !== undefined ? raw.enabled : (raw.disabled !== undefined ? !raw.disabled : true),
      disabled: raw.disabled || false,
      trim_strings: raw.trim_strings || raw.trimStrings || [],
      trimStrings: raw.trimStrings || raw.trim_strings || [],
      min_depth: raw.min_depth != null ? raw.min_depth : (raw.minDepth != null ? raw.minDepth : null),
      max_depth: raw.max_depth != null ? raw.max_depth : (raw.maxDepth != null ? raw.maxDepth : null),
      run_on_edit: raw.run_on_edit || raw.runOnEdit || false,
      only_format_display: raw.only_format_display || raw.markdownOnly || false,
      only_format_prompt: raw.only_format_prompt || raw.promptOnly || false,
      substitute_regex: raw.substitute_regex || raw.substituteRegex || 0
    };
  }

  function saveRule(rule) {
    fetch("/api/regex/" + encodeURIComponent(rule.id), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rule)
    }).catch(function (e) { console.error("[regex-ui] save error:", e); });
  }

  function deleteRule(idx) {
    var rule = rules[idx];
    if (!rule) return;
    fetch("/api/regex/" + encodeURIComponent(rule.id), { method: "DELETE" })
      .then(function (r) { if (r.ok) load(); })
      .catch(function (e) { console.error("[regex-ui] delete error:", e); });
  }

  function init() { load(); }
  C.regexUI = { init: init, render: render, load: load };
})();
