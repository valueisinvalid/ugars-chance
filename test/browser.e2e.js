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
  const zoomHint = page.locator("#zoomHint");
  assert.match(
    await zoomHint.innerText(),
    /two fingers to zoom in.*Pinch to zoom out/i,
  );
  assert.equal(await zoomHint.isVisible(), true);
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
  assert.equal(await zoomHint.isVisible(), true);
  const first = page
    .locator(".token")
    .filter({ hasText: /^small$/ })
    .first();
  await first.evaluate((node) => node.scrollIntoView({ block: "center" }));
  const rect = await first.boundingBox();
  const stylus = await page.context().newCDPSession(page);
  for (const [type, dx, dy] of [
    ["mousePressed", 4, 29],
    ["mouseMoved", 18, 14],
    ["mouseMoved", 30, 37],
    ["mouseReleased", 44, 27],
  ]) {
    await stylus.send("Input.dispatchMouseEvent", {
      type,
      x: rect.x + dx,
      y: rect.y + dy,
      pointerType: "pen",
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      clickCount: 1,
    });
  }
  await visible(".writingHere");
  assert.equal(await page.locator("#annotation").isVisible(), false);
  const livePath = page.locator(".writing path");
  const liveD = await livePath.getAttribute("d");
  const liveBox = await livePath.boundingBox();
  await visible(".token:has-text('small') .originalInk path");
  const savedPath = page.locator(".originalInk path");
  assert.equal(await savedPath.getAttribute("d"), liveD);
  assert.deepEqual(await savedPath.boundingBox(), liveBox);
  await capture("direct");
  await click("#articleNotes");
  const preview = page.locator(".wordRow .inkPreview path");
  await visible(".wordRow .inkPreview path");
  assert.equal(await preview.getAttribute("d"), liveD);
  const thickness = (path) =>
    path.evaluate((p) => getComputedStyle(p).strokeWidth);
  assert.equal(await thickness(preview), await thickness(savedPath));
  const previewBox = await preview.boundingBox();
  for (const key of ["width", "height"])
    assert(Math.abs(previewBox[key] - liveBox[key]) < 0.1);
  await capture("preview");
  await click("#wordsPanel .close");
  const shape = async () =>
    page.evaluate(() => {
      const body = document.getElementById("body"),
        box = body.getBoundingClientRect(),
        scale = box.width / body.offsetWidth;
      return {
        positions: [...body.querySelectorAll(".token")].map((node) => {
          const rect = node.getBoundingClientRect();
          return [(rect.x - box.x) / scale, (rect.y - box.y) / scale];
        }),
        ink: body.querySelector(".originalInk path").getAttribute("d"),
        scale,
      };
    });
  const original = await shape();
  async function checkGeometry() {
    const current = await shape();
    assert.equal(current.ink, original.ink);
    current.positions.forEach((point, i) =>
      point.forEach((v, j) =>
        assert(
          Math.abs(v - original.positions[i][j]) < 0.5,
          "word " + i + " moved",
        ),
      ),
    );
    return current.scale;
  }
  // The gap must grow under a moving pen without moving the pen's anchor.
  const neighbor = page
    .locator(".token")
    .filter({ hasText: /^town$/ })
    .first();
  const before = await neighbor.boundingBox();
  const anchor = await first.boundingBox();
  const edge = anchor.x + anchor.width + 22;
  await page.mouse.move(anchor.x + 8, anchor.y + 20);
  await page.mouse.down();
  await page.mouse.move(edge, anchor.y + 31, { steps: 12 });
  await page.waitForFunction(
    (x) =>
      [...document.querySelectorAll(".token")]
        .find((n) => n.textContent === "town")
        .getBoundingClientRect().left > x,
    edge,
  );
  const moved = await neighbor.boundingBox();
  assert.deepEqual(await first.boundingBox(), anchor);
  assert.equal(moved.y, before.y);
  assert(moved.x - before.x >= 22 && moved.x - before.x <= 26);
  const extension = await page.locator(".writing path").getAttribute("d");
  await page.mouse.up();
  await page.mouse.move(moved.x + 5, moved.y + 14);
  await page.mouse.down();
  await page.mouse.move(moved.x + 25, moved.y + 38, { steps: 5 });
  await page.mouse.up();
  await visible(".token:has-text('town') .originalInk path");
  const extensionPath = first.locator(".originalInk path").last();
  assert.equal(await extensionPath.getAttribute("d"), extension);
  const a = await extensionPath.boundingBox();
  const b = await neighbor.locator(".originalInk path").boundingBox();
  assert(b.x > a.x + a.width + 3);
  await capture("adjacent");
  await click("#zoomIn");
  assert.equal(await extensionPath.getAttribute("d"), extension);
  await click("#zoomReset");
  await click("#inkBack");
  await click("#inkBack");
  assert.deepEqual(await neighbor.boundingBox(), before);
  await click("#zoomIn");
  assert.equal(await checkGeometry(), 1.25);
  await click("#zoomReset");
  await click("#zoomOut");
  assert.equal(await checkGeometry(), 0.75);
  await click("#zoomReset");
  const pinch = async (start, end) => {
    const points = (distance) =>
      [0, 1].map((i) => ({
        x: 512 + (i ? 1 : -1) * distance,
        y: 470,
        id: 20 + i,
      }));
    await stylus.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: points(start),
    });
    for (let i = 1; i <= 6; i++)
      await stylus.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: points(start + ((end - start) * i) / 6),
      });
    await stylus.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  };
  await pinch(60, 120);
  assert(Math.abs((await checkGeometry()) - 2) < 0.05);
  await capture("zoomed");
  // Draw while magnified. The temporary stroke has to track the tip, without
  // doubling the zoom factor or dropping the horizontal pan offset.
  const enlarged = await page
    .locator(".token")
    .filter({ hasText: /^library/ })
    .first()
    .boundingBox();
  const px = enlarged.x + 12,
    py = enlarged.y + 30;
  await page.mouse.move(px, py);
  await page.mouse.down();
  await page.mouse.move(px + 30, py + 24, { steps: 5 });
  const drawn = await page.locator(".writing path").boundingBox();
  assert(
    Math.abs(drawn.x - px) < 3 && Math.abs(drawn.y - py) < 3,
    "tip must track zoomed ink",
  );
  await page.mouse.up();
  await click("#inkBack");
  await pinch(120, 60);
  assert(Math.abs((await checkGeometry()) - 1) < 0.05);
  await click("#zoomReset");
  await click("#inkBack");
  // Pull the margin into view, then write past the last word without moving it.
  const pan = async (from, to) => {
    await stylus.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: from, y: 460 }],
    });
    await stylus.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: to, y: 460 }],
    });
    await stylus.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  };
  await pan(710, 520);
  assert.equal(await page.locator("#annotation").isVisible(), false);
  const pageView = page.locator("#pageView");
  assert.equal(
    await pageView.evaluate((node) => getComputedStyle(node).scrollbarWidth),
    "none",
  );
  assert(await pageView.evaluate((node) => node.scrollLeft > 130));
  const last = page
    .locator(".token")
    .filter({ hasText: /^shelves$/ })
    .first();
  const beforeMargin = await last.boundingBox();
  const x = beforeMargin.x + 10,
    y = beforeMargin.y + 18;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 158, y + 18, { steps: 15 });
  await page.mouse.up();
  await visible(".token:has-text('shelves') .originalInk path");
  assert.deepEqual(await last.boundingBox(), beforeMargin);
  const overflow = await page.locator(".originalInk path").boundingBox();
  assert(overflow.width > 150 && overflow.x + overflow.width < 860);
  await capture("long");
  await click("#inkBack");
  await click("#zoomReset");
  assert.equal(await page.locator(".gloss").count(), 1);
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
  assert.equal(
    await page.locator(".wordRow .sentence").textContent(),
    "At the back of a small town library, a wooden box sits between two shelves.",
  );
  assert.equal(await page.locator(".wordRow mark").textContent(), "library");
  await click(".articleLink");
  await click("#edit");
  await page.fill("#url", "https://example.org/story");
  await page.fill(
    "#content",
    "New start. " + (await page.inputValue("#content")),
  );
  await click("#save");
  assert.equal(await page.locator(".gloss").count(), 2);
  await click("#articleNotes");
  assert.equal(
    await page.locator("a.articleLink").first().getAttribute("href"),
    "https://example.org/story",
  );
  await click("#wordsPanel .close");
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
  await other.click("#typeMode");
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

