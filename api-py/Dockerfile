FROM rust:1-slim AS rust-builder
WORKDIR /build
COPY indexer-rs/Cargo.toml indexer-rs/Cargo.lock* ./
COPY indexer-rs/src ./src
RUN cargo build --release

FROM python:3.12-slim
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*

COPY --from=rust-builder /build/target/release/indexer-rs /usr/local/bin/indexer-rs

COPY api-py/pyproject.toml .
COPY api-py/app ./app

RUN pip install --no-cache-dir .

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
