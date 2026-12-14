---
title: Benchmarks
tags: [codepulse, benchmarks, performance]
updated: 2026-12-14
---

# CodePulse Benchmarks

## Environment
- **OS:** Windows (Docker Desktop for PostgreSQL 16 + `pgvector:pg16`, FastAPI, and Next.js)
- **Embedding Mode:** `mock` (deterministic 1536-dim vectors)
- **Dataset:** `CodePulse` (`154` files, `1,284` AST & markdown chunks)

## Release Indexer Throughput (`indexer-rs --release`)
- **Total Files:** `154`
- **Total Chunks:** `1,284` (`1,251` inserted, `33` deduplicated)
- **Elapsed Time:** `17,809.6 ms` (~17.81s)
- **Throughput:** `8.65 files/sec`, `72.10 chunks/sec`

## Hybrid RRF Query Latency (20 Queries, Idle)
- **Endpoint:** `POST /query` (`pgvector` HNSW cosine + `ts_rank` GIN, `k=60`, `top_k=5`)
- **p50 Latency:** `90.32 ms`
- **p95 Latency:** `102.43 ms`

Related: [[architecture]], [[memory]], [[progress]]
