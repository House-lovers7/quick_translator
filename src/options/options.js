// Quick Translator - オプションページ
// 設定の読み書きと、言語パックの事前ダウンロード。

"use strict";

const PACK_PAIRS = [
  { source: "en", label: "英語 → 日本語" },
  { source: "zh", label: "中国語(簡体) → 日本語" },
  { source: "zh-Hant", label: "中国語(繁体) → 日本語" },
  { source: "ko", label: "韓国語 → 日本語" },
];

const $ = (id) => document.getElementById(id);

// ---- 設定の読み書き -----------------------------------------------------

async function loadSettings() {
  const stored = await chrome.storage.sync.get(["enabled", "targetLang", "disabledSites"]);
  $("enabled").checked = stored.enabled !== false;
  $("targetLang").value = stored.targetLang || "ja";
  $("disabledSites").value = (stored.disabledSites || []).join("\n");
}

async function saveSettings() {
  const disabledSites = $("disabledSites")
    .value.split("\n")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  await chrome.storage.sync.set({
    enabled: $("enabled").checked,
    targetLang: $("targetLang").value,
    disabledSites,
  });
  const saved = $("saved");
  saved.style.visibility = "visible";
  setTimeout(() => (saved.style.visibility = "hidden"), 1500);
}

$("save").addEventListener("click", saveSettings);
$("enabled").addEventListener("change", saveSettings);
$("targetLang").addEventListener("change", () => {
  saveSettings();
  renderPacks();
});

// ---- 言語パック管理 -------------------------------------------------------

async function packState(source, target) {
  try {
    return await Translator.availability({ sourceLanguage: source, targetLanguage: target });
  } catch {
    return "unavailable";
  }
}

const STATE_LABELS = {
  available: "✅ ダウンロード済み",
  downloadable: "未ダウンロード",
  downloading: "ダウンロード中…",
  unavailable: "この環境では未対応",
};

async function renderPacks() {
  const container = $("packs");
  container.textContent = "";

  if (!("Translator" in self)) {
    container.textContent =
      "⚠️ Translator API が利用できません。Chrome 138 以降のデスクトップ版が必要です。";
    return;
  }

  const target = $("targetLang").value || "ja";
  for (const pair of PACK_PAIRS) {
    if (pair.source === target) continue;

    const row = document.createElement("div");
    row.className = "pack";
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = pair.label;
    const state = document.createElement("span");
    state.className = "state";
    const button = document.createElement("button");
    button.textContent = "ダウンロード";
    const bar = document.createElement("progress");
    bar.max = 1;
    bar.value = 0;
    bar.hidden = true;

    row.append(name, state, button, bar);
    container.appendChild(row);

    const availability = await packState(pair.source, target);
    state.textContent = STATE_LABELS[availability] || availability;
    button.hidden = availability !== "downloadable" && availability !== "downloading";

    button.addEventListener("click", async () => {
      button.disabled = true;
      bar.hidden = false;
      state.textContent = STATE_LABELS.downloading;
      try {
        await Translator.create({
          sourceLanguage: pair.source,
          targetLanguage: target,
          monitor(m) {
            m.addEventListener("downloadprogress", (e) => {
              bar.value = e.loaded;
            });
          },
        });
        state.textContent = STATE_LABELS.available;
        button.hidden = true;
      } catch (err) {
        state.textContent = `失敗: ${err.message || err}`;
        button.disabled = false;
      } finally {
        bar.hidden = true;
      }
    });
  }
}

loadSettings().then(renderPacks);
