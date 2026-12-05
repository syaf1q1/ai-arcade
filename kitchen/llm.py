"""Model adapter for Fridge Wars (CrewAI). get_llm() returns a fake CrewAI LLM or a real crewai.LLM."""
import json
import re
import time

import _paths  # noqa: F401
from crewai.llms.base_llm import BaseLLM

import fake_model
from arcade import float_setting, int_setting, is_fake, llm_settings, send_temperature
from recorder import approx_tokens, record

GEMINI_OPENAI_URL = "https://generativelanguage.googleapis.com/v1beta/openai/"
STEP_MARK = re.compile(r"\[\[step:([a-z_]+)\]\]")
JSON_LIST = re.compile(r"<pantry>(.*?)</pantry>", re.S)
PERMITTED = re.compile(r"<permitted>(.*?)</permitted>", re.S)


class ModelError(RuntimeError):
    pass


def _text(messages):
    if isinstance(messages, str):
        return messages
    return "\n".join(str(m.get("content", "")) for m in messages if isinstance(m, dict))


class FakeKitchenLLM(BaseLLM):
    """Practice model: answers by step marker; tests can script answers via fake_model.script()."""

    def call(self, messages, tools=None, callbacks=None, available_functions=None, from_task=None,
             from_agent=None, **kwargs):
        started = time.time()
        prompt = _text(messages)
        marks = STEP_MARK.findall(prompt)
        step = marks[-1] if marks else "chef"
        try:
            if fake_model.has_script("kitchen", step):
                answer = fake_model.fake_reply("kitchen", step)
            else:
                answer = self._default(step, prompt)
        except fake_model.FakeTimeout:
            record("kitchen", step, started, approx_tokens(prompt), 0, "fake", outcome="error")
            raise
        text = answer if isinstance(answer, str) else json.dumps(answer)
        if answer == fake_model.MALFORMED:
            text = "Sorry, here is my recipe: {not json"
        record("kitchen", step, started, approx_tokens(prompt), approx_tokens(text), "fake")
        return text

    @staticmethod
    def _default(step, prompt):
        if step == "inspector":
            m = JSON_LIST.search(prompt)
            items = json.loads(m.group(1)) if m else []
            return {"usable": items, "rejected": []}
        if step == "chef":
            m = PERMITTED.search(prompt)
            items = json.loads(m.group(1)) if m else ["rice", "egg"]
            if items == ["rice", "egg", "carrot", "onion", "soy sauce"]:
                return fake_model.fake_reply("kitchen", "chef")
            main = items[0]
            return {"title": f"Golden {main.title()} Pot",
                    "ingredients": items,
                    "steps": [f"Prepare the {', '.join(items)}.", "Cook everything together until fragrant and serve hot."]}
        return fake_model.fake_reply("kitchen", step)

    def supports_function_calling(self):
        return False


def get_llm():
    if is_fake():
        return FakeKitchenLLM(model="fake")
    from crewai import LLM
    s = llm_settings()
    provider = s["LLM_PROVIDER"].lower()
    base = s["LLM_BASE_URL"] or (GEMINI_OPENAI_URL if provider == "gemini" else None)
    # Every provider is reached through its OpenAI-compatible address, so CrewAI always gets "openai/<name>".
    # Names with their own slash (OpenRouter's "meta-llama/llama-3.3-70b-instruct") would otherwise be read as
    # an unknown CrewAI provider and fail.
    name = s["LLM_MODEL"]
    model = name if name.startswith("openai/") else f"openai/{name}"
    extra = {"temperature": 0.6} if send_temperature() else {}
    # Newer OpenAI models reject max_tokens; max_completion_tokens is accepted by OpenAI and Gemini's
    # OpenAI-compatible endpoint alike.
    return LLM(model=model, api_key=s["LLM_API_KEY"], base_url=base, **extra,
               timeout=float_setting("MODEL_TIMEOUT_SECONDS", 30),
               max_completion_tokens=int_setting("MAX_OUTPUT_TOKENS", 600))


def record_crew_usage(step, started, crew_output, outcome="ok", retries=0):
    """Real mode: record provider usage reported by CrewAI for one crew run."""
    if is_fake():
        return
    usage = getattr(crew_output, "token_usage", None)
    record("kitchen", step, started, getattr(usage, "prompt_tokens", 0) if usage else 0,
           getattr(usage, "completion_tokens", 0) if usage else 0, llm_settings()["LLM_MODEL"],
           outcome=outcome, retries=retries)
