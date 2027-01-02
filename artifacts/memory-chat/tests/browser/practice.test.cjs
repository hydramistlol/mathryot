const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const engine = process.env.BROWSER || "chromium";
const browserType = require("playwright")[engine];
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
let browser;
before(async () => {
  browser = await browserType.launch({
    executablePath: engine === "chromium" ? process.env.CHROMIUM_PATH : undefined,
  });
});
after(() => browser?.close());
async function open(
  t,
  { theme = "dark", mobile = false, blocked = false, records } = {},
) {
  const p = await browser.newPage({
    viewport: { width: mobile ? 390 : 1280, height: 844 },
    hasTouch: mobile,
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  t.after(async () => {
    await p.close();
    assert.deepEqual(errors, []);
  });
  p.setDefaultTimeout(10000);
  await p.route("https://fonts.**", (r) => r.abort());
  await p.addInitScript(
    ({ theme, blocked }) => {
      localStorage["masikov-theme"] = theme;
      localStorage["masikov-settings"] ??= JSON.stringify({
        adaptive: { addition: { enabled: true } },
        seriesEnabled: false,
        answerTimes: { addition: null },
      });
      if (blocked)
        Object.defineProperty(window, "indexedDB", {
          get() {
            throw new Error("disabled");
          },
        });
    },
    { theme, blocked },
  );
  if (records) {
    await p.addInitScript(() => { localStorage["math-account"] = "demo"; });
    await p.route("**/api/account/**", route => {
      if (route.request().url().endsWith("/answer")) records.push(route.request().postDataJSON());
      return route.fulfill({ json: { id: "demo", state: {} } });
    });
  }
  await p.goto(base + "/math/arithmetic?panel=settings");
  await p.getByTestId("button-start").click();
  await p.getByTestId("panel-exercise").waitFor();
  return p;
}
const snapshot = (p) =>
  p.evaluate(() => JSON.parse(sessionStorage["masikov-active-practice"]));
const count = (p, n) =>
  p.waitForFunction(
    (n) =>
      JSON.parse(sessionStorage["masikov-active-practice"] || "{}").history
        ?.count === n,
    n,
  );
test("reload pauses the last running checkpoint even without pagehide", async (t) => {
  const p = await open(t);
  const saved = await snapshot(p);
  assert.equal(saved.paused, false);
  // Simulate a browser restoring the checkpoint before the final pause write.
  await p.addInitScript((session) => {
    sessionStorage.setItem("masikov-active-practice", JSON.stringify(session));
  }, saved);
  await reloadTraining(p);
  await p.locator(".quiet-answer").waitFor();
  assert.deepEqual((await snapshot(p)).problem, saved.problem);
});

test("pause, settings, assisted answer and adaptive progress", async (t) => {
  const p = await open(t);
  const input = p.locator(".quiet-answer");
  await input.press("Space");
  await p.getByText("На паузе", { exact: true }).first().waitFor();
  await p.getByTestId("button-settings").click();
  await p.getByTestId("button-save-settings").click();
  await input.waitFor();
  await p.getByTestId("button-practice-help").click();
  await p.locator(".hint-next").waitFor();
  assert.equal(await p.locator(".practice-help-answer").count(), 0);
  for (let i = 0; i < 20 && await p.locator(".hint-next").count(); i++) {
    await p.locator(".hint-next").click();
  }
  await p.locator(".practice-help-answer").waitFor();
  await p.keyboard.press("Escape");
  await p.waitForFunction(
    () => JSON.parse(sessionStorage["masikov-active-practice"]).assisted,
  );
  for (let i = 1; i <= 2; i++) {
    await input.fill(String((await snapshot(p)).problem.answer));
    await input.press("Enter");
    await count(p, i);
  }
  await reloadTraining(p);
  await input.waitFor();
  await count(p, 2);
  assert.equal(
    await p.evaluate(
      () =>
        Object.values(JSON.parse(localStorage["masikov-adaptive-progress"]))[0]
          .recent.length,
    ),
    1,
  );
});
for (const theme of ["light", "dark"])
  test("touch pause and resume " + theme, async (t) => {
    const p = await open(t, { theme, mobile: true });
    const toggle = p.getByTestId("button-session-toggle");
    await toggle.click();
    await p.getByText("На паузе", { exact: true }).first().waitFor();
    await toggle.click();
    await p.locator(".quiet-answer").waitFor();
    assert.equal(
      await p.evaluate(() => document.documentElement.dataset.theme),
      theme,
    );
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  });
for (const blocked of [false, true])
  test(
    "51 results, reload and pagination " +
      (blocked ? "without IndexedDB" : "with IndexedDB"),
    async (t) => {
      const p = await open(t, { blocked });
      for (let i = 1; i <= 51; i++) {
        if (i > 1) await p.waitForTimeout(270); // Separate deliberate skips from a double click.
        await p.getByTestId("series-skip").click();
        await count(p, i);
      }
      assert.ok(await p.evaluate(() =>
        Object.keys(sessionStorage).some(k => k.startsWith("masikov-practice-page:") && k.length > 30)
      ));
      if (!blocked) assert.ok(await p.evaluate(async () =>
        !indexedDB.databases || !(await indexedDB.databases()).some(db => db.name === "masikov-practice")
      ));
      await reloadTraining(p);
      await p.locator(".quiet-answer").waitFor();
      await count(p, 51);
      assert.equal((await snapshot(p)).incorrect, 51);
      await p.locator(".quiet-answer").press("Space");
      await p.locator("button.training-finish:visible").first().click();
      await p.locator(".training-confirm-submit").click();
      await p.locator(".session-complete-results").waitFor();
      await p.getByLabel("Следующая страница").click();
      await p.getByLabel("Предыдущая страница").click();
      await p.reload();
      await p.locator(".session-complete-results").waitFor();
      assert.equal(await p.locator("tbody tr").count(), 10);
      assert.equal(await p.getByTestId("result-accuracy").innerText(), "—");
      assert.equal(await p.getByTestId("result-average").innerText(), "—");
      await p.getByTestId("button-session-restart").click();
      await count(p, 0);
      assert.ok(await p.evaluate(() =>
        !Object.keys(sessionStorage).some(k => k.startsWith("masikov-practice-page:") && k.length > 30)
      ));
    },
  );
test("timer change applies to the next problem even after reload", async (t) => {
  const p = await open(t);
  await p.getByTestId("button-settings").click();
  await p.getByTestId("button-answer-timer").click();
  await p.getByTestId("option-answer-time-addition-10").click();
  await p.getByTestId("button-save-settings").click();
  await p.locator(".quiet-answer").waitFor();
  const prior = await snapshot(p);
  assert.equal(prior.answerLimit, null);
  await reloadTraining(p);
  await p.locator(".quiet-answer").waitFor();
  assert.equal((await snapshot(p)).answerLimit, null);
  assert.deepEqual((await snapshot(p)).problem, prior.problem);
  await solve(p, 1);
  await p.getByTestId("text-answer-time-left").waitFor();
  await reloadTraining(p);
  await p.getByTestId("text-answer-time-left").waitFor();
  assert.equal((await snapshot(p)).answerLimit, 10);
});

test("settings use local fonts and allow zoom in both themes", async (t) => {
  const page = await browser.newPage();
  t.after(() => page.close());
  const external = [];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(base).origin) return route.continue();
    external.push(url.hostname);
    return route.abort();
  });
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const theme of ["dark", "light"]) {
      await page.goto(base + "/math/arithmetic?panel=settings");
      await page.evaluate(
        (value) => localStorage.setItem("masikov-theme", value),
        theme,
      );
      await page.reload();
      await page.getByTestId("button-start").waitFor();
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        theme,
      );
      assert.doesNotMatch(
        await page.locator("meta[name=viewport]").getAttribute("content"),
        /maximum-scale|user-scalable=no/,
      );
      assert.ok(
        await page
          .getByRole("link", { name: /Masikov/ })
          .first()
          .isVisible(),
      );
      const fonts = await page.evaluate(async () => {
        const faces = await Promise.all([
          document.fonts.load("600 16px Inter", "Сложение"),
          document.fonts.load("400 16px Inter", "Masikov"),
          document.fonts.load('500 16px "JetBrains Mono"', "123"),
        ]);
        await document.fonts.ready;
        return faces.every(
          (group) =>
            group.length && group.every((face) => face.status === "loaded"),
        );
      });
      assert.ok(fonts);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
  }
  assert.deepEqual(external, []);
});

