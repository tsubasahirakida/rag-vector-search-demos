CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pg_bigm;
CREATE EXTENSION IF NOT EXISTS pgroonga;

DROP TABLE IF EXISTS chunks, chunks_pgroonga;

CREATE TABLE chunks (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  doc       text NOT NULL,
  section   text NOT NULL,
  content   text NOT NULL,
  embedding vector(384) NOT NULL,
  -- アプリで語に分けた結果。標準の全文検索で使う
  tokens    tsvector NOT NULL
);

CREATE INDEX chunks_content_trgm ON chunks USING gin (content gin_trgm_ops);
-- pg_bigm の LIKE は大文字と小文字を区別するので、小文字にした本文にインデックスを張る
CREATE INDEX chunks_content_bigm ON chunks USING gin (lower(content) gin_bigm_ops);
CREATE INDEX chunks_tokens_gin ON chunks USING gin (tokens);

-- PGroonga のインデックスがある列では、LIKE も PGroonga の検索になる。
-- ほかの方法の LIKE に影響しないように、PGroonga 用の表を分ける
CREATE TABLE chunks_pgroonga (
  id      bigint PRIMARY KEY,
  doc     text NOT NULL,
  section text NOT NULL,
  content text NOT NULL
);
-- TokenMecab は、日本語の辞書で語に分ける
CREATE INDEX chunks_pgroonga_content ON chunks_pgroonga
  USING pgroonga (content) WITH (tokenizer = 'TokenMecab');
