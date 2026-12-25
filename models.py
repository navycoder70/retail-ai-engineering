"""Reproducible retail experiments. All units refer to a single synthetic SKU."""

import json
from pathlib import Path
from time import perf_counter
import numpy as np
from lightgbm import LGBMRegressor
from sklearn.ensemble import IsolationForest
from ortools.sat.python import cp_model


def generate():
    rng = np.random.default_rng(2026)
    flow = rng.integers(80, 470, 500)
    outlet = rng.integers(0, 2, 500)
    cap = rng.integers(270, 650, 500)
    stock = rng.integers(0, 195, 500)
    hist = []
    for t in range(105):
        season = np.sin(t * 2 * np.pi / 52)
        demand = rng.poisson(flow * (1 + 0.21 * season - 0.17 * outlet))
        hist.append((np.column_stack([flow, outlet, np.full(500, season)]), demand))
    fit = hist[:-1]
    model = LGBMRegressor(n_estimators=45, random_state=9, n_jobs=2, verbosity=-1).fit(
        np.vstack([x for x, _ in fit]), np.hstack([y for _, y in fit])
    )
    x, y = hist[-1]
    pred = np.rint(model.booster_.predict(x, num_threads=2)).astype(int)
    return [
        dict(
            id=i + 1,
            outlet=bool(outlet[i]),
            cap=int(cap[i]),
            stock=int(stock[i]),
            forecast=int(pred[i]),
            actual=int(y[i]),
            minimum=45,
            maximum=int(cap[i] - 10),
        )
        for i in range(500)
    ]


def report(rows, qty):
    have = np.array([r["stock"] for r in rows]) + qty
    need = np.array([r["actual"] for r in rows])
    return dict(
        sent=int(sum(qty)),
        shortage=int(np.maximum(0, need - have).sum()),
        excess=int(np.maximum(0, have - need).sum()),
        stockout=float(np.mean(have < need)),
        utilization=float(have.sum() / sum(r["cap"] for r in rows)),
    )


def solve(rows, budget=100000):
    m = cp_model.CpModel()
    x = []
    loss = []
    base = []
    room = []
    for r in rows:
        lo = max(0, r["minimum"] - r["stock"])
        hi = min(r["cap"], r["maximum"]) - r["stock"]
        if lo > hi:
            raise ValueError("invalid capacity")
        v = m.new_int_var(lo, hi, "qty" + str(r["id"]))
        shortage = m.new_int_var(0, r["forecast"], "gap" + str(r["id"]))
        m.add(shortage >= r["forecast"] - r["stock"] - v)
        loss.append(shortage)
        x.append(v)
        base.append(lo)
        room.append(hi)
    if sum(base) > budget:
        raise ValueError("infeasible minima")
    m.add(sum(x) <= budget)
    m.minimize((budget + 1) * sum(loss) + sum(x))
    solver = cp_model.CpSolver()
    solver.parameters.num_workers = 1
    start = perf_counter()
    status = solver.solve(m)
    elapsed = (perf_counter() - start) * 1000
    if status != cp_model.OPTIMAL:
        raise RuntimeError("optimum unconfirmed")
    qty = [solver.value(v) for v in x]
    remaining = sum(qty) - sum(base)
    while remaining:
        for i, limit in enumerate(room):
            if base[i] < limit:
                base[i] += 1
                remaining -= 1
                if not remaining:
                    break
    return dict(
        qty=qty,
        baseline=base,
        optimized=report(rows, qty),
        equal=report(rows, base),
        ms=round(elapsed, 3),
    )


def stream():
    rng = np.random.default_rng(45)
    train = rng.normal([100, 10, 2], [10, 2, 1], (1200, 3))
    model = IsolationForest(random_state=52, contamination=0.01).fit(train)
    test = rng.normal([100, 10, 2], [10, 2, 1], (300, 3)).round(1)
    test[::15] = [8, 32, 12]
    events = []
    for i, (row, score) in enumerate(zip(test, model.decision_function(test))):
        events.append(
            dict(
                store=i % 101 + 1,
                sales=row[0],
                returns=row[1],
                delay=row[2],
                score=round(float(score), 6),
                injected=i % 15 == 0,
            )
        )
    return events


if __name__ == "__main__":
    rows = generate()
    result = solve(rows)
    print(result["optimized"], result["equal"])
    Path("retail.json").write_text(
        json.dumps(dict(rows=rows, result=result, events=stream()))
    )
