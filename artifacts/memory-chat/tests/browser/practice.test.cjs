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
  { theme = "dark", mobile = false, blocked = false } = {},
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
test("pause, settings, assisted answer and adaptive progress", async (t) => {
  const p = await open(t);
  const input = p.locator(".quiet-answer");
  await input.press("Space");
  await p.getByText("На паузе", { exact: true }).first().waitFor();
  await p.getByTestId("button-settings").click();
  await p.getByTestId("button-save-settings").click();
  await input.waitFor();
  await p.getByTestId("button-practice-help").click();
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
  await p.reload();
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
      if (!blocked)
        await p.waitForFunction(
          () =>
            !Object.keys(sessionStorage).some(
              (k) => k.startsWith("masikov-practice-page:") && k.length > 30,
            ),
        );
      await p.reload();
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
  await p.reload();
  await p.locator(".quiet-answer").waitFor();
  assert.equal((await snapshot(p)).answerLimit, null);
  assert.deepEqual((await snapshot(p)).problem, prior.problem);
  await solve(p, 1);
  await p.getByTestId("text-answer-time-left").waitFor();
  await p.reload();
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
  await p.reload();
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
    assert.match(await p.getByRole("alert").innerText(), /минимум две разрядности/);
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
    for (const answered of [false, true]) {
      await p.getByTestId("button-start").click();
      await p.getByTestId("keypad-skip").waitFor();
      if (answered) {
        await p.getByTestId("keypad-skip").click();
        await count(p, 1);
      }
      await p.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
      const rect = await p.locator(".quiet-mobile-count").boundingBox();
      assert.ok(rect.y >= -1 && rect.y + rect.height <= 700, JSON.stringify(rect));
      assert.equal(await p.locator(".quiet-dock-note").count(), 0);
      await p.getByTestId("button-session-toggle").click();
      await p.locator("button.training-finish:visible").first().click();
      await p.locator(".training-confirm-submit").click();
      await p.getByTestId(answered ? "panel-session-complete" : "panel-settings").waitFor();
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