test("double skip and route change keep one paused checkpoint", async (t) => {
  const p = await open(t);
  await p.getByTestId("series-skip").dblclick({ delay: 55 });
  await count(p, 1);
  const prior = await snapshot(p);
  await p.getByTestId("text-nav-math").click();
  await p.getByTestId("link-arithmetic").click();
  await p.getByText("На паузе", { exact: true }).first().waitFor();
  const restored = await snapshot(p);
  assert.equal(restored.history.count, 1);
  assert.deepEqual(restored.problem, prior.problem);
  await p.keyboard.press("Space");
  await p.locator(".quiet-answer").waitFor();
});

test("reload isolates settings and ignores invalid adaptive level", async (t) => {
  const p = await open(t);
  await p.getByTestId("series-skip").click();
  await count(p, 1);
  await p.evaluate(() => {
    const key = "masikov-active-practice";
    const s = JSON.parse(sessionStorage[key]);
    s.adaptiveExercise.base = 999;
    sessionStorage[key] = JSON.stringify(s);
    localStorage["masikov-settings"] = JSON.stringify({
      seriesEnabled: true,
      answerTimes: { addition: 10 },
    });
  });
  await reloadTraining(p);
  await p.locator(".quiet-answer").waitFor();
  const restored = await snapshot(p);
  assert.equal(restored.answerLimit, null);
  assert.equal(restored.seriesPlan, undefined);
  await p.getByTestId("series-skip").click();
  await count(p, 2);
  assert.ok((await snapshot(p)).adaptiveExercise.base < 999);
});

async function solve(p, n) {
  const input = p.locator(".quiet-answer");
  await input.fill(String((await snapshot(p)).problem.answer));
  await input.press("Enter");
  await count(p, n);
}
test("failed progress writes retain answers and recover on focus", async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "masikov-adaptive-progress")
        throw new DOMException("quota", "QuotaExceededError");
      return original.call(this, key, value);
    };
    window.restoreWrites = () => {
      Storage.prototype.setItem = original;
      window.dispatchEvent(new Event("focus"));
    };
  });
  await solve(p, 1);
  await p.getByRole("alert").waitFor();
  await solve(p, 2);
  await p.evaluate(() => window.restoreWrites());
  await p.getByRole("alert").waitFor({ state: "hidden" });
  assert.equal(
    await p.evaluate(
      () =>
        Object.values(JSON.parse(localStorage["masikov-adaptive-progress"]))[0]
          .recent.length,
    ),
    2,
  );
});
for (const theme of ["light", "dark"])
  test("adaptive probes and skip statistics " + theme, async (t) => {
    const p = await open(t, { theme });
    // Keep the pace independent of browser and CI scheduling.
    await p.evaluate(() => {
      window.practiceTime = performance.now();
      performance.now = () => window.practiceTime;
    });
    await p.getByTestId("button-settings").click();
    await p.getByTestId("session-length-10").click();
    await p.getByTestId("button-save-settings").click();
    await p.locator(".quiet-answer").waitFor();
    for (let n = 1; n <= 9; n++) {
      await p.evaluate(() => {
        window.practiceTime += 1000;
      });
      await solve(p, n);
    }
    assert.equal((await snapshot(p)).adaptiveExercise.probe, true);
    await p.getByTestId("series-skip").click();
    await p.locator(".session-complete-results").waitFor();
    assert.equal(
      await p.getByTestId("session-result-incorrect").innerText(),
      "0",
    );
    assert.match(
      await p.locator(".session-complete-results").innerText(),
      /Пропуски\s*1/,
    );
  });

for (const operation of ["addition", "subtraction", "multiplication", "division"]) {
  test("adaptive range skips tens in " + operation, async (t) => {
    const p = await browser.newPage();
    t.after(() => p.close());
    p.setDefaultTimeout(5000);
    await p.addInitScript((op) => {
      localStorage["masikov-settings"] ??= JSON.stringify({
        enabled: { addition: false, [op]: true },
        adaptive: { [op]: { enabled: true, start: "1-9", ceiling: "100-999" } },
        addition: { mode: "custom", carry: "yes" },
        subtraction: { mode: "custom", borrow: "yes" },
        multiplication: { methods: [], tables: [], multipliers: [] },
      });
    }, operation);
    await p.goto(base + "/math/arithmetic?panel=settings");
    await p.getByTestId("tab-" + operation).click();
    const id = (suffix) => p.getByTestId(operation + "-" + suffix);
    await id("digit-length-different").click();
    const place = operation === "addition" ? "carry" : operation === "subtraction" ? "borrow" : null;
    if (place) await id(place + "-place-tens").click();
    await id("digit-length-2").click();
    if (place) {
      assert.equal(await id(place + "-place-tens").count(), 0);
      assert.equal(await id(place + "-place-any").getAttribute("aria-pressed"), "true");
    }
    assert.equal(await id("digit-length-4").getAttribute("aria-pressed"), "true");
    await id("digit-length-3").click();
    assert.ok(await p.getByTestId("button-start").isDisabled());
    assert.equal(await p.locator(".settings-actions [role=alert]").count(), 0);
    await id("digit-length-3").click();
    await p.getByTestId("button-start").click();
    await p.getByTestId("panel-exercise").waitFor();
    const { problem } = await snapshot(p);
    assert.equal(problem.operation, operation);
    assert.deepEqual([problem.left, problem.right].map(n => String(n).length).sort(), [1, 3]);
  });
}

