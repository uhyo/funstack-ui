import { createRoot } from "react-dom/client";
import { Grid } from "@funstack/ui/grid";
import { Menu } from "@funstack/ui/menu";
import { TextField } from "@funstack/ui/text-field";

function TheMenu({ id }: { id: string }) {
  return (
    <Menu.Root>
      <Menu.Trigger data-testid={id}>Actions</Menu.Trigger>
      <Menu.Popup>
        <Menu.Item>One</Menu.Item>
        <Menu.Root>
          <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
          <Menu.Popup>
            <Menu.Item>Sub one</Menu.Item>
            <Menu.Item>Sub two</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      </Menu.Popup>
    </Menu.Root>
  );
}

function Repro() {
  const mode = new URLSearchParams(location.search).get("grid") ?? "multiple";
  return (
    <>
      <div>
        <TheMenu id="plain" />
      </div>
      <Grid.Root {...(mode === "static" ? {} : mode === "cells" ? { cellNavigation: true } : { selectionMode: "multiple" as const })}>
        <Grid.Table aria-label="Rows">
          <Grid.Body>
            <Grid.Row value="a">
              <Grid.RowHeader>
                <TextField aria-label="Name" defaultValue="Alpha" id="field" />
              </Grid.RowHeader>
              <Grid.Cell>
                <TheMenu id="incell" />
              </Grid.Cell>
            </Grid.Row>
          </Grid.Body>
        </Grid.Table>
      </Grid.Root>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Repro />);
