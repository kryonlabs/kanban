import { CardTitle } from "./title";
import { bounds, focus, signal, viewport } from "ziran";
import type { Element, KeyEvent, PointerEvent } from "ziran";
import { dragGesture } from "ziran/ui/drag";
import { Popover } from "ziran/ui/popover";
import { LinearProgress } from "ziran/mui/linear-progress";
import { Menu } from "ziran/mui/menu";
import { FilterPicker } from "./picker";
import {
  cardHeight,
  cardWindow,
  chipLayout,
  chipsHeight,
  rowHeight,
  spaceBlocks,
  titleHeight,
  fieldHeight
} from "./layout";
import type { ChipSpec } from "./layout";
import type { Board, Card, Column } from "ziran/kanban/kanban";
import {
  addText,
  adding,
  archiveDone,
  board,
  boardDir,
  cancelEdit,
  cardKey,
  clearFilters,
  commitAdd,
  deleteCard,
  editing,
  filterAgent,
  filterProject,
  filterTag,
  filterValues,
  findCard,
  isSelected,
  requestMove,
  waitingFor,
  openCard,
  selectColumn,
  selectOnly,
  selected,
  startEditing,
  selectRange,
  showOpener,
  startAdding,
  toggleSelect,
  visibleCards
} from "./store";
// The board: a toolbar with the board name and filters, one column per
// column folder, and the cards. Cards are dragged between
// columns with the shared drag gesture; a drop renames the card file.

interface DragPoint {
  x: number;
  y: number;
}

export const dropColumn = signal("");

// Fixed chrome heights; the columns take the rest of the window. They must
// match .kanban-toolbar and .kanban-menubar in kanban.css.
const TOOLBAR_HEIGHT = 64;
const MENU_HEIGHT = 40;
const BOARD_PADDING = 12;

// Chips longer than this are cut with an ellipsis and show a hover label.
const CHIP_CHARS = 22;
// Titles longer than about three lines end with an ellipsis.
const TITLE_CHARS = 84;

interface HoverLabel {
  text: string;
  x: number;
  y: number;
}

const noHover: HoverLabel = { text: "", x: 0, y: 0 };
const hover = signal(noHover);

function columnAt(point: DragPoint): string {
  const current = board.value;
  if (current === null) {
    return "";
  }
  for (let at = 0; at < current.columns.length; at++) {
    const dir = current.columns[at].dir;
    const box = bounds("kanban-column-" + dir);
    if (
      box !== undefined &&
      point.x >= box.x &&
      point.x < box.x + box.width &&
      point.y >= box.y &&
      point.y < box.y + box.height
    ) {
      return dir;
    }
  }
  return "";
}

// The modifier keys of the press that started the current tap.
let tapCtrl = false;
let tapShift = false;

export const drag = dragGesture({
  tap: (key: string) => {
    if (tapCtrl) {
      toggleSelect(key);
    } else if (tapShift) {
      selectRange(key);
    } else {
      openCard(key);
    }
  },
  move: (_key: string, point: DragPoint) => {
    dropColumn.value = columnAt(point);
  },
  drop: (key: string, point: DragPoint) => {
    const target = columnAt(point);
    dropColumn.value = "";
    if (target !== "") {
      requestMove(key, target);
    }
  }
});

function boardTitle(): string {
  const current = board.value;
  return current === null ? "Kanban" : current.title;
}

function filtered(): boolean {
  return (
    filterProject.value !== "" || filterAgent.value !== "" || filterTag.value !== ""
  );
}

export function ToolBar(): Element {
  return (
    <div className="mui-toolbar kanban-toolbar">
      <div className="kanban-board-name">
        <div className="mui-subtitle">{boardTitle()}</div>
        <div className="mui-caption kanban-board-path">{boardDir.value}</div>
      </div>
      <div className="kanban-grow" />
      <FilterPicker
        id="kanban-filter-project"
        label="All projects"
        values={() => filterValues("project")}
        prefix="+"
        value={() => filterProject.value}
        onChange={(value) => {
          filterProject.value = value;
        }}
      />
      <FilterPicker
        id="kanban-filter-agent"
        label="All assignees"
        values={() => filterValues("agent")}
        prefix="@"
        value={() => filterAgent.value}
        onChange={(value) => {
          filterAgent.value = value;
        }}
      />
      <FilterPicker
        id="kanban-filter-tag"
        label="All tags"
        values={() => filterValues("tag")}
        prefix="#"
        value={() => filterTag.value}
        onChange={(value) => {
          filterTag.value = value;
        }}
      />
      <button className="mui-text" when={filtered()} onClick={() => clearFilters()}>
        Clear filters
      </button>
      <button
        className="mui-outlined"
        when={board.value !== null}
        onClick={() => archiveDone()}
      >
        Archive done
      </button>
      <button className="mui-filled" onClick={() => showOpener()}>
        Open board
      </button>
    </div>
  );
}

