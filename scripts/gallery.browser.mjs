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
  const tapes = [];
  page.on("request", (request) => {
    if (request.url().startsWith(`${server.url}/replays/`)) tapes.push(request.url());
  });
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
    assert.equal(Number(await page.locator("#total").innerText()), names.length);
    assert.equal(await page.getByRole("button", { name: "通关回放" }).count(), 1);
    assert.equal(await page.locator("iframe").count(), 0);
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
    await checkCard(page, "saltline");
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
      [785, 740],
      [390, 844],
      [320, 640],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(overflow, false, `Horizontal overflow at ${width} x ${height}`);
      const clipped = await page.locator(".choices button").evaluateAll((buttons) =>
        buttons
          .filter((button) => {
            const text = button.querySelector("span");
            const box = button.getBoundingClientRect(),
              label = text.getBoundingClientRect();
            return (
              label.right > box.right ||
              label.height > parseFloat(getComputedStyle(text).lineHeight) + 1 ||
              label.top < box.top
            );
          })
          .map((button) => button.dataset.id),
      );
      assert.deepEqual(clipped, [], `Clipped cards at ${width} x ${height}`);
      for (const id of ids) {
        await page.locator(`button[data-id="${id}"]`).click();
        await checkCard(page, id);
        const rows = await page
          .locator("h1")
          .evaluate((title) => title.clientHeight / parseFloat(getComputedStyle(title).lineHeight));
        assert.ok(rows < 1.1, `${id} heading wraps at ${width}`);
        const overlap = await page.evaluate(() => {
          const arrow = document.querySelector(".shelf .switcher").getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(document.querySelector("h1"));
          const title = range.getBoundingClientRect();
          return arrow.left < title.right && arrow.top < title.bottom && arrow.bottom > title.top;
        });
        assert.equal(overlap, false, `Arrows cover ${id} title at ${width}`);
        const link = page.getByRole("link", { name: "进入游戏" });
        await link.click({ trial: true });
      }
    }
    assert.deepEqual(tapes, []);
    await verifyReplay(page, "momiji", 1440, 900);
    await verifyReplay(page, "pinball", 320, 640);
    await verifyReplay(page, "saltline", 1440, 900);
    await verifyReplay(page, "tidelight", 390, 844);
    assert.deepEqual(
      tapes,
      ["momiji", "pinball", "saltline", "tidelight"].map(
        (id) => `${server.url}/replays/${id}.json`,
      ),
    );
    await verifyInterruptedLoad(page);
    await verifyRecovery(page);
    assert.deepEqual(errors, []);
    console.log(
      "PASS gallery · keyboard, focus, responsive navigation, screenshots and playable replays",
    );
  } finally {
    await page.close();
  }
}

const button = (page, name) => page.getByRole("button", { name, exact: true });
const state = (page, value) =>
  page.locator(`#player[data-state="${value}"]`).waitFor({ timeout: 180000 });
const progress = (page) => page.getByRole("progressbar").evaluate((bar) => bar.value);

async function scene(page, id) {
  const result = await page
    .locator("#player iframe")
    .evaluate((frame, id) => frame.contentWindow.crystal.invoke(id, {}), id);
  assert.ok(result.ok, id);
  return result.value;
}

