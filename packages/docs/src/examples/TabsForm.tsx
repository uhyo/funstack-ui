"use client";
import { useState } from "react";
import { Field } from "@funstack/ui/field";
import { Form } from "@funstack/ui/form";
import type { FormActionResult } from "@funstack/ui/form";
import { Tabs } from "@funstack/ui/tabs";
import { sleep } from "./fake-api.js";

// A pretend Server Function.
async function createProject(formData: FormData): Promise<FormActionResult> {
  await sleep(900);
  const name = String(formData.get("name"));
  if (name.toLowerCase() === "demo") return { errors: { name: "This name is taken." } };
  return {};
}

// One form over two tabs. `keepMounted` puts the fields of a tab in the form before the user has
// opened it. Try: Create at once (the first empty field gets the focus); a name, then Create
// (the Owner tab opens at its empty field); the name "demo", then Create from the Owner tab (the
// server's error brings the first tab back).
export function TabsForm() {
  const [created, setCreated] = useState<string>();
  return (
    <Form.Root
      action={async (formData) => {
        const result = await createProject(formData);
        const project = `${String(formData.get("name"))} for ${String(formData.get("owner"))}`;
        setCreated(result.errors ? undefined : project);
        return result;
      }}
      className="demo-form"
    >
      <Tabs.Root className="demo-tabs" defaultValue="project">
        <Tabs.List className="demo-tabs-list" aria-label="New project">
          <Tabs.Tab value="project" className="demo-tab">
            Project
          </Tabs.Tab>
          <Tabs.Tab value="owner" className="demo-tab">
            Owner
          </Tabs.Tab>
          <Tabs.Indicator className="demo-tabs-indicator" />
        </Tabs.List>
        <Tabs.Panel value="project" className="demo-tab-panel" keepMounted>
          <Field.Root name="name" required className="demo-fieldset">
            <Field.Label className="demo-label">Name</Field.Label>
            <Field.Control autoComplete="off" className="demo-input" />
            <Field.Error className="demo-field-error" />
          </Field.Root>
        </Tabs.Panel>
        <Tabs.Panel value="owner" className="demo-tab-panel" keepMounted>
          <Field.Root name="owner" required className="demo-fieldset">
            <Field.Label className="demo-label">Owner</Field.Label>
            <Field.Control autoComplete="off" className="demo-input" />
            <Field.Error className="demo-field-error" />
          </Field.Root>
        </Tabs.Panel>
      </Tabs.Root>
      <div className="demo-row">
        <Form.Submit className="demo-button demo-primary">
          {({ pending }) => (pending ? "Creating…" : "Create")}
        </Form.Submit>
        {created !== undefined && <output>Created {created}.</output>}
      </div>
    </Form.Root>
  );
}
