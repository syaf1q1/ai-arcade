"""Keyword retrieval over the case documents (no embeddings needed)."""
import re
from pathlib import Path

FILES = Path(__file__).parent / "data" / "case_files"
STOP = {
    "the", "a", "an", "and", "or", "of", "to", "in", "on", "at", "for", "is", "was", "were", "what", "who", "how",
    "did", "do", "does", "it", "that", "this", "with", "by", "about", "any", "there", "tell", "me", "please", "are",
    "be", "from", "which", "when", "where", "why", "i", "you", "he", "she", "they", "we", "can", "could", "would",
    "files", "file", "case", "notes", "say", "says", "have", "has", "had", "anything", "something",
}
WORD = re.compile(r"[a-z0-9]+")


def _stem(w):
    for suffix in ("ing", "es", "s", "ed"):
        if len(w) > 4 and w.endswith(suffix):
            return w[: -len(suffix)]
    return w


def terms(text):
    return {_stem(w) for w in WORD.findall(text.lower()) if w not in STOP and len(w) > 2}


def _load():
    docs = []
    for path in sorted(FILES.glob("*.md")):
        text = path.read_text(encoding="utf-8")
        title = text.splitlines()[0].lstrip("# ").strip() if text else path.stem
        for block in re.split(r"\n(?=## )", text):
            lines = [ln for ln in block.strip().splitlines() if not ln.startswith("# ")]
            if not lines:
                continue
            heading = lines[0].lstrip("# ").strip() if lines[0].startswith("##") else ""
            body = " ".join(ln.strip() for ln in lines[1:] if ln.strip()) if heading else " ".join(lines)
            if body:
                docs.append({"source": path.stem, "title": title, "heading": heading, "text": body,
                             "terms": terms(heading + " " + body)})
    return docs


DOCS = _load()


def search(question, limit=3):
    wanted = terms(question)
    if not wanted:
        return []
    scored = []
    for doc in DOCS:
        hits = len(wanted & doc["terms"])
        if hits:
            scored.append((hits, doc))
    scored.sort(key=lambda x: (-x[0], x[1]["source"], x[1]["heading"]))
    return [{"source": d["source"], "title": d["title"], "heading": d["heading"], "excerpt": d["text"][:400]}
            for _, d in scored[:limit]]
