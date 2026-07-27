import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixture = fs.readFileSync(path.join(root, "tests/fixtures/selection-page.html"));
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "quick-translator-e2e-"));

function findChromeForTesting() {
  if (process.env.CHROME_FOR_TESTING_PATH) return process.env.CHROME_FOR_TESTING_PATH;
  const cacheRoot = path.join(os.homedir(), "Library/Caches/ms-playwright");
  if (!fs.existsSync(cacheRoot)) return null;
  const executableSuffix = "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
  const candidates = fs.readdirSync(cacheRoot)
    .filter((name) => name.startsWith("chromium-"))
    .map((name) => path.join(cacheRoot, name, executableSuffix))
    .filter((candidate) => fs.existsSync(candidate))
    .sort();
  return candidates.at(-1) || null;
}

const chromePath = findChromeForTesting();
assert.ok(
  chromePath,
  "Chrome for Testing is required. Set CHROME_FOR_TESTING_PATH to its executable."
);

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(check, { timeout = 15000, interval = 100 } = {}) {
  const deadline = Date.now() + timeout;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const value = await check();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await delay(interval);
  }
  throw lastError || new Error(`condition was not met within ${timeout}ms`);
}

function createPipeCdpClient(readable, writable) {
  const pending = new Map();
  const listeners = new Map();
  let nextId = 1;
  let buffer = Buffer.alloc(0);

  function listenerKey(method, sessionId) {
    return `${sessionId || ""}:${method}`;
  }

  function rejectPending(error) {
    for (const request of pending.values()) request.reject(error);
    pending.clear();
  }

  readable.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    let separatorIndex;
    while ((separatorIndex = buffer.indexOf(0)) !== -1) {
      const payload = buffer.subarray(0, separatorIndex).toString();
      buffer = buffer.subarray(separatorIndex + 1);
      if (!payload) continue;
      const message = JSON.parse(payload);
      if (!message.id) {
        for (const listener of listeners.get(listenerKey(message.method, message.sessionId)) || []) {
          listener(message.params || {});
        }
        continue;
      }
      if (!pending.has(message.id)) continue;
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(`${message.error.code}: ${message.error.message}`));
      else resolve(message.result);
    }
  });
  readable.on("error", rejectPending);
  readable.on("end", () => rejectPending(new Error("Chrome DevTools pipe closed")));

  function send(sessionId, method, params = {}) {
    const id = nextId++;
    const result = new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    const message = { id, method, params };
    if (sessionId) message.sessionId = sessionId;
    writable.write(`${JSON.stringify(message)}\0`);
    return result;
  }

  function on(sessionId, method, listener) {
    const key = listenerKey(method, sessionId);
    if (!listeners.has(key)) listeners.set(key, []);
    listeners.get(key).push(listener);
  }

  return {
    async send(method, params = {}) {
      return send(null, method, params);
    },
    close() {
      writable.end();
    },
    on(method, listener) {
      on(null, method, listener);
    },
    session(sessionId) {
      return {
        send(method, params = {}) {
          return send(sessionId, method, params);
        },
        on(method, listener) {
          on(sessionId, method, listener);
        },
        close() {},
      };
    },
  };
}

function findNodeByClass(node, className) {
  const attributes = node.attributes || [];
  for (let index = 0; index < attributes.length; index += 2) {
    if (attributes[index] === "class" && attributes[index + 1]?.split(/\s+/).includes(className)) return node;
  }
  for (const child of [...(node.children || []), ...(node.shadowRoots || [])]) {
    const found = findNodeByClass(child, className);
    if (found) return found;
  }
  return null;
}

function collectNodeText(node) {
  const ownText = node.nodeType === 3 ? node.nodeValue || "" : "";
  return ownText + [...(node.children || []), ...(node.shadowRoots || [])]
    .map(collectNodeText)
    .join("");
}

async function readTooltipText(client) {
  const { root: documentRoot } = await client.send("DOM.getDocument", { depth: -1, pierce: true });
  const badge = findNodeByClass(documentRoot, "badge");
  const body = findNodeByClass(documentRoot, "body");
  if (!badge || !body) return null;
  return { badge: collectNodeText(badge).trim(), body: collectNodeText(body).trim() };
}

async function evaluateWithGesture(client, expression) {
  const evaluation = await client.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  if (evaluation.exceptionDetails) {
    throw new Error(
      evaluation.exceptionDetails.exception?.description ||
        evaluation.exceptionDetails.text ||
        "model preparation evaluation failed"
    );
  }
  return evaluation.result.value;
}

