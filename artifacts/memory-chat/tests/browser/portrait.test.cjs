const { test } = require("node:test");
const assert = require("node:assert/strict");
const engine = process.env.BROWSER || "chromium";
const base = process.env.BASE_URL || "http://127.0.0.1:3000";

async function home(t, blockPortrait = false) {
  const browser = await require("playwright")[engine].launch({
    executablePath:
      engine === "chromium" ? process.env.CHROMIUM_PATH : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(30000);
  await page.addInitScript(() => {
    localStorage["masikov-theme"] = "dark";
    // Freeze noise and gaze at the same phase across remounts.
    performance.now = () => 3000;
  });
  if (blockPortrait) await page.route("**/*.webp", (route) => route.abort());
  await page.goto(base);
  return page;
}

test("portrait restores the same pixels after theme changes", async (t) => {
  const page = await home(t);
  const snapshot = async (theme) => {
    await page
      .locator('.portrait-particles[data-ready="' + theme + '"]')
      .waitFor();
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    return page
      .locator('.portrait-particles[data-ready="' + theme + '"]')
      .evaluate((canvas) => {
        const pixels = canvas
          .getContext("2d")
          .getImageData(0, 0, canvas.width, canvas.height);
        let hash = 0;
        for (const pixel of new Uint32Array(pixels.data.buffer))
          hash = Math.imul(hash ^ pixel, 16777619);
        return { hash, points: Number(canvas.dataset.points) };
      });
  };
  // Both references use the already assembled state.
  await snapshot("dark");
  await page.locator(".theme-toggle").click();
  await snapshot("light");
  await page.locator(".theme-toggle").click();
  const dark = await snapshot("dark");
  assert.ok(dark.points > 0 && dark.hash !== 0);
  await page.locator(".theme-toggle").click();
  const light = await snapshot("light");
  assert.ok(light.points > 0 && light.hash !== 0);
  assert.notEqual(light.hash, dark.hash);
  for (const [theme, expected] of [
    ["dark", dark],
    ["light", light],
  ]) {
    await page.locator(".theme-toggle").click();
    assert.deepEqual(await snapshot(theme), expected);
    assert.equal(await page.locator(".particle-field").count(), 1);
  }
});

test("portrait retries a failed image without leaving extra canvases", async (t) => {
  const page = await home(t, true);
  await page
    .locator('.portrait-particles[data-ready="dark"], .portrait-retry')
    .first()
    .waitFor();
  assert.equal(await page.locator(".portrait-retry").count(), 0);
  await page.locator('.portrait-particles[data-ready="dark"]').waitFor();
  assert.equal(await page.locator(".particle-field").count(), 1);
});
