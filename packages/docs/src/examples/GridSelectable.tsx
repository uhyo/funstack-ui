"use client";
import { startTransition, useState } from "react";
import { useFormStatus } from "react-dom";
import { Grid } from "@funstack/ui/grid";
import { fakeSave } from "./fake-api.js";

interface Member {
  readonly id: string;
  readonly name: string;
  readonly role: string;
}

const MEMBERS: readonly Member[] = [
  { id: "ada", name: "Ada Lovelace", role: "Owner" },
  { id: "alan", name: "Alan Turing", role: "Admin" },
  { id: "grace", name: "Grace Hopper", role: "Member" },
  { id: "edsger", name: "Edsger Dijkstra", role: "Member" },
  { id: "barbara", name: "Barbara Liskov", role: "Admin" },
];

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="demo-button demo-primary">
      {pending && <span className="demo-spinner" aria-hidden />}
      Remove selected
    </button>
  );
}

// An interactive grid: one Tab stop, arrow keys between cells, Space or a click on a row selects
// it, Shift extends a range, Ctrl+A selects all. Enter on the name cell opens its mail link; the
// owner's row is disabled. The selection is posted as `member` entries.
export function GridSelectable() {
  const [posted, setPosted] = useState<string[] | null>(null);
  return (
    <form
      className="demo-stack"
      action={async (formData) => {
        await fakeSave("the removal");
        const members = formData.getAll("member").map(String);
        startTransition(() => setPosted(members));
      }}
    >
      <Grid.Root selectionMode="multiple" name="member" defaultValue={["grace"]}>
        <div className="demo-grid-scroller">
          <Grid.Table aria-label="Team members" className="demo-grid demo-grid-interactive">
            <Grid.Head>
              <Grid.Row>
                <Grid.ColumnHeader className="demo-grid-check">
                  <Grid.SelectAll aria-label="Select all members" />
                </Grid.ColumnHeader>
                <Grid.ColumnHeader>Name</Grid.ColumnHeader>
                <Grid.ColumnHeader>Role</Grid.ColumnHeader>
              </Grid.Row>
            </Grid.Head>
            <Grid.Body>
              {MEMBERS.map((m) => (
                <Grid.Row
                  key={m.id}
                  value={m.id}
                  disabled={m.role === "Owner"}
                  className="demo-grid-row"
                >
                  <Grid.Cell className="demo-grid-check">
                    <Grid.SelectRow aria-label={`Select ${m.name}`} />
                  </Grid.Cell>
                  <Grid.RowHeader>
                    <a href={`mailto:${m.id}@example.com`}>{m.name}</a>
                  </Grid.RowHeader>
                  <Grid.Cell>{m.role}</Grid.Cell>
                </Grid.Row>
              ))}
            </Grid.Body>
          </Grid.Table>
        </div>
      </Grid.Root>
      <div className="demo-row">
        <SubmitButton />
        <button type="reset" className="demo-button">
          Reset
        </button>
      </div>
      <output className="demo-readout">
        posted: <code>{posted === null ? "(nothing yet)" : JSON.stringify(posted)}</code>
      </output>
    </form>
  );
}
