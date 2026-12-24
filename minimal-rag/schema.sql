CREATE EXTENSION IF NOT EXISTS vector;

DROP TABLE IF EXISTS chunks;

CREATE TABLE chunks (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  doc       text NOT NULL,        -- ファイル名
  section   text NOT NULL,        -- `##` の見出し
  content   text NOT NULL,        -- 節の本文（元の文章）
  embedding vector(384) NOT NULL  -- content の埋め込み
);
