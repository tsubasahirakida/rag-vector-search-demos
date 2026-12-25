# quantization-and-dimensions（第14章：次元の上限と量子化）

先に `../ann-index` で `npm install`、`npm run fetch`、`npm run embed` を実行してください（ベクトルを読みます）。計測の結果は `results/*.json` に保存します。

```bash
docker compose up -d --wait   # 127.0.0.1:54314
npm run limits
npm run load
npm run compare
npm run dims
npm run signs
npm run subvector
docker compose down -v
```
