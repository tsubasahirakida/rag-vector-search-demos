# filtered-search（第13章：絞り込みつきの検索）

先に `../ann-index` で `npm install`、`npm run fetch`、`npm run embed` を実行してください（ベクトルを読みます）。計測の結果は `results/*.json` に保存します。

```bash
docker compose up -d --wait   # 127.0.0.1:54313
npm run load
npm run short   # iterative scan の有無
npm run fix     # B-tree、部分インデックス、パーティション
docker compose down -v
```
