/* chatSD v0.3 — settings-ui.js */
(function () {
  "use strict";

  var C = window.ChatSD;
  var state = C.state;

  var SETTINGS_KEY = "chatsd-settings";
  var defaultSettings = {
    bubbleOpacity: 0.75,
    fontSize: 14,
    avatarShape: "circle",
    bgImage: null,
    theme: ""
  };

  // 端点缓存
  var endpoints = [];
  var activeEndpointId = "";

  function load() {
    try {
      var raw = localStorage.getItem(SETTINGS_KEY);
      state.settings = raw ? Object.assign({}, defaultSettings, JSON.parse(raw)) : Object.assign({}, defaultSettings);
    } catch (e) {
      state.settings = Object.assign({}, defaultSettings);
    }
    return state.settings;
  }

  function save(s) {
    s = s || state.settings;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (e) {}
  }

  function apply(s) {
    s = s || state.settings;
    var root = document.documentElement;
    root.style.setProperty("--bubble-opacity", s.bubbleOpacity);
    root.style.setProperty("--font-size-base", s.fontSize + "px");
    var radiusMap = { circle: "50%", rounded: "10px", square: "2px" };
    root.style.setProperty("--avatar-radius", radiusMap[s.avatarShape] || "50%");
    if (s.bgImage) {
      root.style.setProperty("--bg-image", 'url("' + s.bgImage + '")');
    } else {
      root.style.setProperty("--bg-image", "none");
    }
    root.style.setProperty("--surface-ai", "rgba(26,35,50," + s.bubbleOpacity + ")");
    root.style.setProperty("--surface-user", "rgba(30,58,95," + s.bubbleOpacity + ")");
    if (s.theme) {
      document.body.setAttribute("data-theme", s.theme);
    } else {
      document.body.removeAttribute("data-theme");
    }
  }

  function updateBgPreview() {
    var bgPreview = document.getElementById("bgPreview");
    if (!bgPreview) return;
    var s = state.settings;
    if (s.bgImage) {
      bgPreview.style.backgroundImage = 'url("' + s.bgImage + '")';
      bgPreview.innerHTML = "";
    } else {
      bgPreview.style.backgroundImage = "";
      bgPreview.innerHTML = '<span class="bg-preview-text">无背景图片</span>';
    }
  }

  function initUI() {
    var s = state.settings;

    // === 主题切换 ===
    var themeBtns = document.querySelectorAll(".theme-btn");
    themeBtns.forEach(function (btn) {
      btn.classList.toggle("active", (btn.dataset.theme || "") === (s.theme || ""));
      btn.addEventListener("click", function () {
        themeBtns.forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        s.theme = btn.dataset.theme || "";
        apply(s);
        save(s);
      });
    });

    // === 气泡不透明度 ===
    var opSlider = document.getElementById("settingBubbleOpacity");
    var opVal = document.getElementById("valBubbleOpacity");
    if (opSlider) {
      opSlider.value = s.bubbleOpacity;
      if (opVal) opVal.textContent = s.bubbleOpacity;
      opSlider.addEventListener("input", function () {
        var v = parseFloat(opSlider.value);
        s.bubbleOpacity = v;
        if (opVal) opVal.textContent = v.toFixed(2);
        apply(s); save(s);
      });
    }

    // === 字体大小 ===
    var fsSlider = document.getElementById("settingFontSize");
    var fsVal = document.getElementById("valFontSize");
    if (fsSlider) {
      fsSlider.value = s.fontSize;
      if (fsVal) fsVal.textContent = s.fontSize + "px";
      fsSlider.addEventListener("input", function () {
        var v = parseInt(fsSlider.value);
        s.fontSize = v;
        if (fsVal) fsVal.textContent = v + "px";
        apply(s); save(s);
      });
    }

    // === 头像形状 ===
    var shapeBtns = document.querySelectorAll(".shape-btn");
    shapeBtns.forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.shape === s.avatarShape);
      btn.addEventListener("click", function () {
        shapeBtns.forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        s.avatarShape = btn.dataset.shape;
        apply(s); save(s);
      });
    });

    // === 背景图片 ===
    var bgFileInput = document.getElementById("bgFileInput");
    if (bgFileInput) {
      bgFileInput.addEventListener("change", function () {
        var file = bgFileInput.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function (e) {
          s.bgImage = e.target.result;
          apply(s); save(s); updateBgPreview();
        };
        reader.readAsDataURL(file);
        bgFileInput.value = "";
      });
    }

    var bgClearBtn = document.getElementById("bgClearBtn");
    if (bgClearBtn) {
      bgClearBtn.addEventListener("click", function () {
        s.bgImage = null;
        apply(s); save(s); updateBgPreview();
      });
    }

    updateBgPreview();
    initConnectionUI();
  }

  // === LLM API 连接配置（多端点） ===
  function initConnectionUI() {
    var epSelect = document.getElementById("endpointSelect");
    var addBtn = document.getElementById("addEndpointBtn");
    var delBtn = document.getElementById("deleteEndpointBtn");
    var nameInput = document.getElementById("settingEndpointName");
    var urlInput = document.getElementById("settingApiUrl");
    var keyInput = document.getElementById("settingApiKey");
    var modelInput = document.getElementById("settingModelName");
    var modelSelect = document.getElementById("modelSelect");
    var fetchModelsBtn = document.getElementById("fetchModelsBtn");
    var sdUrlInput = document.getElementById("settingSdApiUrl");
    var saveBtn = document.getElementById("saveConnectionBtn");
    var testBtn = document.getElementById("testConnectionBtn");
    var toggleBtn = document.getElementById("toggleApiKey");
    var statusEl = document.getElementById("connectionStatus");

    if (!epSelect || !urlInput || !keyInput) return;

    // 加载端点列表
    function loadEndpoints() {
      return fetch("/api/config").then(function (r) { return r.json(); }).then(function (cfg) {
        endpoints = cfg.endpoints || [];
        activeEndpointId = cfg.activeEndpointId || "";
        if (cfg.sdApiUrl) sdUrlInput.value = cfg.sdApiUrl;
        renderEndpointSelect();
        // 如果有活跃端点，选中它
        if (activeEndpointId) {
          epSelect.value = activeEndpointId;
          fillFromEndpoint(activeEndpointId);
        } else {
          // 没有端点，用主配置填充
          urlInput.value = cfg.apiUrl || "";
          modelInput.value = cfg.modelName || "";
          nameInput.value = "";
        }
      }).catch(function () {});
    }

    function renderEndpointSelect() {
      var html = '<option value="">-- 手动配置 --</option>';
      for (var i = 0; i < endpoints.length; i++) {
        var ep = endpoints[i];
        var selected = ep.id === activeEndpointId ? " selected" : "";
        html += '<option value="' + ep.id + '"' + selected + '>' + escHtml(ep.name || ep.apiUrl) + '</option>';
      }
      epSelect.innerHTML = html;
    }

    function fillFromEndpoint(epId) {
      if (!epId) {
        nameInput.value = "";
        urlInput.value = "";
        keyInput.value = "";
        modelInput.value = "";
        return;
      }
      var ep = endpoints.find(function (e) { return e.id === epId; });
      if (ep) {
        nameInput.value = ep.name || "";
        urlInput.value = ep.apiUrl || "";
        keyInput.value = ""; // 不回填密钥，显示 placeholder
        keyInput.placeholder = ep.apiKey === "***" ? "已设置（留空不修改）" : "sk-...";
        modelInput.value = ep.modelName || "";
      }
    }

    function escHtml(s) {
      var d = document.createElement("div");
      d.textContent = s;
      return d.innerHTML;
    }

    // 切换端点
    epSelect.addEventListener("change", function () {
      var epId = epSelect.value;
      if (epId) {
        // 切换活跃端点
        fetch("/api/config", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ activeEndpointId: epId })
        }).then(function () {
          activeEndpointId = epId;
          fillFromEndpoint(epId);
          showStatus(statusEl, "✅ 已切换到: " + (endpoints.find(function(e){return e.id===epId;}) || {}).name, "success");
        }).catch(function () {
          showStatus(statusEl, "❌ 切换失败", "error");
        });
      } else {
        fillFromEndpoint("");
      }
    });

    // 添加端点
    addBtn.addEventListener("click", function () {
      var name = prompt("端点名称（如：Gemini、Claude、本地Ollama）：");
      if (!name) return;
      fetch("/api/endpoints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name,
          apiUrl: urlInput.value.trim() || "https://api.openai.com/v1",
          apiKey: keyInput.value.trim() || "",
          modelName: modelInput.value.trim() || "gpt-4o"
        })
      }).then(function (r) { return r.json(); }).then(function (newEp) {
        if (newEp.id) {
          showStatus(statusEl, "✅ 已添加: " + name, "success");
          loadEndpoints().then(function () {
            epSelect.value = newEp.id;
            // 自动切换到新端点
            fetch("/api/config", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ activeEndpointId: newEp.id })
            });
            activeEndpointId = newEp.id;
            fillFromEndpoint(newEp.id);
          });
        }
      }).catch(function () {
        showStatus(statusEl, "❌ 添加失败", "error");
      });
    });

    // 删除端点
    delBtn.addEventListener("click", function () {
      var epId = epSelect.value;
      if (!epId) { showStatus(statusEl, "请先选择一个端点", "error"); return; }
      var ep = endpoints.find(function (e) { return e.id === epId; });
      if (!confirm("确定删除端点 \"" + (ep ? ep.name : epId) + "\"？")) return;
      fetch("/api/endpoints/" + encodeURIComponent(epId), { method: "DELETE" })
        .then(function () {
          showStatus(statusEl, "✅ 已删除", "success");
          loadEndpoints();
        }).catch(function () {
          showStatus(statusEl, "❌ 删除失败", "error");
        });
    });

    // API Key 显示/隐藏切换
    if (toggleBtn) {
      toggleBtn.addEventListener("click", function () {
        var isPassword = keyInput.type === "password";
        keyInput.type = isPassword ? "text" : "password";
        toggleBtn.title = isPassword ? "隐藏" : "显示";
      });
    }

    // 保存配置
    if (saveBtn) {
      saveBtn.addEventListener("click", function () {
        var epId = epSelect.value;
        saveBtn.disabled = true;
        saveBtn.textContent = "保存中...";

        if (epId) {
          // 更新现有端点
          var body = {};
          if (nameInput.value.trim()) body.name = nameInput.value.trim();
          if (urlInput.value.trim()) body.apiUrl = urlInput.value.trim();
          if (keyInput.value.trim()) body.apiKey = keyInput.value.trim();
          if (modelInput.value.trim()) body.modelName = modelInput.value.trim();

          // 同时更新 SD URL（全局配置）
          var globalBody = {};
          if (sdUrlInput.value.trim()) globalBody.sdApiUrl = sdUrlInput.value.trim();

          Promise.all([
            fetch("/api/endpoints/" + encodeURIComponent(epId), {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body)
            }),
            Object.keys(globalBody).length > 0 ? fetch("/api/config", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(globalBody)
            }) : Promise.resolve()
          ]).then(function () {
            showStatus(statusEl, "✅ 配置已保存", "success");
            loadEndpoints();
          }).catch(function () {
            showStatus(statusEl, "❌ 保存失败", "error");
          }).finally(function () {
            saveBtn.disabled = false;
            saveBtn.textContent = "保存配置";
          });
        } else {
          // 手动配置模式，直接更新主配置
          var cfgBody = {};
          if (urlInput.value.trim()) cfgBody.apiUrl = urlInput.value.trim();
          if (keyInput.value.trim()) cfgBody.apiKey = keyInput.value.trim();
          if (modelInput.value.trim()) cfgBody.modelName = modelInput.value.trim();
          if (sdUrlInput.value.trim()) cfgBody.sdApiUrl = sdUrlInput.value.trim();

          fetch("/api/config", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(cfgBody)
          }).then(function (res) {
            if (res.ok) {
              showStatus(statusEl, "✅ 配置已保存", "success");
            } else {
              showStatus(statusEl, "❌ 保存失败 (" + res.status + ")", "error");
            }
          }).catch(function () {
            showStatus(statusEl, "❌ 保存失败", "error");
          }).finally(function () {
            saveBtn.disabled = false;
            saveBtn.textContent = "保存配置";
          });
        }
      });
    }

    // 测试连接（走后端代理，使用服务端存储的密钥）
    if (testBtn) {
      testBtn.addEventListener("click", function () {
        testBtn.textContent = "测试中...";
        testBtn.disabled = true;

        fetch("/api/test-connection", { method: "POST" })
          .then(function (r) { return r.json(); })
          .then(function (result) {
            if (result.ok) {
              showStatus(statusEl, "✅ LLM API 连接成功", "success");
            } else {
              showStatus(statusEl, "❌ LLM API 返回 " + (result.status || "错误") + (result.error ? ": " + result.error.slice(0, 80) : ""), "error");
            }
          }).catch(function () {
            showStatus(statusEl, "❌ 测试请求失败", "error");
          }).finally(function () {
            testBtn.textContent = "测试连接";
            testBtn.disabled = false;
          });
      });
    }

    // 初始加载
    loadEndpoints();

    // === 模型列表获取 ===
    if (fetchModelsBtn && modelSelect) {
      fetchModelsBtn.addEventListener("click", function () {
        fetchModelsBtn.disabled = true;
        modelSelect.style.display = "block";
        modelSelect.innerHTML = '<option value="">加载中...</option>';

        fetch("/api/llm/models")
          .then(function (r) {
            if (!r.ok) throw new Error("HTTP " + r.status);
            return r.json();
          })
          .then(function (data) {
            var models = data.models || [];
            if (models.length === 0) {
              modelSelect.innerHTML = '<option value="">未找到可用模型</option>';
              return;
            }
            var currentModel = modelInput.value.trim();
            var html = '<option value="">-- 选择模型 (' + models.length + ' 个可用) --</option>';
            for (var i = 0; i < models.length; i++) {
              var m = models[i];
              var sel = m.id === currentModel ? " selected" : "";
              var label = m.id;
              if (m.owned_by) label += "  (" + m.owned_by + ")";
              html += '<option value="' + escHtml(m.id) + '"' + sel + '>' + escHtml(label) + '</option>';
            }
            modelSelect.innerHTML = html;
          })
          .catch(function (err) {
            modelSelect.innerHTML = '<option value="">获取失败: ' + escHtml(String(err)) + '</option>';
          })
          .finally(function () {
            fetchModelsBtn.disabled = false;
          });
      });

      modelSelect.addEventListener("change", function () {
        var val = modelSelect.value;
        if (val) {
          modelInput.value = val;
        }
      });
    }
  }

  function showStatus(el, text, type) {
    if (!el) return;
    el.textContent = text;
    el.className = "connection-status " + (type || "");
    clearTimeout(el._timer);
    el._timer = setTimeout(function () {
      el.textContent = "";
      el.className = "connection-status";
    }, 4000);
  }

  C.settings = {
    load: load,
    save: save,
    apply: apply,
    initUI: initUI
  };
})();
