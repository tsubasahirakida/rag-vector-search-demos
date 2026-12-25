CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

DROP TABLE IF EXISTS chunks;

CREATE TABLE chunks (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  doc       text NOT NULL,
  section   text NOT NULL,
  content   text NOT NULL,
  embedding vector(384) NOT NULL,
  -- アプリで語に分けた結果（第8章）
  tokens    tsvector NOT NULL
);

CREATE INDEX chunks_tokens_gin ON chunks USING gin (tokens);
