// Quick Translator - service worker
// インストール時にデフォルト設定を入れるだけの最小構成。

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason !== "install") return;
  const defaults = {
    enabled: true,
    targetLang: "ja",
    disabledSites: [],
  };
  const stored = await chrome.storage.sync.get(Object.keys(defaults));
  const missing = {};
  for (const [key, value] of Object.entries(defaults)) {
    if (stored[key] === undefined) missing[key] = value;
  }
  if (Object.keys(missing).length > 0) {
    await chrome.storage.sync.set(missing);
  }
  // 初回インストール時は言語パック事前DLのためオプションページを開く
  chrome.runtime.openOptionsPage();
});
