# Quick Translator 1.0.1 ストア提出チェックリスト（手動操作用）

作成: 2026-07-28 / 対象: Chrome Web Store デベロッパーダッシュボード

エージェントによるブラウザ代行は Claude for Chrome 拡張が未接続のため実施していない。以下は人間が devconsole で操作する手順。

## 事前状態（2026-07-28 実測・根拠あり）

| 項目 | 値 |
|---|---|
| 提出パッケージ | `dist/quick-translator-1.0.1.zip`（13,996 bytes / 14 entries） |
| zip 内 manifest | version `1.0.1` / permissions `storage` のみ / content_scripts `<all_urls>` |
| `npm run build` | PASS（`manifest 1.0.1: 8 referenced files verified` / テスト 12 pass 0 fail） |
| `npm run e2e:headful` | PASS（Google Chrome 150.0.7871.182 / 実翻訳まで確認、2026-07-28） |
| git | `d12f370` にローカルタグ `v1.0.1`（push していない） |
| プライバシーポリシー URL | 到達可（2026-07-28 確認） |

zip の絶対パス:

```
/Users/tg/projects/app_development/quick_translator/dist/quick-translator-1.0.1.zip
```

## 手順

### C1 アカウント確認

`https://chrome.google.com/webstore/devconsole` を開き、右上のログインアカウントが **cokomo.gt@gmail.com** であることを確認する。違う場合は切り替える。

### C2 パブリッシャー切替

右上のパブリッシャードロップダウンで **Self-Publisher `6cb3412e-e451-4f58-b38e-bef37bb4e3c5`** を選ぶ。

- 表示されない場合のフォールバック: `https://chrome.google.com/webstore/devconsole/6cb3412e-e451-4f58-b38e-bef37bb4e3c5`（URL 形式は未確認）
- それでも見えなければ操作を止め、Chrome Web Store サポートへ再確認する（前回の回答は 2026-07-23）

Group Publisher `1f5fd650-1635-4330-be2e-0ab1eff0e67f` 配下の重複ドラフト `bcmendchaalnflglhaibfaickghkjhdn` は触らない（削除しない）。

### C3 アイテムを開く

アイテム **`ggfnngkedojbgfpmdpdnilicjepbdggn`**（Quick Translator: 選択した瞬間ローカル翻訳）を開き、公開中バージョンが **1.0.0** であることを確認する。

### C4 Package タブ

`Upload new package` → 上記 zip を選択 → アップロード後にバージョンが **1.0.1** と表示されることを確認する。

### C5 Store listing タブ（変更は2箇所のみ）

概要（Summary）、画像、カテゴリ、配布設定、その他の説明文は**変更しない**。

**置換1 — 【対応環境】の本文**

```
Chrome 138 以降（デスクトップ版）。初回のみ言語判定モデルと言語パックのダウンロードが必要です（設定ページから操作できます）。
```

**置換2 — 【使い方】の2行目**

```
2. 「言語判定モデル」と「英語 → 日本語」などの言語パックをダウンロード
```

反映後の詳細説明の全文は `store/listing_ja.md` を正とする。

### C6 Privacy タブ（確認のみ・1.0.0 から変更なし）

| 項目 | 申告内容 |
|---|---|
| 単一目的 | 選択テキストを Chrome 内蔵 Translator API でデバイス内翻訳しツールチップ表示 |
| ホスト権限 `<all_urls>` の理由 | 任意ページでの選択テキスト取得と訳文ツールチップ表示に必要。他目的の読み取り・外部送信なし |
| `storage` の理由 | 有効/無効・翻訳先言語・サイト別無効リストの保存のみ |
| リモートコード | 使用しない |
| データ収集 | 全項目「収集しない」 |
| ポリシー URL | `https://github.com/House-lovers7/quick_translator/blob/main/PRIVACY.md` |

### C7 提出

`Save draft` の後 **Submit for review** を押す。公開タイミングは **審査通過後に即時公開**（deferred publishing のチェックは入れない）。

審査で追加説明を求められた場合は `store/release_notes_1.0.1.md` の「審査申告」表を使う。1.0.1 で新たに使う API は `LanguageDetector.availability()` と `LanguageDetector.create({ monitor })` の進捗監視のみで、いずれも Chrome 内蔵・端末内実行、外部通信の追加はない。

## 提出後

- 審査は `<all_urls>` を含むため数日〜数週間かかることがある
- 審査中は既存ユーザーへ 1.0.0 が配信され続ける
- 公開が確認できたら `git push` とタグ push、main へのマージを検討する（いずれも未実施・要承認）
- 重複ドラフト `bcmendchaalnflglhaibfaickghkjhdn` の削除可否を 1.0.1 公開後に判断する
