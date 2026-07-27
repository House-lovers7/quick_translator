import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadScript } from "./helpers/load-script.mjs";

const translatorPath = fileURLToPath(new URL("../src/content/translator.js", import.meta.url));

test("translation results are cached per language pair and text", async () => {
  let calls = 0;
  const Translator = {
    create: async () => ({
      async translate(text) {
        calls += 1;
        return `訳:${text}`;
      },
    }),
    availability: async () => "available",
  };
  const LanguageDetector = { create: async () => ({ detect: async () => [] }) };
  const { get } = loadScript(translatorPath, { LanguageDetector, self: { LanguageDetector, Translator }, Translator });
  const engine = get("QTEngine");
  const partials = [];
  const options = {
    text: "hello",
    sourceLanguage: "en",
    targetLanguage: "ja",
    onPartial: (value) => partials.push(value),
    token: { cancelled: false },
  };

  assert.equal(await engine.translate(options), "訳:hello");
  assert.equal(await engine.translate(options), "訳:hello");
  assert.equal(calls, 1);
  assert.deepEqual(partials, ["訳:hello", "訳:hello"]);
});

test("language detection falls back to script heuristics when the detector fails", async () => {
  const Translator = { create: async () => ({}), availability: async () => "available" };
  const LanguageDetector = {
    availability: async () => "unavailable",
    create: async () => { throw new Error("model unavailable"); },
  };
  const { get } = loadScript(translatorPath, { LanguageDetector, self: { LanguageDetector, Translator }, Translator });
  const engine = get("QTEngine");

  assert.equal(await engine.detectLanguage("plain English text"), "en");
  assert.equal(await engine.detectLanguage("中文文本"), "zh");
  assert.equal(await engine.detectLanguage("日本語です"), "ja");
});

test("language detector reports model download progress before detection", async () => {
  const progress = [];
  const Translator = { create: async () => ({}), availability: async () => "available" };
  const LanguageDetector = {
    availability: async () => "downloadable",
    create: async ({ monitor }) => {
      monitor({
        addEventListener(type, listener) {
          assert.equal(type, "downloadprogress");
          listener({ loaded: 0.5 });
        },
      });
      return { detect: async () => [{ detectedLanguage: "fr", confidence: 0.99 }] };
    },
  };
  const { get } = loadScript(translatorPath, { LanguageDetector, self: { LanguageDetector, Translator }, Translator });
  const engine = get("QTEngine");

  assert.equal(await engine.detectLanguage("Bonjour tout le monde", (value) => progress.push(value)), "fr");
  assert.deepEqual(progress, [0, 0.5]);
});

test("prewarm does not start a downloadable detector without user activation", async () => {
  let detectorCreates = 0;
  const Translator = { create: async () => ({}), availability: async () => "unavailable" };
  const LanguageDetector = {
    availability: async () => "downloadable",
    create: async () => {
      detectorCreates += 1;
      return { detect: async () => [] };
    },
  };
  const self = {
    LanguageDetector,
    Translator,
    requestIdleCallback(callback) {
      callback();
    },
  };
  const { get } = loadScript(translatorPath, {
    LanguageDetector,
    requestIdleCallback: self.requestIdleCallback,
    self,
    Translator,
  });
  const engine = get("QTEngine");

  engine.prewarm("ja");
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(detectorCreates, 0);
});

test("prewarm creates an already available detector", async () => {
  let detectorCreates = 0;
  const Translator = { create: async () => ({}), availability: async () => "unavailable" };
  const LanguageDetector = {
    availability: async () => "available",
    create: async () => {
      detectorCreates += 1;
      return { detect: async () => [] };
    },
  };
  const self = {
    LanguageDetector,
    Translator,
    requestIdleCallback(callback) {
      callback();
    },
  };
  const { get } = loadScript(translatorPath, {
    LanguageDetector,
    requestIdleCallback: self.requestIdleCallback,
    self,
    Translator,
  });
  const engine = get("QTEngine");

  engine.prewarm("ja");
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(detectorCreates, 1);
});
