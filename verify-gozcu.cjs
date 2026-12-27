const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: process.env.BROWSER || "msedge" });
  try {
    const base = process.argv[2] || "http://127.0.0.1:8937/gozcu/";
    const p = await b.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(10000);
    for (const [lang, width] of [
      ["tr", 360],
      ["en", 1280],
    ]) {
      await p.setViewportSize({ width, height: 850 });
      await p.goto(base + "?lang=" + lang);
      await p.waitForSelector("#cards b");
      assert.equal(await p.locator("#cards b").first().innerText(), "144");
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await p.selectOption("#model", "Swift S");
      assert.equal(await p.locator("#cards b").first().innerText(), "72");
      await p.selectOption("#group", "prompt_version");
      assert.equal(await p.locator("#compare tbody tr").count(), 2);
      await p.check("#fail");
      await p.locator("#rows button").first().click();
      assert.match(await p.innerText("#json"), /"passed": false/);
      await p.click("#close");
      await p.click("summary");
      await p.fill("#budget", "0");
      assert.match(await p.innerText("#alerts"), /Bütçe|budget/);
      const upload = (data) =>
        p.setInputFiles("#upload", {
          name: "test.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(data)),
        });
      await upload([
        {
          project: "<img src=x>",
          model: "s",
          prompt_version: "v",
          duration_ms: 50,
          passed: true,
        },
      ]);
      await p.waitForSelector("#file[aria-pressed=true]");
      assert.equal(await p.locator("#cards b").nth(2).innerText(), "—");
      assert.equal(await p.locator("img").count(), 0);
      await upload([{ duration_ms: -1 }]);
      await p.waitForSelector("#message:not(:empty)");
      assert.equal(await p.locator("#cards b").first().innerText(), "1");
      if (base.includes("127.0.0.1")) {
        await p.click("#local");
        await p.waitForSelector("#local[aria-pressed=true]");
      }
      if (process.env.MOCK_DENGE)
        await p.route("**/api/metrics", (r) =>
          r.fulfill({
            json: {
              version: "v",
              samples: 1,
              percentiles: [22, 22, 22],
              recent: [{ id: 1, at: 1700000000000, model: "v", duration: 22 }],
            },
            headers: { "access-control-allow-origin": "*" },
          }),
        );
      await p.click("#atlas");
      await p.waitForSelector("#atlas[aria-pressed=true]");
      assert.equal(await p.locator("#cards b").first().innerText(), "400");
      assert.equal(await p.locator("#compare tbody tr").count(), 4);
      await p.selectOption("#model", "BM25");
      assert.match(await p.locator("#cards b").nth(2).innerText(), /58%/);
      await p.click("#live");
      await p.waitForSelector("#live[aria-pressed=true]");
      assert(await p.isHidden("#breakdown"));
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      console.log(lang, width, await p.innerText("#cards"));
      await p.route("**/api/metrics", (r) => r.abort());
      await p.click("#live");
      await p.waitForFunction(() =>
        /ulaşılamadı|unavailable/.test(
          document.querySelector("#message").textContent,
        ),
      );
      await p.unroute("**/api/metrics");
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
