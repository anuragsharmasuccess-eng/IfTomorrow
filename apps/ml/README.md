# IfTomorrow model tooling

Python service for the work that genuinely belongs on a server: training the
topic classifier on synthetic data, evaluating it honestly, and pinning the
digests of the model assets the browser downloads.

**This service is not in the path of anyone's care data.** Inference for real
plans runs in the browser, on data the server never sees. Real routine titles
are care data; they stay on the device, where the opt-in on-device learning
handles them. If a future endpoint here starts accepting real titles, this
service becomes a processor of health information, and the privacy claims in the
root `README.md` need rewriting before that happens, not after.

Nothing submitted here is stored. There is no database connection.

## Run it

```sh
python3 -m venv .venv
./.venv/bin/pip install -e ".[dev]"
./.venv/bin/uvicorn iftomorrow_ml.api:create_app --factory --port 8000
```

The service reads `schema/ontology.json` from the repository root. Generate it
first if it is missing:

```sh
cd ../../packages/core && npm run export:schema
```

Set `IFTOMORROW_SCHEMA` to point at the file from somewhere else. The service
refuses to start without it rather than falling back to a built-in copy: running
against a stale ontology would produce labels the application rejects, and
failing at startup is easier to diagnose than that.

## Test and lint

```sh
./.venv/bin/python -m pytest -q
./.venv/bin/ruff check .
```

## Endpoints

| Endpoint | Purpose |
| --- | --- |
| `GET /health` | Status, version, ontology version, training set size |
| `POST /v1/suggest` | Suggest a topic for a routine title. Returns `null` rather than guessing |
| `GET /v1/evaluate?folds=5` | Deterministic k-fold accuracy, coverage and confusions |
| `GET /v1/model/manifest` | Pinned SHA-256 digests of the browser's MiniLM assets |
| `GET /v1/ontology` | The shared ontology, as loaded |

## The model, and what it is worth

Multinomial naive Bayes over word counts, Laplace smoothing at α = 0.3, trained
on 77 hand-written synthetic titles in `data/seed_titles.csv`.

Current five-fold result: **65% accuracy at 75% coverage.** Read that carefully:

- **Coverage is 75%**, meaning the model declines to label one title in four. It
  returns nothing when it recognises none of the words. A model that answers
  less often but honestly is more useful here than one that always answers.
- **65% is an optimistic ceiling, not a field measurement.** α was chosen on the
  same folds the evaluation reports, which inflates the figure. The training set
  is 77 examples written by one person, so it reflects that person's phrasing.
- The dominant confusion is other topics being pulled towards `day`, which has
  the most examples and the broadest vocabulary.

So this is a suggestion that saves someone scrolling a list of twelve. It is not
a judgement about care, and it is always presented for a person to accept or
reject. A rejection is the signal worth having.

Candidates are restricted to the topics a routine's area can actually hold, so
the model cannot propose a label the application would reject. A test asserts
this across every area.

## Why naive Bayes

The training set is small and hand-written, the output has to be explainable to
the person it is shown to, and the whole model exports to a few kilobytes of
weights a browser can apply without a network call. A larger model would score
better on a benchmark and would still be guessing from 77 examples.

---

Created by **[Anurag Sharma](https://www.linkedin.com/in/anuragsharmapro/)** ·
MIT licence