test("repeat keeps the adaptive window without replaying slow feedback", async (t) => {
  const p = await browser.newPage();
  t.after(() => p.close());
  await p.addInitScript(() => {
    window.practiceTime = 100;
    performance.now = () => window.practiceTime;
    localStorage["masikov-theme"] = "dark";
    localStorage["masikov-settings"] = JSON.stringify({
      seriesEnabled: true, seriesLengths: { addition: 10 },
      adaptive: { addition: { enabled: true } },
      addition: { mode: "custom", carry: "no", taskKind: "sum" },
      answerTimes: { addition: 30 },
    });
  });
  await p.goto(base + "/math/arithmetic?panel=settings");
  await p.getByTestId("button-start").click();
  await p.locator(".quiet-answer").waitFor();
  const advance = ms => p.evaluate(n => { window.practiceTime += n; }, ms);
  const marks = () => p.locator(".training-segments i[data-mark]").evaluateAll(nodes => nodes.map(n => n.dataset.mark));
  const slow = p.locator(".training-slow");
  for (let n = 1; n <= 10; n++) {
    await advance(500);
    if (n === 7) {
      await p.keyboard.press("Space");
      await p.locator(".quiet-pause-panel").waitFor();
      await advance(60000);
      await p.keyboard.press("Space");
      await p.locator(".quiet-pause-panel").waitFor({ state: "hidden" });
    }
    await advance([5, 6, 10].includes(n) ? 2500 : 500);
    await solve(p, n);
    if (n === 6) assert.ok(await slow.isVisible());
    if (n === 7) {
      assert.deepEqual(await marks(), Array(5).fill("hit"));
      const chronological = await p.evaluate(() =>
        Object.values(JSON.parse(localStorage["masikov-adaptive-progress"]))[0].recent.map(x => x.credited));
      assert.deepEqual(chronological, [true, true, true, true, false, false, true]);
      assert.equal(await slow.count(), 0);
      assert.equal((await snapshot(p)).elapsed, 11);
    }
  }
  await p.getByTestId("button-session-restart").click();
  await p.locator(".quiet-answer").waitFor();
  assert.equal((await snapshot(p)).history.count, 0);
  assert.equal(await slow.count(), 0);
  assert.equal((await marks()).length, 5);
  await advance(1000);
  await solve(p, 1);
  assert.equal((await marks()).length, 5);
});

for (const theme of ["dark", "light"]) {
  test("mobile series stays visible and can finish before and after the first answer " + theme, async (t) => {
    const p = await browser.newPage({ viewport: { width: 390, height: 700 }, hasTouch: true });
    t.after(() => p.close());
    p.setDefaultTimeout(6000);
    await p.addInitScript(theme => {
      localStorage["masikov-theme"] = theme;
      localStorage["masikov-settings"] = JSON.stringify({
        seriesEnabled: true, seriesLengths: { addition: 10 },
        adaptive: { addition: { enabled: true } }, answerTimes: { addition: null },
      });
    }, theme);
    await p.goto(base + "/math/arithmetic?panel=settings");
    const checkActions = async selector => {
      const sizes = await p.locator(selector).evaluateAll(buttons => buttons.map(button => {
        const css = getComputedStyle(button);
        return [button.offsetHeight, css.fontSize, css.borderRadius];
      }));
      assert.deepEqual(sizes, [[44, "14px", "8px"], [44, "14px", "8px"]], selector + JSON.stringify(sizes));
    };
    await p.getByTestId("session-length-20").tap();
    await checkActions(".settings-actions button");
    for (const selector of [".theme-toggle", ".phone-menu summary"]) {
      assert.deepEqual(await p.locator(selector).evaluate(el => {
        const css = getComputedStyle(el);
        return [el.offsetHeight, el.offsetHeight - parseFloat(css.borderTopWidth) - parseFloat(css.borderBottomWidth)];
      }), [44, 36]);
    }
    await p.getByTestId("button-cancel-settings").tap();
    for (const answered of [false, true]) {
      await p.getByTestId("button-start").click();
      await p.getByTestId("keypad-skip").waitFor();
      await checkActions(".quiet-series-actions button");
      if (answered) {
        await p.getByTestId("keypad-skip").click();
        await count(p, 1);
      }
      await p.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
      const rect = await p.locator(".quiet-mobile-count").boundingBox();
      assert.ok(rect.y >= -1 && rect.y + rect.height <= 700, JSON.stringify(rect));
      assert.equal(await p.locator(".quiet-dock-note").count(), 0);
      await p.getByTestId("button-session-toggle").click();
      await checkActions(".quiet-pause-panel > button");
      await p.locator("button.training-finish:visible").first().click();
      await p.locator(".training-confirm-submit").click();
      await p.getByTestId(answered ? "panel-session-complete" : "panel-settings").waitFor();
      if (answered) await checkActions(".session-complete-actions button");
      if (answered) {
        await p.reload();
        await p.getByTestId("panel-session-complete").waitFor();
        assert.equal((await snapshot(p)).history.count, 1);
      }
    }
  });
}

for (const length of [null, 10, 20, 30]) {
  test("left-to-right credit after eight skips and restart: " + (length ?? "unlimited"), async t => {
    const p = await browser.newPage();
    t.after(() => p.close());
    p.setDefaultTimeout(9000);
    await p.addInitScript(length => {
      window.practiceTime = 100;
      performance.now = () => window.practiceTime;
      localStorage["masikov-theme"] = "dark";
      localStorage["masikov-settings"] = JSON.stringify({
        seriesEnabled: length !== null,
        seriesLengths: { addition: length ?? 10 },
        adaptive: { addition: { enabled: true } },
        addition: { mode: "custom", carry: "no", taskKind: "sum" },
        answerTimes: { addition: null },
      });
    }, length);
    await p.goto(base + "/math/arithmetic?panel=settings");
    await p.getByTestId("button-start").click();
    const tick = () => p.evaluate(() => { window.practiceTime += 1000; });
    const check = async n => {
      const tiles = await p.locator(".training-segments i").evaluateAll(nodes =>
        nodes.map(el => ({ x: el.getBoundingClientRect().left, hit: el.dataset.mark === "hit" }))
          .sort((a,b) => a.x - b.x).map(t => t.hit));
      assert.deepEqual(tiles, Array.from({length: 8}, (_, i) => i < n));
      assert.match(await p.locator(".training-progress-info").innerText(), new RegExp("Засчитано " + n + " из 8"));
    };
    for (let n = 1; n <= 8; n++) {
      await tick();
      await p.getByTestId("series-skip").click();
      await count(p, n);
      await check(0);
    }
    const limit = length ?? 32;
    for (let n = 9; n <= limit; n++) {
      await tick();
      await solve(p, n);
      if (n < 15 && n !== length) await check(n - 8);
      if (n === 15) assert.ok((await snapshot(p)).adaptiveExercise.probe);
      if (n === 18) assert.equal((await snapshot(p)).adaptiveExercise.base, 1);
    }
    if (!length) {
      await p.locator(".quiet-answer").press("Space");
      await p.locator("button.training-finish:visible").first().click();
      await p.locator(".training-confirm-submit").click();
    }
    await p.getByTestId("panel-session-complete").waitFor();
    assert.equal(await p.getByTestId("session-result-correct").innerText(), String(limit-8));
    await p.getByTestId("button-session-restart").click();
    await count(p, 0);
    if (length === 10) await check(2);
  });
}

test("time expired counts once, paused time is excluded and the first credit stays left", async t => {
  const p = await browser.newPage();
  t.after(() => p.close());
  p.setDefaultTimeout(9000);
  const advance = ms => p.evaluate(amount => { window.practiceTime += amount; }, ms);
  await p.addInitScript(() => {
    window.practiceTime = 100;
    performance.now = () => window.practiceTime;
    localStorage["masikov-theme"] = "dark";
    localStorage["masikov-settings"] = JSON.stringify({
      adaptive: { addition: { enabled: true } }, answerTimes: { addition: 10 },
      seriesEnabled: true, seriesLengths: { addition: 10 },
    });
  });
  await p.goto(base + "/math/arithmetic?panel=settings");
  await p.getByTestId("button-start").click();
  await p.locator(".quiet-answer").waitFor();
  await advance(9500);
  await p.locator(".quiet-answer").press("Space");
  await p.locator(".quiet-pause-panel").waitFor();
  await advance(60000);
  assert.equal((await snapshot(p)).history.count, 0);
  await p.keyboard.press("Space");
  await p.locator(".quiet-answer").waitFor();
  await advance(550);
  await count(p, 1);
  assert.equal((await snapshot(p)).incorrect, 1);
  await advance(1000);
  await solve(p, 2);
  assert.equal(await p.locator(".training-segments i").first().getAttribute("data-mark"), "hit");
  assert.equal(await p.locator(".training-segments [data-mark=hit]").count(), 1);
});

