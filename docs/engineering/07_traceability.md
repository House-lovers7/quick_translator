<!-- generated-by: scripts/generate_engineering_docs.py -->
# quick-translator — 実装トレーサビリティ

> 生成日: 2026-07-15 / 対象: `quick_translator` / 確度: [高]
> 実装・manifest・既存資料の静的棚卸しに基づく。外部サービスの稼働状態と本番構成は未検証。

## 根拠台帳

| 種別 | Path | 状態 |
|---|---|---|
| package/source | `src` | 静的確認済み |
| existing docs | `README.md` | 静的確認済み |
| browser boundary | `scripts/e2e-chrome.mjs` | 2026-07-21 通常版Chrome 150で実行確認済み |

## 検出した検証command

- `npm test`
- `npm run validate`
- `npm run build`
- `npm run e2e`

`npm run e2e` はCDP pipeでunpacked拡張を読み込み、fresh一時プロファイル上でLanguageDetectorと言語パックをユーザー操作付きで準備する。2026-07-21の通常版Chrome 150実行では、LanguageDetectorの`downloadable`→`available`（進捗0→100%）、content script注入、英語判定、`en→ja`実訳文表示を確認した。

## 設定契約（名前のみ）

- example/sourceから環境変数名を検出できず

値、credential、顧客データは収集していない。設定のrequired/optional、format、取得元は各entrypointとruntimeで確認する。

## 既存文書との関係

- `README.md`

既存ADR・公式schema・運用runbookがある場合はそれらを正典とし、generated docsは発見用索引として扱う。矛盾を見つけたら実装・正式文書・生成器のどれを直すかをreviewで決める。

## 未確認事項

- 動的route/schema/plugin、external gateway、mobile native設定。
- secret manager、provider console、production runtimeの値と適用version。
- migration適用状態、SLO実績、実データ量、owner/on-call。

## 更新ルール

- route/schema/screen/runtime構成を変更した差分では、対応する文書を同時更新する。
- 生成し直す前に手書き文書を正典へ昇格するか、生成対象外へ分離する。
- このディレクトリの `generated-by` marker付きファイルは本スクリプトで再生成できる。
