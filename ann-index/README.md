# ann-index（第12章：近似インデックス）

日本語版 Wikipedia の段落3万件で、総当たり、HNSW、IVFFlat の時間と再現率を測ります。

## 順番

リポジトリの直下で `npm install` をしてから、このフォルダで実行します。

```bash
npm install        # この章だけで使う hyparquet
npm run fetch      # 約176 MB をダウンロードして、段落を data/ に書く
npm run embed      # 3万件の埋め込みを作る（数分から数十分。再開できる）
docker compose up -d --wait   # 127.0.0.1:54312
npm run load
npm run exact
npm run hnsw
npm run ivfflat
npm run explain
npm run limit
npm run hit
docker compose down -v        # 片付け
```

`data/` は `.gitignore` に入れています。`filtered-search` と `quantization-and-dimensions` は `data/base.f32` と `data/queries.f32` を読むので、先にここの `fetch` と `embed` を済ませてください。

## データ

[wikimedia/wikipedia](https://huggingface.co/datasets/wikimedia/wikipedia)（`20231101.ja`）。

ライセンスは、データセットのページでは CC BY-SA 3.0 と GFDL です。Wikipedia は2023年6月に CC BY-SA 4.0 へ移行したので、その後の編集は 4.0 です（[Wikimedia のライセンスの説明](https://dumps.wikimedia.org/legal.html)）。本文を転載・再配布するときは、元の記事へのリンクとライセンスを示します。本文はリポジトリに含めません。

計測の結果は `results/*.json` に保存します（本の表の数字はこの値です）。
