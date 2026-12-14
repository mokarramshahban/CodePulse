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


def get_embedding_provider(settings: Settings | None = None) -> EmbeddingProvider:
    cfg = settings or get_settings()
    if cfg.llm_provider.lower() == "openai" and cfg.openai_api_key:
        return OpenAIEmbeddingProvider(
            api_key=cfg.openai_api_key,
            model=cfg.openai_embedding_model,
            dim=cfg.embedding_dim,
        )
    return MockEmbeddingProvider(dim=cfg.embedding_dim)
