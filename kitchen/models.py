from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Improvement = Literal["seasoning", "texture", "balance", "presentation", "portion", "none"]


class Shape(BaseModel):
    model_config = ConfigDict(extra="ignore")


class PantryReport(Shape):
    usable: list[str] = Field(max_length=12)
    rejected: list[str] = Field(default_factory=list, max_length=30)


class Recipe(Shape):
    title: str = Field(min_length=2, max_length=60)
    ingredients: list[str] = Field(min_length=1, max_length=12)
    steps: list[str] = Field(min_length=1, max_length=8)


class Nutrition(Shape):
    calories_per_serving: int = Field(ge=50, le=2000)
    tip: str = Field(max_length=200)
    allergens: list[str] = Field(default_factory=list, max_length=8)


class Verdict(Shape):
    score: int = Field(ge=1, le=10, strict=True)
    comment: str = Field(max_length=200)
    improvement: Improvement = "none"
