// Nothing in hidden content speaks (conventions 8, `announce()`); what is on screen does.
import { render } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, onTestFinished } from "vitest";
import { user } from "../__tests__/browser-user.js";
import { leaveActEnvironment, sleep } from "../__tests__/browser-helpers.js";
import { Combobox } from "../combobox/index.js";
import { Tabs } from "../tabs/index.js";
import { announce } from "./announce.js";

let spoken: string[] = [];
beforeEach(() => {
  leaveActEnvironment();
  spoken = [];
  const proto = Element.prototype as { ariaNotify?: (message: string) => void };
  const own = Object.getOwnPropertyDescriptor(proto, "ariaNotify");
  Object.defineProperty(proto, "ariaNotify", {
    configurable: true,
    value: (message: string) => void spoken.push(message),
  });
  onTestFinished(() => {
    if (own) Object.defineProperty(proto, "ariaNotify", own);
    else delete proto.ariaNotify;
  });
});

describe("which elements speak", () => {
  const contents = { display: "contents" };
  it.each([
    ["on screen", <p key="1" id="it" />, true],
    ["display: contents", <p key="2" id="it" style={contents} />, true],
    [
      "display: contents, twice",
      <div key="3" style={contents}>
        <p id="it" style={contents} />
      </div>,
      true,
    ],
    [
      "display: contents in a hidden element",
      <div key="4" hidden>
        <p id="it" style={contents} />
      </div>,
      false,
    ],
    [
      "in a hidden element",
      <div key="5" hidden>
        <p id="it" />
      </div>,
      false,
    ],
    [
      "in a closed <details>",
      <details key="6">
        <p id="it" />
      </details>,
      false,
    ],
  ])("%s", (_, ui, speaks) => {
    render(ui);
    announce(document.getElementById("it")!, "text");
    expect(spoken).toEqual(speaks ? ["text"] : []);
  });
});

it.each([false, true])("directly in a shadow root, its host hidden: %s", (hidden) => {
  const host = document.body.appendChild(document.createElement("div"));
  onTestFinished(() => host.remove());
  host.hidden = hidden;
  const list = document.createElement("ul");
  list.style.display = "contents";
  host.attachShadow({ mode: "open" }).append(list);
  announce(list, "text");
  expect(spoken).toEqual(hidden ? [] : ["text"]);
});

it("an open Combobox in a hidden panel of Tabs in a form: silent until its tab is selected", async () => {
  function App() {
    const [text, setText] = useState("");
    return (
      <form>
        <Tabs.Root defaultValue="a">
          <Tabs.List aria-label="t">
            <Tabs.Tab value="a">A</Tabs.Tab>
            <Tabs.Tab value="b">B</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a">
            <input id="text" value={text} onChange={(event) => setText(event.target.value)} />
          </Tabs.Panel>
          <Tabs.Panel value="b" keepMounted>
            <Combobox.Root defaultOpen>
              <Combobox.Input aria-label="c" />
              <Combobox.Popup>
                <Combobox.List aria-label="l">
                  {Array.from({ length: text.length + 1 }, (_, i) => (
                    <Combobox.Option key={i} value={String(i)}>
                      {i}
                    </Combobox.Option>
                  ))}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Root>
          </Tabs.Panel>
        </Tabs.Root>
      </form>
    );
  }
  render(<App />);
  await user.type(document.getElementById("text")!, "xy");
  await sleep(100);
  expect(document.querySelectorAll("[role=option]")).toHaveLength(3);
  expect(spoken).toEqual([]);
  await user.click(document.querySelectorAll("[role=tab]")[1]!);
  await expect.poll(() => document.querySelector(":popover-open")).not.toBeNull();
  await expect.poll(() => spoken).toEqual(["3 results"]);
});
