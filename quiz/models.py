from typing import Annotated

from pydantic import BaseModel, BeforeValidator, Field, model_validator


def _clip(limit):
    """A chatty model sometimes writes a longer remark than asked. Shorten it instead of failing the whole round
    (the remark is only flavour text; the choice is what counts). The limit stays in the schema the model sees."""
    def clip(value):
        if isinstance(value, str) and len(value) > limit:
            return value[:limit - 1].rstrip() + "…"
        return value
    return BeforeValidator(clip)


Remark = Annotated[str, _clip(200), Field(max_length=200)]


class Question(BaseModel):
    question: str = Field(min_length=5, max_length=300)
    options: list[str] = Field(min_length=4, max_length=4)
    correct: int = Field(ge=0, le=3, strict=True)

    @model_validator(mode="after")
    def distinct_options(self):
        if any(not x.strip() or len(x) > 120 for x in self.options):
            raise ValueError("Invalid option")
        if len({x.strip().casefold() for x in self.options}) != 4:
            raise ValueError("Options must be distinct")
        return self


class Answer(BaseModel):
    choice: int = Field(ge=0, le=3, strict=True)
    reason: Remark


class HostLine(BaseModel):
    line: Remark
