import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadScript } from "./helpers/load-script.mjs";

const optionsPath = fileURLToPath(new URL("../src/options/options.js", import.meta.url));

class FakeElement {
  constructor(id = "") {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.style = {};
    this.hidden = false;
    this.disabled = false;
    this.checked = false;
    this.className = "";
    this.value = "";
    this._textContent = "";
  }
  set textContent(value) {
    this._textContent = value;
    if (value === "") this.children = [];
  }
  get textContent() {
    return this._textContent;
  }
  append(...children) {
    this.children.push(...children);
  }
  appendChild(child) {
    this.children.push(child);
    return child;
  }
  addEventListener(type, listener) {
    this.listeners.set(type, listener);
  }
}

async function flushAsyncWork() {
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
}

async function renderOptions(targetLang = "ja") {
  const ids = Object.fromEntries(
    ["enabled", "targetLang", "disabledSites", "save", "saved", "packs"].map((id) => [id, new FakeElement(id)])
  );
  const document = {
    getElementById: (id) => ids[id],
    createElement: () => new FakeElement(),
  };
  const chrome = {
    storage: {
      sync: {
        get: async () => ({ enabled: true, targetLang, disabledSites: [] }),
        set: async () => {},
      },
    },
  };
  const Translator = {
    availability: async () => "available",
    create: async () => ({}),
  };
  const LanguageDetector = {
    availability: async () => "downloadable",
    create: async () => ({ detect: async () => [] }),
  };

  loadScript(optionsPath, {
    chrome,
    document,
    LanguageDetector,
    self: { LanguageDetector, Translator },
    setTimeout: () => 1,
    Translator,
  });
  await flushAsyncWork();
  return ids.packs.children.map((row) => row.children[0]?.textContent).filter(Boolean);
}

test("options page offers a user-activated language detector download", async () => {
  const labels = await renderOptions("ja");
  assert.ok(labels.includes("言語判定モデル"));
});

test("translation pack labels reflect an English target", async () => {
  const labels = await renderOptions("en");
  assert.ok(labels.includes("中国語(簡体) → 英語"));
  assert.ok(!labels.some((label) => label.endsWith("→ 日本語")));
});