test("mode change protects history and resets time only after confirmation", async t => {
  const p = await open(t);
  await solve(p, 1);
  await p.waitForTimeout(1200);
  await p.getByTestId("button-settings").click();
  await p.getByTestId("session-length-10").click();
  await p.getByTestId("button-save-settings").click();
  await p.locator(".settings-decision[open]").waitFor();
  await p.keyboard.press("Escape");
  assert.equal((await snapshot(p)).history.count, 1);
  await p.getByTestId("button-save-settings").click();
  await p.locator(".settings-decision .arithmetic-primary-action").click();
  await count(p, 0);
  assert.equal((await snapshot(p)).seriesPlan[0].length, 10);
  assert.ok((await snapshot(p)).elapsed < 1);
  await solve(p, 1);
  await p.waitForTimeout(1200);
  await p.context().setOffline(true);
  await p.getByTestId("finish-active").click();
  const message = await p.locator("dialog[open]").innerText();
  await p.locator(".training-confirm-submit").click();
  const time = await p.getByTestId("session-result-time").innerText();
  assert.notEqual(time, "0:00");
  assert.ok(message.includes(time));
  assert.equal(await p.getByTestId("session-result-correct").innerText(), "1");
});

test("math tasks preserve the active draft and completed task after reload", async t => {
  const p = await browser.newPage();
  t.after(() => p.close());
  await p.goto(base + "/math/tasks");
  const field = p.locator("#problem-answer");
  await field.fill("100");
  await field.press("Enter");
  await field.fill("123");
  await p.locator(".problems-numbers [aria-current]").click();
  assert.equal(await field.inputValue(), "123");
  await p.reload();
  assert.equal(await field.inputValue(), "123");
  assert.match(await p.locator(".problems-picker-heading").innerText(), /Решено 1 из/);
});

test("phone settings sheets, touch keypad and rotation", async t => {
  const p = await browser.newPage({
    viewport: { width: 320, height: 568 }, isMobile: engine !== "firefox", hasTouch: true,
  });
  t.after(() => p.close());
  p.setDefaultTimeout(10000);
  await p.goto(base + "/math");
  await p.locator('a[href*="arithmetic"]:visible').first().tap();
  await p.getByTestId("button-answer-timer").tap();
  await p.getByTestId("option-answer-time-addition-30").tap();
  assert.equal(await p.locator("dialog[open]").count(), 0);
  await p.getByTestId("button-start").tap();
  await p.getByTestId("keypad-skip").waitFor();
  for (const [width, height] of [[320, 568], [568, 320], [390, 844]]) {
    await p.setViewportSize({ width, height });
    await p.waitForFunction(() => {
      const root = document.documentElement;
      const dock = document.querySelector(".quiet-dock").getBoundingClientRect();
      const keys = document.querySelector(".quiet-mobile-keypad").getBoundingClientRect();
      return root.scrollWidth <= innerWidth && dock.bottom <= innerHeight + 1 &&
        keys.top >= 0 && keys.bottom <= innerHeight + 1 && keys.height > 0;
    });
  }
  await p.getByTestId("button-session-toggle").tap();
  await p.getByRole("button", { name: "Продолжить тренировку" }).tap();
  await p.getByTestId("keypad-skip").waitFor();
});

test("changing theme preserves settings geometry, exercise and adaptive progress", async t => {
  const p = await open(t, { theme: "light" });
  const theme = p.locator(".site-header .theme-toggle");
  await p.locator(".training-progress").waitFor();
  const before = await snapshot(p);
  await theme.click();
  await p.locator('html[data-theme="dark"] .training-progress').waitFor();
  assert.deepEqual((await snapshot(p)).problem, before.problem);
  await p.getByTestId("button-settings").click();
  await p.getByTestId("panel-settings").waitFor();
  for (const width of [1366, 390, 320]) {
    await p.setViewportSize({ width, height: 844 });
    const measure = () => p.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return [...document.querySelectorAll(
        ".site-header, .addition-panel, .addition-live-preview, .settings-actions button"
      )].map(el => [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight]);
    });
    const original = await measure();
    await theme.click();
    assert.deepEqual(await measure(), original);
  }
});

for (const mobile of [false, true]) {
  test(`first hint opens without another network request (${mobile ? "touch" : "mouse"})`, async (t) => {
    const p = await open(t, { mobile });
    const trigger = p.getByTestId("button-practice-help");
    await trigger.waitFor();
    await p.context().setOffline(true);
    if (mobile) await trigger.tap();
    else await trigger.click();
    await p.locator(".practice-help-dialog .hint-next").waitFor();
    assert.equal(await trigger.getAttribute("aria-expanded"), "true");
    await p.locator(".practice-help-close").click();
    await p.locator(".quiet-answer").waitFor();
  });
}

for (const mobile of [false, true]) {
  test(`automatic table progress and series breakdown on ${mobile ? "phone" : "desktop"}`, async (t) => {
    const p = await browser.newPage({
      viewport: { width: mobile ? 320 : 1366, height: mobile ? 640 : 800 },
      hasTouch: mobile,
    });
    t.after(() => p.close());
    p.setDefaultTimeout(6000);
    await p.addInitScript(() => {
      localStorage["masikov-settings"] = JSON.stringify({
        multiplication: { methods: [], tables: [], multipliers: [5] },
      });
    });
    await p.goto(base + "/math/arithmetic?panel=settings");
    const breakdown = p.locator(".series-breakdown");
    await p.getByTestId("session-length-10").click();
    assert.equal(await breakdown.count(), 0);
    await p.getByTestId("tab-subtraction").click();
    await p.getByTestId("switch-subtraction").click();
    await p.getByTestId("session-length-20").click();
    assert.match(await breakdown.locator("summary").innerText(), /30 примеров/);
    await breakdown.locator("summary").click();
    await p.getByTestId("series-category-addition").waitFor();
    await p.getByTestId("session-length-unlimited").click();
    assert.equal(await breakdown.count(), 0);

    await p.getByTestId("tab-multiplication").click();
    const controls = p.locator(".addition-workbench-controls");
    assert.equal(await controls.evaluate(el => el.inert), true);
    const table = p.getByTestId("practice-table-2");
    await table.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const box = await table.boundingBox();
    const point = [box.x + box.width / 2, box.y + box.height / 2];
    if (mobile) await p.touchscreen.tap(...point);
    else await p.mouse.click(...point);
    assert.equal(await table.getAttribute("aria-pressed"), "false");
    await p.getByTestId("switch-multiplication").click();
    assert.equal(await controls.evaluate(el => el.inert), false);
    const toggle = p.locator(".adaptive-settings [role=switch]");
    assert.equal(await toggle.count(), 1);
    assert.equal(await p.locator(".multiplication-fixed-heading button").count(), 0);
    await p.getByTestId("practice-table-2").click();
    assert.match(await p.locator(".learning-summary").innerText(), /Освоено 0 из 8/);
    assert.equal(await toggle.count(), 1);
    await p.getByTestId("practice-multiplier-5").click();
    assert.equal(await toggle.count(), 0);
    await p.getByTestId("switch-multiplication").click();
    await p.keyboard.press("Tab");
    assert.equal(await controls.evaluate(el => el.contains(document.activeElement)), false);
    await p.getByTestId("switch-multiplication").click();
    assert.equal(await table.getAttribute("aria-pressed"), "true");
    const progress = p.locator(".learning-summary progress");
    assert.equal(await progress.count(), 1);
    assert.deepEqual(await progress.evaluate(el => [el.value, el.max]), [0, 100]);
    assert.equal(await p.locator("#adaptive-settings-title").innerText(), "Прогресс обучения");
  });
}