function showHover(text: string, event: PointerEvent): boolean {
  if (text.length <= CHIP_CHARS) {
    return false;
  }
  hover.value = { text: text, x: event.clientX, y: event.clientY };
  return true;
}

function hideHover(): boolean {
  if (hover.value.text === "") {
    return false;
  }
  hover.value = noHover;
  return true;
}

function pickChip(spec: ChipSpec): void {
  if (spec.kind === "project") {
    filterProject.value = spec.value;
  } else if (spec.kind === "agent") {
    filterAgent.value = spec.value;
  } else if (spec.kind === "tag") {
    filterTag.value = spec.value;
  }
}

// One chip: a single line that never breaks inside itself. Long text ends
// with an ellipsis and its full text shows while hovered. Clicking a
// project, agent or tag chip filters the board by it.
function Chip(props: { spec: ChipSpec }): Element {
  const spec = props.spec;
  const className =
    spec.kind === "priority"
      ? "kanban-priority kanban-priority-" + spec.text.slice(1)
      : "kanban-chip kanban-chip-" + spec.kind;
  return (
    <div
      className={className}
      title={spec.text}
      style={spec.kind === "agent" ? "max-width:180px" : ""}
      onPointerEnter={(event) => showHover(spec.text, event)}
      onPointerLeave={() => hideHover()}
      onClick={() => {
        pickChip(spec);
        return spec.kind !== "priority" && spec.kind !== "due";
      }}
    >
      {spec.text}
    </div>
  );
}

// The chips in the rows src/layout.ts packed them into, so the rendered
// rows always match the card height.
function Chips(props: { card: Card }): Element {
  const rows = chipLayout(props.card);
  return (
    <div
      className="kanban-chips"
      when={rows.length > 0}
      style={"height:" + chipsHeight(rows.length) + "px"}
    >
      {rows.map((row) => (
        <div className="kanban-chip-row">
          {row.map((spec) => (
            <Chip spec={spec} />
          ))}
        </div>
      ))}
    </div>
  );
}

// The status line: what a card waits for. A Waiting card always waits for
// the owner, so it shows just the question, or nothing when none was asked;
// other cards show their automated wait.
function statusText(card: Card): string {
  const waiting = waitingFor(card);
  if (waiting === "") {
    return "";
  }
  return card.column === "waiting" ? waiting : "\u23f3 waiting for: " + waiting;
}

function StatusLine(props: { card: Card }): Element {
  const text = statusText(props.card);
  return (
    <div
      className={
        props.card.column === "waiting"
          ? "kanban-status-line kanban-asks"
          : "kanban-status-line kanban-waits"
      }
      title={text}
      when={text !== ""}
    >
      {text}
    </div>
  );
}

function shortTitle(card: Card): string {
  const title = card.title === "" ? card.id : card.title;
  return title.length > TITLE_CHARS
    ? title.slice(0, TITLE_CHARS - 1) + "\u2026"
    : title;
}

function Progress(props: { card: Card }): Element {
  const card = props.card;
  const key = cardKey(card);
  return (
    <div className="kanban-progress" when={card.checklistTotal > 0}>
      <LinearProgress
        id={"kanban-progress-" + key}
        label={() => "Checklist"}
        value={() => card.checklistDone}
        min={0}
        max={card.checklistTotal > 0 ? card.checklistTotal : 1}
      />
      <div className="mui-caption kanban-progress-count">
        {card.checklistDone + "/" + card.checklistTotal}
      </div>
    </div>
  );
}

function beginDrag(key: string, event: PointerEvent): void {
  drag.start(key, event);
}

function CardView(props: { card: Card }): Element {
  const card = props.card;
  const key = cardKey(card);
  const title = shortTitle(card);
  const classes =
    "mui-card kanban-card" +
    (isSelected(key) ? " kanban-selected" : "") +
    (drag.active.value === key && drag.moving.value ? " kanban-dragging" : "");
  return (
    <div
      id={"kanban-card-" + key}
      className={classes}
      style={"height:" + cardHeight(card, title, statusText(card) !== "") + "px"}
      onContextMenu={(event) => openCardMenu(key, event.clientX, event.clientY)}
      onPointerDown={(event) => {
        if (event.button !== 0) {
          return;
        }
        tapCtrl = event.ctrlKey;
        tapShift = event.shiftKey;
        beginDrag(key, event);
      }}
      onPointerMove={drag.move}
      onPointerUp={drag.release}
      onPointerCancel={drag.cancel}
      onClick={(event) => drag.click(key, event)}
    >
      <div
        className="kanban-card-title"
        title={card.title}
        style={"height:" + titleHeight(title) + "px"}
      >
        <CardTitle title={title} />
      </div>
      <StatusLine card={card} />
      <Chips card={card} />
      <Progress card={card} />
    </div>
  );
}

