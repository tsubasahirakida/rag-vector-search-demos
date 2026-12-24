CREATE EXTENSION IF NOT EXISTS vector;

DROP TABLE IF EXISTS chunks;

CREATE TABLE chunks (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  doc       text NOT NULL,
  section   text NOT NULL,
  content   text NOT NULL,
  embedding vector(384) NOT NULL
);
