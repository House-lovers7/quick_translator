import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadScript } from "./helpers/load-script.mjs";

const tooltipPath = fileURLToPath(new URL("../src/content/tooltip.js", import.meta.url));

class FakeClassList {
  constructor() {
    this.values = new Set();
  }
  add(value) {
    this.values.add(value);
  }
  remove(value) {
    this.values.delete(value);
  }
}

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.style = {};
    this.classList = new FakeClassList();
    this.isConnected = true;
    this.offsetWidth = 180;
    this.offsetHeight = 64;
    this.textContent = "";
    this.className = "";
  }
  appendChild(child) {
    this.children.push(child);
    return child;
  }
  append(...children) {
    this.children.push(...children);
  }
  attachShadow() {
    this.shadowRootForTest = new FakeElement("shadow-root");
    return this.shadowRootForTest;
  }
}

function createEnvironment() {
  const elements = [];
  const document = {
    createElement(tagName) {
      const element = new FakeElement(tagName);
      elements.push(element);
      return element;
    },
    documentElement: new FakeElement("html"),
  };
  const window = { innerWidth: 1024, innerHeight: 768 };
  return { document, elements, window };
}

test("tooltip badge reflects both source and configured target languages", () => {
  const env = createEnvironment();
  const { get } = loadScript(tooltipPath, env);
  const tooltip = get("QTTooltip");

  tooltip.show({ left: 10, right: 110, top: 20, bottom: 40, width: 100 }, "zh", "en");

  const badge = env.elements.find((element) => element.className === "badge");
  assert.equal(badge.textContent, "中国語 → 英語");
});
