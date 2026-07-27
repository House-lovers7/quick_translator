<!-- generated-by: scripts/generate_engineering_docs.py -->
# quick-translator — Engineering Handbook / Start Here

> 生成日: 2026-07-15 / 対象: `quick_translator` / 確度: [高]
> 実装・manifest・既存資料の静的棚卸しに基づく。外部サービスの稼働状態と本番構成は未検証。

## 60分で把握する

1. コンセプト: 選択テキストをChrome内蔵AIでローカル翻訳するManifest V3拡張。
2. classification: Chrome extension / JavaScript / Chrome 138+
3. install: `chrome://extensions` からunpacked load、または提出ZIPをChrome Web Storeへアップロード
4. run/check: `npm run validate` / `npm run build` / `npm run e2e`
5. entrypoint: `manifest.json`、`src/content/content.js`、`src/options/options.html`

## 実装スナップショット

| 項目 | 現在値 | 最初に読むpath |
|---|---:|---|
| package/component | 3 | `src/content`, `src/options`, `src/background.js` |
| API | 3 | Translator / LanguageDetector / chrome.storage |
| entity | 0 | 未検出 |
| screen/entry UI | 2 | options / tooltip |
| test files | 4 | `tests/*.test.mjs` |

## 最初に確認する既存の正典候補

- `README.md`

既存ADR、OpenAPI、schema、運用runbookがある場合は、下記generated docsより先に読む。

## 境界検証

| Status | Requirement | 状態・理由 | Evidence |
|---|---|---|---|
| Resolved | `live_translation_boundary` | 通常版Chrome 150のfresh一時プロファイルでLanguageDetectorの0→100%進捗と実訳文表示を確認済み。 | `npm run e2e:headful` / `00_one_pager.md` |

## 読む順番

1. [One Pager](./00_one_pager.md)
2. [技術スタック比較](./01_stack_comparison.md)
3. [アーキテクチャ・システム構成](./02_architecture.md)
4. [ADR](./03_adrs/ADR-0001-current-implementation-baseline.md)
5. [API定義](./04_api.md)
6. [データモデル・ER図](./05_data_model.md)
7. [非機能要件・SLO/SLI](./05_nfr_slo.md)
8. [画面設計](./06_screen_design.md)
9. [P50/P90見積り](./06_estimation.md)
10. [実装トレーサビリティ](./07_traceability.md)
11. [学習・保守ロードマップ](./08_learning_roadmap.md)

## 使い方

- generated docsは実装発見用handbook。既存ADR、OpenAPI、schema、runbookがある場合は既存正典を優先する。
- path・数・versionは静的検出した事実。目的やpath由来の責務は `[中]` の推定を含む。
- production、external console、secret値、migration適用状態は未確認。
