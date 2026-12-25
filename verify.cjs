const { chromium } = require("playwright-core"),
  assert = require("assert/strict");
(async () => {
  const b = await chromium.launch({ channel: process.env.BROWSER || "msedge" });
  let s;
  try {
    if (!process.argv[2])
      s = require("http")
        .createServer((req, res) => {
          const name = req.url === "/" ? "index.html" : req.url.slice(1);
          if (
            ![
              "index.html",
              "lab.js",
              "lab.css",
              "retail.json",
              "damga.json",
              "lora.json",
              "lora_v2.json",
              "playground.json",
            ].includes(name)
          )
            return res.writeHead(404).end();
          res.setHeader(
            "Content-Type",
            {
              html: "text/html",
              css: "text/css",
              js: "text/javascript",
              json: "application/json",
            }[name.split(".").pop()] + "; charset=utf-8",
          );
          res.end(require("fs").readFileSync(name));
        })
        .listen(9202, "127.0.0.1");
    const p = await b.newPage(),
      errs = [];
    p.on("pageerror", (e) => {
      errs.push(e.message);
      console.log(e.message);
    });
    p.setDefaultTimeout(5000);
    await p.goto(process.argv[2] || "http://127.0.0.1:9202/");
    await p.waitForSelector("#plan table");
    for (const width of [360, 1280]) {
      await p.setViewportSize({ width, height: 840 });
      for (const name of [
        "denge",
        "gozcu",
        "damga",
        "goru",
        "akis",
        "terazi",
      ]) {
        await p.click('a[href="#' + name + '"]');
        await p.waitForSelector("#" + name);
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          name,
        );
        if (name === "denge") {
          await p.fill("#budget", "0");
          assert(await p.isDisabled("#approve"));
          await p.fill("#budget", "90000");
          assert.equal(await p.locator("#plan tbody tr").count(), 500);
        }
        if (name === "gozcu") {
          await p.check("#miss");
          assert.equal(await p.locator("#traces tbody tr").count(), 42);
        }
        if (name === "damga") {
          await p.selectOption("#question", "30");
          assert((await p.innerText("#prediction")).includes("returns"));
        }
        if (name === "goru")
          assert((await p.innerText("#occupancy")).includes("13 / 18"));
        if (name === "akis") {
          await p.click("#play");
          await p.waitForTimeout(400);
          await p.click("#play");
          assert(+(await p.inputValue("#cursor")) > 20);
        }
        if (name === "terazi") {
          await p.click("form button");
          await p.click("form button");
          assert((await p.innerText("#routes")).includes("Önbellek"));
        }
      }
    }
    assert.deepEqual(errs, []);
    console.log("6 modules, mobile/desktop passed");
  } finally {
    await b.close();
    s?.close();
  }
})();
