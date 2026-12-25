from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from collections import deque
from threading import Lock
import json
from pathlib import Path
from models import solve

app = FastAPI(title="Denge & Gözcü", docs_url="/docs")


class Request(BaseModel):
    budget: int = Field(100000, ge=0, le=300000)
    season: float = Field(1, ge=0.5, le=1.5)


class Event(BaseModel):
    project: str = Field(max_length=48)
    model: str = Field(max_length=96)
    prompt_version: str = Field(max_length=32)
    duration_ms: float = Field(ge=0, allow_inf_nan=False)
    passed: bool
    input_tokens: int | None = Field(None, ge=0)
    output_tokens: int | None = Field(None, ge=0)
    input_rate: float | None = Field(None, ge=0, allow_inf_nan=False)
    output_rate: float | None = Field(None, ge=0, allow_inf_nan=False)
    feedback: str = Field("", max_length=240)


class Buffer(InMemorySpanExporter):
    def __init__(self):
        super().__init__()
        self.rows = deque(maxlen=1000)
        self.mutex = Lock()

    def export(self, spans):
        from opentelemetry.sdk.trace.export import SpanExportResult

        with self.mutex:
            for span in spans:
                self.rows.append(
                    dict(
                        trace=format(span.context.trace_id, "032x"),
                        duration_ms=(span.end_time - span.start_time) / 1e6,
                        attributes=dict(span.attributes),
                    )
                )
        return SpanExportResult.SUCCESS


provider = TracerProvider()
storage = Buffer()
provider.add_span_processor(SimpleSpanProcessor(storage))
tracer = provider.get_tracer("retail-lab")


@app.post("/allocation")
def allocation(req: Request):
    rows = json.loads(Path(__file__).with_name("retail.json").read_text())["rows"]
    for row in rows:
        row["forecast"] = round(row["forecast"] * req.season)
    with tracer.start_as_current_span(
        "allocate", attributes={"project": "Denge", **req.model_dump()}
    ):
        try:
            return solve(rows, req.budget)
        except ValueError as e:
            raise HTTPException(422, str(e)) from e


@app.post("/events")
def record(event: Event):
    fields = event.model_dump(exclude_none=True)
    if all(
        k in fields
        for k in ["input_tokens", "output_tokens", "input_rate", "output_rate"]
    ):
        fields["cost_usd"] = (
            event.input_tokens * event.input_rate
            + event.output_tokens * event.output_rate
        ) / 1e6
    with tracer.start_as_current_span("evaluate", attributes=fields) as span:
        return {"trace": format(span.get_span_context().trace_id, "032x"), **fields}


@app.get("/traces")
def traces():
    with storage.mutex:
        return list(storage.rows)
