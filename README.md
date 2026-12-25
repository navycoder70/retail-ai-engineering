# Retail AI Engineering

[Open the Turkish lab](https://navycoder70.github.io/retail-ai-engineering/) · [Türkçe](README.tr.md) · [Model card](MODEL_CARD.md)

Six experiments in a single repository. Only synthetic fixtures are used. None of the plans trigger real shipments.

| Lab | Reproducible work | Boundary |
|---|---|---|
| Denge | 104 weeks → LightGBM → CP-SAT → week 105 | One SKU. The browser scenario is a separate greedy policy. |
| Gözcü | 400 [Atlas retrieval traces](https://github.com/navycoder70/enterprise-rag-assistant/tree/main/ai) and an OpenTelemetry API | Local traces expire on restart. No hosted telemetry. |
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
