<!-- generated-by: scripts/generate_engineering_docs.py -->
# quick-translator — One Pager / オンボーディング概要

> 生成日: 2026-07-15 / 対象: `quick_translator` / 確度: [高]
> 実装・manifest・既存資料の静的棚卸しに基づく。外部サービスの稼働状態と本番構成は未検証。

## コンセプト

Webページ上の選択テキストをChrome内蔵Translator APIで端末内翻訳し、選択位置へツールチップ表示するChrome拡張。

## 誰の何を解くか

- 対象領域: Chromeデスクトップで外国語ページを読む利用者
- 想定利用者: 選択操作だけで日本語訳を得たいユーザー
- 価値仮説: 外部送信やAPIキーなしで、閲覧フローを中断せず訳文を確認できる。

## 現在地

| 項目 | 観測結果 |
|---|---|
| 技術スタック | Manifest V3 / JavaScript / Chrome built-in AI |
| API | Translator / LanguageDetector / chrome.storage |
| データモデル | 0 unique entity signal |
| 画面 | options / closed Shadow DOM tooltip |
| 実行基盤 | Chrome 138+ desktop |
| package / module | content / options / service worker |
| tests | Node test 10件 + Chrome for Testing E2E |

## ソースマップ

| Component | Path | 責務 |
|---|---|---|
| `src` | `src` | 中核実装。詳細は配下moduleを参照 |

## 最初に使うコマンド

| 目的 | Command |
|---|---|
| 単体・統合 | `npm test` |
| 静的検証 | `npm run validate` |
| 提出ZIP生成 | `npm run build` |
| Chrome境界 | `npm run e2e` |

## 変更箇所の入口

| 変更対象 | 最初に読むpath | 同時に確認するもの |
|---|---|---|
| 選択・翻訳フロー | `src/content/content.js` | `translator.js`, `tooltip.js` |
| 初回モデル準備 | `src/options/options.js` | Chrome built-in AI公式仕様 |

## 境界検証結果

| Status | Requirement | 状態・理由 | Evidence |
|---|---|---|---|
| Resolved | `live_translation_boundary` | 2026-07-21、通常版Chrome 150のfresh一時プロファイルでLanguageDetectorが`downloadable`から`available`へ遷移（進捗0→100%）。`en→ja`モデル準備後、実訳文表示まで確認。 | `CHROME_FOR_TESTING_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm run e2e:headful` |

## スコープ境界

- [高] productionの稼働、外部provider設定、secret値は未確認。
- [高] API・DB・画面が未検出の場合は推測せず、実装入口の追加を課題として残す。
- [中] 初回変更前に `07_traceability.md` の根拠と未確認事項を確認する。
