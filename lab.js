const $ = (s) => document.querySelector(s),
  n = (id) => Number($("#" + id).value),
  fmt = (x) => x.toLocaleString("tr", { maximumFractionDigits: 3 }),
  pct = (x) => "%" + fmt(100 * x);
const table = (heads, rows) =>
  "<table><thead><tr>" +
  heads
    .split("|")
    .map((x) => "<th>" + x + "</th>")
    .join("") +
  "</tr></thead><tbody>" +
  rows
    .map((r) => "<tr>" + r.map((v) => "<td>" + v + "</td>").join("") + "</tr>")
    .join("") +
  "</tbody></table>";
let timer;
const sections = [...document.querySelectorAll("section")];
$("nav").innerHTML = sections
  .map(
    (s) =>
      '<a href="#' +
      s.id +
      '">' +
      s.querySelector("h2").textContent.split("·")[0].slice(4) +
      "</a>",
  )
  .join("");
function tab() {
  clearInterval(timer);
  timer = null;
  const active =
    sections.find((s) => "#" + s.id === location.hash) || sections[0];
  for (const s of sections) {
    s.hidden = s !== active;
    $('nav a[href="#' + s.id + '"]').setAttribute(
      "aria-current",
      String(!s.hidden),
    );
  }
  scrollTo(0, 0);
}
onhashchange = tab;
tab();
const load = async (name) => (await fetch(name + ".json")).json();
async function start() {
  const [{ rows, result, events }, rag, d] = await Promise.all(
    ["retail", "playground", "damga"].map(load),
  );
  $("#baseline").innerHTML =
    table(
      "Yöntem|Dağıtılan|Eksik talep|Fazla stok|Stoksuz mağaza oranı|Kapasite",
      [result.equal, result.optimized].map((r, i) => [
        i ? "CP-SAT" : "Eşit",
        fmt(r.sent),
        fmt(r.shortage),
        fmt(r.excess),
        pct(r.stockout),
        pct(r.utilization),
      ]),
    ) +
    "Eksik talepte azalma " +
    pct(1 - result.optimized.shortage / result.equal.shortage) +
    " · Çözücü " +
    fmt(result.ms) +
    " ms";
  let plan;
  function draw() {
    let left = n("budget");
    $("#approve").disabled = true;
    const a = rows.map((r) => ({
      ...r,
      qty: Math.max(0, r.minimum - r.stock),
      target: Math.min(r.maximum, r.cap, Math.round(r.forecast * n("factor"))),
    }));
    for (const r of a) left -= r.qty;
    if (
      left < 0 ||
      !Number.isInteger(left) ||
      left > 300000 ||
      n("factor") < 0.5 ||
      n("factor") > 1.5
    )
      return ($("#plan").textContent =
        "Geçersiz parametre veya asgari stok için yetersiz depo.");
    const gap = (r) => r.target - r.stock - r.qty;
    a.sort((a, b) => gap(b) - gap(a));
    for (const r of a) {
      let extra = Math.min(left, Math.max(0, gap(r)));
      r.qty += extra;
      left -= extra;
    }
    plan = a.map((r) => [
      r.id,
      r.outlet ? "Outlet" : "Normal",
      r.stock,
      r.cap,
      r.target,
      r.qty,
      r.actual,
      Math.max(0, r.actual - r.stock - r.qty),
    ]);
    const choice = $("#shop").value;
    $("#plan").innerHTML =
      "<p>Tüm mağazalarda kalan depo " +
      fmt(left) +
      " · Karşılanamayan " +
      fmt(plan.reduce((s, r) => s + r[7], 0)) +
      "</p>" +
      table(
        "Mağaza|Tür|Stok|Kapasite|Hedef|Sevk|Talep|Açık",
        plan.filter((r) => choice === "Tümü" || r[1] === choice),
      );
    $("#approve").disabled = false;
  }
  $("#denge").oninput = draw;
  draw();
  $("#approve").onclick = () => {
    if (!confirm("500 mağazanın tamamı için planı indir?")) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([
        "id,type,stock,capacity,target,quantity,actual,gap\n" +
          plan.map((r) => r.join(",")).join("\n"),
      ]),
    );
    a.download = "plan.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const methods = Object.keys(rag.traces[0].results);
  const hit = (t, m) =>
    t.results[m].top.slice(0, 3).some(([id]) => id === t.label);
  $("#metrics").innerHTML = table(
    "Arama|Recall@3|Recall@5|Ort. ms|p95 ms",
    methods.map((m) => {
      const ts = rag.traces.map((t) => t.results[m].ms).sort((a, b) => a - b);
      return [
        m,
        pct(rag.traces.filter((t) => hit(t, m)).length / ts.length),
        pct(
          rag.traces.filter((t) =>
            t.results[m].top.some(([id]) => id === t.label),
          ).length / ts.length,
        ),
        fmt(ts.reduce((s, v) => s + v, 0) / ts.length),
        fmt(ts[Math.ceil(ts.length * 0.95) - 1]),
      ];
    }),
  );
  for (const m of methods) $("#method").add(new Option(m));
  $("#price").innerHTML = [
    "Girdi token",
    "Çıktı token",
    "Girdi fiyatı",
    "Çıktı fiyatı",
  ]
    .map(
      (label, i) =>
        "<label>" +
        label +
        "<input type=number min=0 step=any value=" +
        [1000, 250, 0, 0][i] +
        " id=p" +
        i +
        "></label>",
    )
    .join("");
  function stats() {
    const m = $("#method").value;
    $("#traces").innerHTML = table(
      "Soru|Beklenen|İlk kaynak|İlk 3|ms",
      rag.traces
        .filter((t) => !$("#miss").checked || !hit(t, m))
        .map((t) => [
          t.q,
          rag.docs[t.label],
          rag.docs[t.results[m].top[0]?.[0]] || "—",
          hit(t, m) ? "✓" : "×",
          fmt(t.results[m].ms),
        ]),
    );
    $("#cost").textContent = [0, 1, 2, 3].some((i) => n("p" + i) < 0)
      ? "Negatif değer kullanmayın"
      : ((n("p0") * n("p2") + n("p1") * n("p3")) / 1e6).toFixed(6) + " USD";
  }
  $("#gozcu").oninput = stats;
  stats();
  $("#training").innerHTML =
    table(
      "Yöntem|Doğru|Ortalama toplu süre (ms)",
      Object.entries(d.report).map(([k, r]) => [
        k,
        r.correct + "/" + r.total,
        fmt(r.batch_ms),
      ]),
    ) +
    table(
      "Tur|Eğitim kaybı|Doğrulama kaybı",
      d.history.flatMap(([a, b], i) =>
        i === 0 || (i + 1) % 10 === 0 ? [[i + 1, fmt(a), fmt(b)]] : [],
      ),
    );
  d.test.forEach(([text], i) => $("#question").add(new Option(text, i)));
  function predict() {
    const i = n("question"),
      [, gold, weeks, city] = d.test[i];
    $("#prediction").textContent = JSON.stringify(
      {
        city,
        weeks,
        expected: d.labels[gold],
        measures: Object.fromEntries(
          Object.entries(d.report).map(([k, r]) => [k, d.labels[r.pred[i]]]),
        ),
      },
      null,
      2,
    );
  }
  $("#question").onchange = predict;
  predict();
  function stream() {
    const sample = events.slice(0, n("cursor"));
    $("#alerts").innerHTML =
      "<p>" +
      sample.length +
      " olay · " +
      sample.filter((e) => e.score < 0).length +
      " alarm · " +
      sample.filter((e) => e.score < 0 && !e.injected).length +
      " işaretlenmemiş olayda alarm</p>" +
      table(
        "Mağaza|Satış|İade|Gecikme|Skor|Yapay anomali",
        sample
          .slice(-12)
          .reverse()
          .map((e) => [
            e.store,
            e.sales,
            e.returns,
            e.delay,
            e.score,
            e.injected ? "✓" : "—",
          ]),
      );
  }
  $("#cursor").oninput = stream;
  stream();
  $("#play").onclick = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    } else
      timer = setInterval(() => {
        $("#cursor").value = (n("cursor") % 300) + 1;
        stream();
      }, 320);
  };
}
start().catch((e) => {
  $("#error").textContent = "Deney dosyaları okunamadı.";
  console.error(e);
});
const c = $("canvas"),
  ctx = c.getContext("2d", { willReadFrequently: true }),
  photo = document.createElement("canvas");
