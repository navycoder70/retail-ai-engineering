const number = (x) => Number.isFinite(x) && x >= 0 && x <= 1e9;
const valid = (x) => typeof x === "string" && x.trim() && x.length <= 96;
export function parse(input) {
  if (!Array.isArray(input) || input.length > 10000) throw Error("format");
  return input
    .map((entry, i) => {
      const e = entry?.attributes || entry;
      if (
        !e ||
        ![e.project, e.model, e.prompt_version].every(valid) ||
        !number(e.duration_ms) ||
        typeof e.passed !== "boolean"
      )
        throw Error(i + 1);
      for (const key of [
        "input_tokens",
        "output_tokens",
        "input_rate",
        "output_rate",
        "cost_usd",
      ]) {
        if (
          e[key] != null &&
          (!number(e[key]) ||
            (key.endsWith("tokens") && !Number.isInteger(e[key])))
        )
          throw Error(i + 1);
      }
      const {
        project,
        model,
        prompt_version,
        duration_ms,
        passed,
        input_tokens,
        output_tokens,
        input_rate,
        output_rate,
      } = e;
      const priced = [
        input_tokens,
        output_tokens,
        input_rate,
        output_rate,
      ].every(number);
      return {
        project,
        model,
        prompt_version,
        duration_ms,
        passed,
        input_tokens,
        output_tokens,
        input_rate,
        output_rate,
        cost_usd: priced
          ? (input_tokens * input_rate + output_tokens * output_rate) / 1e6
          : (e.cost_usd ?? null),
        actor: valid(e.actor) ? e.actor : "—",
        issue: valid(e.issue) ? e.issue : "—",
        trace: valid(entry.trace) ? entry.trace : String(i + 1),
        at:
          Number.isSafeInteger(entry.at) &&
          entry.at > 0 &&
          entry.at < 8640000000000000
            ? entry.at
            : null,
      };
    })
    .sort((a, b) => a.at - b.at);
}
export function sample() {
  return parse(
    Array.from({ length: 144 }, (_, i) => {
      const fast = i % 2 === 0,
        surge = i >= 108,
        fail = i % 23 === 0 || (surge && i % 5 === 0);
      return {
        trace: "demo-" + (1000 + i),
        at: Date.UTC(2026, 9, 1, 8, i),
        project: ["Atlas", "Mercek", "Pusula"][i % 3],
        model: fast ? "Swift S" : "Orbit L",
        prompt_version: i % 4 < 2 ? "v1" : "v2",
        actor: "team-" + (1 + (i % 5)),
        input_tokens: 300 + ((i * 13) % 420) + (surge ? 700 : 0),
        output_tokens: 90 + ((i * 7) % 130),
        input_rate: fast ? 0.4 : 2,
        output_rate: fast ? 1.2 : 6,
        duration_ms:
          180 +
          ((i * 83) % 460) +
          (fast ? 0 : 320) +
          (surge ? 530 : 0) +
          (fail ? 700 : 0),
        passed: !fail,
        issue: fail
          ? ["reference_mismatch", "timeout", "unsupported_claim"][i % 3]
          : null,
      };
    }),
  );
}
export function stats(rows) {
  const n = rows.length,
    times = rows.map((e) => e.duration_ms).sort((a, b) => a - b);
  const p = (x) => times[Math.ceil(n * x) - 1] ?? null;
  const known = rows.filter((e) => number(e.cost_usd));
  const tokens = rows.filter(
    (e) => number(e.input_tokens) && number(e.output_tokens),
  );
  const sum = (a, key) => a.reduce((s, e) => s + e[key], 0);
  const half = Math.floor(n / 2);
  const average = (a) =>
    a.length && a.every((e) => number(e.input_tokens))
      ? sum(a, "input_tokens") / a.length
      : null;
  const before = average(rows.slice(0, half)),
    after = average(rows.slice(n - half));
  const failed = rows.filter((e) => !e.passed).length;
  return {
    n,
    p50: p(0.5),
    p95: p(0.95),
    p99: p(0.99),
    failed,
    rate: n ? (failed / n) * 100 : null,
    cost: known.length ? sum(known, "cost_usd") : null,
    priced: known.length,
    tokens: tokens.length
      ? sum(tokens, "input_tokens") + sum(tokens, "output_tokens")
      : null,
    tokenRows: tokens.length,
    drift:
      half >= 5 && before > 0 && after != null
        ? 100 * (after / before - 1)
        : null,
  };
}
export function groups(rows, field) {
  const map = new Map();
  for (const row of rows) {
    const key = row[field];
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return [...map].map(([key, a]) => [key, stats(a)]);
}
