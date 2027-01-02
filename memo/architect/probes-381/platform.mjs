// #381 platform probe. Run from packages/ui (so `playwright` resolves):
//   PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 node ../../memo/architect/probes-381/platform.mjs
// Prints one JSON object per engine. Nothing here touches the library.
import { createServer } from "node:http";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(join(process.cwd(), "package.json"));
const { chromium, firefox, webkit } = require("playwright");

const dir = mkdtempSync(join(tmpdir(), "probe-381-"));
const fileA = join(dir, "a.txt");
const fileB = join(dir, "b.png");
writeFileSync(fileA, "hello a");
writeFileSync(fileB, Buffer.from("89504e470d0a1a0a", "hex"));
const folder = join(dir, "folder");
mkdirSync(join(folder, "sub"), { recursive: true });
writeFileSync(join(folder, "one.txt"), "1");
writeFileSync(join(folder, "sub", "two.txt"), "2");
writeFileSync(join(folder, ".DS_Store"), "x");

const page = (body) => `<!doctype html><meta charset="utf-8"><title>probe</title><body>${body}</body>`;

const server = createServer((req, res) => {
  if (req.url === "/upload") {
    // Read slowly, so that progress events are spread out.
    let received = 0;
    req.on("data", (chunk) => {
      received += chunk.length;
      req.pause();
      setTimeout(() => req.resume(), 15);
    });
    req.on("end", () => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ received }));
    });
    req.on("error", () => {});
    return;
  }
  res.writeHead(200, { "content-type": "text/html" });
  if (req.url.startsWith("/form")) {
    res.end(
      page(`
      <form id="f" action="/submitted">
        <label id="l" style="display:inline-block;padding:20px;background:#ddd">Choose files
          <input id="i" type="file" name="files" multiple required
            style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap">
        </label>
        <input id="t" name="t" value="x">
        <button id="s">Send</button>
      </form>
      <div id="zone" style="width:300px;height:200px;background:#eee">zone</div>
      <div id="outside" style="width:300px;height:200px;background:#fee">outside</div>`),
    );
    return;
  }
  if (req.url.startsWith("/open")) {
    // No `required`, so that an implicit submission is visible as a navigation.
    res.end(
      page(`
      <form id="f" action="/submitted">
        <label id="wrap" style="display:inline-block;padding:20px;background:#ddd">Wrapping label
          <input id="i1" type="file" name="one"
            style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap">
        </label>
        <label id="for" for="i2" style="display:inline-block;padding:20px;background:#dde">Label for</label>
        <input id="i2" type="file" name="two" hidden>
        <button type="button" id="click" onclick="document.getElementById('i2').click()">click()</button>
        <button type="button" id="picker" onclick="document.getElementById('i2').showPicker()">showPicker()</button>
        <input id="visible" type="file" name="three" multiple>
        <button id="s">Send</button>
      </form>`),
    );
    return;
  }
  res.end(page("submitted"));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;

