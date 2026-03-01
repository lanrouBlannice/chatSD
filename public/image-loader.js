/* chatSD v0.3 — image-loader.js */
(function () {
  "use strict";

  var C = window.ChatSD;

  /**
   * preloadAndShow(containerEl, imageUrl, options)
   * Shows skeleton + simulated progress bar, preloads image,
   * then fades in the real image and fades out skeleton.
   *
   * options: { onLoad, alt, className, clickable }
   */
  function preloadAndShow(containerEl, imageUrl, options) {
    options = options || {};

    // Build skeleton wrapper
    var wrapper = document.createElement("div");
    wrapper.className = "img-loader-wrapper";

    var skeleton = document.createElement("div");
    skeleton.className = "img-loader-skeleton";

    var progressBar = document.createElement("div");
    progressBar.className = "img-loader-progress";
    var progressFill = document.createElement("div");
    progressFill.className = "img-loader-progress-fill";
    progressBar.appendChild(progressFill);

    skeleton.appendChild(progressBar);
    wrapper.appendChild(skeleton);
    containerEl.appendChild(wrapper);

    // Simulate progress animation
    var simPct = 0;
    var simTimer = setInterval(function () {
      simPct += Math.random() * 15 + 5;
      if (simPct > 90) simPct = 90;
      progressFill.style.width = simPct + "%";
    }, 200);

    // Preload image
    var img = new Image();
    img.onload = function () {
      clearInterval(simTimer);
      // Fill to 100%
      progressFill.style.transition = "width 0.3s ease";
      progressFill.style.width = "100%";

      setTimeout(function () {
        // Create real image element
        var realImg = document.createElement("img");
        realImg.src = imageUrl;
        realImg.alt = options.alt || "";
        realImg.className = "img-loader-real " + (options.className || "");
        realImg.style.opacity = "0";
        realImg.loading = "lazy";

        wrapper.appendChild(realImg);

        // Fade in image, fade out skeleton
        requestAnimationFrame(function () {
          realImg.style.transition = "opacity 0.4s ease";
          realImg.style.opacity = "1";
          skeleton.style.transition = "opacity 0.3s ease";
          skeleton.style.opacity = "0";

          setTimeout(function () {
            skeleton.remove();
          }, 350);
        });

        if (options.onLoad) options.onLoad(realImg);
      }, 350);
    };

    img.onerror = function () {
      clearInterval(simTimer);
      skeleton.innerHTML = '<div class="img-loader-error">图片加载失败</div>';
    };

    img.src = imageUrl;

    return wrapper;
  }

  C.imageLoader = {
    preloadAndShow: preloadAndShow
  };
})();
