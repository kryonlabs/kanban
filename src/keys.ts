import type { KeyEvent } from "ziran";
import type { Board } from "ziran/kanban/kanban";
import {
  adding,
  board,
  cardKey,
  detail,
  editing,
  openerVisible,
  clearSelection,
  reload,
  selectColumn,
  selectOnly,
  selected,
  shiftCard,
  showOpener,
  splitKey,
  startAdding,
  startEditing,
  visibleCards,
  waitingAsk
} from "./store";
import { openPicker } from "./picker";
import { openCard } from "./harmony";

// Board keyboard: arrows select, Ctrl+Left/Right move the selected card to
// the neighbouring column, Enter opens it, F2 edits its title, N adds a card
// to the selected column, Ctrl+A selects the whole column, Escape clears the
// selection, Ctrl+O opens another board and F5 reloads.

function position(current: Board, key: string): { column: number; row: number } {
  const place = splitKey(key);
  for (let column = 0; column < current.columns.length; column++) {
    if (current.columns[column].dir === place.column) {
      const cards = visibleCards(current.columns[column]);
      for (let row = 0; row < cards.length; row++) {
        if (cards[row].id === place.id) {
          return { column: column, row: row };
        }
      }
      return { column: column, row: -1 };
    }
  }
  return { column: -1, row: -1 };
}

function selectAt(current: Board, column: number, row: number): void {
  if (column < 0 || column >= current.columns.length) {
    return;
  }
  const cards = visibleCards(current.columns[column]);
  if (cards.length === 0) {
    return;
  }
  const clamped = row < 0 ? 0 : row >= cards.length ? cards.length - 1 : row;
  selectOnly(cardKey(cards[clamped]));
}

function firstCard(current: Board): void {
  for (let column = 0; column < current.columns.length; column++) {
    if (visibleCards(current.columns[column]).length > 0) {
      selectAt(current, column, 0);
      return;
    }
  }
}

function step(current: Board, columnStep: number, rowStep: number): void {
  const at = position(current, selected.value);
  if (at.column < 0 || at.row < 0) {
    firstCard(current);
    return;
  }
  if (rowStep !== 0) {
    selectAt(current, at.column, at.row + rowStep);
    return;
  }
  let column = at.column + columnStep;
  while (column >= 0 && column < current.columns.length) {
    if (visibleCards(current.columns[column]).length > 0) {
      selectAt(current, column, at.row);
      return;
    }
    column += columnStep;
  }
}

export function handleKey(event: KeyEvent): boolean {
  const current = board.value;
  if (event.ctrlKey && event.key === "o") {
    showOpener();
    return true;
  }
  if (event.key === "F5") {
    reload();
    return true;
  }
  if (
    current === null ||
    detail.value !== "" ||
    editing.value !== "" ||
    adding.value !== "" ||
    openerVisible.value ||
    openPicker.value !== "" ||
    waitingAsk.value !== ""
  ) {
    return false;
  }
  const key = selected.value;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    const direction = event.key === "ArrowLeft" ? -1 : 1;
    if (event.ctrlKey && key !== "") {
      shiftCard(key, direction);
    } else {
      step(current, direction, 0);
    }
    return true;
  }
  if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    step(current, 0, event.key === "ArrowUp" ? -1 : 1);
    return true;
  }
  if (event.key === "Enter" && key !== "") {
    openCard(key);
    return true;
  }
  if (event.key === "F2" && key !== "") {
    startEditing(key);
    return true;
  }
  if (event.key === "n" || event.key === "N") {
    const column = key !== "" ? splitKey(key).column : current.columns[0].dir;
    startAdding(column);
    return true;
  }
  if (event.ctrlKey && (event.key === "a" || event.key === "A")) {
    selectColumn(key !== "" ? splitKey(key).column : current.columns[0].dir);
    return true;
  }
  if (event.key === "Escape") {
    clearSelection();
    return true;
  }
  return false;
}
