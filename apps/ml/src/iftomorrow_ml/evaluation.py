"""Evaluation for the topic classifier.

Reported honestly: accuracy on a tiny hand-written set is a sanity check, not
evidence of real-world performance. Coverage — how often the model declines to
guess — is reported alongside it, because a model that answers less often but
correctly is better here than one that always answers.
"""

from __future__ import annotations

from dataclasses import dataclass
from statistics import mean

from .classifier import Example, TopicClassifier
from .ontology import Ontology


@dataclass(frozen=True)
class FoldResult:
    predicted: int
    correct: int
    declined: int

    @property
    def accuracy(self) -> float:
        """Share of answers given that were right. Undefined with no answers."""
        return self.correct / self.predicted if self.predicted else 0.0

    @property
    def coverage(self) -> float:
        total = self.predicted + self.declined
        return self.predicted / total if total else 0.0


@dataclass(frozen=True)
class Evaluation:
    folds: tuple[FoldResult, ...]
    accuracy: float
    coverage: float
    """Topics the model confused, as (expected, predicted) -> count."""
    confusions: dict[tuple[str, str], int]

    def as_dict(self) -> dict[str, object]:
        return {
            "folds": len(self.folds),
            "accuracy": round(self.accuracy, 4),
            "coverage": round(self.coverage, 4),
            "confusions": [
                {"expected": expected, "predicted": predicted, "count": count}
                for (expected, predicted), count in sorted(
                    self.confusions.items(), key=lambda item: item[1], reverse=True
                )
            ],
            "note": (
                "Accuracy is measured on a small synthetic set and is a sanity "
                "check, not a performance claim. Coverage is the share of titles "
                "the model was willing to label at all."
            ),
        }


def cross_validate(
    examples: list[Example], ontology: Ontology, folds: int = 5
) -> Evaluation:
    """Deterministic k-fold validation.

    Folds are taken by stride rather than by shuffling, so a run is reproducible
    without seeding a random source.
    """
    if folds < 2:
        raise ValueError("Need at least two folds")
    if len(examples) < folds:
        raise ValueError("Not enough examples for that many folds")

    results: list[FoldResult] = []
    confusions: dict[tuple[str, str], int] = {}

    for fold in range(folds):
        holdout = [example for index, example in enumerate(examples) if index % folds == fold]
        training = [example for index, example in enumerate(examples) if index % folds != fold]
        if not training or not holdout:
            continue

        model = TopicClassifier(ontology=ontology).fit(training)
        predicted = correct = declined = 0
        for example in holdout:
            prediction = model.predict(example.title, example.area)
            if prediction is None:
                declined += 1
                continue
            predicted += 1
            if prediction.topic == example.topic:
                correct += 1
            else:
                key = (example.topic, prediction.topic)
                confusions[key] = confusions.get(key, 0) + 1

        results.append(FoldResult(predicted=predicted, correct=correct, declined=declined))

    return Evaluation(
        folds=tuple(results),
        accuracy=mean(result.accuracy for result in results) if results else 0.0,
        coverage=mean(result.coverage for result in results) if results else 0.0,
        confusions=confusions,
    )