photo.width = c.width;
photo.height = c.height;
const source = photo.getContext("2d");
source.fillStyle = "#eee6d4";
source.fillRect(0, 0, 720, 360);
for (let i = 0; i < 18; i++)
  if (i % 4) {
    let x = (i % 6) * 120,
      y = Math.floor(i / 6) * 120;
    source.fillStyle = i % 2 ? "#17535d" : "#a74429";
    source.fillRect(x + 24, y + 12, 72, 94);
    source.fillStyle = "white";
    source.fillRect(x + 29, y + 47, 62, 24);
  }
function detect() {
  ctx.drawImage(photo, 0, 0);
  const pixels = ctx.getImageData(0, 0, 720, 360).data,
    r = n("rows"),
    k = n("cols");
  if (
    !Number.isInteger(r) ||
    !Number.isInteger(k) ||
    r < 1 ||
    k < 1 ||
    r > 12 ||
    k > 20
  )
    return;
  let full = 0;
  for (let i = 0; i < r; i++)
    for (let j = 0; j < k; j++) {
      const w = 720 / k,
        h = 360 / r,
        x0 = j * w,
        y0 = i * h;
      let edges = 0;
      for (let y = Math.floor(y0) + 1; y < y0 + h; y++)
        for (let x = Math.floor(x0) + 1; x < x0 + w; x++) {
          const a = (y * 720 + x) * 4;
          if (
            Math.abs(pixels[a + 1] - pixels[a - 3]) > 32 ||
            Math.abs(pixels[a + 1] - pixels[a - 2879]) > 32
          )
            edges++;
        }
      const occupied = (100 * edges) / (w * h) >= n("threshold");
      full += Number(occupied);
      ctx.strokeStyle = occupied ? "#139773" : "#f15d38";
      ctx.lineWidth = 4;
      ctx.strokeRect(x0 + 2, y0 + 2, w - 4, h - 4);
    }
  $("#occupancy").textContent =
    full + " / " + r * k + " olası dolu hücre · " + pct(full / (r * k));
}
$("#goru").oninput = detect;
detect();
$("#file").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const image = await createImageBitmap(f);
    source.drawImage(image, 0, 0, 720, 360);
    image.close();
    detect();
  } catch {
    $("#occupancy").textContent = "Görsel açılamadı.";
  }
};
const cache = new Map();
let count = 0,
  hits = 0;
