# Quick Translator

ブラウジング中にテキストを選択した**瞬間**、日本語訳をツールチップ表示する Chrome 拡張。

- **速い**: Chrome 内蔵 Translator API（Chrome 138+）でローカル実行。ネットワーク往復ゼロで、プリウォーム後は選択→表示 数十〜200ms を狙う
- **無料・秘匿**: APIキー不要・課金なし。選択テキストは一切外部送信されない。言語パックDL後はオフラインでも動く
- **邪魔しない**: 日本語を選択しても出ない（言語自動判定）。入力欄では発動しない。Esc / 範囲外クリック / スクロールで消える

## 要件

- Chrome 138 以降（デスクトップ版）。モバイル不可
- 初回のみ言語パックのダウンロードが必要（オプションページから事前DL推奨）

## インストール

1. `chrome://extensions` を開く
2. 右上の「デベロッパーモード」を ON
3. 「パッケージ化されていない拡張機能を読み込む」→ このディレクトリを選択
4. 自動で開く設定ページで「英語 → 日本語」等の言語パックをダウンロード

## 使い方

外国語のテキストをマウスで選択するだけ。選択範囲の下に訳が出ます。

- 消す: Esc / 範囲外クリック / スクロール
- キーボード選択（Shift+矢印）にも反応
- サイト別に無効化: 設定ページの「無効にするサイト」に1行1ドメイン

## 構成

```
manifest.json            MV3。permissions は storage のみ
src/content/
  translator.js          Translator/LanguageDetector ラッパ + プリウォーム + LRUキャッシュ
  tooltip.js             Shadow DOM ツールチップ（ページCSSから隔離）
  content.js             選択監視・言語判定・キャンセル制御
src/options/             設定 + 言語パック事前DL
src/background.js        インストール時デフォルト設定のみ
```

## レイテンシ設計

1. ページロード時（idle）に DL 済みペアの Translator インスタンスを事前生成（`create()` のコストを選択時に払わない）
2. ひらがな/カタカナ検出の 0ms ヒューリスティックで日本語選択を即座に除外
3. LRU キャッシュ（200件）で同一テキストの再選択は即時
4. 120 文字超は `translateStreaming()` で最初のチャンクから逐次描画

デバッグ: `src/content/translator.js` の `DEBUG` を `true` にすると、選択→初回描画の実測 ms を console に出力。

## 既知の制約

- Translator API は top-level window / same-origin iframe のみ。クロスオリジン iframe 内の選択は翻訳できない
- 翻訳品質は Chrome 内蔵モデル準拠（実務レベルだが LLM ほどの文脈理解はない）。将来的に「詳しく」ボタンで LLM フォールバックを足せる設計余地あり

<!-- BEGIN GENERATED ENGINEERING HANDBOOK -->
## Engineering handbook

- [Start here](./docs/engineering/README.md)
- [Architecture / system diagram](./docs/engineering/02_architecture.md)
- [API](./docs/engineering/04_api.md) / [Data model](./docs/engineering/05_data_model.md) / [Screens](./docs/engineering/06_screen_design.md)
- Detected check: manifest script未検出
- Snapshot: API 0 / entity 0 / screen 0 / test files 0
- Data sources: persistent schema未検出
- Handoff gaps: 3 P0/P1 items — [details](./docs/engineering/00_one_pager.md#引継ぎ時の未解決ギャップ)

> Generated from the current checkout. Existing ADR/schema/runbook remains authoritative; production state is not asserted.
<!-- END GENERATED ENGINEERING HANDBOOK -->
