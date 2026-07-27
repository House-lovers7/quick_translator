// Quick Translator - 翻訳エンジン層
// Chrome内蔵 Translator / LanguageDetector API のラッパ。
// content script 群の先頭でロードされ、グローバル QTEngine を公開する。

"use strict";

const QTEngine = (() => {
  const DEBUG = false; // true にすると選択→表示のレイテンシを console に出す

  const CACHE_MAX = 200;
  // 事前生成しておくソース言語（availability が 'available' のものだけ）
  const PREWARM_SOURCES = ["en", "zh"];

  /** @type {Map<string, Promise<Translator>>} "en>ja" -> Translator promise */
  const translators = new Map();
  /** @type {Map<string, string>} LRUキャッシュ "en>ja>text" -> 訳文 */
  const cache = new Map();
  /** @type {Promise<LanguageDetector>|null} */
  let detectorPromise = null;

  function log(...args) {
    if (DEBUG) console.log("[QuickTranslator]", ...args);
  }

  function supported() {
    return "Translator" in self && "LanguageDetector" in self;
  }

  // ---- 言語判定 -------------------------------------------------------

  // LanguageDetector を待たずに済む高速ヒューリスティック。
  // ひらがな/カタカナがあれば日本語と即断できる（翻訳不要の判定を0msで返す）。
  const KANA_RE = /[぀-ヿ]/;
  const CJK_RE = /[一-鿿]/;
  const LATIN_RE = /[a-zA-Z]/;

  function getDetector(onProgress) {
    if (!detectorPromise) {
      detectorPromise = LanguageDetector.create({
        monitor(m) {
          m.addEventListener("downloadprogress", (e) => {
            log(`language detector: ${Math.round(e.loaded * 100)}%`);
            if (onProgress) onProgress(e.loaded);
          });
        },
      }).catch((err) => {
        detectorPromise = null;
        throw err;
      });
    }
    return detectorPromise;
  }

  /**
   * 選択テキストのソース言語を判定する。
   * @returns {Promise<string|null>} BCP47コード。判定不能なら null
   */
  async function detectLanguage(text, onDownloadProgress) {
    if (KANA_RE.test(text)) return "ja";
    try {
      const state = await LanguageDetector.availability();
      if ((state === "downloadable" || state === "downloading") && onDownloadProgress) {
        onDownloadProgress(0);
      }
    } catch {
      /* availability を取得できなくても create() とフォールバックを試す */
    }
    try {
      const detector = await getDetector(onDownloadProgress);
      const results = await detector.detect(text);
      const top = results && results[0];
      if (top && top.confidence >= 0.4) return top.detectedLanguage;
    } catch (err) {
      log("LanguageDetector failed, falling back to heuristics", err);
    }
    // フォールバック: 文字種から推定
    if (CJK_RE.test(text)) return "zh";
    if (LATIN_RE.test(text)) return "en";
    return null;
  }

  // ---- Translator インスタンス管理 ------------------------------------

  /**
   * 言語ペアの Translator を取得（なければ生成）。
   * @param {(progress: number) => void} [onProgress] 言語パックDL進捗 0..1
   */
  function getTranslator(sourceLanguage, targetLanguage, onProgress) {
    const key = `${sourceLanguage}>${targetLanguage}`;
    if (translators.has(key)) return translators.get(key);

    const promise = Translator.create({
      sourceLanguage,
      targetLanguage,
      monitor(m) {
        m.addEventListener("downloadprogress", (e) => {
          log(`language pack ${key}: ${Math.round(e.loaded * 100)}%`);
          if (onProgress) onProgress(e.loaded);
        });
      },
    }).catch((err) => {
      translators.delete(key); // 失敗を固定化しない
      throw err;
    });

    translators.set(key, promise);
    return promise;
  }

  /**
   * ページロード時に呼ぶ。DL済みの言語ペアだけインスタンスを事前生成し、
   * 選択時のコストを translate() 呼び出しだけにする。
   */
  function prewarm(targetLanguage) {
    if (!supported()) return;
    const warm = async () => {
      try {
        const detectorState = await LanguageDetector.availability();
        if (detectorState === "available") getDetector().catch(() => {});
      } catch {
        /* 言語判定モデルは次のユーザー操作時に再試行する */
      }
      for (const src of PREWARM_SOURCES) {
        if (src === targetLanguage) continue;
        try {
          const state = await Translator.availability({
            sourceLanguage: src,
            targetLanguage,
          });
          if (state === "available") {
            getTranslator(src, targetLanguage).catch(() => {});
          }
        } catch {
          /* このペア未対応 */
        }
      }
    };
    if ("requestIdleCallback" in self) {
      requestIdleCallback(() => warm(), { timeout: 3000 });
    } else {
      setTimeout(warm, 500);
    }
  }

  // ---- キャッシュ ------------------------------------------------------

  function cacheGet(key) {
    if (!cache.has(key)) return undefined;
    const value = cache.get(key);
    cache.delete(key); // 触ったものを末尾へ（LRU）
    cache.set(key, value);
    return value;
  }

  function cacheSet(key, value) {
    if (cache.has(key)) cache.delete(key);
    cache.set(key, value);
    if (cache.size > CACHE_MAX) {
      cache.delete(cache.keys().next().value);
    }
  }

  // ---- 翻訳 -----------------------------------------------------------

  const STREAM_THRESHOLD = 120; // これより長い文はストリーミング表示

  /**
   * テキストを翻訳する。
   * @param {object} opts
   * @param {string} opts.text
   * @param {string} opts.sourceLanguage
   * @param {string} opts.targetLanguage
   * @param {(partial: string) => void} opts.onPartial 逐次訳文（累積文字列）
   * @param {(progress: number) => void} [opts.onDownloadProgress]
   * @param {{cancelled: boolean}} opts.token 呼び出し側のキャンセルトークン
   * @returns {Promise<string>} 完成した訳文
   */
  async function translate({ text, sourceLanguage, targetLanguage, onPartial, onDownloadProgress, token }) {
    const cacheKey = `${sourceLanguage}>${targetLanguage}>${text}`;
    const cached = cacheGet(cacheKey);
    if (cached !== undefined) {
      onPartial(cached);
      return cached;
    }

    const translator = await getTranslator(sourceLanguage, targetLanguage, onDownloadProgress);
    if (token.cancelled) return "";

    let result = "";
    if (text.length > STREAM_THRESHOLD) {
      const stream = translator.translateStreaming(text);
      for await (const chunk of stream) {
        if (token.cancelled) return "";
        result += chunk;
        onPartial(result);
      }
    } else {
      result = await translator.translate(text);
      if (token.cancelled) return "";
      onPartial(result);
    }

    cacheSet(cacheKey, result);
    return result;
  }

  return { supported, detectLanguage, translate, prewarm, DEBUG, log };
})();