const server = http.createServer((request, response) => {
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(fixture);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
const testUrl = `http://127.0.0.1:${address.port}/`;

let browserProcess;
let browserClient;
let pageClient;
try {
  const headful = process.argv.includes("--headful");
  const chromeArgs = [
    "--no-first-run",
    "--no-default-browser-check",
    `--user-data-dir=${profileDir}`,
    "--remote-debugging-pipe",
    "--enable-unsafe-extension-debugging",
    testUrl,
  ];
  if (!headful) chromeArgs.unshift("--headless=new");
  browserProcess = spawn(
    chromePath,
    chromeArgs,
    { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] }
  );

  let stderr = "";
  browserProcess.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });
  browserClient = createPipeCdpClient(browserProcess.stdio[4], browserProcess.stdio[3]);

  const loadedExtension = await browserClient.send("Extensions.loadUnpacked", { path: root });
  const extensionId = loadedExtension.id;
  const installedExtensions = await browserClient.send("Extensions.getExtensions");
  const installedExtension = installedExtensions.extensions.find((extension) => extension.id === extensionId);
  assert.equal(installedExtension?.enabled, true, `extension was not enabled: ${stderr}`);

  const createdOptionsPage = await browserClient.send("Target.createTarget", {
    url: `chrome-extension://${extensionId}/src/options/options.html`,
  });
  const extensionTarget = await waitFor(async () => {
    const { targetInfos } = await browserClient.send("Target.getTargets");
    return targetInfos.find((target) => target.targetId === createdOptionsPage.targetId);
  });
  const attachedOptionsPage = await browserClient.send("Target.attachToTarget", {
    targetId: createdOptionsPage.targetId,
    flatten: true,
  });
  const optionsClient = browserClient.session(attachedOptionsPage.sessionId);
  await optionsClient.send("Runtime.enable");
  await waitFor(async () => {
    const result = await optionsClient.send("Runtime.evaluate", {
      expression: "document.readyState === 'complete'",
      returnByValue: true,
    });
    return result.result.value;
  });

  const modelTimeout = Number(process.env.E2E_MODEL_TIMEOUT_MS || 180000);
  const detectorPreparation = await evaluateWithGesture(optionsClient, `(async () => {
    const before = await LanguageDetector.availability();
    const progress = [];
    try {
      await Promise.race([
        LanguageDetector.create({
          monitor(m) {
            m.addEventListener('downloadprogress', (event) => progress.push(event.loaded));
          },
        }),
        new Promise((_, reject) => setTimeout(
          () => reject(new Error('LanguageDetector.create timed out')),
          ${modelTimeout}
        )),
      ]);
      return { before, after: await LanguageDetector.availability(), progress, error: null };
    } catch (error) {
      return { before, after: await LanguageDetector.availability(), progress, error: {
        name: error.name,
        message: error.message,
      } };
    }
  })()`);
  assert.equal(detectorPreparation.error, null, JSON.stringify(detectorPreparation));
  assert.equal(detectorPreparation.after, "available", JSON.stringify(detectorPreparation));

  const translatorPreparation = await evaluateWithGesture(optionsClient, `(async () => {
    const options = { sourceLanguage: 'en', targetLanguage: 'ja' };
    const before = await Translator.availability(options);
    const progress = [];
    try {
      await Promise.race([
        Translator.create({
          ...options,
          monitor(m) {
            m.addEventListener('downloadprogress', (event) => progress.push(event.loaded));
          },
        }),
        new Promise((_, reject) => setTimeout(
          () => reject(new Error('Translator.create timed out')),
          ${modelTimeout}
        )),
      ]);
      return { before, after: await Translator.availability(options), progress, error: null };
    } catch (error) {
      return { before, after: await Translator.availability(options), progress, error: {
        name: error.name,
        message: error.message,
      } };
    }
  })()`);
  assert.equal(translatorPreparation.error, null, JSON.stringify(translatorPreparation));
  assert.equal(translatorPreparation.after, "available", JSON.stringify(translatorPreparation));

  const createdPage = await browserClient.send("Target.createTarget", { url: `${testUrl}?after-extension=1` });
  const attachedPage = await browserClient.send("Target.attachToTarget", {
    targetId: createdPage.targetId,
    flatten: true,
  });
  pageClient = browserClient.session(attachedPage.sessionId);
  const executionContexts = [];
  const runtimeErrors = [];
  pageClient.on("Runtime.executionContextCreated", ({ context }) => executionContexts.push(context));
  pageClient.on("Runtime.exceptionThrown", ({ exceptionDetails }) => {
    runtimeErrors.push(exceptionDetails?.exception?.description || exceptionDetails?.text || "unknown exception");
  });
  pageClient.on("Runtime.consoleAPICalled", ({ type, args = [] }) => {
    runtimeErrors.push(`${type}: ${args.map((arg) => arg.value || arg.description || "").join(" ")}`);
  });
  await pageClient.send("Page.enable");
  await pageClient.send("DOM.enable");
  await pageClient.send("Runtime.enable");
  await pageClient.send("Accessibility.enable");
  await waitFor(async () => {
    const result = await pageClient.send("Runtime.evaluate", {
      expression: "document.readyState === 'complete'",
      returnByValue: true,
    });
    return result.result.value;
  });
  const contentScriptContext = await waitFor(() => executionContexts.find(
    (context) => context.auxData?.type === "isolated" && context.origin === `chrome-extension://${extensionId}`
  ));
  const rectResult = await pageClient.send("Runtime.evaluate", {
    expression: `(() => {
      const rect = document.querySelector('#source').getBoundingClientRect();
      return { startX: rect.left + 2, endX: rect.right - 2, y: rect.top + rect.height / 2 };
    })()`,
    returnByValue: true,
  });
  const { startX, endX, y } = rectResult.result.value;
  await pageClient.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: startX, y });
  await pageClient.send("Input.dispatchMouseEvent", {
    type: "mousePressed", x: startX, y, button: "left", buttons: 1, clickCount: 1,
  });
  await pageClient.send("Input.dispatchMouseEvent", {
    type: "mouseMoved", x: endX, y, button: "left", buttons: 1,
  });
  await pageClient.send("Input.dispatchMouseEvent", {
    type: "mouseReleased", x: endX, y, button: "left", buttons: 0, clickCount: 1,
  });
  const activationAfterNativeMouseUp = await pageClient.send("Runtime.evaluate", {
    contextId: contentScriptContext.id,
    expression: "({ isActive: navigator.userActivation.isActive, hasBeenActive: navigator.userActivation.hasBeenActive })",
    returnByValue: true,
  });
  await pageClient.send("Runtime.evaluate", {
    contextId: contentScriptContext.id,
    expression: "document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))",
    userGesture: true,
  });
  const activationAfterSyntheticMouseUp = await pageClient.send("Runtime.evaluate", {
    contextId: contentScriptContext.id,
    expression: "({ isActive: navigator.userActivation.isActive, hasBeenActive: navigator.userActivation.hasBeenActive })",
    returnByValue: true,
  });

  let tooltipPresent = false;
  try {
    tooltipPresent = await waitFor(
      async () => {
        const result = await pageClient.send("Runtime.evaluate", {
          expression: "Boolean(document.getElementById('quick-translator-host'))",
          returnByValue: true,
        });
        return result.result.value;
      },
      { timeout: 8000 }
    );
  } catch {
    const extensionContext = executionContexts.find(
      (context) => context.auxData?.type === "isolated" && context.origin === `chrome-extension://${extensionId}`
    );
    let isolatedWorld = null;
    if (extensionContext) {
      const result = await pageClient.send("Runtime.evaluate", {
        contextId: extensionContext.id,
        expression: `(async () => ({
          engine: typeof QTEngine,
          tooltip: typeof QTTooltip,
          translator: typeof Translator,
          detector: typeof LanguageDetector,
          supported: typeof QTEngine === 'object' ? QTEngine.supported() : false,
          selectedText: getSelection().toString(),
          detectorAvailability: await LanguageDetector.availability(),
          translatorAvailability: await Translator.availability({ sourceLanguage: 'en', targetLanguage: 'ja' })
        }))()`,
        awaitPromise: true,
        returnByValue: true,
      });
      isolatedWorld = result.result.value || result.exceptionDetails?.text;
    }
    throw new Error(`tooltip was not created: ${JSON.stringify({
      extensionContextFound: Boolean(extensionContext),
      extensionTarget: { type: extensionTarget.type, url: extensionTarget.url },
      contexts: executionContexts.map((context) => ({
        id: context.id,
        origin: context.origin,
        name: context.name,
        type: context.auxData?.type,
      })),
      isolatedWorld,
      runtimeErrors: runtimeErrors.slice(0, 10),
    })}`);
  }

  let latestTooltipText = null;
  let tooltipText;
  try {
    tooltipText = await waitFor(async () => {
      latestTooltipText = await readTooltipText(pageClient);
      if (!latestTooltipText?.body || latestTooltipText.body === "…") return null;
      if (latestTooltipText.body.includes("ダウンロード中")) return null;
      return latestTooltipText;
    }, { timeout: Number(process.env.E2E_TRANSLATION_TIMEOUT_MS || 180000), interval: 250 });
  } catch {
    throw new Error(`translation did not reach a terminal state: ${JSON.stringify({
      tooltip: latestTooltipText,
      activationAfterNativeMouseUp: activationAfterNativeMouseUp.result.value,
      activationAfterSyntheticMouseUp: activationAfterSyntheticMouseUp.result.value,
      runtimeErrors: runtimeErrors.slice(0, 10),
    })}`);
  }

  const translationVerified = tooltipText.badge === "英語 → 日本語"
    && /[ぁ-んァ-ン一-龯]/.test(tooltipText.body)
    && !tooltipText.body.includes("翻訳できません");

  assert.equal(tooltipPresent, true, "content script did not create the tooltip host");
  assert.ok(extensionId, "extension ID was not discovered");
  assert.equal(translationVerified, true, `translation did not complete: ${tooltipText.body}`);
  console.log(JSON.stringify({
    chrome: `${path.basename(chromePath)} (${headful ? "headful" : "headless"})`,
    extensionId,
    extensionTarget: extensionTarget.type,
    modelPreparation: {
      languageDetector: detectorPreparation,
      translator: translatorPreparation,
    },
    contentScriptInjected: true,
    tooltipPresent,
    tooltipText,
    translationVerified,
  }, null, 2));
} finally {
  pageClient?.close();
  browserClient?.close();
  if (browserProcess && browserProcess.exitCode === null) {
    const exited = new Promise((resolve) => browserProcess.once("exit", resolve));
    browserProcess.kill("SIGTERM");
    await Promise.race([exited, delay(3000)]);
  }
  server.close();
  fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
