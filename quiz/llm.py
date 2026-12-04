"""Model adapter for Quiz Showdown (Google ADK).

get_model() returns: a fake ADK model (practice), a Gemini model name (LLM_PROVIDER=gemini), or an
OpenAI-compatible ADK model (any other provider, via LLM_BASE_URL)."""
import contextvars
import json
import os
import re
import time
from typing import AsyncGenerator

import httpx
from google.adk.models.base_llm import BaseLlm
from google.adk.models.llm_request import LlmRequest
from google.adk.models.llm_response import LlmResponse
from google.genai import types

import fake_model
from arcade import float_setting, int_setting, is_fake, llm_settings, note_model_error, send_temperature
from recorder import approx_tokens, language_rule, record

AGENT_MARK = re.compile(r"\[\[agent:([a-z_]+)\]\]")
USAGE = contextvars.ContextVar("quiz_usage", default=None)
INPUTS = []  # fake mode only: every request the practice model received (for isolation tests)

FAKE_QUESTIONS = [
    {"question": "Which planet is known as the Red Planet?", "options": ["Venus", "Mars", "Jupiter", "Saturn"], "correct": 1},
    {"question": "Which component executes program instructions?", "options": ["Monitor", "SSD", "CPU", "Keyboard"], "correct": 2},
    {"question": "Which gas do plants absorb during photosynthesis?", "options": ["Carbon dioxide", "Helium", "Hydrogen", "Neon"], "correct": 0},
    {"question": "What is the unit of electric current?", "options": ["Volt", "Watt", "Ohm", "Ampere"], "correct": 3},
    {"question": "Which protocol secures ordinary web communication with TLS?", "options": ["FTP", "HTTPS", "SMTP", "Telnet"], "correct": 1},
    {"question": "What is the chemical symbol for water?", "options": ["H2O", "CO2", "O2", "NaCl"], "correct": 0},
    {"question": "How many bits are in one byte?", "options": ["4", "8", "16", "32"], "correct": 1},
]
FAKE_KEYS = {q["question"]: q["options"][q["correct"]] for q in FAKE_QUESTIONS}


class ModelError(RuntimeError):
    pass


def _request_text(req: LlmRequest):
    system = ""
    if req.config and req.config.system_instruction:
        si = req.config.system_instruction
        system = si if isinstance(si, str) else " ".join(p.text or "" for p in getattr(si, "parts", []) or [])
    user = "\n".join(p.text or "" for c in (req.contents or []) for p in (c.parts or []) if getattr(p, "text", None))
    return system, user


def add_usage(step, started, input_tokens, output_tokens, model, outcome="ok"):
    record("quiz", step, started, input_tokens, output_tokens, model, outcome=outcome)
    acc = USAGE.get()
    if acc is not None:
        acc["input_tokens"] += int(input_tokens or 0)
        acc["output_tokens"] += int(output_tokens or 0)
        acc["calls"] += 1


def _reply(text, inp, out):
    return LlmResponse(content=types.Content(role="model", parts=[types.Part(text=text)]),
                       usage_metadata=types.GenerateContentResponseUsageMetadata(
                           prompt_token_count=inp, candidates_token_count=out, total_token_count=inp + out))


class FakeQuizLlm(BaseLlm):
    model: str = "fake"

    async def generate_content_async(self, llm_request: LlmRequest, stream: bool = False) -> AsyncGenerator[LlmResponse, None]:
        started = time.time()
        system, user = _request_text(llm_request)
        marks = AGENT_MARK.findall(system)
        who = marks[0] if marks else "contestant"
        INPUTS.append({"agent": who, "system": system, "user": user})
        del INPUTS[:-500]
        step = who if who in ("writer", "host", "fact_checker") else "contestant"
        try:
            if fake_model.has_script("quiz", who):
                answer = fake_model.fake_reply("quiz", who)
            else:
                answer = self._default(who, user)
        except fake_model.FakeTimeout:
            add_usage(step, started, approx_tokens(system + user), 0, "fake", outcome="error")
            raise ModelError("fake timeout")
        text = "{not json" if answer == fake_model.MALFORMED else (answer if isinstance(answer, str) else json.dumps(answer))
        add_usage(step, started, approx_tokens(system + user), approx_tokens(text), "fake")
        yield _reply(text, approx_tokens(system + user), approx_tokens(text))

    @staticmethod
    def _default(who, user):
        if who == "writer":
            m = re.search(r"<avoid>(.*?)</avoid>", user, re.S)
            avoid = set(json.loads(m.group(1))) if m else set()
            for q in FAKE_QUESTIONS:
                if q["question"] not in avoid:
                    return q
            return FAKE_QUESTIONS[0]
        if who == "host":
            return {"line": "Lights up, contestants! Here comes the next question!"}
        try:
            public = json.loads(user[user.index("{"):user.rindex("}") + 1])
        except ValueError:
            return {"choice": 0, "reason": "I could not read the question."}
        options = public.get("options", [])
        key = FAKE_KEYS.get(public.get("question"))
        right = options.index(key) if key in options else 0
        if who in ("fact_checker", "professor"):
            return {"choice": right, "reason": "I am confident in this one."}
        if who == "rookie":
            pick = right if len(public.get("question", "")) % 2 == 0 else (right + 1) % 4
            return {"choice": pick, "reason": "Gut feeling!"}
        return {"choice": (right + 2) % 4, "reason": "Fortune favours the bold."}  # joker


