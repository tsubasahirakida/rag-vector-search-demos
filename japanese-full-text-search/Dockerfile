# PGroonga の公式イメージ（PostgreSQL 19）に、pg_bigm と pgvector を足す
FROM groonga/pgroonga:4.1.1-debian-19 AS build

# pg_bigm は配布パッケージがないので、ソースからビルドする
RUN apt-get update \
  && apt-get install -y --no-install-recommends build-essential ca-certificates curl postgresql-server-dev-19 \
  && curl -fsSL https://github.com/pgbigm/pg_bigm/archive/refs/tags/v1.2-20261118.tar.gz -o /tmp/pg_bigm.tar.gz \
  && mkdir /tmp/pg_bigm \
  && tar -xzf /tmp/pg_bigm.tar.gz -C /tmp/pg_bigm --strip-components=1 \
  && make -C /tmp/pg_bigm USE_PGXS=1 with_llvm=no \
  && make -C /tmp/pg_bigm USE_PGXS=1 with_llvm=no DESTDIR=/out install

FROM groonga/pgroonga:4.1.1-debian-19

COPY --from=build /out/ /
# pgvector は、本のほかの章と同じ 1.0.0 のイメージからファイルを持ってくる
COPY --from=pgvector/pgvector:1.0.0-pg19 /usr/lib/postgresql/19/lib/vector.so /usr/lib/postgresql/19/lib/
COPY --from=pgvector/pgvector:1.0.0-pg19 /usr/share/postgresql/19/extension/vector* /usr/share/postgresql/19/extension/
