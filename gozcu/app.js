import { parse, sample, stats, groups } from "./model.js";
const $ = (id) => document.getElementById(id);
const en = new URLSearchParams(location.search).get("lang") === "en";
const t = (tr, eng) => (en ? eng : tr);
const lang = t("tr", "en");
document.documentElement.lang = lang;
const base = "https://navycoder70.github.io/" + lang + "/";
const api =
  "https://denge-mehmet-ozlu.candyladybird1024.chatgpt.site/api/metrics";
const escape = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const fmt = (v, d = 1) =>
  v == null ? "—" : v.toLocaleString(lang, { maximumFractionDigits: d });
const cash = (v) => (v == null ? "—" : "$" + fmt(v, 6));
const ms = (v) => (v == null ? "—" : fmt(v, 3) + " ms");
const pct = (v) => (v == null ? "—" : fmt(v) + "%");
const stamp = (x) => (x ? new Date(x).toLocaleString(lang) : "—");
const fields = {
  project: t("Proje", "Project"),
  model: "Model",
  prompt_version: t("İstem sürümü", "Prompt version"),
  actor: t("Ekip / kullanıcı kodu", "Team / user code"),
};
const all = t("Tümü", "All");
const labels = {
  atlas: t("Atlas · Kayıtlı test", "Atlas · Recorded test"),
  demo: t("Sentetik deney", "Synthetic test"),
  live: t("Denge · Canlı API", "Denge · Live API"),
  local: t("Yerel servis", "Local API"),
  file: t("JSON dosyası", "JSON file"),
};
const local = ["localhost", "127.0.0.1"].includes(location.hostname);
const limit = (id, title, value) =>
  `<label>${title}<input type="number" min="0" step="any" id="${id}" value="${value}"></label>`;
$("app").innerHTML =
  `<header><div><nav><strong><em>◉</em> Gözcü</strong><div><a href="${base}playground/">AI Lab ↗</a>　<a href="?lang=${t("en", "tr")}">${t("EN", "TR")}</a></div></nav>
<h1>${t("Yapay zekâ izleme paneli", "AI monitoring dashboard")}</h1>
<p>${t("Hangi model yavaşladı? Maliyet nerede arttı? Bir veri kaynağı seç, modelleri karşılaştır ve tek bir isteğin ayrıntısına in.", "Find slow models and rising costs. Choose a source, compare models and inspect individual requests.")}</p>
<div class="tabs">${["demo", "atlas", "live", ...(local ? ["local"] : []), "file"].map((k) => `<button id="${k}">${labels[k]}${k === "file" ? " ↑" : ""}</button>`).join("")}<input hidden id="upload" type="file" accept=".json,application/json"></div></div></header>
<main>
<section><div class="row"><span id="source"></span><button id="download">${t("Filtrelenmiş JSON indir", "Export filtered JSON")} ↓</button></div><p id="message" role="status"></p><p id="note"></p>
<div class="controls" id="filters">${Object.entries(fields)
    .map(([k, v]) => `<label>${v}<select id="${k}"></select></label>`)
    .join("")}</div>
<details><summary>${t("Uyarı eşiklerini düzenle", "Edit alert thresholds")}</summary><div class="controls">
${limit("latency", "P95 · ms", 1200)}${limit("budget", t("Bütçe · USD", "Budget · USD"), 0.12)}${limit("error", t("Başarısız kontrol · %", "Failed checks · %"), 5)}${limit("change", t("Girdi değişimi · %", "Input shift · %"), 25)}</div>
<p>${t("Eşikler seçili kayıtlar için geçerlidir. Bütçe uyarısı harcamayı durdurmaz.", "Thresholds apply to the selected records. Budget alerts do not stop spending.")}</p></details></section>
<div class="grid" id="cards"></div>
<div class="split"><section><div class="row"><h2>${t("İstek süreleri", "Request latency")}</h2><small id="peak"></small></div><div id="chart" class="chart"></div><small id="caption"></small></section>
<section><h2>${t("Uyarılar", "Alerts")}</h2><div id="alerts" aria-live="polite"></div><small id="drift"></small></section></div>
<section id="breakdown"><div class="row"><h2>${t("Karşılaştırma", "Comparison")}</h2><label>${t("Grupla", "Group by")}<select id="group">${Object.entries(
    fields,
  )
    .map(([k, v]) => `<option value="${k}">${v}</option>`)
    .join(
      "",
    )}</select></label></div><div class="wrap" id="compare"></div></section>
<section><div class="row"><h2>${t("İşlem kayıtları", "Request traces")}</h2><label id="failedLabel"><input type="checkbox" id="fail"> ${t("Yalnızca başarısız kontroller", "Failed checks only")}</label></div><div class="wrap" id="rows"></div>
<div class="row"><button id="prev">←</button><small id="pages"></small><button id="next">→</button></div></section>
<section><h2>${t("Ölçüm yöntemi", "Measurement notes")}</h2><p>${t("P95, sıralanmış sürelerin %95’ini kapsayan en küçük değerdir. Maliyet, giriş ve çıkış token sayılarının milyon başına USD fiyatlarıyla hesaplanır. Eksik fiyatlar maliyete dahil edilmez. Başarı etiketi veriyi üreten testten gelir. Gözcü yanıtları bağımsız olarak doğrulamaz.", "P95 uses the nearest rank. Cost uses input and output prices per million tokens. Unpriced rows are excluded. Pass labels come from the source evaluation. Gözcü does not independently verify answers.")}</p>
<details><summary>${t("Kendi kayıtlarını yükle", "Import your own traces")}</summary><p>${t("En fazla 5 MB ve 10.000 kayıt. Dosya yalnızca bu sekmede işlenir. Kişisel bilgi ve anahtar eklemeyin. at alanı Unix milisaniyesidir. Zaman yoksa kayıtları eskiden yeniye sıralayın.", "Up to 5 MB and 10,000 records. Files stay in this tab. Remove personal data and credentials. Use Unix milliseconds for at or order records oldest first.")}</p><pre id="example"></pre></details></section>
<footer><a href="https://github.com/navycoder70/retail-ai-engineering">GitHub ↗</a> · <a href="${base}dashboard/">${t("Mühendislik paneli", "Engineering dashboard")} ↗</a></footer>
<dialog id="detail"><div class="row"><h2>${t("İstek ayrıntısı", "Trace details")}</h2><button id="close">${t("Kapat", "Close")} ×</button></div><pre id="json"></pre></dialog></main>`;
$("example").textContent = JSON.stringify(
  [
    {
      project: "Atlas",
      model: "demo",
      actor: "team-a",
      prompt_version: "v1",
      duration_ms: 345,
      passed: true,
      input_tokens: 500,
      output_tokens: 100,
      input_rate: 1,
      output_rate: 2,
    },
  ],
  null,
  2,
);
$("group").value = "model";
let source,
  records = [],
  selected = [],
  live = null,
  page = 0,
  request = 0;
