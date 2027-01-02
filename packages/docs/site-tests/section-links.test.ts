/// <reference types="node" />
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { chromium, firefox, webkit, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Links to a section (`/components/menu#close-after-work`) on the built site, in real browsers.
// Needs a build (`dist/public`). Engines: FUNSTACK_BROWSERS, all in CI, else the installed ones.

const SITE = fileURLToPath(new URL("../dist/public", import.meta.url));
const PAGE = "/components/menu";
const PAGE_TITLE = "Menu";
const SECTION = "close-after-work";
const OTHER_PAGE = "/components/button";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
};

/** Serves the build like the production worker: `/why` is `why.html`. */
function serveSite(): Server {
  return createServer(async (request, response) => {
    let file = new URL(request.url ?? "/", "http://localhost").pathname;
    if (file === "/") file = "/index.html";
    if (path.extname(file) === "") file += ".html";
    // The page's payload arrives after hydration has begun, as on a real network.
    if (file.startsWith("/funstack__/")) await sleep(150);
    try {
      const body = await readFile(path.join(SITE, file));
      const type = TYPES[path.extname(file)] ?? "application/octet-stream";
      response.writeHead(200, { "content-type": type }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
}

/** As in packages/ui/vitest.config.ts: downloaded, and its system libraries are there. */
function isInstalled(executable: string): boolean {
  if (!existsSync(executable)) return false;
  if (process.platform !== "linux") return true;
  for (let dir = path.dirname(executable); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    if (existsSync(path.join(dir, "INSTALLATION_COMPLETE"))) {
      return existsSync(path.join(dir, "DEPENDENCIES_VALIDATED"));
    }
  }
  return true;
}

const engines = { chromium, firefox, webkit };
const requested = process.env["FUNSTACK_BROWSERS"]?.split(",").map((name) => name.trim());
const selected = Object.entries(engines).filter(([name, engine]) =>
  requested
    ? requested.includes(name)
    : process.env["CI"] || name === "chromium" || isInstalled(engine.executablePath()),
);

let server: Server;
let origin: string;
beforeAll(async () => {
  server = serveSite();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
});

it("has an engine to test", () => {
  expect(selected).not.toEqual([]);
});

describe.each(selected)("section links in %s", (_name, engine) => {
  let browser: Browser;
  beforeAll(async () => {
    browser = await engine.launch();
  });
  afterAll(() => browser?.close());

  async function withPage(run: (page: Page) => Promise<void>) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    try {
      await run(page);
    } finally {
      await page.close();
    }
  }

  /** Hydrated, with the page's own payload, and no longer scrolling. */
  async function settled(page: Page): Promise<number> {
    await page.waitForLoadState("networkidle");
    let last = -1;
    for (let still = 0, i = 0; still < 5 && i < 100; i++) {
      const y = await page.evaluate(() => window.scrollY);
      still = y === last ? still + 1 : 0;
      last = y;
      await sleep(100);
    }
    return last;
  }

  /** The section starts right below the sticky header. */
  async function expectAtSection(page: Page) {
    await settled(page);
    const gap = await page.evaluate((id) => {
      const section = document.getElementById(id);
      const header = document.querySelector(".header");
      if (!section || !header) return null;
      return section.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
    }, SECTION);
    expect(gap).not.toBeNull();
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(40);
  }

  /** Clicks a link to `href`, from 1500 px down the page. Returns where the page was left. */
  async function follow(page: Page, href: string): Promise<number> {
    await page.evaluate(() => window.scrollTo({ top: 1500, behavior: "instant" }));
    const y = await settled(page);
    await page.evaluate((to) => {
      const link = document.createElement("a");
      link.href = to;
      document.querySelector(".header")!.append(link);
      link.click();
      link.remove();
    }, href);
    await page.waitForURL(origin + href);
    return y;
  }

  it("scrolls to the section on load and on reload", () =>
    withPage(async (page) => {
      await page.goto(`${origin}${PAGE}#${SECTION}`);
      await expectAtSection(page);
      await page.reload();
      await expectAtSection(page);
    }));

  it("keeps the prerendered page when it hydrates", () =>
    withPage(async (page) => {
      await page.addInitScript((id) => {
        // Not every mutation: only whether the section of the HTML is ever taken out.
        new MutationObserver((records) => {
          for (const node of records.flatMap((record) => [...record.removedNodes])) {
            if (node instanceof Element && (node.id === id || node.querySelector(`#${id}`))) {
              document.documentElement.dataset["pageRemoved"] = "";
            }
          }
        }).observe(document, { childList: true, subtree: true });
      }, SECTION);
      await page.goto(origin + PAGE);
      await settled(page);
      expect(await page.locator(`#${SECTION}`).count()).toBe(1);
      expect(await page.locator("html[data-page-removed]").count()).toBe(0);
    }));

  it("scrolls to the section from another page, and back and forward", () =>
    withPage(async (page) => {
      await page.goto(origin + OTHER_PAGE);
      await settled(page);
      const left = await follow(page, `${PAGE}#${SECTION}`);
      await expectAtSection(page);
      await page.goBack();
      await page.waitForURL(origin + OTHER_PAGE);
      expect(Math.abs((await settled(page)) - left)).toBeLessThan(5);
      await page.goForward();
      await page.waitForURL(`${origin}${PAGE}#${SECTION}`);
      await expectAtSection(page);
    }));

  it("starts at the top of another page for a link without a section", () =>
    withPage(async (page) => {
      await page.goto(origin + OTHER_PAGE);
      await settled(page);
      // The URL changes before the page does. Read in the first frame that shows the new page, and
      // only once: a scroll that comes later than the page is a fault. Watched from before the click.
      await page.evaluate((title) => {
        const onFrame = () => {
          if (document.querySelector(".docs-content h2")?.textContent === title) {
            document.documentElement.dataset["firstScroll"] = String(window.scrollY);
          } else {
            requestAnimationFrame(onFrame);
          }
        };
        requestAnimationFrame(onFrame);
      }, PAGE_TITLE);
      await follow(page, PAGE);
      await page.waitForSelector("html[data-first-scroll]");
      expect(await page.getAttribute("html", "data-first-scroll")).toBe("0");
      expect(await settled(page)).toBe(0);
    }));
});
