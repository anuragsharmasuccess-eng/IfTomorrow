"""Loads the shared ontology.

The definitions live in TypeScript (``packages/core/src/schema.ts``) and are
exported to ``schema/ontology.json``. Nothing here redefines them: a second
hand-maintained copy of the topic list is how a task ends up referencing a topic
its profile type cannot hold.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

SCHEMA_ENV_VAR = "IFTOMORROW_SCHEMA"
_RELATIVE_SCHEMA = Path("schema") / "ontology.json"


def _candidate_paths() -> list[Path]:
    override = os.environ.get(SCHEMA_ENV_VAR)
    if override:
        return [Path(override)]
    # apps/ml/src/iftomorrow_ml/ontology.py -> repository root is four levels up.
    here = Path(__file__).resolve()
    roots = [here.parents[4], Path.cwd()]
    return [root / _RELATIVE_SCHEMA for root in roots]


@dataclass(frozen=True)
class Ontology:
    """The subset of the shared schema this service needs."""

    version: int
    topics: tuple[str, ...]
    profile_types: tuple[str, ...]
    topics_by_type: dict[str, tuple[str, ...]]
    areas: tuple[str, ...]
    type_for_area: dict[str, str]

    def topics_for_area(self, area: str) -> tuple[str, ...]:
        """Topics a task in ``area`` may reference."""
        if area not in self.type_for_area:
            raise KeyError(f"Unknown area: {area!r}")
        return self.topics_by_type[self.type_for_area[area]]

    def allows(self, area: str, topic: str) -> bool:
        return topic in self.topics_for_area(area)


@lru_cache(maxsize=1)
def load_ontology() -> Ontology:
    """Reads ``schema/ontology.json``.

    Raises rather than falling back to a built-in copy: running the classifier
    against a stale ontology would produce labels the application rejects, and
    failing at startup is easier to diagnose than that.
    """
    tried: list[Path] = []
    for path in _candidate_paths():
        tried.append(path)
        if path.is_file():
            payload = json.loads(path.read_text(encoding="utf-8"))
            return Ontology(
                version=int(payload["version"]),
                topics=tuple(payload["topics"]),
                profile_types=tuple(payload["profileTypes"]),
                topics_by_type={
                    name: tuple(ids) for name, ids in payload["ontology"].items()
                },
                areas=tuple(payload["areas"]),
                type_for_area=dict(payload["typeForArea"]),
            )

    locations = ", ".join(str(path) for path in tried)
    raise FileNotFoundError(
        "schema/ontology.json not found. Run `npm run export:schema` in "
        f"packages/core, or set {SCHEMA_ENV_VAR}. Looked in: {locations}"
    )