async function reloadTraining(p) {
  await p.reload();
  await p.getByTestId("button-auto-resume").waitFor();
  assert.equal((await snapshot(p)).autoPauseReason, "hidden");
  await p.getByTestId("button-auto-resume").click();
}

async function timedPractice(t, limit, mobile = false) {
  const p = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    hasTouch: mobile,
  });
  t.after(() => p.close());
  p.setDefaultTimeout(10000);
  await p.route("https://fonts.**", r => r.abort());
  await p.addInitScript(seconds => {
    window.practiceTime = 100;
    performance.now = () => window.practiceTime;
    localStorage["masikov-settings"] = JSON.stringify({
      adaptive: { addition: { enabled: true } },
      answerTimes: { addition: seconds },
      seriesEnabled: seconds !== null,
      seriesLengths: { addition: 10 },
    });
  }, limit);
  await p.goto(base + "/math/arithmetic?panel=settings");
  await p.getByTestId("button-start").click();
  await p.getByTestId("panel-exercise").waitFor();
  return p;
}

test("auto pause excludes idle time and preserves input and adaptive profile across reload", async t => {
  const p = await timedPractice(t, null);
  const input = p.locator(".quiet-answer");
  await input.waitFor();
  await input.fill("a");
  assert.equal(await input.inputValue(), "");
  assert.equal(await p.locator(".quiet-answer-form [role=status]").count(), 0);
  const first = await snapshot(p);
  await p.evaluate(() => window.practiceTime += 50000);
  await input.fill("1");
  await p.evaluate(() => window.practiceTime += 15000);
  await p.waitForFunction(() => JSON.parse(sessionStorage["masikov-active-practice"]).elapsed >= 65);
  await p.mouse.move(10, 10);
  await p.evaluate(() => window.practiceTime += 45000);
  await p.locator(".auto-pause-message").waitFor();
  for (const button of [p.getByTestId("button-auto-resume"), p.locator(".quiet-pause-panel > .training-finish")]) {
    await button.hover();
    assert.equal(await button.evaluate(el => getComputedStyle(el).cursor), "pointer");
  }
  const paused = await snapshot(p);
  assert.equal(paused.elapsed, 50);
  assert.equal(paused.problemMilliseconds, 50000);
  assert.equal(paused.autoPauseReason, "idle");
  assert.equal(paused.history.count, 0);
  await p.reload();
  await p.getByTestId("button-auto-resume").waitFor();
  assert.equal((await snapshot(p)).autoPauseReason, "idle");
  await p.getByTestId("button-auto-resume").click();
  assert.equal(await input.inputValue(), "1");
  assert.deepEqual((await snapshot(p)).problem, first.problem);
  const profile = () => p.evaluate(() => localStorage["masikov-adaptive-progress"]);
  const before = await profile();
  await solve(p, 1);
  assert.equal((await snapshot(p)).correct, 1);
  assert.equal(await profile(), before);
  await solve(p, 2);
  assert.notEqual(await profile(), before);
});

test("auto pause keeps second timeout pending and manual skips break the streak", async t => {
  const p = await timedPractice(t, 10);
  const expire = () => p.evaluate(() => window.practiceTime += 10000);
  await expire();
  await count(p, 1);
  await p.getByTestId("series-skip").click();
  await count(p, 2);
  await expire();
  await count(p, 3);
  const prior = await snapshot(p);
  await expire();
  await p.locator(".auto-pause-message").waitFor();
  const paused = await snapshot(p);
  assert.equal(paused.autoPauseReason, "timeouts");
  assert.equal(paused.history.count, 3);
  assert.equal(paused.remaining, 10);
  assert.equal(paused.elapsed, prior.elapsed);
  assert.deepEqual(paused.problem, prior.problem);
  await p.keyboard.press("Space");
  await solve(p, 4);
  assert.equal((await snapshot(p)).correct, 1);
});