const contextCard = signal("");
const contextPoint = signal({ x: 0, y: 0 });
let dismissedCardMenu = false;

function closeCardMenu(): void {
  dismissedCardMenu = contextCard.value !== "";
  contextCard.value = "";
  focus("kanban-view");
}

function openCardMenu(key: string, x: number, y: number): boolean {
  if (findCard(key) === null) {
    return false;
  }
  drag.cancel();
  hideHover();
  menuColumn.value = "";
  if (!isSelected(key)) {
    selectOnly(key);
  }
  selected.value = key;
  contextPoint.value = { x: x, y: y };
  contextCard.value = key;
  focus("kanban-context-open");
  return true;
}

function cardMenuItems(): { id: string; label: string }[] {
  const items = [
    { id: "open", label: "Open card" },
    { id: "edit", label: "Edit title" }
  ];
  const current = board.value;
  const card = findCard(contextCard.value);
  if (current !== null && card !== null) {
    for (let at = 0; at < current.columns.length; at++) {
      const column = current.columns[at];
      if (column.dir !== card.column) {
        items.push({ id: "move:" + column.dir, label: "Move to " + column.label });
      }
    }
  }
  items.push({ id: "delete", label: "Delete card" });
  return items;
}

function cardMenuAction(id: string): void {
  const key = contextCard.value;
  closeCardMenu();
  if (id === "open") {
    openCard(key);
  } else if (id === "edit") {
    startEditing(key);
  } else if (id === "delete") {
    deleteCard(key);
  } else if (id.slice(0, 5) === "move:") {
    requestMove(key, id.slice(5));
  }
}

function cardMenuKey(id: string, event: KeyEvent): boolean {
  if (event.key === "Escape" || event.key === "Tab") {
    closeCardMenu();
    return true;
  }
  if (event.key === "Enter" || event.key === " ") {
    cardMenuAction(id);
    return true;
  }
  const items = cardMenuItems();
  let at = 0;
  for (let i = 0; i < items.length; i++) {
    if (items[i].id === id) {
      at = i;
    }
  }
  if (event.key === "ArrowDown") {
    at = (at + 1) % items.length;
  } else if (event.key === "ArrowUp") {
    at = (at + items.length - 1) % items.length;
  } else if (event.key === "Home") {
    at = 0;
  } else if (event.key === "End") {
    at = items.length - 1;
  } else {
    return true;
  }
  focus("kanban-context-" + items[at].id);
  return true;
}

export function cardContextKey(event: KeyEvent): boolean {
  // Native popovers dismiss before the key bubbles to the board.
  if (dismissedCardMenu) {
    dismissedCardMenu = false;
    if (event.key === "Escape" || event.key === "Tab") {
      return true;
    }
  }
  if (contextCard.value !== "" && findCard(contextCard.value) === null) {
    closeCardMenu();
    return false;
  }
  if (contextCard.value !== "") {
    return true;
  }
  if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) {
    return false;
  }
  const rectangle = bounds("kanban-card-" + selected.value);
  return rectangle === undefined
    ? false
    : openCardMenu(selected.value, rectangle.x + 16, rectangle.y + 16);
}

