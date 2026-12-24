# rag-vector-search-demos

Zenn の本「RAG とベクトルデータベースを「検索を測りながら」学ぶ」のデモです。章ごとにフォルダを分けています。

題材の会社「サンプル商事」と、その社内ハンドブックは架空のものです。実在の会社や製品とは関係ありません。

## 必要なもの

- Node.js 26（確認は 26.15.1）
- Docker（第3章から）
- ディスクの空き 約1 GB（依存パッケージと埋め込みモデル）
- API キーは、生成（LLM の呼び出し）を試すときだけ必要です

## 準備

```bash
npm install
```

## 章のデモの動かし方

章のフォルダに移動して、`npm run` します。

```bash
cd embeddings
npm run similarity
```

埋め込みモデル（`Xenova/multilingual-e5-small`、q8、約135 MB）は、初回の実行時に `.cache/models/` へダウンロードします。2回目からはダウンロードしません。

## 全体のコマンド

リポジトリの直下で実行します。

| コマンド | 内容 |
| --- | --- |
| `npm run validate:eval` | 全質問の根拠の文字列が、正解の文書にちょうど1回あるかを確かめる |
| `npm run format:check` | Prettier |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc`（型の検査だけ。出力はしない） |
| `npm test` | Vitest |

## 構成

| 場所 | 中身 |
| --- | --- |
| `corpus/` | 題材の文書（Markdown） |
| `eval/questions.json` | 質問と正解 |
| `shared/` | 全章で使う関数 |
| `scripts/` | 全体の確認用のスクリプト |
| `<章の名前>/` | 章ごとのデモ |

## 実行方法の決まり

- TypeScript は、Node.js 26 の型の除去（type stripping）でそのまま実行します。`node file.ts` で動き、ビルドも `tsx` も使いません
- そのため、相対パスの import には拡張子 `.ts` を付けます。型だけの import は `import type`（または `type` 修飾子）を使います。`enum` や namespace のように、型を消すだけでは動かない書き方はしません（`tsconfig.json` の `erasableSyntaxOnly` で検査します）
- 依存パッケージは、直下の `package.json` にまとめます。章のフォルダには、`"type": "module"` と `scripts` だけを書いた小さな `package.json` を置きます（`dependencies` は書きません。モジュールは直下の `node_modules` から解決されます）
- スクリプト名は、章のフォルダの中では短い名前（`similarity`、`ingest`、`search` など）にします
- ほかの章のフォルダは import しません。共通で使うのは `corpus/`、`eval/`、`shared/` だけです
- コマンドは章のフォルダで実行されるので、ファイルのパスは `import.meta.dirname` を基準にします

## corpus の形式

- 先頭に frontmatter（`title`、`visibility: all | managers | hr`、`updated`）
- `#` は文書の題、本文はすべてどれかの `##` の節の中にあります（`###` を使う場合も、その `##` の中）
- `remote-work.md`（2026年改定）と `remote-work-2024.md`（古い版）は、同じ規程の新旧です

## 質問の形式

`type` は `paraphrase`（本文の語をなるべく使わない言い換え）、`keyword`（型番やコード）、`conditional`（条件で答えが変わる）、`unanswerable`（文書に答えがない。検索の評価では外す）の4つです。

正解は `doc`（ファイル名）、`section`（`##` の見出し）、`evidence`（根拠の文字列。30字以内で、その文書に1回だけ現れる）です。検索で取れたチャンクが「同じ文書で、`evidence` を含む」なら正解とします。チャンクの切り方を変えても、同じ基準で測れます（切れ目が `evidence` の途中に入ると、どのチャンクも正解になりません）。

## shared の関数

| ファイル | 関数 |
| --- | --- |
| `embed.ts` | `embedQuery(text, model?)`、`embedPassages(texts, model?)`、`countTokens(text, model?)`、`loadExtractor(model?)`、`E5_SMALL` |
| `corpus.ts` | `loadDocuments()`、`splitSections(body)`、`loadQuestions()`、`parseDocument(doc, source)` |
| `db.ts` | `createPool(defaultUrl)`。環境変数 `DATABASE_URL` があれば優先 |
| `metrics.ts` | `isRelevant(chunk, question)`、`hitAtK`、`reciprocalRank`、`recallAtK`、`mean` |

`embed.ts` は、接頭辞（`query: ` と `passage: `）、平均プーリング、正規化を中で行います。呼ぶ側は接頭辞を付けません。別のモデルは `EmbeddingModel`（名前、dtype、次元数、接頭辞）を渡して使います。

テキストは1件ずつ埋め込みます。量子化（q8）したモデルは、まとめて渡すと組み合わせによって値がわずかに変わるためです。