$("form").onsubmit = (e) => {
  e.preventDefault();
  const start = performance.now(),
    q = $("#prompt").value.trim().toLocaleLowerCase("tr");
  if (!q) return;
  const cached = cache.has(q);
  if (cached) hits++;
  count++;
  const route =
    cache.get(q) ||
    (/sql|satış|toplam|mağaza/.test(q)
      ? "SQL"
      : /belge|politika|prosedür/.test(q)
        ? "RAG"
        : /analiz|karşılaştır/.test(q)
          ? "Analiz"
          : "Sınıflandırma");
  cache.set(q, route);
  const p = document.createElement("p");
  p.textContent =
    q +
    " → " +
    (cached ? "Önbellek · " : "") +
    route +
    " · " +
    fmt(performance.now() - start) +
    " ms · İsabet " +
    pct(hits / count);
  $("#routes").prepend(p);
};

Promise.all([load("lora"), load("lora_v2")])
  .then((reports) => {
    $("#lora").innerHTML = table(
      "Deney|Başlangıç|LoRA|Tur",
      reports.map((r, i) => [
        i + 1,
        r.base.correct + "/" + r.base.total,
        r.adapted.correct + "/" + r.adapted.total,
        r.selected_epoch || r.epochs.length,
      ]),
    );
    $("#loss").innerHTML = table(
      "Deney|Tur|Eğitim|Doğrulama|Doğru",
      reports.flatMap((r, i) =>
        r.epochs.map((e, j) => [
          i + 1,
          j + 1,
          e.train.toFixed(5),
          e.validation.toFixed(5),
          e.correct + "/36",
        ]),
      ),
    );
  })
  .catch(() => {
    $("#lora").textContent = "Deney kaydı okunamadı.";
  });