test("auto pause on mobile visibility change freezes remaining time until explicit resume", async t => {
  const p = await timedPractice(t, 10, true);
  await p.getByTestId("keypad-key-1").tap();
  await p.evaluate(() => {
    window.practiceTime += 3000;
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
    window.practiceTime += 70000;
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await p.locator(".auto-pause-message").waitFor();
  const saved = await snapshot(p);
  assert.equal(saved.autoPauseReason, "hidden");
  assert.equal(saved.remaining, 7);
  assert.equal(saved.answer, "1");
  await p.getByRole("button", { name: "Продолжить тренировку" }).tap();
  await p.getByTestId("keypad-skip").waitFor();
  assert.equal((await snapshot(p)).remaining, 7);
  await p.getByTestId("button-session-toggle").tap();
  await p.locator(".quiet-pause-panel").waitFor();
  assert.equal(await p.locator(".auto-pause-message").count(), 0);
});

for (const mobile of [false, true]) {
  test("adaptive reset confirmation and independent undo " + (mobile ? "phone" : "desktop"), async t => {
    const p = await open(t, { mobile, theme: mobile ? "light" : "dark" });
    if (mobile) {
      const answer = String((await snapshot(p)).problem.answer);
      for (const digit of answer) await p.getByTestId("keypad-key-" + digit).tap();
      await p.locator(".quiet-series-submit:visible").tap();
      await count(p, 1);
    } else await solve(p, 1);
    const profile = () => p.evaluate(() => localStorage["masikov-adaptive-progress"]);
    const before = await profile();
    await p.getByTestId("button-settings").click();
    const reset = p.getByRole("button", { name: "Сбросить прогресс сложности", exact: true });
    const dialog = p.locator("dialog.adaptive-reset-dialog[open]");
    await reset.click();
    assert.ok(await dialog.getByText("Отмена", { exact: true }).evaluate(el => el === document.activeElement));
    await p.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await reset.click();
    await p.mouse.click(2, 2);
    await dialog.waitFor({ state: "hidden" });
    await p.getByTestId("button-answer-timer").click();
    await p.getByTestId("option-answer-time-addition-20").click();
    await reset.click();
    await dialog.locator(".reset-confirm").click();
    assert.equal(await profile(), before);
    await p.locator(".reset-pending button").click();
    assert.equal(await profile(), before);
    assert.match(await p.getByTestId("button-answer-timer").innerText(), /20/);
    await reset.click();
    await dialog.locator(".reset-confirm").click();
    await p.getByTestId("button-save-settings").click();
    await p.getByTestId("panel-exercise").waitFor();
    assert.equal((await snapshot(p)).history.count, 1);
    assert.equal(await p.evaluate(
      () => JSON.parse(localStorage["masikov-settings"]).adaptive.addition.reset), 1);
    assert.ok(Object.values(JSON.parse(await profile())).every(item => !item.recent.length));
  });
}

test("mobile preview pins, updates and preserves visibility across operations", async t => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  t.after(() => p.close());
  p.setDefaultTimeout(5000);
  await p.goto(base + "/math/arithmetic?panel=settings");
  const card = p.locator(".addition-live-preview");
  const id = key => p.getByTestId(key);
  const pin = async () => {
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await p.locator(".addition-live-preview[data-pinned]").waitFor();
    assert.equal((await card.boundingBox()).y, (await p.locator(".tabs").boundingBox()).height + 8);
  };
  await card.waitFor();
  assert.equal(await card.getAttribute("data-mode"), "compact");
  const background = () => card.evaluate(el => getComputedStyle(el).backgroundColor);
  const initial = await background();
  await pin();
  assert.equal(await background(), initial);
  assert.equal(await card.locator("button").count(), 1);
  assert.equal((await card.boundingBox()).height, 56);
  const before = await card.innerText();
  await id("option-range-100-999").click();
  assert.notEqual(await card.innerText(), before);
  await pin();
  const y = await p.evaluate(() => scrollY);
  await card.locator(".preview-open").tap();
  assert.equal(await card.getAttribute("data-mode"), "full");
  assert.equal(await p.evaluate(() => scrollY), y);
  await card.locator(".preview-action").first().tap();
  await id("button-answer-timer").tap();
  await p.locator("dialog[open]").waitFor();
  assert.equal(await card.isVisible(), false);
  await p.keyboard.press("Escape");
  await pin();
  await p.evaluate(() => window.scrollTo(0, 0));
  await card.locator(".preview-open").tap();
  await p.getByLabel("Свернуть предпросмотр").tap();
  for (const op of ["subtraction", "multiplication", "division"]) {
    await id("tab-" + op).tap();
    assert.equal(await card.getAttribute("data-mode"), "compact");
    assert.equal(await card.getAttribute("data-pinned"), null);
    await id("switch-" + op).tap();
    await pin();
    assert.equal(await card.getAttribute("data-mode"), "compact");
  }
});

test("settings keep a draft across tabs and confirm before replacing newer changes", async t => {
  const context = await browser.newContext();
  t.after(() => context.close());
  const p = await context.newPage();
  const other = await context.newPage();
  p.setDefaultTimeout(5000);
  await other.goto(base + "/math");
  await p.goto(base + "/math/arithmetic?panel=settings");
  await p.getByTestId("button-start").click();
  await p.getByTestId("button-settings").click();
  const save = p.getByTestId("button-save-settings");
  assert.equal((await save.boundingBox()).height, 44);
  await p.getByTestId("tab-subtraction").click();
  await p.getByTestId("switch-subtraction").click();
  await other.evaluate(() => localStorage.setItem("masikov-settings", JSON.stringify({
    enabled: { addition: true, division: true },
  })));
  await p.bringToFront();
  assert.equal(await p.getByText(/В другой вкладке сохранены/).count(), 0);
  await save.click();
  await p.getByRole("button", { name: "Заменить настройки" }).waitFor();
  await p.locator(".settings-decision").getByRole("button", { name: "Отмена" }).click();
  assert.equal(await other.evaluate(() => JSON.parse(localStorage["masikov-settings"]).enabled.division), true);
});

test("operation switches and settings buttons work independently on narrow screens", async t => {
  const p = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true });
  t.after(() => p.close());
  await p.goto(base + "/math/arithmetic?panel=settings");
  const addition = p.getByTestId("switch-addition");
  const multiply = p.getByTestId("switch-multiplication");
  const panel = p.getByTestId("tab-multiplication");
  await addition.waitFor();
  assert.ok(await addition.isDisabled());
  const switches = p.locator(".operation-list [role=switch]");
  assert.equal(await switches.count(), 4);
  const rows = await switches.evaluateAll(nodes => nodes.map(node => node.offsetTop));
  assert.equal(rows[0], rows[1]);
  assert.equal(rows[2], rows[3]);
  assert.ok(rows[2] > rows[0]);
  await panel.tap();
  const controls = p.locator(".addition-workbench-controls");
  assert.equal(await controls.evaluate(node => node.inert), true);
  assert.equal(await panel.getAttribute("aria-pressed"), "true");
  assert.equal(await multiply.isChecked(), false);
  await multiply.tap();
  assert.equal(await controls.evaluate(node => node.inert), false);
  assert.ok(await multiply.isChecked());
  await addition.tap();
  assert.equal(await panel.getAttribute("aria-pressed"), "true");
  assert.ok(await multiply.isDisabled());
  assert.equal(await addition.isChecked(), false);
  await p.getByTestId("button-start").tap();
  await p.waitForFunction(() => JSON.parse(sessionStorage["masikov-active-practice"] ?? "null")?.problem);
  assert.equal((await snapshot(p)).problem.operation, "multiplication");
});

test("an account keeps its training ID and warns after three consecutive skips", async t => {
  const records = [];
  const p = await open(t, { records });
  const skip = async () => {
    const sent = p.waitForResponse("**/api/account/answer");
    await p.getByTestId("series-skip").click();
    await sent;
  };
  await skip();
  await p.waitForFunction(() => JSON.parse(sessionStorage["masikov-active-practice:demo"] || "{}").trainingId);
  await p.reload();
  await p.getByTestId("button-auto-resume").click();
  await skip();
  const warning = p.getByText(/Несколько пропусков подряд/);
  assert.equal(await warning.count(), 0);
  await p.waitForTimeout(300);
  await skip();
  await warning.waitFor();
  assert.equal(records.length, 3);
  assert.equal(new Set(records.map(r => r.training)).size, 1);
  assert.equal(new Set(records.map(r => r.id)).size, 3);
  assert.ok(records.every(r => r.outcome === "skip" && r.assisted === false));
});

test("statistics average excludes skips, timeouts and legacy answers", async t => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  t.after(() => p.close());
  await p.addInitScript(() => { localStorage["math-account"] = "demo"; });
  const rows = [
    { category: "addition", correct: 2, wrong: 1, independent: 1, assisted: 1,
      skipped: 2, manual: 1, timeouts: 1, ms: 16000, timed: 3, answered_ms: 6000 },
    { category: "division", correct: 1, wrong: 0, independent: 0, assisted: 0,
      skipped: 1, manual: 0, timeouts: 0, ms: 8000, timed: 0, answered_ms: 0 },
  ];
  await p.route("**/api/account/**", r => r.fulfill({
    json: r.request().url().includes("/answers?") ? {answers:[{expression:"2 + 3",answer:"5",assisted:false,outcome:"correct",ms:1000}],more:false}:r.request().url().includes("/stats?") ? {today:"2026-03-31",daily:rows.map((row,i)=>({...row,day:"2026-03-31",mode:i?"legacy":"series",solo_wrong:i?0:1})),history:[{...rows[0],solo_wrong:1,id:"test",mode:"series",day:"2026-03-31",latest:"2026-03-31T12:00Z"}]} : { id: "demo", state: {} },
  }));
  await p.goto(base + "/statistics");
  const metric = label => p.locator(".stat-cards dt, .stat-split dt").filter({ hasText: label }).locator("xpath=following-sibling::dd[1]").innerText();
  assert.equal(await metric("Решено"), "4");
  assert.equal(await metric("Среднее время"), "2 с");
  assert.equal(await metric("Верно без детализации"), "1");
  await p.getByRole("combobox", {name:"Категория"}).click();
  await p.getByRole("option", {name:"Сложение",exact:true}).click();
  assert.equal(await metric("Решено"), "3");
  assert.equal(await metric("Время вышло"), "1");
  assert.equal(await metric("Пропущено"), "1");
  assert.equal(await metric("Точность"), "50 %");
  assert.equal(await metric("Самостоятельность"), "20 %");
  await p.locator(".dashboard summary").click();
  await p.getByText("2 + 3 = 5").waitFor();
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.getByRole("combobox", {name:"Категория"}).click();
  await p.getByRole("option", {name:"Деление",exact:true}).click();
  assert.equal(await metric("Среднее время"), "—");
});

