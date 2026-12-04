"""Model adapter for Midnight Mansion (LangChain). Returns (text, usage)."""
import time

from arcade import float_setting, int_setting, is_fake, llm_settings, note_model_error, send_temperature
from fake_model import fake_reply
from recorder import approx_tokens, language_rule, record

GEMINI_OPENAI_URL = "https://generativelanguage.googleapis.com/v1beta/openai/"
_chat = None
_chat_temp = None


class ModelError(RuntimeError):
    pass


def get_chat():
    global _chat, _chat_temp
    if _chat is None or _chat_temp != send_temperature():
        _chat_temp = send_temperature()
        from langchain_openai import ChatOpenAI
        s = llm_settings()
        base = s["LLM_BASE_URL"] or (GEMINI_OPENAI_URL if s["LLM_PROVIDER"].lower() == "gemini" else None)
        _chat = ChatOpenAI(model=s["LLM_MODEL"], api_key=s["LLM_API_KEY"], base_url=base,
                           timeout=float_setting("MODEL_TIMEOUT_SECONDS", 30), max_retries=1,
                           max_tokens=int_setting("MAX_OUTPUT_TOKENS", 600),
                           temperature=0.7 if _chat_temp else None)
    return _chat


def chat(step, system, user):
    """One model call. Raises ModelError on failure; records every call."""
    started = time.time()
    system += language_rule()
    if is_fake():
        try:
            text = fake_reply("mystery", step)
        except Exception as exc:
            record("mystery", step, started, 0, 0, "fake", outcome="error")
            raise ModelError(str(exc)) from exc
        usage = {"input_tokens": approx_tokens(system + user), "output_tokens": approx_tokens(text)}
        record("mystery", step, started, usage["input_tokens"], usage["output_tokens"], "fake")
        return text, usage
    from langchain_core.messages import HumanMessage, SystemMessage
    model = llm_settings()["LLM_MODEL"]
    messages = [SystemMessage(content=system), HumanMessage(content=user)]
    retries = 0
    try:
        try:
            reply = get_chat().invoke(messages)
        except Exception as exc:
            if not note_model_error(exc):
                raise
            retries = 1  # provider only accepts its default temperature: retry once without it
            reply = get_chat().invoke(messages)
    except Exception as exc:
        record("mystery", step, started, 0, 0, model, outcome="error", retries=retries)
        raise ModelError(type(exc).__name__) from exc
    meta = getattr(reply, "usage_metadata", None) or {}
    usage = {"input_tokens": meta.get("input_tokens", 0), "output_tokens": meta.get("output_tokens", 0)}
    record("mystery", step, started, usage["input_tokens"], usage["output_tokens"], model, retries=retries)
    content = reply.content if isinstance(reply.content, str) else str(reply.content)
    return content, usage
