import assert from "node:assert/strict";

async function checkCard(page, name) {
  assert.equal(
    await page.getByRole("link", { name: "进入游戏" }).getAttribute("href"),
    `./${name}/`,
  );
  assert.equal(await page.locator("[aria-pressed='true']").getAttribute("data-id"), name);
  const img = page.locator("main .cover:not([hidden])");
  await img.evaluate((image) => image.decode());
  assert.equal(await img.evaluate((image) => image.naturalWidth >= 1280), true);
}

export async function verifyGallery(context, server, names) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (!response.ok() || !response.url().startsWith(`${server.url}/`)) errors.push(response.url());
  });
  try {
    const response = await page.goto(server.url, { waitUntil: "networkidle" });
    assert.equal(response.status(), 200, "Missing example index");
    const ids = await page
      .locator("button[data-id]")
      .evaluateAll((items) => items.map((item) => item.dataset.id));
    assert.deepEqual([...ids].sort(), [...names].sort());
    await checkCard(page, "momiji");
    await page.keyboard.press("ArrowRight");
    await checkCard(page, "pinball");
    await page.getByRole("button", { name: "查看实机截图" }).click();
    const viewer = page.getByRole("dialog");
    await viewer.locator("img").evaluate((image) => image.decode());
    assert.match(await viewer.locator("img").getAttribute("src"), /pinball\.webp$/);
    await page.keyboard.press("ArrowRight");
    await viewer.locator("img").evaluate((image) => image.decode());
    assert.match(await viewer.locator("img").getAttribute("src"), /pinball-phone\.webp$/);
    await page.keyboard.press("Escape");
    assert.equal(await viewer.isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.className), "screens");
    await checkCard(page, "pinball");
    await page.locator('button[data-id="tidelight"]').click();
    await checkCard(page, "tidelight");
    await page.reload();
    await checkCard(page, "tidelight");
    await page.keyboard.press("ArrowRight");
    await checkCard(page, "momiji");
    await page.mouse.move(1160, 340);
    await page.mouse.down();
    await page.mouse.move(900, 338);
    await page.mouse.up();
    await checkCard(page, "pinball");
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const [width, height] of [
      [1440, 900],
      [1024, 768],
      [390, 844],
      [320, 640],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(overflow, false, `Horizontal overflow at ${width} x ${height}`);
      for (const id of ids) {
        await page.locator(`button[data-id="${id}"]`).click();
        await checkCard(page, id);
        const link = page.getByRole("link", { name: "进入游戏" });
        await link.click({ trial: true });
      }
    }
    assert.deepEqual(errors, []);
    console.log("PASS gallery · keyboard, focus, screenshot viewer and responsive navigation");
  } finally {
    await page.close();
  }
}
