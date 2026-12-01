// Probe for #259: what the platform does with nested auto popovers. Reports through a failing row.
import { expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { browserName } from "../__tests__/engine.js";

const lines: string[] = [];
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function scene(innerKind = "auto", outerKind = "auto") {
  const host = document.createElement("div");
  host.innerHTML = `
    <button id="inv">open</button>
    <div id="outer" popover="${outerKind}"><button id="ob">outer button</button>
      <div id="wrap"><button id="it">inner trigger</button>
      <div id="inner" popover="${innerKind}"><button id="ib">inner button</button></div></div>
    </div>`;
  document.body.append(host);
  const $ = (id: string) => host.querySelector<HTMLElement>(`#${id}`)!;
  const log: string[] = [];
  for (const id of ["outer", "inner"]) {
    for (const type of ["beforetoggle", "toggle"]) {
      $(id).addEventListener(type, (e) => {
        const t = e as ToggleEvent;
        if (e.target === $(id)) log.push(`${id}.${type}(${t.oldState}>${t.newState})`);
      });
    }
  }
  return { host, $, log };
}
const open = (e: Element) => e.matches(":popover-open");
const activeName = () => document.activeElement?.id || document.activeElement?.tagName;

it("A1 outer.hidePopover() hides the nested auto popover first, with events", async () => {
  const { host, $, log } = scene();
  $("outer").showPopover({ source: $("inv") } as never);
  $("inner").showPopover({ source: $("it") } as never);
  await sleep(20);
  log.length = 0;
  $("outer").hidePopover();
  const sync = [...log];
  const innerAfter = open($("inner"));
  await sleep(20);
  lines.push(`A1 sync=[${sync}] innerOpenAfter=${innerAfter} all=[${log}]`);
  host.remove();
});

it("A2 step out first, then outer hide: focus restore", async () => {
  for (const stepFirst of [false, true]) {
    const { host, $, log } = scene();
    $("inv").focus();
    $("outer").showPopover({ source: $("inv") } as never);
    $("inner").showPopover({ source: $("it") } as never);
    $("ib").focus();
    await sleep(20);
    log.length = 0;
    if (stepFirst) $("inner").hidePopover();
    const mid = activeName();
    $("outer").hidePopover();
    const active = activeName();
    await sleep(20);
    lines.push(
      `A2 stepFirst=${stepFirst} mid=${mid} activeAfter=${active} later=${activeName()} log=[${log}]`,
    );
    host.remove();
  }
});

it("A3 a popover inside a display:none wrapper stays open and takes Escape", async () => {
  const { host, $, log } = scene();
  $("outer").showPopover({ source: $("inv") } as never);
  $("inner").showPopover({ source: $("it") } as never);
  await sleep(20);
  $("wrap").style.setProperty("display", "none", "important");
  await sleep(50);
  log.length = 0;
  const still = open($("inner"));
  const rect = $("inner").getBoundingClientRect().width;
  await userEvent.keyboard("{Escape}");
  await sleep(50);
  lines.push(
    `A3 innerOpenWhileHidden=${still} width=${rect} afterEscape inner=${open($("inner"))} outer=${open($("outer"))} log=[${log}]`,
  );
  if (!open($("outer"))) $("outer").showPopover({ source: $("inv") } as never);
  if (!open($("inner"))) $("inner").showPopover({ source: $("it") } as never);
  await sleep(20);
  log.length = 0;
  await userEvent.click($("ob"));
  await sleep(50);
  lines.push(
    `A3b click in outer: inner=${open($("inner"))} outer=${open($("outer"))} log=[${log}]`,
  );
  host.remove();
});

it("A4 a manual popover inside an auto one is not hidden by the outer hide", async () => {
  const { host, $, log } = scene("manual");
  $("outer").showPopover();
  $("inner").showPopover();
  await sleep(20);
  log.length = 0;
  $("outer").hidePopover();
  await sleep(20);
  lines.push(`A4 manual inner open after outer hide=${open($("inner"))} log=[${log}]`);
  $("inner").hidePopover();
  host.remove();
});

it("A5 outside press closes the stack, inner first", async () => {
  const { host, $, log } = scene();
  const outside = document.createElement("button");
  outside.textContent = "outside";
  outside.style.cssText = "position:fixed;right:0;bottom:0";
  host.append(outside);
  $("outer").showPopover({ source: $("inv") } as never);
  $("inner").showPopover({ source: $("it") } as never);
  await sleep(20);
  log.length = 0;
  await userEvent.click(outside);
  await sleep(50);
  lines.push(`A5 outside click log=[${log}]`);
  host.remove();
});

it("A6 the outer's beforetoggle comes after the nested hide (no interception point)", async () => {
  const { host, $ } = scene();
  $("outer").showPopover();
  $("inner").showPopover({ source: $("it") } as never);
  await sleep(20);
  let innerOpenAtOuterBefore: boolean | null = null;
  $("outer").addEventListener("beforetoggle", (e) => {
    if (e.target === $("outer")) innerOpenAtOuterBefore = open($("inner"));
  });
  $("outer").hidePopover();
  lines.push(`A6 innerOpenAtOuterBeforetoggle=${innerOpenAtOuterBefore}`);
  host.remove();
});

it("A7 dialog.close() with nested popover and nested dialog", async () => {
  const host = document.createElement("div");
  host.innerHTML = `<dialog id="d"><div id="p" popover>p</div><dialog id="n">n</dialog></dialog>`;
  document.body.append(host);
  const d = host.querySelector<HTMLDialogElement>("#d")!;
  const p = host.querySelector<HTMLElement>("#p")!;
  const n = host.querySelector<HTMLDialogElement>("#n")!;
  d.showModal();
  p.showPopover();
  n.show();
  d.close();
  lines.push(`A7 after dialog.close(): popover open=${open(p)} nested dialog open=${n.open}`);
  p.hidePopover();
  n.close();
  host.remove();
});

it("A8 the keyboard press on the outer invoker while the inner is open", async () => {
  // A pointer press on the outer invoker: is it a light dismiss of the inner?
  const { host, $, log } = scene();
  $("inv").setAttribute("popovertarget", "outer");
  $("inv").addEventListener("click", (e) => e.preventDefault());
  $("outer").showPopover({ source: $("inv") } as never);
  $("inner").showPopover({ source: $("it") } as never);
  await sleep(20);
  log.length = 0;
  await userEvent.click($("inv"));
  await sleep(50);
  lines.push(
    `A8 pointer click on outer invoker (click prevented): inner=${open($("inner"))} outer=${open($("outer"))} log=[${log}]`,
  );
  host.remove();
});

it("A9 show() of an inert non-modal dialog: where focus goes", async () => {
  const host = document.createElement("div");
  host.innerHTML = `<button id="o">outside</button><dialog id="d"><button>in</button></dialog>`;
  document.body.append(host);
  const d = host.querySelector<HTMLDialogElement>("#d")!;
  const o = host.querySelector<HTMLElement>("#o")!;
  o.focus();
  let blurs = 0;
  o.addEventListener("blur", () => blurs++);
  d.setAttribute("inert", "");
  d.show();
  d.removeAttribute("inert");
  lines.push(`A9 inert dialog.show(): active=${activeName()} blurs=${blurs}`);
  d.close();
  o.focus();
  blurs = 0;
  d.setAttribute("inert", "");
  d.showModal();
  d.removeAttribute("inert");
  lines.push(`A9b inert dialog.showModal(): active=${activeName()} blurs=${blurs}`);
  d.close();
  host.remove();
});

it("A10 a popover inside a <details> that closes, and inside hidden=until-found", async () => {
  for (const kind of ["details", "until-found"]) {
    const host = document.createElement("div");
    host.innerHTML =
      kind === "details"
        ? `<details open id="box"><summary>s</summary><div><div id="p" popover>popover text</div></div></details>`
        : `<div id="box"><div id="p" popover>popover text</div></div>`;
    document.body.append(host);
    const box = host.querySelector<HTMLElement>("#box")!;
    const p = host.querySelector<HTMLElement>("#p")!;
    p.showPopover();
    await sleep(30);
    const wBefore = p.getBoundingClientRect().width;
    let toggles = 0;
    p.addEventListener("toggle", () => toggles++);
    if (kind === "details") (box as HTMLDetailsElement).open = false;
    else box.setAttribute("hidden", "until-found");
    await sleep(50);
    const rect = p.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const visible = p.checkVisibility?.({ contentVisibilityAuto: true } as never);
    const state = `open=${open(p)} width=${wBefore}->${rect.width} hitIsPopover=${hit === p} checkVisibility=${visible} toggles=${toggles}`;
    await userEvent.keyboard("{Escape}");
    await sleep(50);
    lines.push(`A10 ${kind}: ${state} | after Escape open=${open(p)} toggles=${toggles}`);
    host.remove();
  }
});

it(`report ${browserName}`, () => {
  expect(lines.join("\n")).toBe("");
});
