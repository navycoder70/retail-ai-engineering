import os
import sqlite3
import time
from contextlib import closing
from fastapi.responses import PlainTextResponse, FileResponse
from fastapi.staticfiles import StaticFiles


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
    actor: str | None = Field(None, min_length=1, max_length=48)
    issue: str | None = Field(None, max_length=64)
    project: str = Field(min_length=1, max_length=48)
    model: str = Field(min_length=1, max_length=96)
    prompt_version: str = Field(min_length=1, max_length=32)
    duration_ms: float = Field(ge=0, le=1000000000, allow_inf_nan=False)
    passed: bool
    input_tokens: int | None = Field(None, ge=0, le=1000000000)
    output_tokens: int | None = Field(None, ge=0, le=1000000000)
    input_rate: float | None = Field(None, ge=0, le=1000000000, allow_inf_nan=False)
    output_rate: float | None = Field(None, ge=0, le=1000000000, allow_inf_nan=False)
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
    with tracer.start_as_current_span("evaluate", attributes={k: v for k, v in fields.items() if k != "feedback"}) as span:
        trace = format(span.get_span_context().trace_id, "032x")
        persist(trace, fields)
        return {"trace": trace, **fields}


@app.get("/traces")
def traces():
    with storage.mutex:
        return list(storage.rows)


def connection():
    filename = os.getenv("GOZCU_DB", "gozcu.sqlite3")
    db = sqlite3.connect(filename, timeout=8)
    db.execute("CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY AUTOINCREMENT, trace TEXT UNIQUE, payload TEXT NOT NULL)")
    return db


def persist(trace, fields):
    # Raw prompts, responses and free text are not part of the durable record.
    data = {k: v for k, v in fields.items() if k != "feedback"}
    data.update(trace=trace, at=time.time_ns() // 1_000_000)
    with closing(connection()) as db, db:
        db.execute("INSERT INTO events(trace,payload) VALUES (?,?)", (trace, json.dumps(data, allow_nan=False)))
        db.execute("DELETE FROM events WHERE seq <= (SELECT MAX(seq)-10000 FROM events)")


@app.get("/api/events")
def events(limit: int = 1000):
    if not 1 <= limit <= 10000:
        raise HTTPException(422, "limit must be 1..10000")
    with closing(connection()) as db:
        rows = db.execute("SELECT payload FROM events ORDER BY seq DESC LIMIT ?", (limit,))
        return [json.loads(row[0]) for row in rows][::-1]


@app.get("/metrics", response_class=PlainTextResponse)
def metrics():
    rows = events(1000)
    durations = sorted(row["duration_ms"] for row in rows)
    values = {
        "requests": len(rows),
        "failed_checks": sum(not row["passed"] for row in rows),
        "priced_requests": sum("cost_usd" in row for row in rows),
        "cost_usd": sum(row.get("cost_usd", 0) for row in rows),
    }
    if rows:
        for p in (50, 95, 99):
            values[f"p{p}_ms"] = durations[(len(rows) * p - 1) // 100]
    return "".join(f"# TYPE gozcu_window_{key} gauge\ngozcu_window_{key} {value}\n" for key, value in values.items())


app.mount("/gozcu", StaticFiles(directory=Path(__file__).with_name("gozcu"), html=True), name="gozcu")


@app.get("/playground.json")
def benchmark():
    return FileResponse(Path(__file__).with_name("playground.json"))