test("sync ink, reading progress, notes, drafts and deletions between devices", async (t) => {
  const port = await import("node:net").then(async (net) => {
    const s = net.createServer().listen(0, "127.0.0.1");
    await once(s, "listening");
    const n = s.address().port;
    s.close();
    return n;
  });
  const origin = "http://127.0.0.1:" + port;
  const requests = [];
  let emailCode;
  const server = createApp(origin, undefined, {
    sendCode: async (_, code) => {
      emailCode = code;
    },
    recognize: async (strokes) => {
      requests.push(strokes);
      return "küçük";
    },
  });
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const tablet = await browser.newPage({
    viewport: { width: 820, height: 1050 },
    hasTouch: true,
  });
  const pc = await browser.newPage({ viewport: { width: 1240, height: 850 } });
  const errors = [];
  for (const page of [tablet, pc]) {
    page.setDefaultTimeout(10000);
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("response", (response) => {
      if (response.status() >= 400)
        errors.push([response.url(), response.status()]);
    });
    await page.goto(origin);
    await page.waitForSelector("#recent button");
  }
  const signIn = async (page, register = false) => {
    await page.click("#accountButton");
    if (register) {
      await page.click("#toggleAuth");
      await page.fill("#authEmail", "test.reader@example.org");
      await page.click("#authSubmit");
      await page.waitForSelector("#authCode");
      assert.match(emailCode, /^[0-9]{8}$/);
      await page.fill("#authCode", emailCode);
    }
    await page.fill("#authName", "test_reader");
    await page.fill("#authPassword", "test-only-pass-123456");
    await page.click("#authSubmit");
    await page.locator('#accountButton[aria-label="Account"]').waitFor();
    await page.waitForFunction(
      () => document.getElementById("syncLabel").textContent === "Synced",
    );
  };
  await tablet.click("#recent button");
  await tablet
    .locator(".token")
    .filter({ hasText: /^library$/ })
    .first()
    .click();
  await tablet.fill("#meaning", "kütüphane");
  await tablet.keyboard.press("Enter");
  await signIn(tablet, true);
  await signIn(pc);
  await pc.click("#recent button:has-text('Continue reading')");
  assert.equal(await pc.locator(".gloss").textContent(), "kütüphane");
  await tablet.click("#accountButton");
  await tablet.check("#recognition");
  await tablet.click("#accountPanel .close");
  await tablet.click("#recent button:has-text('Continue reading')");
  await tablet.click("#penMode");
  const word = tablet
    .locator(".token")
    .filter({ hasText: /^small$/ })
    .first();
  await word.evaluate((node) => node.scrollIntoView({ block: "center" }));
  const bounds = await word.boundingBox();
  await tablet.mouse.move(bounds.x + 4, bounds.y + 15);
  await tablet.mouse.down();
  await tablet.mouse.move(bounds.x + 30, bounds.y + 35, { steps: 8 });
  await tablet.mouse.up();
  await pc.waitForSelector(".gloss:has-text('küçük')");
  assert.equal(requests.length, 1);
  assert.equal(await pc.locator(".gloss svg").count(), 1);
  await pc
    .locator(".token")
    .filter({ hasText: /^small/ })
    .first()
    .click();
  await pc.click("#removeNote");
  await tablet.waitForSelector(".gloss svg", { state: "detached" });
  await tablet.context().setOffline(true);
  await tablet.click("#typeMode");
  await tablet
    .locator(".token")
    .filter({ hasText: /^town$/ })
    .first()
    .click();
  await tablet.fill("#meaning", "kasaba");
  await tablet.keyboard.press("Enter");
  await tablet.waitForFunction(() =>
    document.getElementById("syncInfo").textContent.includes("Offline"),
  );
  await tablet.context().setOffline(false);
  await pc.waitForSelector(".gloss:has-text('kasaba')");
  await tablet.click("#add");
  await tablet.fill("#content", "My unfinished study");
  await pc.click("#choose");
  await pc.click("#recent button:has-text('Resume draft')");
  assert.equal(await pc.inputValue("#content"), "My unfinished study");
  await pc.fill(
    "#content",
    Array.from(
      { length: 145 },
      (_, i) => "A chapter for testing position " + i + ".",
    ).join("\n\n"),
  );
  await pc.click("#save");
  await pc
    .locator("#body p")
    .nth(82)
    .evaluate((node) => node.scrollIntoView());
  await tablet.click("#editor .close");
  await tablet.click("#choose");
  await tablet.click("#recent button:has-text('A chapter')");
  const box = await tablet.locator("#body p").nth(82).boundingBox();
  assert(box.y < 260 && box.y > -100, "synced reading position " + box.y);
  await pc.click("#accountButton");
  await pc.click("#logout");
  await pc.waitForSelector("#recent button:has-text('Try the editor')");
  assert.equal(await pc.locator("#count").textContent(), "0");
  assert.deepEqual(errors, []);
});
