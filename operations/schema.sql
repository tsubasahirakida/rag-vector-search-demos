CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS documents (
  doc             text PRIMARY KEY,
  content_hash    text NOT NULL,
  visibility      text NOT NULL CHECK (visibility IN ('all', 'managers', 'hr')),
  embedding_model text NOT NULL,
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chunks (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  doc       text NOT NULL REFERENCES documents (doc) ON DELETE CASCADE,
  section   text NOT NULL,
  content   text NOT NULL,
  embedding vector(384) NOT NULL
);

CREATE INDEX IF NOT EXISTS chunks_doc_idx ON chunks (doc);
