import type { Element } from "ziran";
import { Dialog, DialogActions } from "ziran/ui/dialog";
import {
  createAndOpen,
  error,
  hideOpener,
  openBoard,
  openerPath,
  openerVisible
} from "./store";

// Opens a project's .kanban folder (or a .kanban folder itself), or creates
// one with the default columns.

function open(): void {
  if (openBoard(openerPath.value)) {
    hideOpener();
  }
}

function create(): void {
  if (createAndOpen(openerPath.value, "Board")) {
    hideOpener();
  }
}

export function OpenerDialog(): Element {
  return (
    <Dialog
      id="kanban-opener"
      open={() => openerVisible.value}
      label={() => "Open board"}
      width={() => 480}
      onCancel={() => hideOpener()}
    >
      <h2 className="mui-h">Open board</h2>
      <p className="mui-body">A project folder or its .kanban folder.</p>
      <input
        id="kanban-open-path"
        className="kanban-detail-input"
        value={openerPath.value}
        onInput={(value) => {
          openerPath.value = value;
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            open();
            return true;
          }
          return false;
        }}
      />
      <p className="mui-caption kanban-error" when={error.value !== ""}>
        {error.value}
      </p>
      <DialogActions>
        <button className="mui-outlined" onClick={() => hideOpener()}>
          Cancel
        </button>
        <button className="mui-outlined" onClick={() => create()}>
          Create
        </button>
        <button className="mui-filled" onClick={() => open()}>
          Open
        </button>
      </DialogActions>
    </Dialog>
  );
}