test("profile preferences persist locally and active sessions are listed",async t=>{
 const p=await browser.newPage({viewport:{width:320,height:780}})
 t.after(()=>p.close())
 await p.addInitScript(()=>localStorage.setItem("math-account","demo"))
 await p.route("**/api/account/**",r=>r.fulfill({json:r.request().url().endsWith("/devices")?[{current:true,agent:"Firefox",seen:new Date().toISOString()}]:{id:"demo",nickname:"Ученик",email:"test@example.org",state:{}}}))
 await p.goto(base+"/profile")
 await p.getByText(/этот сеанс/).waitFor()
 await p.getByRole("combobox", {name:"Автопауза без таймера"}).click();
  await p.getByRole("option", {name:"2 мин",exact:true}).click()
 await p.getByRole("switch").click()
 await p.reload()
 assert.equal(await p.getByRole("switch").getAttribute("aria-checked"),"false")
 assert.equal((await p.getByRole("combobox",{name:"Автопауза без таймера"}).innerText()).trim(),"2 мин")
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
})

for (const theme of ["light", "dark"]) {
  test("account pickers isolate clicks and follow training colors " + theme, async t => {
    const touch = theme === "light";
    const p = await browser.newPage({ viewport: { width: touch ? 320 : 900, height: 800 }, hasTouch: touch });
    t.after(() => p.close());
    await p.addInitScript(theme => {
      localStorage["math-account"] = "demo";
      localStorage["masikov-theme"] = theme;
    }, theme);
    await p.route("**/api/account/**", r => r.fulfill({
      json: r.request().url().endsWith("/devices") ? [] : { id:"demo", state:{}, email:"a@example.org" }
    }));
    await p.goto(base + "/profile");
    const picker = p.getByRole("combobox", { name: "Тема" });
    await picker.waitFor();
    const row = await picker.locator("..").boundingBox();
    const bounds = await picker.boundingBox();
    const point = [bounds.x - 8, row.y + row.height / 2];
    if (touch) await p.touchscreen.tap(...point);
    else await p.mouse.click(...point);
    assert.equal(await p.locator(".account-picker").first().getAttribute("aria-expanded"), "false");
    const matches = (locator, token) => locator.evaluate((el, token) => {
      const probe = document.createElement("div");
      probe.style.backgroundColor = "var(" + token + ")";
      document.body.append(probe);
      const same = getComputedStyle(probe).backgroundColor === getComputedStyle(el).backgroundColor;
      probe.remove();
      return same;
    }, token);
    assert.ok(await matches(p.locator(".profile-page .account-panel").first(), "--ui-settings-card-bg"));
    if (!touch) {
      const before = await picker.evaluate(el => getComputedStyle(el).backgroundColor);
      await picker.hover();
      await p.waitForFunction(before => getComputedStyle(document.querySelector(".account-picker")).backgroundColor !== before, before);
    }
    const activate = el => touch ? el.tap() : el.click();
    await activate(picker);
    await p.getByRole("listbox").waitFor();
    assert.ok(await matches(p.getByRole("listbox"), "--ui-settings-menu-bg"));
    await activate(p.getByRole("option", {name:touch?"Тёмная":"Светлая"}));
    await p.getByRole("listbox").waitFor({state:"detached"});
    assert.equal(await picker.evaluate(el=>getComputedStyle(el).outlineStyle), "none");
    await picker.press("Enter");
    await p.getByRole("listbox").waitFor();
    await p.keyboard.press("Escape");
    await p.waitForFunction(()=>document.activeElement?.classList.contains("account-picker"));
    assert.notEqual(await picker.evaluate(el=>getComputedStyle(el).outlineStyle), "none");
  });
}

test("guest recap and self-check keep the original attempt unchanged", async t => {
  const p = await open(t, { theme: "light" });
  const sent = [];
  p.on("request", r => {
    if (r.url().endsWith("/api/account/answer")) sent.push(r.url());
  });
  const field = p.locator(".quiet-answer");
  const expected = (await snapshot(p)).problem.answer;
  await field.fill(String(expected + 1));
  await field.press("Enter");
  await count(p, 1);
  await field.fill(String((await snapshot(p)).problem.answer));
  await field.press("Enter");
  await count(p, 2);
  await p.getByTestId("series-skip").click();
  await count(p, 3);
  await field.press("Space");
  await p.locator("button.training-finish:visible").first().click();
  await p.locator(".training-confirm-submit").click();
  await p.getByTestId("panel-session-complete").waitFor();
  assert.equal(await p.getByTestId("result-accuracy").innerText(), "50 %");
  assert.equal(await p.getByTestId("result-independence").innerText(), "33,3 %");
  await p.getByRole("button", {name:/Работа над ошибками/}).click();
  const review = p.getByLabel("Ответ при разборе");
  await p.setViewportSize({width:320,height:780});
  await p.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth, undefined, {timeout: 2000});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await review.fill(String(expected));
  await review.press("Enter");
  await p.getByText("Верно!", {exact:true}).waitFor();
  await review.press("Enter");
  await p.getByText("Все ошибки разобраны.").waitFor();
  assert.equal((await snapshot(p)).history.count, 3);
  assert.equal(await p.getByTestId("session-result-incorrect").innerText(), "1");
  assert.deepEqual(sent, []);
  await p.getByRole("button", {name:"Войдите в аккаунт"}).click();
  await p.locator("dialog[open]").waitFor();
  await p.keyboard.press("Escape");
  await p.setViewportSize({width:1280,height:844});
  await p.getByTestId("text-nav-math").click();
  await p.getByTestId("link-arithmetic").waitFor();
  assert.equal(await p.evaluate(()=>sessionStorage.getItem("masikov-active-practice")), null);
  assert.ok(await p.evaluate(()=>!Object.keys(sessionStorage).some(k=>k.startsWith("masikov-practice-page:"))));
});