async function verifyReplay(page, id, width, height) {
  await page.setViewportSize({ width, height });
  await page.locator(`button[data-id="${id}"]`).click();
  const name = await page.locator("h1").textContent();
  await button(page, "通关回放").click();
  const player = page.getByRole("dialog", { name: `${name} 通关回放` });
  assert.equal(await player.isVisible(), true);
  const iframe = player.locator("iframe");
  assert.equal(await iframe.getAttribute("src"), `./${id}/?paused`);
  assert.ok(
    await iframe.evaluate(
      (f) => f.inert && f.tabIndex === -1 && getComputedStyle(f).pointerEvents === "none",
    ),
  );
  await state(page, "playing");
  assert.ok(
    await player.evaluate((d) => d.scrollWidth === innerWidth && d.scrollHeight === innerHeight),
  );
  assert.equal(
    await player.getByRole("link", { name: "亲自挑战" }).getAttribute("href"),
    `./${id}/`,
  );
  await page.keyboard.press("Space");
  await state(page, "paused");
  const tick = await progress(page);
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction((tick) => document.querySelector("progress").value === tick + 1, tick);
  assert.equal((await scene(page, "game.status")).tick, tick + 1);
  await page.keyboard.press("ArrowLeft");
  assert.equal(await page.locator("body").getAttribute("data-scene"), id);
  await button(page, "播放").click();
  await state(page, "ended");
  const end = await scene(page, "game.status");
  assert.ok(end.paused && !end.replay.active && !end.lastError);
  assert.equal(end.tick, end.replay.endTick);
  assert.equal(await progress(page), end.tick);
  assert.deepEqual((await scene(page, "gpu.inspect")).issues, []);
  if (id === "momiji") {
    const garden = await scene(page, "garden.state");
    assert.ok(garden.won && garden.night && garden.lit.every(Boolean));
  } else if (id === "pinball") {
    const ball = await scene(page, "pinball.state");
    assert.ok(ball.phase === "won" && ball.score >= ball.goal && ball.returned);
  } else if (id === "saltline") {
    const race = await scene(page, "race.state");
    assert.ok(
      race.phase === "finish" &&
        race.player.gates === 9 &&
        race.player.place === 1 &&
        race.player.penalty === 0,
    );
  } else {
    const dive = await scene(page, "tide.status");
    assert.ok(dive.mode === "won" && dive.total === 18);
  }
  await page.keyboard.press("Escape");
  await page.locator("iframe").waitFor({ state: "detached" });
  assert.equal(await page.locator("iframe").count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement.className), "watch");
}

async function verifyInterruptedLoad(page) {
  const gate = Promise.withResolvers();
  const request = page.waitForRequest("**/replays/tidelight.json");
  await page.route(
    "**/replays/tidelight.json",
    async (route) => {
      await gate.promise;
      await route.fulfill({ json: {} });
    },
    { times: 1 },
  );
  try {
    await button(page, "通关回放").click();
    await request;
    await state(page, "loading");
    await button(page, "退出回放").click();
    assert.equal(page.frames().length, 1);
  } finally {
    gate.resolve();
  }
}

async function verifyRecovery(page) {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.route(
    "**/replays/tidelight.json",
    (route) => route.fulfill({ json: { scene: "wrong" } }),
    { times: 1 },
  );
  await button(page, "通关回放").click();
  await state(page, "failed");
  assert.equal(await page.locator("iframe").count(), 0);
  assert.equal(await button(page, "重试").innerText(), "重试");
  await button(page, "重试").click();
  await state(page, "playing");
  await page.setViewportSize({ width: 568, height: 320 });
  assert.ok(
    await page
      .locator("#player")
      .evaluate(
        (dialog) =>
          dialog.scrollWidth === innerWidth &&
          dialog.scrollHeight === innerHeight &&
          dialog.querySelector("iframe").clientHeight >= 260 &&
          dialog.querySelector("progress").clientWidth > 45,
      ),
  );
  await button(page, "暂停").click();
  await state(page, "paused");
  await button(page, "单步").click();
  await page.keyboard.press("r");
  await state(page, "playing");
  await button(page, "重播").click();
  await state(page, "playing");
  assert.equal(await page.locator("iframe").count(), 1);
  await button(page, "退出回放").click();
  assert.equal(await page.locator("iframe").count(), 0);
  await button(page, "通关回放").click();
  await state(page, "playing");
  await page.getByRole("link", { name: "亲自挑战" }).click();
  await page.waitForURL("**/tidelight/");
  await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
  const next = await page.evaluate(() => window.crystal.invoke("game.status", {}));
  assert.ok(next.ok && !next.value.paused && !next.value.replay);
}