const table = (titles, rows) =>
  `<table><thead><tr>${titles.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => "<tr>" + row.map((v) => `<td>${v}</td>`).join("") + "</tr>").join("")}</tbody></table>`;
function draw() {
  selected = records.filter((e) =>
    Object.keys(fields).every((k) => !$(k).value || e[k] === $(k).value),
  );
  const a = stats(selected);
  if (live) {
    [a.p50, a.p95, a.p99] = live.percentiles;
    a.n = live.samples;
    a.rate = null;
  }
  const cards = [
    [t("İstek", "Requests"), fmt(a.n), "P50 · " + ms(a.p50)],
    ["P95", ms(a.p95), "P99 · " + ms(a.p99)],
  ];
  if (live)
    cards.push(
      [
        t("Model sürümü", "Model version"),
        escape(live.version),
        t("Canlı servis", "Live service"),
      ],
      [
        t("Son kayıt", "Latest trace"),
        "#" + escape(records.at(-1)?.trace ?? "—"),
        stamp(records.at(-1)?.at),
      ],
    );
  else
    cards.push(
      [
        t("Toplam maliyet", "Total cost"),
        cash(a.cost),
        a.priced + "/" + a.n + t(" fiyatlı", " priced"),
      ],
      [
        t("Başarısız kontrol", "Failed checks"),
        pct(a.rate),
        a.failed + " / " + a.n,
      ],
    );
  if (source === "atlas")
    cards[2] = [
      "Recall@3",
      pct(a.n ? 100 - a.rate : null),
      t("Kayıtlı test", "Recorded test"),
    ];
  $("cards").innerHTML = cards
    .map(
      ([label, v, n]) =>
        `<article><small>${label}</small><b>${v}</b><small>${n}</small></article>`,
    )
    .join("");
  const limit = +$("latency").value,
    bars = selected.slice(-80),
    peak = Math.max(0, ...bars.map((e) => e.duration_ms)),
    scale = peak || 1;
  $("peak").textContent =
    t("En yüksek ", "Peak ") + ms(bars.length ? peak : null);
  $("chart").innerHTML =
    bars
      .map(
        (e) =>
          `<span title="${escape(e.trace)} · ${ms(e.duration_ms)}" class="${e.duration_ms > limit ? "slow" : ""}" style="height:${(100 * e.duration_ms) / scale}%"></span>`,
      )
      .join("") +
    (bars.length && limit <= peak
      ? `<i style="bottom:${(100 * limit) / scale}%"></i>`
      : "");
  $("caption").textContent =
    t("Son ", "Last ") +
    bars.length +
    t(
      " istek · turuncu çubuklar eşik üstünde",
      " requests · orange bars exceed the threshold",
    );
  const alerts = [];
  if (a.p95 > limit)
    alerts.push(t("P95 yüksek", "High P95") + " · " + ms(a.p95));
  if (a.cost > +$("budget").value)
    alerts.push(t("Bütçe aşıldı", "Over budget") + " · " + cash(a.cost));
  if (a.rate > +$("error").value)
    alerts.push(
      t("Başarısız kontrol oranı", "Failed checks") + " · " + pct(a.rate),
    );
  if (Math.abs(a.drift) > +$("change").value)
    alerts.push(
      t("Girdi uzunluğu değişti", "Input length shift") + " · " + pct(a.drift),
    );
  if (!live && source !== "atlas" && a.priced < a.n)
    alerts.push(t("Bazı fiyatlar eksik", "Incomplete cost coverage"));
  $("alerts").innerHTML =
    alerts.map((x) => `<p class="alert">${x}</p>`).join("") ||
    `<p>${a.n ? t("Ölçülen değerlerde eşik aşımı yok.", "No measured threshold exceeded.") : t("Kayıt bulunamadı.", "No records.")}</p>`;
  $("drift").hidden = source === "atlas";
  $("drift").textContent = live
    ? t(
        "Denge yalnızca süre verisi sağlar.",
        "Denge provides timing data only.",
      )
    : t(
        "İlk ve son yarıdaki ortalama giriş token değişimi (en az 10 kayıt) ",
        "Mean input token shift between halves (minimum 10 records) ",
      ) + pct(a.drift);
  const key = $("group").value;
  $("compare").innerHTML = table(
    [
      fields[key],
      t("İstek", "Requests"),
      "P95",
      "P99",
      t("Hata", "Fail"),
      "Token",
      "USD",
      t("Fiyatlı", "Priced"),
    ],
    groups(selected, key).map(([name, x]) => [
      escape(name),
      x.n,
      ms(x.p95),
      ms(x.p99),
      pct(x.rate),
      fmt(x.tokens),
      cash(x.cost),
      x.priced + "/" + x.n,
    ]),
  );
  $("download").disabled = !selected.length;
  page = 0;
  traces();
}
function traces() {
  const items = selected
    .filter((e) => !$("fail").checked || !e.passed)
    .reverse();
  const pages = Math.max(1, Math.ceil(items.length / 8));
  const slice = items.slice(page * 8, page * 8 + 8);
  $("rows").innerHTML = table(
    [
      "Trace ↗",
      t("Zaman", "Time"),
      "Model",
      t("Süre", "Latency"),
      ...(live ? [] : ["USD", t("Kontrol", "Check")]),
    ],
    slice.map((e, i) => [
      `<button data-index="${i}">${escape(e.trace)}</button>`,
      stamp(e.at),
      escape(e.model),
      ms(e.duration_ms),
      ...(live
        ? []
        : [
            cash(e.cost_usd),
            e.passed
              ? '<span class="ok">OK</span>'
              : '<span class="bad">' +
                escape(e.issue === "—" ? "FAIL" : e.issue) +
                "</span>",
          ]),
    ]),
  );
  $("rows")
    .querySelectorAll("button")
    .forEach(
      (b) =>
        (b.onclick = () => {
          $("json").textContent = JSON.stringify(
            slice[b.dataset.index],
            null,
            2,
          );
          $("detail").showModal();
        }),
    );
  $("pages").textContent =
    page + 1 + " / " + pages + " · " + items.length + t(" kayıt", " records");
  $("prev").disabled = page === 0;
  $("next").disabled = page + 1 >= pages;
}
function show(key, data, meta = null) {
  live = meta;
  source = key;
  records = data;
  $("message").textContent = "";
  $("source").textContent = labels[key];
  $("note").textContent = live
    ? t(
        "Yüzdelikler son 100 işleme kadar hesaplanır. Grafik ve liste en son 8 kaydı gösterir. Alınma zamanı ",
        "Percentiles cover up to 100 requests. Chart and table show up to 8 recent traces. Fetched at ",
      ) + stamp(Date.now())
    : key === "demo"
      ? t(
          "144 kurgusal istek ve örnek fiyatlar. Son 36 istekte gecikme artıyor. İstem sürümünü değiştirerek incele.",
          "144 fictional requests and illustrative prices. Latency rises in the final 36 requests. Compare prompt versions.",
        )
      : t(
          "Seçilen kayıtlar bu sekmede incelenir.",
          "Selected records are analysed in this tab.",
        );
  for (const k of Object.keys(labels))
    if ($(k)) $(k).setAttribute("aria-pressed", k === key);
  for (const k of ["filters", "breakdown", "failedLabel", "download"])
    $(k).hidden = !!live;
  for (const id of ["error", "budget", "change"])
    $(id).parentElement.hidden = !!live;
  if (key === "atlas") {
    $("note").textContent = t(
      "100 sentetik soruda dört arama yöntemi. Doğru belge ilk üçteyse kontrol başarılıdır. Ayrıntılar için işlem kodunu seç.",
      "Four retrieval methods on 100 synthetic queries. A check passes if the expected document ranks in the top three. Select a trace to inspect the results.",
    );
    $("group").value = "model";
  }
  $("fail").checked = false;
  for (const k of Object.keys(fields)) {
    $(k).replaceChildren(new Option(all, ""));
    if (!live)
      for (const name of new Set(data.map((e) => e[k])))
        $(k).add(new Option(name, name));
  }
  draw();
}
async function load(key, file) {
  const id = ++request;
  $("message").textContent = t("Yükleniyor…", "Loading…");
  try {
    if (key === "demo") return show(key, sample());
    if (key === "atlas") {
      const res = await fetch("../playground.json", {
        signal: AbortSignal.timeout(9000),
      });
      const rag = await res.json();
      const rows = rag.traces.flatMap((r, i) =>
        Object.entries(r.results).map(([model, result]) => {
          const passed = result.top
            .slice(0, 3)
            .some(([doc]) => doc === r.label);
          return {
            trace: "atlas-" + (i + 1) + "-" + model,
            project: "Atlas",
            model,
            prompt_version: "—",
            duration_ms: result.ms,
            passed,
            issue: passed ? "—" : "recall@3_miss",
            query: r.q,
            expected: rag.docs[r.label],
            top3: result.top.slice(0, 3).map(([id]) => rag.docs[id]),
          };
        }),
      );
      if (id === request) show(key, rows);
      return;
    }
    if (key === "file") {
      if (file.size > 5000000) throw Error();
      const data = parse(JSON.parse(await file.text()));
      if (id === request) show(key, data);
      return;
    }
    const res = await fetch(key === "live" ? api : "/api/events", {
      cache: "no-store",
      signal: AbortSignal.timeout(9000),
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!res.ok) throw Error();
    const data = await res.json();
    if (id !== request) return;
    if (key === "local") return show(key, parse(data));
    if (
      !Number.isInteger(data.samples) ||
      data.samples < 0 ||
      data.percentiles?.length !== 3 ||
      !data.percentiles.every((n) =>
        data.samples ? Number.isFinite(n) && n >= 0 : n === null,
      ) ||
      !Array.isArray(data.recent)
    )
      throw Error();
    const items = data.recent
      .map((e) => {
        if (
          !Number.isFinite(e.duration) ||
          e.duration < 0 ||
          !Number.isInteger(e.at)
        )
          throw Error();
        return {
          trace: String(e.id),
          model: e.model,
          at: e.at,
          duration_ms: e.duration,
        };
      })
      .reverse();
    show(key, items, data);
  } catch (e) {
    if (id === request)
      $("message").textContent =
        (key === "file"
          ? t(
              "Geçersiz JSON veya kayıt. Örneği kontrol et.",
              "Invalid JSON or record. Check the example.",
            )
          : t("Servise ulaşılamadı.", "Service unavailable.")) +
        t(" Gösterilen kaynak değişmedi.", " Displayed source unchanged.");
  }
}
for (const k of Object.keys(fields)) $(k).onchange = draw;
for (const k of ["latency", "budget", "error", "change"])
  $(k).oninput = () => {
    if ($(k).value !== "" && $(k).validity.valid) draw();
  };
$("group").onchange = draw;
$("fail").onchange = () => {
  page = 0;
  traces();
};
$("close").onclick = () => $("detail").close();
$("prev").onclick = () => {
  page--;
  traces();
};
$("next").onclick = () => {
  page++;
  traces();
};
for (const k of ["live", "atlas", "demo", "local"])
  if ($(k)) $(k).onclick = () => load(k);
$("file").onclick = () => $("upload").click();
$("upload").onchange = (e) => {
  if (e.target.files.length) load("file", e.target.files[0]);
  e.target.value = "";
};
$("download").onclick = () => {
  const a = document.createElement("a");
  a.download = "gozcu-" + source + ".json";
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(selected, null, 2)], { type: "application/json" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
load("demo");
