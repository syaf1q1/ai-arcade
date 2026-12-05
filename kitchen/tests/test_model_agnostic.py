"""The kitchen builds its CrewAI model from settings alone, for any OpenAI-compatible provider."""
import pytest

import llm

CASES = [
    # provider, model name, address -> what CrewAI is given
    ("openai", "gpt-6-luna", "https://api.openai.com/v1", "gpt-6-luna", "https://api.openai.com/v1"),
    ("gemini", "gemini-2.5-flash", "", "gemini-2.5-flash", llm.GEMINI_OPENAI_URL),
    ("openrouter", "meta-llama/llama-3.3-70b-instruct", "https://openrouter.ai/api/v1",
     "meta-llama/llama-3.3-70b-instruct", "https://openrouter.ai/api/v1"),
    ("ollama", "granite4.2:3b", "http://127.0.0.1:11434/v1", "granite4.2:3b", "http://127.0.0.1:11434/v1"),
    ("ollama", "openai/granite4.2:3b", "http://127.0.0.1:11434/v1", "granite4.2:3b", "http://127.0.0.1:11434/v1"),
]


@pytest.mark.parametrize("provider,name,base,want_model,want_base", CASES)
def test_any_provider_from_settings(monkeypatch, provider, name, base, want_model, want_base):
    monkeypatch.setenv("LLM_PROVIDER", provider)
    monkeypatch.setenv("LLM_MODEL", name)
    monkeypatch.setenv("LLM_API_KEY", "test-key-not-real")
    monkeypatch.setenv("LLM_BASE_URL", base)
    model = llm.get_llm()
    assert type(model).__name__ == "OpenAICompletion"          # CrewAI's OpenAI-compatible client, for every provider
    assert model.model == want_model
    assert str(model.base_url).rstrip("/") == want_base.rstrip("/")
