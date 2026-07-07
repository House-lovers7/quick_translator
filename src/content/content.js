// Quick Translator - オーケストレーター
// 選択検知 → 言語判定 → 翻訳 → ツールチップ表示。
// translator.js / tooltip.js の後にロードされる（manifest の js 配列順）。

"use strict";

(() => {
  const DEBOUNCE_MS = 120;
  const MAX_TEXT_LEN = 2000;

  const settings = {
    enabled: true,
    targetLang: "ja",
    disabledSites: [],
  };

  let debounceTimer = 0;
  let currentToken = { cancelled: true }; // 走行中の翻訳を無効化するトークン
  let unsupportedWarned = false;

  // ---- 設定 -----------------------------------------------------------

  function siteDisabled() {
    const h = location.hostname;
    return settings.disabledSites.some((s) => h === s || h.endsWith("." + s));
  }

  async function loadSettings() {
    try {
      const stored = await chrome.storage.sync.get(["enabled", "targetLang", "disabledSites"]);
      if (typeof stored.enabled === "boolean") settings.enabled = stored.enabled;
      if (typeof stored.targetLang === "string") settings.targetLang = stored.targetLang;
      if (Array.isArray(stored.disabledSites)) settings.disabledSites = stored.disabledSites;
    } catch {
      /* storage 不可の文脈ではデフォルトで動く */
    }
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    if (changes.enabled) settings.enabled = changes.enabled.newValue;
    if (changes.targetLang) settings.targetLang = changes.targetLang.newValue;
    if (changes.disabledSites) settings.disabledSites = changes.disabledSites.newValue;
    if (!settings.enabled) QTTooltip.hide();
  });

  // ---- 選択処理 ---------------------------------------------------------

  function isEditableContext(selection) {
    const anchor = selection.anchorNode;
    if (!anchor) return false;
    const el = anchor.nodeType === Node.ELEMENT_NODE ? anchor : anchor.parentElement;
    if (!el) return false;
    if (el.closest("input, textarea, [contenteditable=''], [contenteditable='true']")) return true;
    return false;
  }

  async function handleSelection() {
    if (!settings.enabled || siteDisabled()) return;

    const selection = window.getSelection();
    const text = selection ? selection.toString().trim() : "";

    if (!text) {
      cancel();
      QTTooltip.hide();
      return;
    }
    if (text.length > MAX_TEXT_LEN) return; // ページ全選択などは対象外
    if (isEditableContext(selection)) return; // 入力欄での選択は邪魔しない

    if (!QTEngine.supported()) {
      if (!unsupportedWarned) {
        unsupportedWarned = true;
        console.warn(
          "[QuickTranslator] Chrome内蔵Translator APIが利用できません。" +
            "Chrome 138以降のデスクトップ版が必要です。"
        );
      }
      return;
    }

    const t0 = performance.now();

    // 前の翻訳をキャンセルして新しいトークンを発行
    cancel();
    const token = { cancelled: false };
    currentToken = token;

    const sourceLanguage = await QTEngine.detectLanguage(text);
    if (token.cancelled) return;
    // 翻訳先と同じ言語（=読める言語）なら出さない
    if (!sourceLanguage || sourceLanguage === settings.targetLang) return;
    if (sourceLanguage.startsWith(settings.targetLang + "-")) return;

    const rect = selection.getRangeAt(0).getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;
    QTTooltip.show(rect, sourceLanguage);

    let shown = false;
    try {
      await QTEngine.translate({
        text,
        sourceLanguage,
        targetLanguage: settings.targetLang,
        token,
        onPartial(partial) {
          if (token.cancelled) return;
          if (!shown) {
            shown = true;
            QTEngine.log(`selection→first paint: ${Math.round(performance.now() - t0)}ms`);
          }
          QTTooltip.update(partial);
        },
        onDownloadProgress(loaded) {
          if (token.cancelled) return;
          QTTooltip.status(`言語パックをダウンロード中… ${Math.round(loaded * 100)}%`);
        },
      });
    } catch (err) {
      if (token.cancelled) return;
      QTEngine.log("translate failed", err);
      QTTooltip.status(`この言語ペア（${sourceLanguage}→${settings.targetLang}）は翻訳できません`);
    }
  }

  function cancel() {
    currentToken.cancelled = true;
  }

  function scheduleHandle() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(handleSelection, DEBOUNCE_MS);
  }

  // ---- イベント配線 ------------------------------------------------------

  document.addEventListener("mouseup", (e) => {
    if (QTTooltip.containsEvent(e)) return; // ツールチップ内の訳文コピー操作
    scheduleHandle();
  });

  // Shift+矢印などキーボード選択にも反応する
  document.addEventListener("keyup", (e) => {
    if (e.key === "Shift" || (e.shiftKey && e.key.startsWith("Arrow"))) scheduleHandle();
  });

  document.addEventListener("mousedown", (e) => {
    if (QTTooltip.containsEvent(e)) return;
    cancel();
    QTTooltip.hide();
  });

  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && QTTooltip.visible()) {
        cancel();
        QTTooltip.hide();
      }
    },
    true
  );

  window.addEventListener("scroll", () => {
    if (QTTooltip.visible()) {
      cancel();
      QTTooltip.hide();
    }
  }, { passive: true });

  // ---- 起動 -------------------------------------------------------------

  loadSettings().then(() => {
    if (settings.enabled && !siteDisabled()) {
      QTEngine.prewarm(settings.targetLang);
    }
  });
})();
