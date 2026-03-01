/* chatSD v0.3 — lightbox.js */
(function () {
  "use strict";

  var C = window.ChatSD;

  /**
   * show(src) — display fullscreen image preview
   */
  function show(src) {
    var overlay = document.getElementById("lightboxOverlay");
    var img = document.getElementById("lightboxImage");
    if (!overlay || !img) return;
    img.src = src;
    overlay.hidden = false;
  }

  /**
   * download(url, filename) — force browser download using fetch → blob → objectURL
   * This method bypasses <a> tag issues and browser extension interference.
   */
  function download(url, filename) {
    filename = filename || "chatsd-image.png";

    // Extract a better filename from URL if possible
    if (filename === "chatsd-image.png" || filename === "sd-output.png") {
      var parts = url.split("/");
      var lastPart = parts[parts.length - 1];
      if (lastPart && /\.(png|jpg|jpeg|gif|webp)$/i.test(lastPart)) {
        filename = lastPart;
      }
    }

    // Always use fetch → blob → objectURL for reliable downloads
    fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error("Download failed: " + res.status);
        return res.blob();
      })
      .then(function (blob) {
        var blobUrl = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = blobUrl;
        a.download = filename;
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        // Cleanup after a short delay
        setTimeout(function () {
          document.body.removeChild(a);
          URL.revokeObjectURL(blobUrl);
        }, 300);
      })
      .catch(function (err) {
        console.error("[chatSD] Download error:", err);
        // Last resort: open in new tab
        window.open(url, "_blank");
      });
  }

  /**
   * init() — bind lightbox events
   */
  function init() {
    var overlay = document.getElementById("lightboxOverlay");
    var closeBtn = document.getElementById("lightboxClose");
    var dlBtn = document.getElementById("lightboxDownload");

    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        overlay.hidden = true;
      });
    }

    if (overlay) {
      overlay.addEventListener("click", function (e) {
        if (e.target === overlay) overlay.hidden = true;
      });
    }

    // Override download button — use fetch+blob method
    if (dlBtn) {
      dlBtn.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        var img = document.getElementById("lightboxImage");
        if (img && img.src) {
          var parts = img.src.split("/");
          var fname = parts[parts.length - 1] || "chatsd-image.png";
          download(img.src, fname);
        }
      });
    }
  }

  // Global shortcut for onclick handlers in HTML
  window.__lightbox = function (src) { show(src); };
  window.__download = function (url, name) { download(url, name); };

  C.lightbox = {
    show: show,
    download: download,
    init: init
  };
})();