test("personal review on a narrow screen", async t => {
  const p = await browser.newPage({ viewport: { width: 320, height: 700 } });
  t.after(() => p.close());
  await p.addInitScript(() => { localStorage["math-account"] = "demo"; });
  await p.route("**/api/account/**", r => {
    const req = r.request();
    const path = new URL(req.url()).pathname.split("/").pop();
    const json = path === "stats" ? { today:"2026-03-31", daily:[], history:[] }
      : path === "mistakes" ? [{id:"one", expression:"? + 3 = 5"}]
      : path === "review" ? {correct:req.postDataJSON().answer === "2"}
      : {id:"demo", state:{}};
    return r.fulfill({ json });
  });
  await p.goto(base + "/statistics");
  await p.getByText("Начать повторение").click();
  const field = p.getByLabel("Ответ при повторении");
  await field.fill("3");
  await field.press("Enter");
  await p.getByText("Попробуйте ещё раз.", {exact:true}).waitFor();
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await field.fill("2");
  await field.press("Enter");
  await p.getByText("Следующая подборка").waitFor();
});

test("daily goal across categories, midnight and opt-out", async t => {
  const p = await browser.newPage({ viewport: {width:320,height:740} });
  t.after(() => p.close());
  await p.addInitScript(() => { localStorage["math-account"]="demo"; });
  let target=20, today="2026-03-31";
  const daily=["addition","division","addition"].map((category,i)=>({
    category,day:i===2?"2026-03-30":today,mode:"series",independent:6,
    correct:8,assisted:2,wrong:1,solo_wrong:1,manual:1,timeouts:1,
    skipped:2,timed:9,ms:20000,answered_ms:18000
  }));
  await p.route("**/api/account/**", r => {
    const path=new URL(r.request().url()).pathname.split("/").pop();
    if(path==="goal") target=r.request().postDataJSON().target;
    return r.fulfill({ json:path==="goal"?{target}:path==="stats"?
      {today,daily,target,history:[]}:{id:"demo",state:{}} });
  });
  await p.clock.install({time:new Date(2026,2,31,23,59,30)});
  await p.goto(base+"/statistics");
  const goal=p.locator(".daily-goal");
  await goal.getByText("12 из 20").waitFor();
  const progress = p.locator(".training-progress");
  await progress.getByText("Дней подряд · 2").waitFor();
  await progress.getByText("Рекорд · 2").waitFor();
  assert.equal(await progress.locator(".training-week span").count(),7);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const select=async name=>{
    await goal.getByRole("combobox").click();
    await p.getByRole("option",{name,exact:true}).click();
  };
  await select("10");
  await goal.getByText("Цель достигнута").waitFor();
  await p.reload();
  await goal.getByText("12 из 10").waitFor();
  today="2026-04-01";
  await p.clock.fastForward(31000);
  await goal.getByText("0 из 10").waitFor();
  await progress.getByText("Дней подряд · 2").waitFor();
  await progress.getByText(/Продлите серию сегодня/).waitFor();
  await select("Выкл.");
  await goal.locator("progress").waitFor({state:"detached"});
  assert.equal(target,0);
});

test("legal pages and registration documents on mobile", async t => {
  const page = await browser.newPage({ viewport: {width:320,height:700} });
  t.after(() => page.close());
  await page.route("**/api/account/me", r => r.fulfill({body:"null",contentType:"application/json"}));
  for (const route of ["rules","privacy","terms"]) {
    await page.goto(base+"/"+route);
    await page.locator("article h2").first().waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
  }
  await page.getByRole("button",{name:"Войти",exact:true}).click();
  await page.getByRole("button",{name:"Создать аккаунт",exact:true}).click();
  const dialog=page.locator("dialog[open]");
  assert.equal(await dialog.locator("a").count(),3);
  assert.deepEqual(await dialog.locator("input").evaluateAll(fields => fields.map(f=>f.name)), ["email","password","rules"]);
  assert.equal(await dialog.getByRole("checkbox").isChecked(),false);
  assert.equal(await dialog.getByRole("checkbox").getAttribute("value"),"terms-v2");
});

test("feedback on mobile and unknown page", async t => {
  const page = await browser.newPage({viewport:{width:320,height:700}});
  t.after(() => page.close());
  await page.route("**/api/account/me", r => r.fulfill({body:"null",contentType:"application/json"}));
  await page.route("**/api/feedback", r => r.fulfill({json:{delivery:"portable"}}));
  await page.goto(base+"/feedback");
  const button = page.getByRole("button",{name:"Отправить",exact:true});
  await button.click();
  await page.getByRole("alert").waitFor();
  await page.getByLabel("Сообщение").fill("Тест обратной связи");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await button.click();
  await page.getByText(/тестовом ящике Portable/).waitFor();
  await page.goto(base+"/missing-page");
  await page.getByText("Страница не найдена",{exact:true}).waitFor();
});

test("site footer groups links and stays below content", async t => {
  const p = await browser.newPage();
  t.after(() => p.close());
  await p.route("**/api/account/me", r => r.fulfill({body:"null",contentType:"application/json"}));
  await p.goto(base+"/math");
  const footer = p.locator("footer.site-footer");
  await footer.waitFor();
  await p.evaluate(()=>document.fonts.ready);
  for (const [width, rows] of [[1280,1],[736,2],[621,2],[320,4]]) {
    await p.setViewportSize({width,height:900});
    await p.locator(width <= 680 ? ".site-header-phone" : ".site-header:not(.site-header-phone)").waitFor({timeout:5000});
    const result = await footer.evaluate(el=>[
      new Set([...el.querySelectorAll("a")].map(a=>a.offsetTop)).size,
      document.documentElement.scrollWidth <= innerWidth,
      el.getBoundingClientRect().bottom >= innerHeight-1,
    ]);
    assert.deepEqual(result,[rows,true,true]);
  }
  await footer.getByText("Правила сайта").click();
  await p.locator("article h1").waitFor();
  assert.equal(await footer.locator("a").count(),4);
});

test("mobile login confirms an empty success with a fresh session read", async t => {
  const page=await browser.newPage({viewport:{width:360,height:740},hasTouch:true});
  t.after(()=>page.close());
  let logins=0, reads=0;
  await page.route("**/api/account/login",r=>{
    logins++;
    return r.fulfill({status:204});
  });
  await page.route("**/api/account/me",r=>{
    reads++;
    if (!logins) return r.fulfill({body:"null", contentType:"application/json"});
    return reads===2 ? r.fulfill({status:502,body:"Unavailable"}) :
      r.fulfill({json:{id:"mobile",email:"test@example.test",state:{}}});
  });
  await page.goto(base+"/rules");
  await page.getByRole("button",{name:"Войти",exact:true}).tap();
  await page.locator("#account-email").fill("test@example.test");
  await page.locator("dialog input[type=password]").fill("Test-123456");
  await page.locator("dialog .primary").tap();
  await page.waitForURL(base+"/math");
  await page.getByTestId("link-arithmetic").waitFor();
  assert.equal(logins,1);
  assert.ok(reads>=2);
});

test("mobile login never posts a password to a static SPA fallback", async t => {
  const page=await browser.newPage({viewport:{width:375,height:740},hasTouch:true});
  t.after(()=>page.close());
  let submitted=false;
  await page.route("**/api/account/**", r=>{
    if(r.request().method()==="POST") submitted=true;
    return r.fulfill({contentType:"text/html", body:"<!doctype html><html></html>"});
  });
  await page.goto(base+"/rules");
  await page.getByRole("button",{name:"Войти",exact:true}).tap();
  await page.locator("#account-email").fill("test@example.test");
  await page.locator("dialog input[type=password]").fill("Test-123456");
  await page.locator("dialog .primary").tap();
  await page.getByText(/Сервис аккаунтов не подключён/).waitFor();
  assert.equal(submitted,false);
});
