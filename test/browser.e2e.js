import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createApp } from "../server.js";
import { once } from "node:events";

test("reader, pen, notebook and draft recovery", async (t) => {
  const server = createApp("http://localhost");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1024, height: 860 },
    hasTouch: true,
  });
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  const capture = async (name) => {
    if (process.env.SCREENSHOTS)
      await page.screenshot({ path: "/tmp/ugar-" + name + ".png" });
  };
  const visible = (selector) =>
    page.locator(selector).waitFor({ state: "visible" });
  const click = (selector) => page.locator(selector).click();
  await page.goto("http://127.0.0.1:" + server.address().port);
  await capture("desk");
  await click("#recent button");
  await page
    .locator(".token")
    .filter({ hasText: /^library$/ })
    .first()
    .click();
  await page.fill("#meaning", "kütüphane");
  await page.keyboard.press("Enter");
  await visible(".gloss");
  await capture("read");
  const pdf = page.waitForEvent("download");
  await click("#pdf");
  assert.match((await pdf).suggestedFilename(), /\.pdf$/);
  await click("#penMode");
  await page
    .locator(".token")
    .filter({ hasText: /^wooden$/ })
    .first()
    .tap();
  await visible("#paper");
  const box = await page.locator("#paper").boundingBox();
  const session = await page.context().newCDPSession(page);
  for (const [type, dx, dy] of [
    ["mousePressed", 15, 60],
    ["mouseMoved", 45, 15],
    ["mouseMoved", 55, 70],
    ["mouseReleased", 90, 65],
  ]) {
    await session.send("Input.dispatchMouseEvent", {
      type,
      x: box.x + dx,
      y: box.y + dy,
      pointerType: "pen",
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      clickCount: 1,
    });
  }
  await visible("#paper path");
  await capture("pen");
  await page.reload();
  await click("#recent button");
  await visible("#paper path");
  await click("#done");
  assert.equal(await page.locator(".gloss").count(), 2);
  await click("#articleNotes");
  await capture("words");
  await page.fill("#wordSearch", "KÜTÜPHANE");
  assert.equal(await page.locator(".wordRow").count(), 1);
  await click(".wordRow");
  await click("#edit");
  await page.fill(
    "#content",
    "New start. " + (await page.inputValue("#content")),
  );
  await click("#save");
  assert.equal(await page.locator(".gloss").count(), 2);
  await click("#add");
  await page.fill("#content", "A new draft");
  await page.reload();
  await page.locator("#recent button").first().click();
  assert.equal(await page.inputValue("#content"), "A new draft");
  await click("#editor .close");
  await page.setViewportSize({ width: 375, height: 720 });
  await capture("mobile");
  await page.locator("#recent button").last().click();
  await page
    .locator(".token")
    .filter({ hasText: /^wooden/ })
    .first()
    .tap();
  await capture("small");
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await click("#done");
  await click("#articleNotes");
  const download = page.waitForEvent("download");
  await click("#exportData");
  const file = await (await download).path();
  const other = await browser.newPage({
    viewport: { width: 768, height: 1024 },
  });
  other.setDefaultTimeout(5000);
  await other.goto(page.url());
  await other.click("#notebook");
  other.once("dialog", (dialog) => dialog.accept());
  await other.setInputFiles("#backupFile", file);
  await other.waitForSelector("#recent button:has-text('Continue reading')");
  await other.click("#recent button:has-text('Continue reading')");
  assert.equal(await other.locator(".gloss").count(), 2);
  assert.equal(await other.locator(".gloss svg path").count(), 1);
  await other
    .locator(".token")
    .filter({ hasText: /^library/ })
    .first()
    .click();
  await other.click("#removeNote");
  assert.equal(await other.locator(".gloss").count(), 1);
  await other.click("#remove");
  await other.click("#delete");
  await other.click("#notebook");
  assert.equal(await other.locator(".wordRow").count(), 0);
  await other.click("#wordsPanel .close");
  await other.click("#add");
  await other.fill(
    "#content",
    Array.from(
      { length: 160 },
      (_, i) => "Starting paragraph " + i + " with another sentence to read.",
    ).join("\n\n"),
  );
  await other.click("#save");
  await other
    .locator("#body p")
    .nth(73)
    .evaluate((node) => node.scrollIntoView());
  await other.reload();
  await other.click("#recent button");
  const point = await other.locator("#body p").nth(73).boundingBox();
  assert(point.y >= -80 && point.y < 250, "restore position: " + point.y);
  assert.deepEqual(errors, []);
});
