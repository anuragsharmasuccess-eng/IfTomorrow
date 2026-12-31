"""Topic classifier for routine titles.

What this is: a multinomial naive Bayes model over word counts, trained on the
synthetic seed set in ``data/seed_titles.csv``. It suggests which instruction
topic a routine relates to, so that someone writing "Walk Milo" is offered the
right question to answer rather than a list of twelve.

What this is not: a judgement about care. The suggestion is always presented for
a person to accept or reject, and a rejection is the signal that matters.

Why naive Bayes rather than something larger: the training set is small and
written by hand, the output must be explainable to the person it is shown to,
and the whole model exports to a few kilobytes of weights that a browser can
apply without a network call. Accuracy beyond that buys nothing here.

The model is trained on synthetic data only. Real routine titles are care data:
they stay in the browser, where the opt-in on-device learning in 0.8.0 handles
them. This service never receives them, which is why it can be deployed without
becoming a processor of health information.
"""

from __future__ import annotations

import csv
import math
import re
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path

from .ontology import Ontology, load_ontology

_TOKEN = re.compile(r"[a-z][a-z']+")
_STOP_WORDS = frozenset(
    {
        "the", "and", "for", "with", "her", "his", "their", "our", "from",
        "that", "this", "was", "are", "has", "have", "had", "out", "into",
    }
)


def tokenise(title: str) -> list[str]:
    """Lowercase word tokens, minus very short words and stop words."""
    return [
        token
        for token in _TOKEN.findall(title.lower())
        if len(token) > 2 and token not in _STOP_WORDS
    ]


@dataclass(frozen=True)
class Example:
    title: str
    area: str
    topic: str


@dataclass(frozen=True)
class Prediction:
    topic: str
    """Normalised probability for the chosen topic, in [0, 1]."""
    confidence: float
    """Every candidate, highest first. Shown so a suggestion can be overridden."""
    ranking: tuple[tuple[str, float], ...]


@dataclass
class TopicClassifier:
    """Multinomial naive Bayes with Laplace smoothing."""

    ontology: Ontology
    # Laplace smoothing. 0.3 beat 1.0 and 0.1 on the synthetic set (0.66 against
    # 0.52 and 0.62 five-fold accuracy). Note what that does and does not mean:
    # it was chosen on the same folds the evaluation reports, so 0.66 is an
    # optimistic ceiling for this data, not a measurement of field performance.
    alpha: float = 0.3
    _topic_counts: dict[str, int] = field(default_factory=lambda: defaultdict(int))
    _word_counts: dict[str, dict[str, int]] = field(
        default_factory=lambda: defaultdict(lambda: defaultdict(int))
    )
    _vocabulary: set[str] = field(default_factory=set)
    _total: int = 0

    def fit(self, examples: list[Example]) -> TopicClassifier:
        for example in examples:
            if not self.ontology.allows(example.area, example.topic):
                raise ValueError(
                    f"{example.topic!r} is not a topic a {example.area!r} routine can hold"
                )
            self._topic_counts[example.topic] += 1
            self._total += 1
            for token in tokenise(example.title):
                self._word_counts[example.topic][token] += 1
                self._vocabulary.add(token)
        if self._total == 0:
            raise ValueError("Cannot fit on an empty training set")
        return self

    def predict(self, title: str, area: str) -> Prediction | None:
        """Suggests a topic, or ``None`` when there is nothing to go on.

        Candidates are restricted to topics the area can actually hold, so the
        model cannot propose a label the application would then reject.
        """
        candidates = [
            topic for topic in self.ontology.topics_for_area(area) if self._topic_counts[topic]
        ]
        if not candidates:
            return None

        tokens = [token for token in tokenise(title) if token in self._vocabulary]
        if not tokens:
            # No known words. Returning the most common topic would look like
            # knowledge; saying nothing is honest.
            return None

        scores: dict[str, float] = {}
        for topic in candidates:
            counts = self._word_counts[topic]
            total = sum(counts.values())
            denominator = total + self.alpha * len(self._vocabulary)
            score = math.log(self._topic_counts[topic] / self._total)
            for token in tokens:
                score += math.log((counts[token] + self.alpha) / denominator)
            scores[topic] = score

        highest = max(scores.values())
        weights = {topic: math.exp(score - highest) for topic, score in scores.items()}
        total_weight = sum(weights.values())
        ranking = tuple(
            sorted(
                ((topic, weight / total_weight) for topic, weight in weights.items()),
                key=lambda pair: pair[1],
                reverse=True,
            )
        )
        return Prediction(topic=ranking[0][0], confidence=ranking[0][1], ranking=ranking)


def load_examples(path: Path, ontology: Ontology | None = None) -> list[Example]:
    """Reads the synthetic training set."""
    resolved = ontology or load_ontology()
    examples: list[Example] = []
    with path.open(newline="", encoding="utf-8") as handle:
        for row in csv.DictReader(handle):
            title = (row.get("title") or "").strip()
            area = (row.get("area") or "").strip()
            topic = (row.get("topic") or "").strip()
            if not title or not area or not topic:
                continue
            if area not in resolved.areas:
                raise ValueError(f"Unknown area in training data: {area!r}")
            if topic not in resolved.topics:
                raise ValueError(f"Unknown topic in training data: {topic!r}")
            examples.append(Example(title=title, area=area, topic=topic))
    return examples


def default_training_path() -> Path:
    return Path(__file__).resolve().parents[2] / "data" / "seed_titles.csv"


def train_default(ontology: Ontology | None = None) -> TopicClassifier:
    resolved = ontology or load_ontology()
    examples = load_examples(default_training_path(), resolved)
    return TopicClassifier(ontology=resolved).fit(examples)
