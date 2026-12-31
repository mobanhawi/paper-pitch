/* El Tashkeela · Legacy Browser & Old iPad/iOS Safari (12+) Compatibility Shim (Pure ES5) */
(function () {
  "use strict";

  // 1. globalThis polyfill (required by Go wasm_exec.js on Safari < 12.1)
  if (typeof globalThis === "undefined") {
    try {
      Object.defineProperty(Object.prototype, "__el_gt__", {
        get: function () { return this; },
        configurable: true
      });
      __el_gt__.globalThis = __el_gt__;
      delete Object.prototype.__el_gt__;
    } catch (e) {
      if (typeof window !== "undefined") window.globalThis = window;
      else if (typeof self !== "undefined") self.globalThis = self;
    }
  }

  // 2. String.prototype.replaceAll polyfill (missing in Safari < 13.1)
  if (typeof String.prototype.replaceAll !== "function") {
    String.prototype.replaceAll = function (search, replacement) {
      var str = String(this);
      if (search instanceof RegExp) {
        if (!search.global) {
          throw new TypeError("String.prototype.replaceAll called with a non-global RegExp");
        }
        return str.replace(search, replacement);
      }
      var s = String(search);
      if (s === "") {
        return str.split("").join(String(replacement));
      }
      if (typeof replacement === "function") {
        var out = "";
        var idx = 0;
        var pos;
        while ((pos = str.indexOf(s, idx)) !== -1) {
          out += str.slice(idx, pos) + String(replacement(s, pos, str));
          idx = pos + s.length;
        }
        return out + str.slice(idx);
      }
      return str.split(s).join(String(replacement));
    };
  }

  // 3. Array.prototype.flat & flatMap polyfills (safety for Safari < 12)
  if (typeof Array.prototype.flat !== "function") {
    Array.prototype.flat = function (depth) {
      var d = depth === undefined ? 1 : Number(depth);
      var flatten = function (arr, level) {
        var res = [];
        for (var i = 0; i < arr.length; i++) {
          if (!(i in arr)) continue;
          var item = arr[i];
          if (Array.isArray(item) && level > 0) {
            var sub = flatten(item, level - 1);
            for (var j = 0; j < sub.length; j++) res.push(sub[j]);
          } else {
            res.push(item);
          }
        }
        return res;
      };
      return flatten(this, d);
    };
  }
  if (typeof Array.prototype.flatMap !== "function") {
    Array.prototype.flatMap = function (cb, thisArg) {
      var mapped = Array.prototype.map.call(this, cb, thisArg);
      return mapped.flat(1);
    };
  }

  // 4. Object.fromEntries polyfill (missing in Safari < 12.1)
  if (typeof Object.fromEntries !== "function") {
    Object.fromEntries = function (entries) {
      var obj = {};
      if (!entries) return obj;
      for (var i = 0; i < entries.length; i++) {
        var pair = entries[i];
        if (pair && pair.length >= 2) obj[pair[0]] = pair[1];
      }
      return obj;
    };
  }

  // 5. Promise.allSettled polyfill (missing in Safari < 13)
  if (typeof Promise !== "undefined" && typeof Promise.allSettled !== "function") {
    Promise.allSettled = function (promises) {
      return Promise.all(
        Array.prototype.map.call(promises, function (p) {
          return Promise.resolve(p).then(
            function (value) { return { status: "fulfilled", value: value }; },
            function (reason) { return { status: "rejected", reason: reason }; }
          );
        })
      );
    };
  }

  // 6. HTMLDialogElement.showModal / close fallback (missing in Safari < 15.4)
  if (typeof document !== "undefined") {
    var testDlg = document.createElement("dialog");
    if (typeof testDlg.showModal !== "function") {
      var patchDialog = function (el) {
        if (!el || typeof el.showModal === "function") return;
        el.showModal = function () {
          el.setAttribute("open", "");
          el.classList.add("is-dialog-polyfill-open");
        };
        el.close = function () {
          el.removeAttribute("open");
          el.classList.remove("is-dialog-polyfill-open");
        };
      };
      var patchAllDialogs = function () {
        var dialogs = document.querySelectorAll("dialog");
        for (var i = 0; i < dialogs.length; i++) patchDialog(dialogs[i]);
      };
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", patchAllDialogs);
      } else {
        patchAllDialogs();
      }
    }
  }

  // 7. Automatic WebP -> PNG/JPG fallback for iOS 12 / iOS 13 Safari (which lack WebP decoding)
  var toFallbackAssetUrl = function (src) {
    if (!src || typeof src !== "string") return src;
    if (!/\.webp(\?.*)?$/i.test(src)) return src;
    var isPng = /\/(?:logo|badge-)/i.test(src);
    return src.replace(/\.webp(\?.*)?$/i, (isPng ? ".png" : ".jpg") + "$1");
  };
  if (typeof window !== "undefined") {
    window.__elFallbackAsset = toFallbackAssetUrl;
  }

  if (typeof document !== "undefined") {
    var fallbackWebpImg = function (el) {
      if (!el || el.tagName !== "IMG") return;
      if (el.getAttribute("data-webp-fb") === "1") return;
      var cur = el.currentSrc || el.getAttribute("src") || el.src || "";
      if (!/\.webp(\?.*)?$/i.test(cur)) return;
      el.setAttribute("data-webp-fb", "1");
      if (el.parentNode && el.parentNode.tagName === "PICTURE") {
        var sources = el.parentNode.querySelectorAll("source");
        for (var i = 0; i < sources.length; i++) {
          el.parentNode.removeChild(sources[i]);
        }
      }
      el.src = toFallbackAssetUrl(cur);
    };
    document.addEventListener(
      "error",
      function (ev) {
        fallbackWebpImg(ev && ev.target);
      },
      true
    );
    var healFailedImages = function () {
      var imgs = document.querySelectorAll("img");
      for (var i = 0; i < imgs.length; i++) {
        if (imgs[i].complete && imgs[i].naturalWidth === 0) {
          fallbackWebpImg(imgs[i]);
        }
      }
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", healFailedImages);
    } else {
      healFailedImages();
    }
  }
})();
