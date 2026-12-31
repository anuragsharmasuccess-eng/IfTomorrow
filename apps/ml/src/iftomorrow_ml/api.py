"""FastAPI service for model tooling.

Scope, deliberately narrow:

  - It suggests a topic for a routine title that a maintainer or a client sends
    for evaluation.
  - It reports how the model performs on the synthetic training set.
  - It serves the pinned digests of the browser's model assets.

Scope it does not have: it is not in the path of anybody's care data. Inference
for real plans runs in the browser, on data the server never sees. If a future
endpoint here starts accepting real routine titles, this service becomes a
processor of health information and the privacy claims in README.md need
rewriting before, not after.

Nothing submitted here is persisted. There is no database connection.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field, StringConstraints

from . import __version__
from .classifier import Example, TopicClassifier, default_training_path, load_examples
from .evaluation import cross_validate
from .ontology import load_ontology

Title = Annotated[str, StringConstraints(min_length=1, max_length=110, strip_whitespace=True)]

# Pinned in NOTICE.md. Clients verify the assets they download against these.
MODEL_ASSETS: dict[str, dict[str, str]] = {
    "model_quantized.onnx": {
        "sha256": "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1",
        "source": "https://huggingface.co/Xenova/all-MiniLM-L6-v2",
        "path": "onnx/model_quantized.onnx",
        "licence": "Apache-2.0",
    },
    "vocab.txt": {
        "sha256": "07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3",
        "source": "https://huggingface.co/Xenova/all-MiniLM-L6-v2",
        "path": "vocab.txt",
        "licence": "Apache-2.0",
    },
}


class SuggestRequest(BaseModel):
    title: Title = Field(description="A routine title. Use fictional data.")
    area: str = Field(description="One of the planner areas, for example Pets.")


class RankedTopic(BaseModel):
    topic: str
    confidence: float


class SuggestResponse(BaseModel):
    topic: str | None
    confidence: float | None
    ranking: list[RankedTopic]
    note: str


def create_app() -> FastAPI:
    ontology = load_ontology()
    examples: list[Example] = load_examples(default_training_path(), ontology)
    model = TopicClassifier(ontology=ontology).fit(examples)

    app = FastAPI(
        title="IfTomorrow model tooling",
        version=__version__,
        description=(
            "Maintainer tooling for the topic classifier. Not in the path of "
            "care data: inference for real plans runs in the browser."
        ),
    )

    @app.get("/health")
    def health() -> dict[str, object]:
        return {
            "status": "ok",
            "version": __version__,
            "ontologyVersion": ontology.version,
            "trainingExamples": len(examples),
        }

    @app.post("/v1/suggest", response_model=SuggestResponse)
    def suggest(request: SuggestRequest) -> SuggestResponse:
        if request.area not in ontology.areas:
            raise HTTPException(
                status_code=422,
                detail=f"Unknown area. Expected one of: {', '.join(ontology.areas)}",
            )
        prediction = model.predict(request.title, request.area)
        if prediction is None:
            return SuggestResponse(
                topic=None,
                confidence=None,
                ranking=[],
                note=(
                    "No recognisable words. A suggestion here would be a guess "
                    "dressed up as knowledge."
                ),
            )
        return SuggestResponse(
            topic=prediction.topic,
            confidence=round(prediction.confidence, 4),
            ranking=[
                RankedTopic(topic=topic, confidence=round(confidence, 4))
                for topic, confidence in prediction.ranking
            ],
            note="A suggestion for a person to accept or reject, not a decision.",
        )

    @app.get("/v1/evaluate")
    def evaluate(folds: int = 5) -> dict[str, object]:
        if folds < 2 or folds > 10:
            raise HTTPException(status_code=422, detail="folds must be between 2 and 10")
        return cross_validate(examples, ontology, folds=folds).as_dict()

    @app.get("/v1/model/manifest")
    def manifest() -> dict[str, object]:
        return {
            "assets": MODEL_ASSETS,
            "note": (
                "Verify these digests before replacing a model asset. The files "
                "are served from the application's own origin, so no third-party "
                "model host is contacted by users."
            ),
        }

    @app.get("/v1/ontology")
    def ontology_view() -> dict[str, object]:
        return {
            "version": ontology.version,
            "topics": list(ontology.topics),
            "profileTypes": list(ontology.profile_types),
            "topicsByType": {name: list(ids) for name, ids in ontology.topics_by_type.items()},
            "areas": list(ontology.areas),
            "typeForArea": dict(ontology.type_for_area),
        }

    return app
