import { focus, requestClose, signal } from "ziran";
import type { KeyEvent } from "ziran";
import { Menu } from "ziran/mui/menu";
import type { MenuItem } from "ziran/mui/menu";
import { extension } from "./extension";
import {
  archiveDone,
  board,
  clearFilters,
  clearSelection,
  detail,
  findCard,
  openCard,
  reload,
  selectColumn,
  selected,
  selection,
  shiftCard,
  showOpener,
  splitKey,
  startAdding,
  startEditing
} from "./store";

const activeMenu = signal("");
const names = ["File", "Board", "View", "Tasks"];

function currentColumn(): string {
  const current = board.value;
  if (selected.value !== "") {
    return splitKey(selected.value).column;
  }
  return current !== null && current.columns.length > 0 ? current.columns[0].dir : "";
}

function items(name: string): MenuItem[] {
  const closed = board.value === null;
  const noCard = findCard(selected.value) === null;
  if (name === "File") {
    return [
      { id: "open", label: "Open or create board…  Ctrl+O" },
      { id: "close", label: "Close window  Ctrl+Q" }
    ];
  }
  if (name === "Board") {
    return [
      { id: "add", label: "Add card  N", disabled: closed },
      { id: "reload", label: "Reload board  F5", disabled: closed },
      { id: "archive", label: "Archive done cards (30 days)", disabled: closed }
    ];
  }
  if (name === "View") {
    return [
      { id: "filters", label: "Clear filters", disabled: closed },
      { id: "select", label: "Select column  Ctrl+A", disabled: closed },
      {
        id: "clear",
        label: "Clear selection  Escape",
        disabled: selection.value.length === 0
      }
    ];
  }
  const commands: MenuItem[] = [
    { id: "detail", label: "Open card  Enter", disabled: noCard },
    { id: "edit", label: "Edit title  F2", disabled: noCard },
    { id: "left", label: "Move left  Ctrl+Left", disabled: noCard },
    { id: "right", label: "Move right  Ctrl+Right", disabled: noCard }
  ];
  if (extension.commands !== undefined) {
    const extra = extension.commands();
    for (let at = 0; at < extra.length; at++) {
      commands.push(extra[at]);
    }
  }
  return commands;
}

function command(id: string): void {
  activeMenu.value = "";
  if (id === "open") {
    showOpener();
  } else if (id === "close") {
    requestClose();
  } else if (id === "add") {
    startAdding(currentColumn());
  } else if (id === "reload") {
    reload();
  } else if (id === "archive") {
    archiveDone();
  } else if (id === "filters") {
    clearFilters();
  } else if (id === "select") {
    selectColumn(currentColumn());
  } else if (id === "clear") {
    clearSelection();
  } else if (id === "detail") {
    openCard(selected.value);
  } else if (id === "edit") {
    startEditing(selected.value);
  } else if (id === "left") {
    shiftCard(selected.value, -1);
  } else if (id === "right") {
    shiftCard(selected.value, 1);
  } else if (extension.command !== undefined) {
    extension.command(id);
  }
}

/** F10 enters the menu bar; Alt+initial opens a menu. The shared Menu owns
 * Up/Down, Home/End, typeahead, Enter, Escape and focus restoration. */
export function menuKey(event: KeyEvent): boolean {
  if (event.ctrlKey && (event.key === "q" || event.key === "Q")) {
    requestClose();
    return true;
  }
  if (event.key === "F10") {
    activeMenu.value = "";
    focus("kanban-app-File-trigger");
    return true;
  }
  if (event.altKey && detail.value === "") {
    const key = event.key;
    const initials = ["f", "b", "v", "t"];
    for (let at = 0; at < names.length; at++) {
      if (key === initials[at] || key === names[at].charAt(0)) {
        activeMenu.value = names[at];
        const choices = items(names[at]);
        if (choices.length > 0) {
          focus("kanban-app-" + names[at] + "-item-" + choices[0].id);
        }
        return true;
      }
    }
  }
  return false;
}

function menuBarKey(index: number, event: KeyEvent): boolean {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
    return false;
  }
  const next =
    (index + (event.key === "ArrowLeft" ? names.length - 1 : 1)) % names.length;
  const wasOpen = activeMenu.value !== "";
  activeMenu.value = wasOpen ? names[next] : "";
  focus(
    "kanban-app-" +
      names[next] +
      (wasOpen ? "-item-" + items(names[next])[0].id : "-trigger")
  );
  return true;
}

export function ApplicationMenu() {
  return (
    <div className="kanban-menubar" role="menubar" aria-label="Application menu">
      {names.map((name, index) => (
        <div onKeyDown={(event) => menuBarKey(index, event)}>
          <Menu
            id={"kanban-app-" + name}
            label={() => name}
            items={() => items(name)}
            open={() => activeMenu.value === name}
            onOpenChange={(open) => {
              activeMenu.value = open ? name : "";
            }}
            onSelect={command}
            triggerClassName="mui-text kanban-app-menu"
            width={290}
          />
        </div>
      ))}
      <div className="kanban-grow" />
      {extension.controls === undefined ? <div when={false} /> : extension.controls()}
    </div>
  );
}
