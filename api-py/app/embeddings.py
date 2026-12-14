import hashlib
import math
import struct
from abc import ABC, abstractmethod
import httpx

from .config import Settings, get_settings


class EmbeddingProvider(ABC):
    @abstractmethod
    async def embed_batch(self, texts: list[str]) -> list[list[float]]:
        ...


class MockEmbeddingProvider(EmbeddingProvider):
    def __init__(self, dim: int = 1536):
        self.dim = dim

    def _embed_one(self, text: str) -> list[float]:
        # Deterministic normalized vector seeded by SHA-256 of text
        vec: list[float] = []
        counter = 0
        while len(vec) < self.dim:
            digest = hashlib.sha256(f"{counter}:{text}".encode("utf-8")).digest()
            for i in range(0, len(digest), 4):
                if len(vec) >= self.dim:
                    break
                val = struct.unpack(">i", digest[i : i + 4])[0] / 2147483647.0
                vec.append(val)
            counter += 1
        norm = math.sqrt(sum(x * x for x in vec)) or 1.0
        return [x / norm for x in vec]

    async def embed_batch(self, texts: list[str]) -> list[list[float]]:
        return [self._embed_one(t) for t in texts]


class OpenAIEmbeddingProvider(EmbeddingProvider):
    def __init__(self, api_key: str, model: str, dim: int):
        self.api_key = api_key
        self.model = model
        self.dim = dim

    async def embed_batch(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                "https://api.openai.com/v1/embeddings",
                headers={"Authorization": f"Bearer {self.api_key}"},
                json={"model": self.model, "input": texts, "dimensions": self.dim},
            )
            resp.raise_for_status()
            data = resp.json()["data"]
            data.sort(key=lambda d: d["index"])
            return [d["embedding"] for d in data]


class GeminiEmbeddingProvider(EmbeddingProvider):
    def __init__(self, api_key: str, model: str, dim: int):
        self.api_key = api_key
        self.model = model
        self.dim = dim

    async def embed_batch(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=self.api_key)
        resp = await client.aio.models.embed_content(
            model=self.model,
            contents=texts,
            config=types.EmbedContentConfig(output_dimensionality=self.dim),
        )
        return [list(e.values) for e in resp.embeddings]


def get_embedding_provider(
    settings: Settings | None = None,
    provider_override: str | None = None,
    api_key_override: str | None = None,
) -> EmbeddingProvider:
    cfg = settings or get_settings()
    provider = (provider_override or cfg.llm_provider).lower()
    if provider == "openai":
        key = api_key_override or cfg.openai_api_key
        if key:
            return OpenAIEmbeddingProvider(
                api_key=key,
                model=cfg.openai_embedding_model,
                dim=cfg.embedding_dim,
            )
    elif provider == "gemini":
        key = api_key_override or cfg.gemini_api_key
        if key:
            return GeminiEmbeddingProvider(
                api_key=key,
                model=cfg.gemini_embedding_model,
                dim=cfg.embedding_dim,
            )
    # mock, anthropic, and openai_compatible fall back to deterministic vectors
    # so PostgreSQL tsvector hybrid search still works without an embeddings API.
    return MockEmbeddingProvider(dim=cfg.embedding_dim)
