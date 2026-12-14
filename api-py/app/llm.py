from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
import json
import httpx

from .config import Settings, get_settings
from .models import SourceChunk


class LLMProvider(ABC):
    @abstractmethod
    async def stream_answer(
        self, query: str, sources: list[SourceChunk]
    ) -> AsyncIterator[str]:
        ...


class MockLLMProvider(LLMProvider):
    async def stream_answer(
        self, query: str, sources: list[SourceChunk]
    ) -> AsyncIterator[str]:
        if not sources:
            yield "No matching code chunks were found in the repository."
            return

        citations = ", ".join(
            f"[{s.file_path}:{s.start_line}-{s.end_line}]" for s in sources[:3]
        )
        top = sources[0]
        parts = [
            f"Based on the retrieved code for `{query}`, ",
            f"the primary implementation is in `{top.symbol_name}` ",
            f"[{top.file_path}:{top.start_line}-{top.end_line}]. ",
            f"Relevant references: {citations}.",
        ]
        for token in parts:
            yield token


class OpenAILLMProvider(LLMProvider):
    def __init__(self, api_key: str, model: str):
        self.api_key = api_key
        self.model = model

    async def stream_answer(
        self, query: str, sources: list[SourceChunk]
    ) -> AsyncIterator[str]:
        context_blocks = "\n\n".join(
            f"### {s.file_path}:{s.start_line}-{s.end_line} ({s.symbol_name})\n```\n{s.content}\n```"
            for s in sources
        )
        system_prompt = (
            "You are CodePulse, a codebase assistant. Answer using only the provided "
            "code chunks and cite every claim inline as [file_path:start_line-end_line]."
        )
        async with httpx.AsyncClient(timeout=60.0) as client:
            async with client.stream(
                "POST",
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {self.api_key}"},
                json={
                    "model": self.model,
                    "stream": True,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {
                            "role": "user",
                            "content": f"Question: {query}\n\nContext:\n{context_blocks}",
                        },
                    ],
                },
            ) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if not line.startswith("data: "):
                        continue
                    payload = line[6:].strip()
                    if payload == "[DONE]":
                        break
                    chunk = json.loads(payload)
                    delta = chunk["choices"][0]["delta"].get("content")
                    if delta:
                        yield delta


def get_llm_provider(settings: Settings | None = None) -> LLMProvider:
    cfg = settings or get_settings()
    if cfg.llm_provider.lower() == "openai" and cfg.openai_api_key:
        return OpenAILLMProvider(
            api_key=cfg.openai_api_key,
            model=cfg.openai_chat_model,
        )
    return MockLLMProvider()
