import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadScript } from "./helpers/load-script.mjs";

const contentPath = fileURLToPath(new URL("../src/content/content.js", import.meta.url));

async function flushAsyncWork() {
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
}

function createEnvironment({ text = "日本語です", detectedLanguage = "ja", detectorProgress = null } = {}) {
  const listeners = new Map();
  let storageChangeListener;
  const tooltipCalls = { hide: 0, show: 0, status: [] };
  const prewarmCalls = [];
  const selection = {
    anchorNode: { nodeType: 1, closest: () => null },
    toString: () => text,
    getRangeAt: () => ({
      getBoundingClientRect: () => ({ left: 20, right: 120, top: 20, bottom: 40, width: 100, height: 20 }),
    }),
  };

  const document = {
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
  };
  const window = {
    getSelection: () => selection,
    addEventListener(type, listener) {
      listeners.set(`window:${type}`, listener);
    },
  };
  const chrome = {
    storage: {
      sync: {
        get: async () => ({ enabled: true, targetLang: "ja", disabledSites: [] }),
      },
      onChanged: {
        addListener(listener) {
          storageChangeListener = listener;
        },
      },
    },
  };
  const QTEngine = {
    supported: () => true,
    detectLanguage: async (_text, onProgress) => {
      if (detectorProgress !== null && onProgress) onProgress(detectorProgress);
      return detectedLanguage;
    },
    translate: async () => "translated",
    prewarm(target) {
      prewarmCalls.push(target);
    },
    log() {},
  };
  const QTTooltip = {
    containsEvent: () => false,
    hide() {
      tooltipCalls.hide += 1;
    },
    show() {
      tooltipCalls.show += 1;
    },
    update() {},
    status(value) {
      tooltipCalls.status.push(value);
    },
    visible: () => true,
  };

  loadScript(contentPath, {
    chrome,
    clearTimeout() {},
    document,
    location: { hostname: "example.com" },
    Node: { ELEMENT_NODE: 1 },
    performance: { now: () => 1 },
    QTEngine,
    QTTooltip,
    setTimeout(callback) {
      queueMicrotask(callback);
      return 1;
    },
    window,
  });

  return {
    listeners,
    prewarmCalls,
    storageChange: (...args) => storageChangeListener(...args),
    tooltipCalls,
  };
}

test("keyboard selection hides a stale tooltip when the selected language matches the target", async () => {
  const env = createEnvironment();
  await flushAsyncWork();
  env.tooltipCalls.hide = 0;

  env.listeners.get("keyup")({ key: "Shift", shiftKey: false });
  await flushAsyncWork();

  assert.equal(env.tooltipCalls.hide, 1);
  assert.equal(env.tooltipCalls.show, 0);
});

test("oversized selections hide a stale tooltip instead of leaving old content visible", async () => {
  const env = createEnvironment({ text: "x".repeat(2001), detectedLanguage: "en" });
  await flushAsyncWork();
  env.tooltipCalls.hide = 0;

  env.listeners.get("keyup")({ key: "Shift", shiftKey: false });
  await flushAsyncWork();

  assert.equal(env.tooltipCalls.hide, 1);
  assert.equal(env.tooltipCalls.show, 0);
});

test("changing the target language cancels stale UI and prewarms the new target", async () => {
  const env = createEnvironment();
  await flushAsyncWork();
  env.tooltipCalls.hide = 0;
  env.prewarmCalls.length = 0;

  env.storageChange({ targetLang: { oldValue: "ja", newValue: "en" } }, "sync");

  assert.equal(env.tooltipCalls.hide, 1);
  assert.deepEqual(env.prewarmCalls, ["en"]);
});

test("language model download progress is visible before translation starts", async () => {
  const env = createEnvironment({
    text: "Bonjour tout le monde",
    detectedLanguage: "fr",
    detectorProgress: 0.5,
  });
  await flushAsyncWork();
  env.tooltipCalls.show = 0;
  env.tooltipCalls.status.length = 0;

  env.listeners.get("keyup")({ key: "Shift", shiftKey: false });
  await flushAsyncWork();

  assert.ok(env.tooltipCalls.show >= 1);
  assert.ok(env.tooltipCalls.status.includes("言語判定モデルをダウンロード中… 50%"));
});
