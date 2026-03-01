/* chatSD v0.4 — worldinfo-ui.js (ST 兼容世界书管理，支持导入/导出) */
(function () {
  "use strict";

  var C = window.ChatSD;
  var esc = C.utils.esc;

  var books = [];
  var expandedBookId = null;
  var editingEntry = null; // { bookId, idx } or { bookId, idx: -1 } for new

  var POSITIONS = [
    { value: "before_char", label: "角色定义之前" },
    { value: "after_char", label: "角色定义之后" },
    { value: "before_example", label: "对话示例之前" },
    { value: "after_example", label: "对话示例之后" }
  ];

  function load(cb) {
    fetch("/api/worldinfo").then(function (r) { return r.json(); }).then(function (data) {
      books = Array.isArray(data) ? data : [];
      // 加载每本书的完整数据
      var promises = books.map(function (b) {
        return fetch("/api/worldinfo/" + encodeURIComponent(b.id))
          .then(function (r) { return r.json(); })
          .catch(function () { return b; });
      });
      Promise.all(promises).then(function (fullBooks) {
        books = fullBooks;
        render();
        if (cb) cb();
      });
    }).catch(function (e) { console.error("[worldinfo-ui] load error:", e); });
  }

  function render() {
    var panel = document.getElementById("worldInfoPanel");
    if (!panel) return;
    if (editingEntry) { renderEntryEditor(panel); } else { renderList(panel); }
  }

  // ===== 列表视图 =====
  function renderList(panel) {
    var html = '<div class="wi-list">';
    if (books.length === 0) {
      html += '<div class="panel-empty">暂无世界书，可新建或从 SillyTavern 导入</div>';
    }
    for (var i = 0; i < books.length; i++) {
      var b = books[i];
      var entries = getEntries(b);
      var isExpanded = b.id === expandedBookId;
      var enabledCount = entries.filter(function (e) { return e.disable !== true && e.enabled !== false; }).length;

      html += '<div class="wi-book">';
      html += '<div class="wi-book-header" data-id="' + esc(b.id) + '">'
        + '<div class="wi-book-toggle">' + (isExpanded ? '▼' : '▶') + '</div>'
        + '<div class="wi-book-info">'
        + '<div class="wi-book-name">' + esc(b.name || '未命名世界书') + '</div>'
        + '<div class="wi-book-count">' + enabledCount + '/' + entries.length + ' 条目启用</div>'
        + '</div>'
        + '<div class="wi-book-actions">'
        + '<button class="btn btn-secondary btn-sm wi-export-book-btn" data-id="' + esc(b.id) + '" title="导出">📤</button>'
        + '<button class="btn btn-secondary btn-sm wi-delete-book-btn" data-id="' + esc(b.id) + '">✕</button>'
        + '</div></div>';

      if (isExpanded) {
        html += '<div class="wi-entries">';
        // 世界书全局设置
        html += '<div class="wi-book-settings">'
          + '<div class="wi-setting-row">'
          + '<label>扫描深度 <input type="number" class="settings-input wi-scan-depth" data-id="' + esc(b.id) + '" value="' + (b.scan_depth || b.scanDepth || 4) + '" min="0" max="100" style="width:60px"></label>'
          + '<label>Token 预算 <input type="number" class="settings-input wi-token-budget" data-id="' + esc(b.id) + '" value="' + (b.token_budget || b.tokenBudget || 2048) + '" min="0" style="width:80px"></label>'
          + '<label><input type="checkbox" class="wi-recursive" data-id="' + esc(b.id) + '"' + (b.recursive_scanning || b.recursiveScanning ? ' checked' : '') + '> 递归扫描</label>'
          + '</div></div>';

        for (var j = 0; j < entries.length; j++) {
          var e = entries[j];
          var keys = (e.key || e.keys || []).join(", ");
          var enabled = e.disable !== true && e.enabled !== false;
          var isConst = e.constant || false;
          html += '<div class="wi-entry' + (enabled ? '' : ' disabled') + (isConst ? ' constant' : '') + '">'
            + '<div class="wi-entry-toggle">'
            + '<input type="checkbox" class="wi-entry-enable" data-book="' + esc(b.id) + '" data-idx="' + j + '"' + (enabled ? ' checked' : '') + '>'
            + '</div>'
            + '<div class="wi-entry-info" data-book="' + esc(b.id) + '" data-idx="' + j + '">'
            + '<div class="wi-entry-keys">' + (isConst ? '📌 ' : '') + esc(e.comment || e.name || keys || '(无关键词)') + '</div>'
            + '<div class="wi-entry-meta">'
            + '<span>🔑 ' + esc(keys.slice(0, 50)) + '</span>'
            + (e.selective ? ' · <span>选择性</span>' : '')
            + ' · <span>深度:' + (e.depth || 4) + '</span>'
            + ' · <span>顺序:' + (e.order || e.insertion_order || 100) + '</span>'
            + '</div></div>'
            + '<div class="wi-entry-actions">'
            + '<button class="btn btn-secondary btn-sm wi-edit-entry-btn" data-book="' + esc(b.id) + '" data-idx="' + j + '">编辑</button>'
            + '<button class="btn btn-secondary btn-sm wi-delete-entry-btn" data-book="' + esc(b.id) + '" data-idx="' + j + '">✕</button>'
            + '</div></div>';
        }
        html += '<button class="btn btn-secondary btn-sm" id="wiAddEntry_' + esc(b.id) + '" style="margin-top:6px">＋ 添加条目</button>';
        html += '</div>';
      }
      html += '</div>';
    }
    html += '</div>';
    html += '<div class="wi-toolbar">'
      + '<button class="btn btn-secondary btn-sm" id="createWIBtn">＋ 新建世界书</button>'
      + '<button class="btn btn-secondary btn-sm" id="importWIBtn">📥 导入</button>'
      + '<input type="file" id="wiFileInput" accept=".json" hidden>'
      + '</div>';
    panel.innerHTML = html;
    bindListEvents();
  }

  function bindListEvents() {
    var panel = document.getElementById("worldInfoPanel");
    if (!panel) return;

    panel.querySelectorAll(".wi-book-header").forEach(function (el) {
      el.addEventListener("click", function (e) {
        if (e.target.closest(".wi-delete-book-btn") || e.target.closest(".wi-export-book-btn")) return;
        var id = this.getAttribute("data-id");
        expandedBookId = expandedBookId === id ? null : id;
        render();
      });
    });
    panel.querySelectorAll(".wi-delete-book-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        if (confirm("确定删除该世界书？")) deleteBook(this.getAttribute("data-id"));
      });
    });
    panel.querySelectorAll(".wi-export-book-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) { e.stopPropagation(); exportBook(this.getAttribute("data-id")); });
    });
    panel.querySelectorAll(".wi-entry-enable").forEach(function (cb) {
      cb.addEventListener("change", function () {
        var bookId = this.getAttribute("data-book");
        var idx = parseInt(this.getAttribute("data-idx"));
        toggleEntry(bookId, idx, this.checked);
      });
    });
    panel.querySelectorAll(".wi-entry-info").forEach(function (el) {
      el.addEventListener("click", function () {
        editingEntry = { bookId: this.getAttribute("data-book"), idx: parseInt(this.getAttribute("data-idx")) };
        render();
      });
    });
    panel.querySelectorAll(".wi-edit-entry-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        editingEntry = { bookId: this.getAttribute("data-book"), idx: parseInt(this.getAttribute("data-idx")) };
        render();
      });
    });
    panel.querySelectorAll(".wi-delete-entry-btn").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        if (confirm("确定删除该条目？")) deleteEntry(this.getAttribute("data-book"), parseInt(this.getAttribute("data-idx")));
      });
    });
    // 世界书设置变更
    panel.querySelectorAll(".wi-scan-depth, .wi-token-budget, .wi-recursive").forEach(function (el) {
      el.addEventListener("change", function () {
        var bookId = this.getAttribute("data-id");
        updateBookSettings(bookId);
      });
    });
    // 添加条目按钮
    books.forEach(function (b) {
      var addBtn = document.getElementById("wiAddEntry_" + b.id);
      if (addBtn) addBtn.addEventListener("click", function () {
        editingEntry = { bookId: b.id, idx: -1 };
        render();
      });
    });

    var createBtn = document.getElementById("createWIBtn");
    if (createBtn) createBtn.addEventListener("click", createBook);
    var importBtn = document.getElementById("importWIBtn");
    var fileInput = document.getElementById("wiFileInput");
    if (importBtn && fileInput) {
      importBtn.addEventListener("click", function () { fileInput.click(); });
      fileInput.addEventListener("change", function () {
        if (!this.files.length) return;
        importBook(this.files[0]);
        this.value = "";
      });
    }
  }

  // ===== 条目编辑器 =====
  function renderEntryEditor(panel) {
    var book = findBook(editingEntry.bookId);
    if (!book) { editingEntry = null; render(); return; }
    var entries = getEntries(book);
    var isNew = editingEntry.idx === -1;
    var e = isNew ? {
      key: [], keysecondary: [], comment: "", content: "", constant: false,
      selective: false, order: 100, position: 0, disable: false, depth: 4,
      probability: 100, group: "", groupWeight: 100, sticky: 0, cooldown: 0
    } : normalizeEntry(entries[editingEntry.idx] || {});

    var html = '<div class="char-editor">';
    html += '<div class="char-editor-header">'
      + '<button class="btn btn-secondary btn-sm" id="wiEntryBack">← 返回 ' + esc(book.name || '') + '</button>'
      + '<span class="char-editor-title">' + (isNew ? '新建条目' : '编辑条目') + '</span>'
      + '</div>';

    html += '<div class="char-editor-section"><div class="char-editor-section-title">条目信息</div>';
    html += '<div class="char-field"><label>备注 / 标题</label>'
      + '<input type="text" id="wiComment" class="settings-input" value="' + esc(e.comment || '') + '" placeholder="条目备注（不发送给 AI）"></div>';
    html += '<div class="char-field"><label>主关键词 (逗号分隔)</label>'
      + '<input type="text" id="wiKeys" class="settings-input" value="' + esc((e.key || []).join(", ")) + '" placeholder="触发此条目的关键词"></div>';
    html += '<div class="char-field"><label>次关键词 (选择性逻辑)</label>'
      + '<input type="text" id="wiKeysSecondary" class="settings-input" value="' + esc((e.keysecondary || []).join(", ")) + '" placeholder="可选，配合选择性逻辑使用"></div>';
    html += '<div class="char-field"><label>内容</label>'
      + '<textarea id="wiContent" class="settings-input char-textarea" rows="6" placeholder="条目内容，支持 {{char}} {{user}} 等宏">' + esc(e.content || '') + '</textarea></div>';
    html += '</div>';

    html += '<div class="char-editor-section"><div class="char-editor-section-title">触发设置</div>';
    html += '<div class="regex-placement-grid">';
    html += cbOpt("wiConstant", "常驻 (Constant)", e.constant, "始终激活，不需要关键词触发");
    html += cbOpt("wiSelective", "选择性 (Selective)", e.selective, "需要主关键词+次关键词同时匹配");
    html += cbOpt("wiDisabled", "禁用", e.disable, "暂时禁用此条目");
    html += '</div>';

    html += '<div class="regex-depth-row">'
      + '<div class="char-field" style="flex:1"><label>插入位置</label>'
      + '<select id="wiPosition" class="settings-input">';
    for (var p = 0; p < POSITIONS.length; p++) {
      var pos = POSITIONS[p];
      var posVal = typeof e.position === "number" ? e.position : e.position;
      // ST 用数字: 0=before_char, 1=after_char, 2=before_example, 3=after_example
      var selected = false;
      if (typeof posVal === "number") {
        selected = p === posVal;
      } else {
        selected = pos.value === posVal;
      }
      html += '<option value="' + esc(pos.value) + '"' + (selected ? ' selected' : '') + '>' + esc(pos.label) + '</option>';
    }
    html += '</select></div>'
      + '<div class="char-field" style="flex:1"><label>插入顺序</label>'
      + '<input type="number" id="wiOrder" class="settings-input" value="' + (e.order || 100) + '" min="0"></div>'
      + '<div class="char-field" style="flex:1"><label>扫描深度</label>'
      + '<input type="number" id="wiDepth" class="settings-input" value="' + (e.depth || 4) + '" min="0"></div>'
      + '</div>';

    html += '<div class="regex-depth-row">'
      + '<div class="char-field" style="flex:1"><label>触发概率 %</label>'
      + '<input type="number" id="wiProbability" class="settings-input" value="' + (e.probability != null ? e.probability : 100) + '" min="0" max="100"></div>'
      + '<div class="char-field" style="flex:1"><label>分组</label>'
      + '<input type="text" id="wiGroup" class="settings-input" value="' + esc(e.group || '') + '" placeholder="可选"></div>'
      + '<div class="char-field" style="flex:1"><label>分组权重</label>'
      + '<input type="number" id="wiGroupWeight" class="settings-input" value="' + (e.groupWeight || 100) + '" min="0"></div>'
      + '</div>';
    html += '</div>';

    html += '<div class="char-editor-footer">'
      + '<button class="btn btn-secondary" id="wiEntryCancel">取消</button>'
      + '<button class="btn btn-primary" id="wiEntrySave">' + (isNew ? '添加' : '保存') + '</button>'
      + '</div></div>';

    panel.innerHTML = html;

    document.getElementById("wiEntryBack").addEventListener("click", function () { editingEntry = null; render(); });
    document.getElementById("wiEntryCancel").addEventListener("click", function () { editingEntry = null; render(); });
    document.getElementById("wiEntrySave").addEventListener("click", function () { saveEntry(book, isNew); });
  }

  function cbOpt(id, label, checked, title) {
    return '<label class="regex-cb-label" title="' + esc(title || '') + '">'
      + '<input type="checkbox" id="' + id + '"' + (checked ? ' checked' : '') + '>'
      + '<span>' + esc(label) + '</span></label>';
  }

  function saveEntry(book, isNew) {
    var val = function (id) { var el = document.getElementById(id); return el ? el.value : ""; };
    var cb = function (id) { var el = document.getElementById(id); return el ? el.checked : false; };
    var parseKeys = function (s) { return s.split(",").map(function (k) { return k.trim(); }).filter(function (k) { return k; }); };

    var entry = {
      uid: isNew ? Date.now() : (getEntries(book)[editingEntry.idx] || {}).uid || Date.now(),
      key: parseKeys(val("wiKeys")),
      keysecondary: parseKeys(val("wiKeysSecondary")),
      comment: val("wiComment"),
      content: val("wiContent"),
      constant: cb("wiConstant"),
      selective: cb("wiSelective"),
      disable: cb("wiDisabled"),
      enabled: !cb("wiDisabled"),
      order: parseInt(val("wiOrder")) || 100,
      position: POSITIONS.findIndex(function (p) { return p.value === val("wiPosition"); }),
      depth: parseInt(val("wiDepth")) || 4,
      probability: parseInt(val("wiProbability")),
      useProbability: true,
      group: val("wiGroup"),
      groupWeight: parseInt(val("wiGroupWeight")) || 100,
      groupOverride: false,
      addMemo: true,
      displayIndex: 0,
      sticky: 0,
      cooldown: 0,
      delay: 0,
      role: null,
      scanDepth: null,
      caseSensitive: null,
      matchWholeWords: null,
      automationId: ""
    };

    var entries = getEntries(book);
    if (isNew) {
      entries.push(entry);
    } else {
      entries[editingEntry.idx] = entry;
    }
    setEntries(book, entries);

    fetch("/api/worldinfo/" + encodeURIComponent(book.id), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(book)
    }).then(function (r) { if (r.ok) { editingEntry = null; load(); } })
      .catch(function (e) { alert("保存失败"); });
  }

  // ===== 操作 =====
  function createBook() {
    var name = prompt("世界书名称：");
    if (!name) return;
    fetch("/api/worldinfo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name })
    }).then(function (r) { if (r.ok) load(); })
      .catch(function (e) { console.error("[worldinfo-ui] create error:", e); });
  }

  function deleteBook(id) {
    fetch("/api/worldinfo/" + encodeURIComponent(id), { method: "DELETE" })
      .then(function (r) { if (r.ok) { if (expandedBookId === id) expandedBookId = null; load(); } })
      .catch(function (e) { console.error("[worldinfo-ui] delete error:", e); });
  }

  function toggleEntry(bookId, idx, enabled) {
    var book = findBook(bookId);
    if (!book) return;
    var entries = getEntries(book);
    if (entries[idx]) {
      entries[idx].disable = !enabled;
      entries[idx].enabled = enabled;
      setEntries(book, entries);
      fetch("/api/worldinfo/" + encodeURIComponent(bookId), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(book)
      }).catch(function (e) { console.error("[worldinfo-ui] toggle error:", e); });
    }
  }

  function deleteEntry(bookId, idx) {
    var book = findBook(bookId);
    if (!book) return;
    var entries = getEntries(book);
    entries.splice(idx, 1);
    setEntries(book, entries);
    fetch("/api/worldinfo/" + encodeURIComponent(bookId), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(book)
    }).then(function (r) { if (r.ok) load(); })
      .catch(function (e) { console.error("[worldinfo-ui] delete entry error:", e); });
  }

  function updateBookSettings(bookId) {
    var book = findBook(bookId);
    if (!book) return;
    var sd = document.querySelector('.wi-scan-depth[data-id="' + bookId + '"]');
    var tb = document.querySelector('.wi-token-budget[data-id="' + bookId + '"]');
    var rc = document.querySelector('.wi-recursive[data-id="' + bookId + '"]');
    if (sd) book.scan_depth = parseInt(sd.value) || 4;
    if (tb) book.token_budget = parseInt(tb.value) || 2048;
    if (rc) book.recursive_scanning = rc.checked;
    fetch("/api/worldinfo/" + encodeURIComponent(bookId), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(book)
    }).catch(function (e) { console.error("[worldinfo-ui] settings error:", e); });
  }

  function exportBook(bookId) {
    var book = findBook(bookId);
    if (!book) return;
    // 导出为 ST 兼容格式
    var exportData = convertToSTFormat(book);
    var blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (book.name || "worldinfo") + ".json";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function importBook(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        var book = convertFromSTFormat(data, file.name.replace(/\.json$/i, ""));
        fetch("/api/worldinfo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: book.name })
        }).then(function (r) { return r.json(); }).then(function (created) {
          // 用创建的 ID 保存完整数据
          book.id = created.id;
          return fetch("/api/worldinfo/" + encodeURIComponent(created.id), {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(book)
          });
        }).then(function () {
          alert("世界书导入成功");
          load();
        }).catch(function (e) { alert("导入失败: " + e); });
      } catch (e) { alert("JSON 解析失败: " + e.message); }
    };
    reader.readAsText(file);
  }

  // ===== ST 格式转换 =====
  /** ST 格式: { entries: { "0": {...}, "1": {...} } } */
  function convertFromSTFormat(data, fallbackName) {
    var book = {
      name: fallbackName || "导入的世界书",
      scan_depth: 4,
      token_budget: 2048,
      recursive_scanning: false,
      entries: []
    };

    if (data.entries && typeof data.entries === "object" && !Array.isArray(data.entries)) {
      // ST 格式：entries 是对象 { "0": {...}, "1": {...} }
      var keys = Object.keys(data.entries).sort(function (a, b) { return parseInt(a) - parseInt(b); });
      book.entries = keys.map(function (k) { return normalizeEntry(data.entries[k]); });
    } else if (Array.isArray(data.entries)) {
      // chatSD 格式：entries 是数组
      book.entries = data.entries.map(normalizeEntry);
    } else if (data.key || data.keys) {
      // 单条目
      book.entries = [normalizeEntry(data)];
    }

    if (data.scan_depth) book.scan_depth = data.scan_depth;
    if (data.token_budget) book.token_budget = data.token_budget;
    if (data.recursive_scanning) book.recursive_scanning = data.recursive_scanning;
    if (data.name) book.name = data.name;

    return book;
  }

  function convertToSTFormat(book) {
    var entries = getEntries(book);
    var stEntries = {};
    for (var i = 0; i < entries.length; i++) {
      stEntries[String(i)] = entries[i];
    }
    return { entries: stEntries };
  }

  function normalizeEntry(raw) {
    return {
      uid: raw.uid || Date.now(),
      key: raw.key || raw.keys || [],
      keysecondary: raw.keysecondary || raw.secondary_keys || [],
      comment: raw.comment || raw.name || "",
      content: raw.content || "",
      constant: raw.constant || false,
      selective: raw.selective || false,
      order: raw.order || raw.insertion_order || 100,
      position: raw.position != null ? raw.position : 0,
      disable: raw.disable || (raw.enabled === false) || false,
      enabled: raw.enabled !== undefined ? raw.enabled : (raw.disable ? false : true),
      displayIndex: raw.displayIndex || 0,
      addMemo: raw.addMemo !== undefined ? raw.addMemo : true,
      group: raw.group || "",
      groupOverride: raw.groupOverride || false,
      groupWeight: raw.groupWeight || 100,
      sticky: raw.sticky || 0,
      cooldown: raw.cooldown || 0,
      delay: raw.delay || 0,
      probability: raw.probability != null ? raw.probability : 100,
      depth: raw.depth || raw.scan_depth || 4,
      useProbability: raw.useProbability !== undefined ? raw.useProbability : true,
      role: raw.role || null,
      excludeRecursion: raw.excludeRecursion || false,
      preventRecursion: raw.preventRecursion || false,
      scanDepth: raw.scanDepth || null,
      caseSensitive: raw.caseSensitive || null,
      matchWholeWords: raw.matchWholeWords || null,
      automationId: raw.automationId || ""
    };
  }

  // ===== 工具 =====
  function findBook(id) {
    for (var i = 0; i < books.length; i++) { if (books[i].id === id) return books[i]; }
    return null;
  }

  /** 兼容 ST 和 chatSD 两种 entries 格式 */
  function getEntries(book) {
    if (!book) return [];
    if (Array.isArray(book.entries)) return book.entries;
    if (book.entries && typeof book.entries === "object") {
      return Object.keys(book.entries).sort(function (a, b) { return parseInt(a) - parseInt(b); }).map(function (k) { return book.entries[k]; });
    }
    return [];
  }

  function setEntries(book, arr) {
    book.entries = arr;
  }

  function init() { load(); }
  C.worldInfoUI = { init: init, render: render, load: load };
})();
