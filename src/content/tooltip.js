// Quick Translator - ツールチップUI
// Shadow DOM でページのCSSから隔離した表示層。グローバル QTTooltip を公開する。

"use strict";

const QTTooltip = (() => {
  const HOST_ID = "quick-translator-host";
  let host = null;
  let box = null;
  let bodyEl = null;
  let badgeEl = null;

  const LANG_LABELS = {
    en: "英語",
    zh: "中国語",
    "zh-Hant": "中国語(繁)",
    ja: "日本語",
    ko: "韓国語",
    fr: "フランス語",
    de: "ドイツ語",
    es: "スペイン語",
    ru: "ロシア語",
  };

  function ensure() {
    if (host && host.isConnected) return;
    host = document.createElement("div");
    host.id = HOST_ID;
    // ページレイアウトに一切影響させない
    host.style.cssText = "all: initial; position: fixed; z-index: 2147483647; top: 0; left: 0;";
    const shadow = host.attachShadow({ mode: "closed" });

    const style = document.createElement("style");
    style.textContent = `
      .box {
        position: fixed;
        max-width: 380px;
        min-width: 60px;
        box-sizing: border-box;
        padding: 8px 12px;
        background: rgba(24, 25, 30, 0.96);
        color: #f2f2f5;
        font: 13px/1.6 -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Noto Sans JP", sans-serif;
        border-radius: 8px;
        box-shadow: 0 4px 20px rgba(0, 0, 0, 0.35);
        pointer-events: auto;
        overflow-wrap: break-word;
        display: none;
      }
      .badge {
        display: block;
        font-size: 10px;
        color: #9aa0ac;
        margin-bottom: 2px;
        user-select: none;
      }
      .body {
        white-space: pre-wrap;
        user-select: text;
        cursor: text;
      }
      .body.pending { color: #9aa0ac; }
    `;
    shadow.appendChild(style);

    box = document.createElement("div");
    box.className = "box";
    badgeEl = document.createElement("span");
    badgeEl.className = "badge";
    bodyEl = document.createElement("div");
    bodyEl.className = "body";
    box.appendChild(badgeEl);
    box.appendChild(bodyEl);
    shadow.appendChild(box);

    document.documentElement.appendChild(host);
  }

  function position(rect) {
    // 選択範囲の下に出す。下端からはみ出すなら上に反転
    const margin = 8;
    box.style.left = "0px";
    box.style.top = "0px";
    box.style.display = "block";
    const bw = box.offsetWidth;
    const bh = box.offsetHeight;

    let left = rect.left + rect.width / 2 - bw / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - bw - margin));

    let top = rect.bottom + margin;
    if (top + bh > window.innerHeight - margin) {
      top = rect.top - bh - margin;
      if (top < margin) top = margin;
    }
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
  }

  let lastRect = null;

  /** 選択範囲 rect の近くに「翻訳中…」状態で表示する */
  function show(rect, sourceLanguage, targetLanguage = "ja") {
    ensure();
    lastRect = rect;
    const sourceLabel = LANG_LABELS[sourceLanguage] || sourceLanguage || "";
    const targetLabel = LANG_LABELS[targetLanguage] || targetLanguage || "";
    badgeEl.textContent = sourceLabel && targetLabel ? `${sourceLabel} → ${targetLabel}` : "";
    bodyEl.textContent = "…";
    bodyEl.classList.add("pending");
    position(rect);
  }

  /** 訳文（累積）を差し替える。表示中でなければ何もしない */
  function update(text) {
    if (!box || box.style.display === "none") return;
    bodyEl.classList.remove("pending");
    bodyEl.textContent = text;
    if (lastRect) position(lastRect);
  }

  /** DL進捗などのステータス文を出す */
  function status(text) {
    if (!box || box.style.display === "none") return;
    bodyEl.classList.add("pending");
    bodyEl.textContent = text;
    if (lastRect) position(lastRect);
  }

  function hide() {
    if (box) box.style.display = "none";
    lastRect = null;
  }

  function visible() {
    return !!box && box.style.display !== "none";
  }

  /** イベントがツールチップ内部で起きたか（誤消去・再翻訳ループ防止に使う） */
  function containsEvent(event) {
    return !!host && event.composedPath && event.composedPath().includes(host);
  }

  return { show, update, status, hide, visible, containsEvent };
})();
