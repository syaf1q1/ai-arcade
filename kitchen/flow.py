"""CookingFlow: inspect -> cook -> check_and_judge -> serve | redo | refuse."""
import _paths  # noqa: F401
from crewai.flow.flow import Flow, listen, or_, router, start
from crewai.events import event_context
from crewai.events.event_bus import crewai_event_bus
from crewai.events.event_listener import event_listener
from pydantic import BaseModel, Field

import crew
import rules
from models import Recipe

# CrewAI draws "Flow Started / Method Running" boxes on stdout for every order, even with verbose off (flow panels
# ignore it). They are not JSON and break the one-JSON-object-per-line log rule; the kitchen writes its own job_*
# events instead. Its event bus also prints "[CrewAIEventsBus] Warning: Event pairing mismatch" in plain text when a
# model call fails. Mute CrewAI's console writers (Rich `quiet`), not stdout itself.
_writers = (event_listener.formatter, getattr(crewai_event_bus, "_console", None), getattr(event_context, "_console", None))
for _console in (getattr(w, "console", None) for w in _writers):
    if _console is not None:
        _console.quiet = True
event_listener.formatter.verbose = False


class CookState(BaseModel):
    ingredients: list[str] = Field(default_factory=list)
    allergies: list[str] = Field(default_factory=list)
    servings: int = 2
    usable: list[str] = Field(default_factory=list)
    set_aside: list[str] = Field(default_factory=list)
    rejected: list[str] = Field(default_factory=list)
    feedback: str = ""
    attempt: int = 0
    rounds: list[dict] = Field(default_factory=list)
    current: dict | None = None
    outcome: str = ""
    reason: str = ""
    served: dict | None = None


class CookingFlow(Flow[CookState]):
    def __init__(self, progress=None, **kwargs):
        super().__init__(**kwargs)
        self._progress = progress or (lambda *a, **k: None)

    def report(self, stage):
        self._progress(stage, self.state.attempt)

    @start()
    def inspect_pantry(self):
        self.report("inspecting")
        listed = list(self.state.ingredients)
        if not listed:
            self.state.outcome, self.state.reason = "refused", "no_usable"
            return
        report = crew.inspect_pantry(listed)
        usable = [i for i in report.usable if i in listed]  # keep only items the player really listed
        blocked = rules.allergens_of
        self.state.set_aside = [i for i in usable if blocked([i]) & set(self.state.allergies)]
        self.state.usable = [i for i in usable if i not in self.state.set_aside]
        self.state.rejected = list(dict.fromkeys(self.state.rejected + [i for i in listed if i not in usable]))
        if not self.state.usable:
            self.state.outcome, self.state.reason = "refused", "no_usable"

    @listen(or_(inspect_pantry, "redo"))
    def cook(self):
        if self.state.outcome:
            return None
        self.state.attempt += 1
        self.report("cooking")
        recipe, nutrition = crew.cook(self.state.usable, self.state.allergies, self.state.servings, self.state.feedback)
        self.report("reviewing")
        self.state.current = {"recipe": recipe.model_dump(), "nutrition": nutrition.model_dump()}
        return self.state.current

    @router(cook)
    def check_and_judge(self, dish=None):
        dish = dish or self.state.current
        if self.state.outcome or not dish:
            return "refuse"
        self.report("checking")
        recipe = Recipe.model_validate(dish["recipe"])
        ok, reason = rules.check_recipe(recipe, self.state.usable, self.state.allergies)
        if not ok:
            self.state.reason = reason
            self.state.rounds.append({"attempt": self.state.attempt, "safe": False, "reason": reason})
            return "refuse"
        self.report("judging")
        verdict = crew.judge(recipe)
        self.state.rounds.append({"attempt": self.state.attempt, "safe": True, "score": verdict.score,
                                  "improvement": verdict.improvement})
        step = rules.next_step(True, verdict.score, self.state.attempt)
        if step == "serve":
            self.state.served = {**dish, "verdict": verdict.model_dump()}
        elif step == "redo":
            self.state.feedback = rules.FEEDBACK.get(verdict.improvement, "")
            self.report("retrying")
        else:
            self.state.reason = "low_score"
        return step

    @listen("serve")
    def serve_dish(self):
        self.state.outcome = "served"

    @listen("refuse")
    def refuse_dish(self):
        self.state.outcome = "refused"
        self.state.reason = self.state.reason or "invalid"
