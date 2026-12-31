const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const engine = process.env.BROWSER || "chromium";
const base = process.env.BASE_URL || "http://127.0.0.1:3000";
let browser;
before(async () => {
  browser = await require("playwright")[engine].launch({
    executablePath:
      engine === "chromium" ? process.env.CHROMIUM_PATH : undefined,
  });
});
after(() => browser?.close());

async function checkHeader(page, phone) {
  await page
    .locator(
      phone ? ".site-header-phone" : ".site-header:not(.site-header-phone)",
    )
    .waitFor();
  const metrics = await page
    .locator(".site-header :is(.theme-toggle,.login-label,.phone-menu summary)")
    .evaluateAll((nodes) =>
      nodes.map((node) => {
        const box = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        return [
          box.height,
          box.height - 2 * parseFloat(style.borderTopWidth),
          box.top,
        ];
      }),
    );
  assert.equal(metrics.length, phone ? 3 : 2);
  for (const [height, inside, top] of metrics) {
    assert.equal(height, 44);
    if (phone) assert.equal(inside, 36);
    assert.equal(top, metrics[0][2]);
  }
}

for (const theme of ["light", "dark"]) {
  test("shared controls and responsive settings / " + theme, async (t) => {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    t.after(() => page.close());
    await page.addInitScript(
      (value) => localStorage.setItem("masikov-theme", value),
      theme,
    );
    await page.goto(base + "/math/arithmetic?panel=settings", {
      waitUntil: "domcontentloaded",
    });
    const start = page.getByTestId("button-start");
    await start.waitFor();
    assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
    for (const width of [
      320, 390, 430, 568, 600, 601, 680, 681, 899, 900, 1366,
    ]) {
      await page.setViewportSize({ width, height: width === 568 ? 320 : 768 });
      await checkHeader(page, width <= 680);
      const result = await page.evaluate(() => {
        const rect = (selector) =>
          document.querySelector(selector).getBoundingClientRect();
        const title = rect(".operation-list h2");
        const badge = rect(".operation-list small");
        const items = [
          "#panel-settings h1",
          ".tabs",
          ".addition-live-preview",
          ".settings-actions button:last-child",
        ];
        return {
          inset: items.every((selector) => {
            const box = rect(selector);
            return box.left >= 11 && box.right <= innerWidth - 11;
          }),
          oneLine: title.height <= 24 && badge.height <= 24,
          overflow: document.documentElement.scrollWidth > innerWidth,
        };
      });
      assert.deepEqual(
        result,
        { inset: true, oneLine: true, overflow: false },
        String(width),
      );
      assert.equal((await start.boundingBox()).height, 44);
    }
    const toggle = page.locator("button.switch");
    const position = () =>
      toggle.evaluate((el) => getComputedStyle(el, "::after").transform);
    const before = await position();
    await toggle.click();
    assert.notEqual(await position(), before);
    assert.equal(
      (await page.getByTestId("button-cancel-settings").boundingBox()).height,
      44,
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await checkHeader(page, true);
    const headerImage = async () => {
      await page.evaluate(() => document.fonts.ready.then(() => null));
      await page.mouse.move(0, 300);
      return page
        .locator(".header-account")
        .screenshot({ animations: "disabled" });
    };
    const settingsHeader = await headerImage();
    await page.goto(base + "/math", { waitUntil: "domcontentloaded" });
    await page.locator("a.math-category-card").first().waitFor();
    await checkHeader(page, true);
    assert.ok(
      settingsHeader.equals(await headerImage()),
      "Mobile header controls differ between catalog and settings",
    );
    await page.locator(".login-label").click();
    const dialog = page.locator("dialog[open]");
    await dialog.getByText("Создать аккаунт", { exact: true }).click();
    const box = dialog.locator("[name=rules]");
    await box.check();
    const rect = await box.boundingBox();
    assert.deepEqual([rect.width, rect.height], [18, 18]);
    assert.equal(
      await dialog
        .locator(".primary")
        .evaluate((e) => getComputedStyle(e).lineHeight),
      "20px",
    );
    for (const el of await dialog
      .locator("input:not([type=checkbox]),.primary,.password-field button")
      .all())
      assert.equal((await el.boundingBox()).height, 44);
    assert.ok(
      (
        await dialog
          .getByRole("button", { name: "Войти", exact: true })
          .boundingBox()
      ).width < 100,
    );
  });
}

test("signed-in mobile navigation, profile menu and card spacing", async t => {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  t.after(() => page.close());
  await page.addInitScript(() => localStorage.setItem("math-account", "fixture"));
  await page.route("**/api/account/me", route =>
    route.fulfill({ json: { id: "fixture", nickname: "Тест", state: {} } })
  );
  await page.goto(base + "/math", { waitUntil: "domcontentloaded" });
  const cards = page.locator("a.math-category-card");
  await cards.first().waitFor();
  const first = await cards.first().boundingBox();
  const second = await cards.nth(1).boundingBox();
  assert.equal(first.x, second.x);
  assert.ok(first.x >= 12);
  assert.equal(Math.round(second.y - first.y - first.height), 16);
  await page.locator(".phone-menu summary").tap();
  const menu = page.locator(".phone-menu nav");
  assert.equal(await menu.locator('a[href="/"]').count(), 0);
  assert.equal(await menu.locator('a[href="/math"]').count(), 1);
  const avatar = page.locator(".user-menu > button");
  await avatar.tap();
  await menu.waitFor({ state: "hidden" });
  const dropdown = page.locator(".user-dropdown");
  await dropdown.waitFor();
  await page.setViewportSize({width: 568, height: 210});
  const bounds = await dropdown.boundingBox();
  assert.ok(bounds.y + bounds.height <= 210);
  assert.equal(await dropdown.evaluate(el=>getComputedStyle(el).transitionDuration), "0s");
  await page.keyboard.press("Escape");
  await dropdown.waitFor({state:"hidden"});
});