async function run(name, type) {
  const out = { engine: name };
  const browser = await type.launch();
  out.version = browser.version();
  const context = await browser.newContext();
  const p = await context.newPage();
  const step = async (key, fn) => {
    try {
      out[key] = await fn();
    } catch (error) {
      out[key] = `ERROR ${String(error).slice(0, 160)}`;
    }
  };

  await p.goto(`${origin}/form`);

  // 1. Feature checks.
  await step("features", () =>
    p.evaluate(() => {
      let duplexRead = false;
      let streamBody = false;
      try {
        const request = new Request("/upload", {
          method: "POST",
          body: new ReadableStream(),
          get duplex() {
            duplexRead = true;
            return "half";
          },
        });
        streamBody = !request.headers.has("content-type");
      } catch {
        streamBody = false;
      }
      return {
        requestStream: duplexRead && streamBody,
        webkitGetAsEntry: "webkitGetAsEntry" in DataTransferItem.prototype,
        getAsFileSystemHandle: "getAsFileSystemHandle" in DataTransferItem.prototype,
        webkitdirectory: "webkitdirectory" in HTMLInputElement.prototype,
        capture: "capture" in HTMLInputElement.prototype,
        showPicker: "showPicker" in HTMLInputElement.prototype,
        showOpenFilePicker: "showOpenFilePicker" in window,
        ariaNotify: "ariaNotify" in Element.prototype,
        dataTransferConstructor: (() => {
          try {
            new DataTransfer();
            return true;
          } catch {
            return false;
          }
        })(),
        fetchObserver: "FetchObserver" in window || "FetchMonitor" in window,
      };
    }),
  );

  // 2. Writing `input.files`: does it work, what fires, what the form and validity see.
  await step("assignFiles", () =>
    p.evaluate(() => {
      const input = document.getElementById("i");
      const form = document.getElementById("f");
      const events = [];
      for (const type of ["input", "change"]) form.addEventListener(type, (e) => events.push(e.type));
      const before = { missing: input.validity.valueMissing, count: input.files.length };
      const dt = new DataTransfer();
      dt.items.add(new File(["aaaa"], "a.txt", { type: "text/plain", lastModified: 1 }));
      dt.items.add(new File(["bb"], "b.png", { type: "image/png", lastModified: 2 }));
      input.files = dt.files;
      const sameList = input.files === dt.files;
      const after = {
        missing: input.validity.valueMissing,
        count: input.files.length,
        names: [...input.files].map((f) => f.name),
        value: input.value,
        formData: new FormData(form).getAll("files").map((f) => `${f.name}:${f.size}:${f.type}`),
        userInvalid: input.matches(":user-invalid"),
      };
      // Remove one: write a shorter list.
      const dt2 = new DataTransfer();
      dt2.items.add(input.files[1]);
      input.files = dt2.files;
      const removed = { names: [...input.files].map((f) => f.name) };
      // Empty list.
      input.files = new DataTransfer().files;
      const emptied = { count: input.files.length, missing: input.validity.valueMissing };
      input.files = dt.files;
      form.reset();
      const reset = { count: input.files.length, missing: input.validity.valueMissing };
      return { before, after, sameList, removed, emptied, reset, events };
    }),
  );

  // 3. Opening the picker: label click, and the keyboard on the visually hidden input.
  const chooserAfter = async (act) => {
    const waiting = p.waitForEvent("filechooser", { timeout: 1500 }).then(
      (chooser) => ({ opened: true, multiple: chooser.isMultiple() }),
      () => ({ opened: false }),
    );
    await act();
    const result = await waiting;
    result.url = p.url().replace(origin, "");
    return result;
  };
  await step("labelClick", () => chooserAfter(() => p.click("#l")));
  await step("enterOnInput", async () => {
    await p.focus("#i");
    return chooserAfter(() => p.keyboard.press("Enter"));
  });
  await p.goto(`${origin}/form`);
  await step("spaceOnInput", async () => {
    await p.focus("#i");
    return chooserAfter(() => p.keyboard.press("Space"));
  });
  for (const [key, act] of [
    ["open:wrappingLabelClick", () => p.click("#wrap")],
    ["open:labelForHiddenInput", () => p.click("#for")],
    ["open:buttonClick()", () => p.click("#click")],
    ["open:buttonShowPicker()", () => p.click("#picker")],
    ["open:enterOnHiddenInput", async () => (await p.focus("#i1"), p.keyboard.press("Enter"))],
    ["open:spaceOnHiddenInput", async () => (await p.focus("#i1"), p.keyboard.press("Space"))],
    [
      "open:clickPreventedOnInput",
      async () => {
        await p.evaluate(() => document.getElementById("i1").addEventListener("click", (e) => e.preventDefault()));
        await p.click("#wrap");
      },
    ],
    [
      "open:enterWhenClickPrevented",
      async () => {
        await p.evaluate(() => document.getElementById("i1").addEventListener("click", (e) => e.preventDefault()));
        await p.focus("#i1");
        await p.keyboard.press("Enter");
      },
    ],
    ["open:enterOnVisibleInput", async () => (await p.focus("#visible"), p.keyboard.press("Enter"))],
  ]) {
    await step(key, async () => {
      await p.goto(`${origin}/open`);
      return chooserAfter(act);
    });
  }
  await step("tabReachesInput", async () => {
    await p.goto(`${origin}/form`);
    await p.keyboard.press("Tab");
    return p.evaluate(() => ({ active: document.activeElement?.id, focusVisible: document.activeElement?.matches(":focus-visible") }));
  });

  // 4. A real pick, then a second pick with the library's "add" rule.
  await step("pickThenAdd", async () => {
    await p.goto(`${origin}/form`);
    await p.evaluate(() => {
      window.log = [];
      const input = document.getElementById("i");
      input.addEventListener("change", () => {
        window.log.push(`change:${[...input.files].map((f) => f.name).join(",")}`);
      });
      input.addEventListener("cancel", () => window.log.push("cancel"));
    });
    const [c1] = await Promise.all([p.waitForEvent("filechooser"), p.click("#l")]);
    await c1.setFiles([process.env.PROBE_A]);
    // The "add" rule: keep what was there, append the pick.
    await p.evaluate(() => {
      const input = document.getElementById("i");
      window.kept = [...input.files];
    });
    const [c2] = await Promise.all([p.waitForEvent("filechooser"), p.click("#l")]);
    await c2.setFiles([process.env.PROBE_B]);
    return p.evaluate(() => {
      const input = document.getElementById("i");
      const dt = new DataTransfer();
      for (const f of [...window.kept, ...input.files]) dt.items.add(f);
      input.files = dt.files;
      return {
        log: window.log,
        names: [...input.files].map((f) => f.name),
        formData: new FormData(document.getElementById("f")).getAll("files").map((f) => `${f.name}:${f.size}`),
        missing: input.validity.valueMissing,
      };
    });
  });

  // 5. Upload progress: XHR events, and abort on both clients.
  await step("xhrProgress", () =>
    p.evaluate(
      () =>
        new Promise((resolve) => {
          const xhr = new XMLHttpRequest();
          const blob = new Blob([new Uint8Array(8 * 1024 * 1024)]);
          const seen = [];
          xhr.upload.onprogress = (e) => seen.push(e.loaded / e.total);
          xhr.onload = () =>
            resolve({ events: seen.length, first: seen[0], last: seen.at(-1), computable: true, status: xhr.status });
          xhr.onerror = () => resolve({ error: true, events: seen.length });
          xhr.open("POST", "/upload");
          xhr.send(blob);
        }),
    ),
  );
  await step("abort", () =>
    p.evaluate(async () => {
      const blob = new Blob([new Uint8Array(8 * 1024 * 1024)]);
      const controller = new AbortController();
      const fetching = fetch("/upload", { method: "POST", body: blob, signal: controller.signal }).then(
        () => "resolved",
        (e) => e.name,
      );
      setTimeout(() => controller.abort(), 50);
      const fetchResult = await fetching;
      const xhrResult = await new Promise((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.onabort = () => resolve("abort event");
        xhr.onload = () => resolve("load");
        xhr.open("POST", "/upload");
        xhr.send(blob);
        setTimeout(() => xhr.abort(), 50);
      });
      return { fetch: fetchResult, xhr: xhrResult };
    }),
  );

  // 6. A synthetic drop and paste (what a library handler would read from a script-made DataTransfer).
  await step("syntheticDrop", () =>
    p.evaluate(() => {
      const zone = document.getElementById("zone");
      let seen;
      zone.addEventListener("drop", (e) => {
        e.preventDefault();
        const item = e.dataTransfer.items[0];
        seen = {
          types: [...e.dataTransfer.types],
          files: e.dataTransfer.files.length,
          kind: item?.kind,
          entry: item?.webkitGetAsEntry ? String(item.webkitGetAsEntry()) : "n/a",
        };
      });
      const dt = new DataTransfer();
      dt.items.add(new File(["x"], "x.txt", { type: "text/plain" }));
      zone.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
      return seen;
    }),
  );

  // 7. A real paste of an image from the clipboard (needs clipboard permission).
  await step("realPaste", async () => {
    try {
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
    } catch (error) {
      out.pastePermission = String(error).slice(0, 80);
    }
    await p.goto(`${origin}/form`);
    await p.evaluate(() => {
      window.pasted = null;
      document.addEventListener("paste", (e) => {
        window.pasted = {
          target: e.target.id || e.target.tagName,
          types: [...e.clipboardData.types],
          files: [...e.clipboardData.files].map((f) => `${f.name}:${f.type}:${f.size > 0}`),
        };
      });
    });
    await p.click("#t");
    const wrote = await p.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 4;
      const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        return true;
      } catch (error) {
        return String(error).slice(0, 100);
      }
    });
    await p.keyboard.press(process.platform === "darwin" ? "Meta+V" : "Control+V");
    await p.waitForTimeout(300);
    return { wrote, pasted: await p.evaluate(() => window.pasted) };
  });

  // 8. Chromium only: real file drags through CDP.
  if (name === "chromium") {
    const cdp = await context.newCDPSession(p);
    const drag = async (selector, files, { prevent } = {}) => {
      await p.goto(`${origin}/form`);
      await p.evaluate((prevent) => {
        window.log = [];
        const zone = document.getElementById("zone");
        zone.addEventListener("dragover", (e) => e.preventDefault());
        zone.addEventListener("drop", async (e) => {
          e.preventDefault();
          const items = [...e.dataTransfer.items];
          const entries = items.map((item) => item.webkitGetAsEntry());
          window.log.push({
            where: "zone",
            files: [...e.dataTransfer.files].map((f) => `${f.name}:${f.size}:${f.type || "-"}`),
            entries: entries.map((en) => (en ? `${en.name}:${en.isDirectory ? "dir" : "file"}` : "null")),
          });
          const walk = async (entry, path) => {
            if (entry.isFile) return [path + entry.name];
            const reader = entry.createReader();
            const all = [];
            for (;;) {
              const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
              if (batch.length === 0) break;
              for (const child of batch) all.push(...(await walk(child, `${path}${entry.name}/`)));
            }
            return all;
          };
          const walked = [];
          for (const en of entries) if (en) walked.push(...(await walk(en, "")));
          window.log.push({ walked });
        });
        const input = document.getElementById("i");
        input.addEventListener("change", () =>
          window.log.push({ where: "input change", names: [...input.files].map((f) => f.name) }),
        );
        if (prevent) {
          for (const type of ["dragover", "drop"])
            document.addEventListener(type, (e) => {
              if (e.defaultPrevented || !e.dataTransfer?.types.includes("Files")) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "none";
              if (type === "drop") window.log.push({ where: "document: cancelled" });
            });
        }
      }, prevent);
      const box = await p.locator(selector).boundingBox();
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      const data = { items: [], files, dragOperationsMask: 1 };
      for (const type of ["dragEnter", "dragOver", "drop"]) {
        await cdp.send("Input.dispatchDragEvent", { type, x, y, data }).catch((e) => {
          out.cdpError = String(e).slice(0, 120);
        });
      }
      await p.waitForTimeout(500);
      let log;
      try {
        log = await p.evaluate(() => window.log);
      } catch {
        log = "page gone";
      }
      return { url: p.url().replace(origin, "").slice(0, 60), log };
    };
    await step("dropOnVisibleInput", async () => {
      await p.goto(`${origin}/open`);
      await p.evaluate(() => {
        window.log = [];
        const input = document.getElementById("visible");
        input.addEventListener("change", () => window.log.push([...input.files].map((f) => f.name)));
      });
      const box = await p.locator("#visible").boundingBox();
      const data = { items: [], files: [fileA, fileB], dragOperationsMask: 1 };
      for (const type of ["dragEnter", "dragOver", "drop"])
        await cdp.send("Input.dispatchDragEvent", { type, x: box.x + 20, y: box.y + box.height / 2, data });
      await p.waitForTimeout(300);
      return { url: p.url().replace(origin, ""), log: await p.evaluate(() => window.log) };
    });
    await step("dropOnZone", () => drag("#zone", [fileA, fileB]));
    await step("dropFolderOnZone", () => drag("#zone", [folder, fileA]));
    await step("dropOutside", () => drag("#outside", [fileA]));
    await step("dropOutsidePrevented", () => drag("#outside", [fileA], { prevent: true }));
    await step("dropOnLabelOfInput", () => drag("#l", [fileA, fileB]));
    await step("dropOnLabelPrevented", () => drag("#l", [fileA, fileB], { prevent: true }));
  }

  await browser.close();
  return out;
}

process.env.PROBE_A = fileA;
process.env.PROBE_B = fileB;
const engines = { chromium, firefox, webkit };
const only = process.argv[2];
for (const [name, type] of Object.entries(engines)) {
  if (only && only !== name) continue;
  try {
    console.log(JSON.stringify(await run(name, type), null, 1));
  } catch (error) {
    console.log(JSON.stringify({ engine: name, failed: String(error).slice(0, 300) }));
  }
}
server.close();
process.exit(0);