function CardContextMenu(): Element {
  return (
    <Popover
      id="kanban-card-context"
      open={() => contextCard.value !== "" && findCard(contextCard.value) !== null}
      position={() => ({
        x: Math.max(0, Math.min(contextPoint.value.x, viewport().width - 228)),
        y: Math.max(
          0,
          Math.min(
            contextPoint.value.y,
            viewport().height - cardMenuItems().length * 40 - 16
          )
        )
      })}
      width={220}
      onClose={closeCardMenu}
      className="kanban-context-menu"
    >
      <div role="menu" aria-label="Card actions">
        {cardMenuItems().map((item) => (
          <button
            id={"kanban-context-" + item.id}
            role="menuitem"
            className={
              "kanban-context-item" +
              (item.id === "delete" ? " kanban-context-delete" : "")
            }
            onClick={() => cardMenuAction(item.id)}
            onKeyDown={(event) => cardMenuKey(item.id, event)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </Popover>
  );
}

export const menuColumn = signal("");

function columnAction(dir: string, id: string): void {
  menuColumn.value = "";
  if (id === "select") {
    selectColumn(dir);
  } else if (id === "add") {
    startAdding(dir);
  }
}

// The new card's title line: it wraps and grows while typing. Enter adds the
// card and Shift+Enter breaks the line; line breaks become spaces.
function AddField(props: { column: string }): Element {
  const column = props.column;
  return (
    <textarea
      id={"kanban-add-" + column}
      className="kanban-add-input"
      placeholder="Title +project @assignee #tag !1 due:2026-12-31"
      style={fieldHeight(addText.value)}
      value={addText.value}
      onInput={(value) => {
        addText.value = value;
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.shiftKey) {
          commitAdd();
          return true;
        }
        if (event.key === "Escape") {
          cancelEdit();
          return true;
        }
        return false;
      }}
    />
  );
}

function Space(props: { height: number }): Element {
  return (
    <div className="kanban-space">
      {spaceBlocks(props.height).map((part) => (
        <div className="kanban-space-block" style={"height:" + part + "px"} />
      ))}
    </div>
  );
}

const CARDS_PADDING = 10;

/** How far a column's card list is scrolled: the list's top edge minus
    the top of its content. */
function columnScroll(dir: string): number {
  const list = bounds("kanban-cards-" + dir);
  const top = bounds("kanban-top-" + dir);
  if (list === undefined || top === undefined) {
    return 0;
  }
  return Math.max(0, list.y + CARDS_PADDING - top.y);
}

function listHeight(dir: string): number {
  const list = bounds("kanban-cards-" + dir);
  return list === undefined ? columnHeight() : list.height;
}

// Only the cards near the visible part of a column are rendered, with
// spacers for the rest, so a column of any length loads fast. The card being
// dragged or edited stays rendered wherever it is.
interface ColumnLayout {
  dir: string;
  cards: Card[];
  heights: number[];
}

function noLayouts(): ColumnLayout[] {
  return [];
}

function noBoard(): Board | null {
  return null;
}

// The shown cards and their heights per column, computed once per loaded
// board and filter choice, so scrolling only renders the visible window.
let layoutBoard = noBoard();
let layoutFilters = "";
let layouts = noLayouts();

export function columnLayout(column: Column): ColumnLayout {
  const filters =
    filterProject.value + "\n" + filterAgent.value + "\n" + filterTag.value;
  if (board.value !== layoutBoard || filters !== layoutFilters) {
    layoutBoard = board.value;
    layoutFilters = filters;
    layouts = noLayouts();
  }
  for (let at = 0; at < layouts.length; at++) {
    if (layouts[at].dir === column.dir) {
      return layouts[at];
    }
  }
  const cards = visibleCards(column);
  const heights: number[] = [];
  for (let at = 0; at < cards.length; at++) {
    heights.push(
      rowHeight(cards[at], shortTitle(cards[at]), statusText(cards[at]) !== "")
    );
  }
  const layout = { dir: column.dir, cards: cards, heights: heights };
  layouts.push(layout);
  return layout;
}

function cardRows(dir: string, layout: ColumnLayout): Element[] {
  const cards = layout.cards;
  const heights = layout.heights;
  const retained: number[] = [];
  for (let at = 0; at < cards.length; at++) {
    const key = cardKey(cards[at]);
    if (
      key === drag.active.value ||
      key === editing.value ||
      key === contextCard.value
    ) {
      retained.push(at);
    }
  }
  const window = cardWindow(heights, columnScroll(dir), listHeight(dir), retained);
  const parts: Element[] = [];
  for (let at = 0; at < window.rows.length; at++) {
    const row = window.rows[at];
    const card = cards[row.index];
    if (row.before > 0) {
      parts.push(<Space height={row.before} />);
    }
    parts.push(
      <div
        className="kanban-row"
        key={cardKey(card)}
        style={"height:" + heights[row.index] + "px"}
      >
        <CardView card={card} />
      </div>
    );
  }
  if (window.after > 0) {
    parts.push(<Space height={window.after} />);
  }
  return parts;
}

let scrollMarks = "";

/** Frame check: true when any column was scrolled since the last check, so
    the visible cards are rendered again. */
export function columnsScrolled(): boolean {
  const current = board.value;
  if (current === null) {
    return false;
  }
  let marks = "";
  for (let at = 0; at < current.columns.length; at++) {
    marks += Math.floor(columnScroll(current.columns[at].dir) / 40) + ",";
  }
  if (marks === scrollMarks) {
    return false;
  }
  scrollMarks = marks;
  return true;
}

function ColumnView(props: { column: Column }): Element {
  const column = props.column;
  const layout = columnLayout(column);
  const total = column.cards.length;
  const count = String(total);
  const target = drag.moving.value && dropColumn.value === column.dir;
  return (
    <div
      id={"kanban-column-" + column.dir}
      key={column.dir}
      className={"kanban-column" + (target ? " kanban-drop-target" : "")}
      style={"height:" + columnHeight() + "px"}
    >
      <div className="kanban-column-header">
        <div className="mui-subtitle kanban-column-label">{column.label}</div>
        <div className="mui-badge kanban-count">{count}</div>
        <div className="kanban-grow" />
        <button
          className="mui-icon-button kanban-add"
          aria-label={"Add a card to " + column.label}
          onClick={() => startAdding(column.dir)}
        >
          +
        </button>
        <Menu
          id={"kanban-menu-" + column.dir}
          label={() => "\u22ef"}
          triggerClassName="mui-icon-button kanban-menu"
          open={() => menuColumn.value === column.dir}
          onOpenChange={(open) => {
            menuColumn.value = open ? column.dir : "";
          }}
          items={() => [
            { id: "select", label: "Select all  Ctrl+A" },
            { id: "add", label: "Add a card  N" }
          ]}
          onSelect={(id) => columnAction(column.dir, id)}
          placement="bottom-end"
          width={200}
        />
      </div>
      <div id={"kanban-cards-" + column.dir} key={column.dir} className="kanban-cards">
        <div id={"kanban-top-" + column.dir} className="kanban-top" />
        <div when={adding.value === column.dir}>
          <AddField column={column.dir} />
        </div>
        {cardRows(column.dir, layout)}
      </div>
    </div>
  );
}

function dragTitle(): string {
  const card = findCard(drag.active.value);
  return card === null ? "" : card.title;
}

const PREVIEW_WIDTH = 240;

// Beside the pointer, kept inside the window.
function previewPosition(): DragPoint {
  const size = viewport();
  const point = drag.point.value;
  const x = Math.min(point.x + 12, size.width - PREVIEW_WIDTH - 8);
  const y = Math.min(point.y + 12, size.height - 80);
  return { x: Math.max(0, x), y: Math.max(0, y) };
}

function DragPreview(): Element {
  return (
    <Popover
      id="kanban-drag-preview"
      className="kanban-drag-preview"
      open={() => drag.moving.value && findCard(drag.active.value) !== null}
      position={previewPosition}
      width={PREVIEW_WIDTH}
      onClose={drag.cancel}
    >
      <div className="mui-card kanban-card">{dragTitle()}</div>
    </Popover>
  );
}

function hoverPosition(): DragPoint {
  const size = viewport();
  const x = Math.min(hover.value.x + 8, size.width - PREVIEW_WIDTH - 8);
  const y = Math.min(hover.value.y + 16, size.height - 48);
  return { x: Math.max(0, x), y: Math.max(0, y) };
}

function HoverPopover(): Element {
  return (
    <Popover
      id="kanban-hover"
      className="kanban-hover"
      open={() => hover.value.text !== "" && !drag.moving.value}
      position={hoverPosition}
      width={PREVIEW_WIDTH}
      onClose={() => {
        hideHover();
      }}
    >
      <div className="kanban-hover-text">{hover.value.text}</div>
    </Popover>
  );
}

function EmptyBoard(): Element {
  return (
    <div className="kanban-empty">
      <p className="mui-body">No board is open.</p>
      <button className="mui-filled" onClick={() => showOpener()}>
        Open or create a board
      </button>
    </div>
  );
}

function boardHeight(): number {
  return Math.max(120, viewport().height - TOOLBAR_HEIGHT - MENU_HEIGHT);
}

function columnHeight(): number {
  return boardHeight() - 2 * BOARD_PADDING;
}

function Columns(): Element {
  const current = board.value;
  return (
    <div className="kanban-columns" style={"height:" + boardHeight() + "px"}>
      {current === null
        ? []
        : current.columns.map((column) => <ColumnView column={column} />)}
    </div>
  );
}

// Long-lived components read signals only inside JSX expressions: the
// component body runs once, its expressions run again on every update.
export function BoardView(): Element {
  return (
    <div
      className="kanban-board"
      onFrame={(time) => {
        dismissedCardMenu = false;
        return drag.frame(time);
      }}
    >
      {board.value === null ? <EmptyBoard /> : <Columns />}
      <DragPreview />
      <HoverPopover />
      <CardContextMenu />
    </div>
  );
}