class OpenAICompatLlm(BaseLlm):
    """Minimal ADK model for OpenAI-compatible chat completion APIs."""
    model: str = "gpt-4o-mini"
    api_key: str = ""
    base_url: str = "https://api.openai.com/v1"

    async def generate_content_async(self, llm_request: LlmRequest, stream: bool = False) -> AsyncGenerator[LlmResponse, None]:
        system, user = _request_text(llm_request)
        cfg = llm_request.config
        temperature = getattr(cfg, "temperature", None)
        schema_hint = ""
        if cfg is not None and getattr(cfg, "response_schema", None) is not None:
            schema_hint = "\nReply with only a JSON object matching this schema: " + str(cfg.response_schema)[:800]
        body = {"model": self.model, "messages": [{"role": "system", "content": system + schema_hint},
                                                  {"role": "user", "content": user or "Begin."}],
                "max_completion_tokens": int_setting("MAX_OUTPUT_TOKENS", 600), "response_format": {"type": "json_object"}}
        if temperature is not None and send_temperature():
            body["temperature"] = temperature
        url = self.base_url.rstrip("/") + "/chat/completions"
        headers = {"Authorization": f"Bearer {self.api_key}"}
        async with httpx.AsyncClient(timeout=float_setting("MODEL_TIMEOUT_SECONDS", 30)) as client:
            r = await client.post(url, json=body, headers=headers)
            if r.status_code == 400 and "temperature" in body and note_model_error(r.text):
                body.pop("temperature")
                r = await client.post(url, json=body, headers=headers)
        r.raise_for_status()
        data = r.json()
        text = data["choices"][0]["message"]["content"] or ""
        usage = data.get("usage", {})
        yield _reply(text, usage.get("prompt_tokens", 0), usage.get("completion_tokens", 0))


_model = None


def get_model():
    global _model
    if _model is None:
        if is_fake():
            _model = FakeQuizLlm()
        else:
            s = llm_settings()
            if s["LLM_PROVIDER"].lower() == "gemini":
                os.environ.setdefault("GOOGLE_API_KEY", s["LLM_API_KEY"])
                _model = s["LLM_MODEL"]
            else:
                _model = OpenAICompatLlm(model=s["LLM_MODEL"], api_key=s["LLM_API_KEY"],
                                         base_url=s["LLM_BASE_URL"] or "https://api.openai.com/v1")
    return _model


_started: dict[str, float] = {}


def before_model(callback_context, llm_request):
    _started[callback_context.invocation_id + callback_context.agent_name] = time.time()
    rule = language_rule()
    if rule:  # the player chose Bahasa Malaysia: every agent writes its text in Malay
        if llm_request.config is None:
            llm_request.config = types.GenerateContentConfig()
        si = llm_request.config.system_instruction
        if si is None or isinstance(si, str):
            llm_request.config.system_instruction = (si or "") + rule
        else:
            llm_request.config.system_instruction = _request_text(llm_request)[0] + rule
    return None


def after_model(callback_context, llm_response):
    """Record real provider usage for every model call (fake records its own)."""
    if is_fake():
        return None
    started = _started.pop(callback_context.invocation_id + callback_context.agent_name, time.time())
    meta = llm_response.usage_metadata
    step = callback_context.agent_name if callback_context.agent_name in ("writer", "host", "fact_checker") else "contestant"
    add_usage(step, started, getattr(meta, "prompt_token_count", 0) or 0, getattr(meta, "candidates_token_count", 0) or 0,
              llm_settings()["LLM_MODEL"], outcome="error" if llm_response.error_code else "ok")
    return None
