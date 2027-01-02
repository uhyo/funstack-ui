// The two cases the held press failed, on the built snapshot model (dev/381 at 4e83ef10): a real form in real engines.
import { act, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { pick, textFile } from "../__tests__/file-upload-helpers.js";
import { deferred, flushTasks } from "../__tests__/helpers.js";
import { Form } from "../form/index.js";
import { FileUpload } from "../file-upload/index.js";

const entries = (data: FormData) => [...data.entries()].map(([k, v]) => `${k}=${typeof v === "string" ? v : v.name}`).join("&");

function Record({ id, title, save, upload }: { id: string; title: string; save: (s: string) => void; upload: () => Promise<string> }) {
  return (
    <Form.Root action={(data: FormData) => save(`${id}: ${entries(data)}`)} data-testid="form">
      {({ pending }) => (
        <>
          <fieldset disabled={pending}>
            <input name="title" required defaultValue={title} key={id} aria-label="title" />
            <FileUpload.Root name="files" uploadAction={upload}>
              <FileUpload.Trigger>Choose</FileUpload.Trigger>
            </FileUpload.Root>
          </fieldset>
          <Form.Submit name="intent" value="publish" disabled={pending}>
            Save
          </Form.Submit>
        </>
      )}
    </Form.Root>
  );
}

it("fieldset and submit button disabled while pending: the fields and the intent of the press are sent", async () => {
  const saved: string[] = [];
  const up = deferred<string>();
  render(<Record id="A" title="one" save={(s) => saved.push(s)} upload={() => up.promise} />);
  await pick([textFile("a")]);
  await act(async () => screen.getByRole("button", { name: "Save" }).click());
  await flushTasks(2);
  expect(screen.getByRole("group")).toBeDisabled();
  expect(saved).toEqual([]);
  await act(async () => up.resolve("id-a"));
  await flushTasks(3);
  console.log("case 1 sent:", saved);
  expect(saved).toEqual(["A: title=one&files=id-a&intent=publish"]);
});

it("another record shown during the wait (no key): the press for A saves A, with A's action", async () => {
  const saved: string[] = [];
  const up = deferred<string>();
  const save = vi.fn((s: string) => void saved.push(s));
  const { rerender } = render(<Record id="A" title="one" save={save} upload={() => up.promise} />);
  await pick([textFile("a")]);
  await act(async () => screen.getByRole("button", { name: "Save" }).click());
  await flushTasks(2);
  rerender(<Record id="B" title="two" save={save} upload={() => up.promise} />);
  await flushTasks(2);
  await act(async () => up.resolve("id-a"));
  await flushTasks(3);
  console.log("case 2 sent:", saved);
  expect(saved).toEqual(["A: title=one&files=id-a&intent=publish"]);
});
