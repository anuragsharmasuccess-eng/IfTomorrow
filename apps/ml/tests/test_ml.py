"""Tests for the model tooling.

The behavioural tests that matter most are the ones asserting restraint: the
model must decline when it has nothing to go on, and must never propose a topic
the application would reject.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from iftomorrow_ml.api import MODEL_ASSETS, create_app
from iftomorrow_ml.classifier import (
    Example,
    TopicClassifier,
    default_training_path,
    load_examples,
    tokenise,
    train_default,
)
from iftomorrow_ml.evaluation import cross_validate
from iftomorrow_ml.ontology import load_ontology


@pytest.fixture(scope="module")
def ontology():
    return load_ontology()


@pytest.fixture(scope="module")
def examples(ontology):
    return load_examples(default_training_path(), ontology)


@pytest.fixture(scope="module")
def model(ontology):
    return train_default(ontology)


@pytest.fixture(scope="module")
def client():
    return TestClient(create_app())


class TestOntology:
    def test_loads_the_shared_schema(self, ontology):
        assert ontology.version == 3
        assert len(ontology.topics) == 12
        assert ontology.profile_types == ("Person", "Pet", "Team", "Household")

    def test_every_area_maps_to_a_type(self, ontology):
        for area in ontology.areas:
            assert ontology.type_for_area[area] in ontology.profile_types

    def test_a_pet_cannot_hold_a_person_only_topic(self, ontology):
        assert ontology.allows("Family", "voice")
        assert not ontology.allows("Pets", "voice")

    def test_unknown_area_raises(self, ontology):
        with pytest.raises(KeyError):
            ontology.topics_for_area("Spacecraft")


class TestTokeniser:
    def test_drops_short_words_and_stop_words(self):
        assert tokenise("Walk the dog with her") == ["walk", "dog"]

    def test_is_case_insensitive(self):
        assert tokenise("WALK MILO") == tokenise("walk milo")

    def test_handles_titles_with_no_usable_words(self):
        assert tokenise("8am #1") == []


class TestTrainingData:
    def test_every_example_is_valid_for_its_area(self, examples, ontology):
        for example in examples:
            assert ontology.allows(example.area, example.topic), example

    def test_covers_every_area(self, examples, ontology):
        assert {example.area for example in examples} == set(ontology.areas)

    def test_is_large_enough_to_be_worth_fitting(self, examples):
        assert len(examples) >= 60


class TestClassifier:
    def test_suggests_a_plausible_topic(self, model):
        prediction = model.predict("Walk Milo in the park", "Pets")
        assert prediction is not None
        assert prediction.topic == "day"

    def test_suggests_food_for_a_feeding_routine(self, model):
        prediction = model.predict("Feed the dog half a scoop", "Pets")
        assert prediction is not None
        assert prediction.topic == "food"

    def test_never_proposes_a_topic_the_area_cannot_hold(self, model, ontology):
        for area in ontology.areas:
            prediction = model.predict("Quiet time in a darker room", area)
            if prediction is not None:
                assert ontology.allows(area, prediction.topic)
                for topic, _ in prediction.ranking:
                    assert ontology.allows(area, topic)

    def test_declines_when_it_knows_no_words(self, model):
        assert model.predict("zzz qqq", "Pets") is None

    def test_confidences_form_a_distribution(self, model):
        prediction = model.predict("Make porridge and tea", "Family")
        assert prediction is not None
        assert pytest.approx(sum(c for _, c in prediction.ranking), abs=1e-9) == 1.0
        assert prediction.confidence == prediction.ranking[0][1]

    def test_ranking_is_ordered(self, model):
        prediction = model.predict("Settle for the night", "Family")
        assert prediction is not None
        confidences = [confidence for _, confidence in prediction.ranking]
        assert confidences == sorted(confidences, reverse=True)

    def test_refuses_training_data_that_breaks_the_ontology(self, ontology):
        with pytest.raises(ValueError, match="not a topic"):
            TopicClassifier(ontology=ontology).fit(
                [Example(title="Walk Milo", area="Pets", topic="voice")]
            )

    def test_refuses_an_empty_training_set(self, ontology):
        with pytest.raises(ValueError, match="empty training set"):
            TopicClassifier(ontology=ontology).fit([])


class TestEvaluation:
    def test_cross_validation_is_deterministic(self, examples, ontology):
        first = cross_validate(examples, ontology, folds=5)
        second = cross_validate(examples, ontology, folds=5)
        assert first.accuracy == second.accuracy
        assert first.coverage == second.coverage

    def test_reports_coverage_alongside_accuracy(self, examples, ontology):
        result = cross_validate(examples, ontology, folds=5).as_dict()
        assert 0.0 <= result["accuracy"] <= 1.0
        assert 0.0 <= result["coverage"] <= 1.0
        assert "sanity check" in str(result["note"])

    def test_rejects_too_few_folds(self, examples, ontology):
        with pytest.raises(ValueError, match="two folds"):
            cross_validate(examples, ontology, folds=1)


class TestApi:
    def test_health(self, client):
        response = client.get("/health")
        assert response.status_code == 200
        body = response.json()
        assert body["status"] == "ok"
        assert body["ontologyVersion"] == 3

    def test_suggest(self, client):
        response = client.post("/v1/suggest", json={"title": "Walk Milo", "area": "Pets"})
        assert response.status_code == 200
        body = response.json()
        assert body["topic"] in load_ontology().topics_for_area("Pets")
        assert "not a decision" in body["note"]

    def test_suggest_declines_rather_than_guessing(self, client):
        response = client.post("/v1/suggest", json={"title": "zzz qqq", "area": "Pets"})
        assert response.status_code == 200
        body = response.json()
        assert body["topic"] is None
        assert body["ranking"] == []

    def test_suggest_rejects_an_unknown_area(self, client):
        response = client.post("/v1/suggest", json={"title": "Walk Milo", "area": "Spacecraft"})
        assert response.status_code == 422

    def test_suggest_rejects_an_overlong_title(self, client):
        response = client.post("/v1/suggest", json={"title": "x" * 111, "area": "Pets"})
        assert response.status_code == 422

    def test_evaluate(self, client):
        response = client.get("/v1/evaluate?folds=4")
        assert response.status_code == 200
        assert response.json()["folds"] == 4

    def test_evaluate_rejects_silly_fold_counts(self, client):
        assert client.get("/v1/evaluate?folds=1").status_code == 422
        assert client.get("/v1/evaluate?folds=99").status_code == 422

    def test_model_manifest_pins_the_published_digests(self, client):
        response = client.get("/v1/model/manifest")
        assert response.status_code == 200
        assets = response.json()["assets"]
        for name, expected in MODEL_ASSETS.items():
            assert assets[name]["sha256"] == expected["sha256"]
            assert len(assets[name]["sha256"]) == 64

    def test_ontology_endpoint_matches_the_shared_schema(self, client, ontology):
        body = client.get("/v1/ontology").json()
        assert body["topics"] == list(ontology.topics)
        assert body["typeForArea"] == dict(ontology.type_for_area)
