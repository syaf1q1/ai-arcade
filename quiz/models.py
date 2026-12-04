from pydantic import BaseModel, Field, model_validator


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
    reason: str = Field(max_length=200)


class HostLine(BaseModel):
    line: str = Field(max_length=200)
