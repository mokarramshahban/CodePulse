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
    def __init__(self, api_key: str, model: str, base_url: str | None = None):
        self.api_key = api_key
        self.model = model
        self.base_url = base_url

    async def stream_answer(
        self, query: str, sources: list[SourceChunk]
    ) -> AsyncIterator[str]:
        from openai import AsyncOpenAI

        context_blocks = "\n\n".join(
            f"### {s.file_path}:{s.start_line}-{s.end_line} ({s.symbol_name})\n```\n{s.content}\n```"
            for s in sources
        )
        system_prompt = (
            "You are CodePulse, a codebase assistant. Answer using only the provided "
            "code chunks and cite every claim inline as [file_path:start_line-end_line]."
        )
        client = AsyncOpenAI(
            api_key=self.api_key or "ollama",
            base_url=self.base_url or None,
        )
        stream = await client.chat.completions.create(
            model=self.model,
            stream=True,
            messages=[
                {"role": "system", "content": system_prompt},
                {
                    "role": "user",
                    "content": f"Question: {query}\n\nContext:\n{context_blocks}",
                },
            ],
        )
        async for chunk in stream:
            if chunk.choices and chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content


class AnthropicLLMProvider(LLMProvider):
    def __init__(self, api_key: str, model: str):
        self.api_key = api_key
        self.model = model

    async def stream_answer(
        self, query: str, sources: list[SourceChunk]
    ) -> AsyncIterator[str]:
        from anthropic import AsyncAnthropic

        context_blocks = "\n\n".join(
            f"### {s.file_path}:{s.start_line}-{s.end_line} ({s.symbol_name})\n```\n{s.content}\n```"
            for s in sources
        )
        system_prompt = (
            "You are CodePulse, a codebase assistant. Answer using only the provided "
            "code chunks and cite every claim inline as [file_path:start_line-end_line]."
        )
        client = AsyncAnthropic(api_key=self.api_key)
        async with client.messages.stream(
            model=self.model,
            max_tokens=2048,
            system=system_prompt,
            messages=[
                {
                    "role": "user",
                    "content": f"Question: {query}\n\nContext:\n{context_blocks}",
                }
            ],
        ) as stream:
            async for text in stream.text_stream:
                yield text


class GeminiLLMProvider(LLMProvider):
    def __init__(self, api_key: str, model: str):
        self.api_key = api_key
        self.model = model

    async def stream_answer(
        self, query: str, sources: list[SourceChunk]
    ) -> AsyncIterator[str]:
        from google import genai
        from google.genai import types

        context_blocks = "\n\n".join(
            f"### {s.file_path}:{s.start_line}-{s.end_line} ({s.symbol_name})\n```\n{s.content}\n```"
            for s in sources
        )
        system_prompt = (
            "You are CodePulse, a codebase assistant. Answer using only the provided "
            "code chunks and cite every claim inline as [file_path:start_line-end_line]."
        )
        client = genai.Client(api_key=self.api_key)
        stream = await client.aio.models.generate_content_stream(
            model=self.model,
            contents=f"Question: {query}\n\nContext:\n{context_blocks}",
            config=types.GenerateContentConfig(
                system_instruction=system_prompt,
            ),
        )
        async for chunk in stream:
            if chunk.text:
                yield chunk.text


def get_llm_provider(
    settings: Settings | None = None,
    provider_override: str | None = None,
    api_key_override: str | None = None,
    model_override: str | None = None,
    base_url_override: str | None = None,
) -> LLMProvider:
    cfg = settings or get_settings()
    provider = (provider_override or cfg.llm_provider).lower()
    if provider == "openai":
        key = api_key_override or cfg.openai_api_key
        if key:
            return OpenAILLMProvider(
                api_key=key,
                model=model_override or cfg.openai_chat_model,
            )
    elif provider == "openai_compatible":
        return OpenAILLMProvider(
            api_key=api_key_override or "ollama",
            model=model_override or cfg.openai_chat_model,
            base_url=base_url_override,
        )
    elif provider == "anthropic":
        if api_key_override:
            return AnthropicLLMProvider(
                api_key=api_key_override,
                model=model_override or cfg.anthropic_chat_model,
            )
    elif provider == "gemini":
        key = api_key_override or cfg.gemini_api_key
        if key:
            return GeminiLLMProvider(
                api_key=key,
                model=model_override or cfg.gemini_chat_model,
            )
    return MockLLMProvider()
