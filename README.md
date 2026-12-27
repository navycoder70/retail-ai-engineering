# Retail AI Engineering

[Open the Turkish lab](https://navycoder70.github.io/retail-ai-engineering/) · [Türkçe](README.tr.md) · [Model card](MODEL_CARD.md)

Six experiments in a single repository. Only synthetic fixtures are used. None of the plans trigger real shipments.

| Lab | Reproducible work | Boundary |
|---|---|---|
| Denge | 104 weeks → LightGBM → CP-SAT → week 105 | One SKU. The browser scenario is a separate greedy policy. |
| Gözcü | 400 [Atlas retrieval traces](https://github.com/navycoder70/enterprise-rag-assistant/tree/main/ai) and an OpenTelemetry API | Spans expire on restart. Evaluation records persist locally in SQLite. |
| Damga | Tiny PyTorch attention classifier with rank-two update | Template split, not a pretrained language model. |
| Görü | Browser image → grid → edge density | No trained object detector. |
| Akış | Isolation Forest fit on 1200 synthetic samples, 300 test events | Timed replay, no broker. |
| Terazi | Rule routing and exact text cache | No inference provider. |

## Run

Python 3.12. Run `docker compose up --build` for the local API or install requirements.txt and run `python -m uvicorn service:app`. Open http://127.0.0.1:8000/docs. For the UI use the hosted lab or serve the repository on loopback with `python -m http.server 8001 --bind 127.0.0.1`.

- POST /allocation accepts budget (0–300000) and season (0.5–1.5). Infeasible minima return HTTP 422.
- POST /events accepts a project, model, prompt_version, duration_ms and passed. Optional rates are USD per million tokens. Missing token data produces no cost estimate.
- GET /traces returns the last 1000 local spans. Handler timing and caller-supplied duration are distinct. Use synthetic inputs only.

## Reproduce

Run `python models.py` to regenerate retail.json. Equal allocation and CP-SAT each shipped 73,622 units. Unmet demand was 24,371 vs 4,503 on a single held-out week. Minimize forecast shortfall first, then units shipped. No claims about actual business savings. Ties may produce different allocations.

Run `python -m pytest -q`. Edge and playwright-core are required for `node verify.cjs`. To retrain Damga install CPU PyTorch and run `python damga.py`. For Atlas run ai/playground.py in its original repository with the encoder and tokenizer, then copy playground.json.

Next steps include repeated time splits, a persistent trace store, human review and independent image annotations.

## Gozcu

[Open Gözcü in English](https://navycoder70.github.io/retail-ai-engineering/gozcu/?lang=en) · [Türkçe panel](https://navycoder70.github.io/retail-ai-engineering/gozcu/?lang=tr)

Choose a source before interpreting the numbers.

| Source | Evidence | Scope |
| --- | --- | --- |
| Denge | Public service request timings at fetch time | Nearest-rank P50, P95 and P99 over up to 100 requests. Only the last eight traces are available for inspection. |
| Atlas | Four recorded retrieval runs per synthetic question | Recall@3 on 100 questions per method. Select a failed trace to inspect expected and retrieved documents. |
| Synthetic test | 144 generated requests with fictional prices | Explore budget, latency, failed checks and input length changes without a model API. |
| File | JSON array processed in the current tab | Up to 5 MB and 10,000 records. Use pseudonymous IDs. Export includes only recognised fields. |
| Local service | OpenTelemetry instrumented FastAPI on loopback | Last 1,000 evaluation records. The public demo does not connect to your machine. |

### Run locally

From the repository root run `docker compose up --build` and open [the dashboard](http://127.0.0.1:8000/gozcu/). Alternatively install requirements.txt in a virtual environment and run `python -m uvicorn service:app`. Send a sample event, then select **Local API** to reload the latest window.

```sh
curl -X POST http://127.0.0.1:8000/events -H 'Content-Type: application/json' -d '{"project":"Atlas","model":"example","prompt_version":"v2","actor":"team-7","duration_ms":242,"passed":false,"issue":"reference_mismatch","input_tokens":500,"output_tokens":100,"input_rate":1,"output_rate":2}'
```

The example costs $0.0007 with the supplied USD prices per million tokens. Missing prices stay unknown. The caller supplies pass and failure labels. The dashboard does not infer hallucinations. Budget alerts are visual only. Input shift compares mean input tokens in the oldest and newest halves of a selection with at least five observations per half, omitting an odd middle row. It is a diagnostic, not a statistical drift test.

- `GET /api/events?limit=1000` reads SQLite records oldest first. The service keeps the last 10,000 events. Set GOZCU_DB to change the database path. Compose uses a named volume.
- `GET /metrics` exposes Prometheus gauges for the most recent 1,000 evaluations. Scrape on the local network only. Do not sum overlapping windows.
- `GET /traces` returns volatile OpenTelemetry spans. Their duration measures instrumentation and processing, while duration_ms in evaluation attributes comes from the caller.
- The local service has no authentication. Keep it on loopback and exclude personal data, prompts and secrets. Free-text feedback is excluded from SQLite and span attributes.

Run `python -m pytest -q` for backend checks. With playwright-core and Chrome installed, run the API on port 8937 and use `BROWSER=chrome MOCK_DENGE=1 node verify-gozcu.cjs` for browser checks without a live service dependency.
