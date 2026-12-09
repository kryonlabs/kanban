import { bounds, signal, viewport } from "ziran";
import type { Element, PointerEvent } from "ziran";
import { dragGesture } from "ziran/ui/drag";
import { Popover } from "ziran/ui/popover";
import { LinearProgress } from "ziran/mui/linear-progress";
import { Menu } from "ziran/mui/menu";
import type { Card, Column } from "ziran/kanban/kanban";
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
  commitEdit,
  editText,
  editing,
  error,
  filterAgent,
  filterProject,
  filterTag,
  filterValues,
  findCard,
  isSelected,
  moveCard,
  openDetail,
  replyFor,
  replyText,
  selectColumn,
  selectOnly,
  selectRange,
  selected,
  selectedTodo,
  selection,
  clearSelection,
  showOpener,
  startAdding,
  status,
  toggleSelect,
  visibleCards
} from "./store";
import {
  chooseRuntime,
  harmonyAvailable,
  runtime,
  runtimes,
  sendBoardReply,
  startTask
} from "./harmony";

// The board: a toolbar with the board name and filters, one column per
// column folder with its WIP limit, and the cards. Cards are dragged between
// columns with the shared drag gesture; a drop renames the card file.

interface DragPoint {
  x: number;
  y: number;
}

export const dropColumn = signal("");

// Fixed chrome heights; the columns take the rest of the window. They must
// match .kanban-toolbar and .kanban-footer in kanban.css.
const TOOLBAR_HEIGHT = 64;
const STATUS_HEIGHT = 44;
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
    replyFor.value = "";
    if (tapCtrl) {
      toggleSelect(key);
    } else if (tapShift) {
      selectRange(key);
    } else if (selected.value === key && selection.value.length === 1) {
      openDetail(key);
    } else {
      selectOnly(key);
    }
  },
  move: (_key: string, point: DragPoint) => {
    dropColumn.value = columnAt(point);
  },
  drop: (key: string, point: DragPoint) => {
    const target = columnAt(point);
    dropColumn.value = "";
    if (target !== "") {
      moveCard(key, target);
    }
  }
});

function FilterSelect(props: {
  id: string;
  label: string;
  kind: string;
  prefix: string;
  value: () => string;
  onChange: (value: string) => void;
}): Element {
  return (
    <select
      id={props.id}
      className="kanban-filter"
      aria-label={props.label}
      value={props.value()}
      onChange={props.onChange}
    >
      <option value="">{props.label}</option>
      {filterValues(props.kind).map((value) => (
        <option value={value}>{props.prefix + value}</option>
      ))}
    </select>
  );
}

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
      <FilterSelect
        id="kanban-filter-project"
        label="All projects"
        kind="project"
        prefix="+"
        value={() => filterProject.value}
        onChange={(value) => {
          filterProject.value = value;
        }}
      />
      <FilterSelect
        id="kanban-filter-agent"
        label="All agents"
        kind="agent"
        prefix="@"
        value={() => filterAgent.value}
        onChange={(value) => {
          filterAgent.value = value;
        }}
      />
      <FilterSelect
        id="kanban-filter-tag"
        label="All tags"
        kind="tag"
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

// One chip: a single line that never breaks inside itself. Long text ends
// with an ellipsis and its full text shows while hovered.
function Chip(props: { className: string; text: string; onPick: () => void }): Element {
  const text = props.text;
  return (
    <div
      className={"kanban-chip " + props.className}
      title={text}
      onPointerEnter={(event) => showHover(text, event)}
      onPointerLeave={() => hideHover()}
      onClick={() => {
        props.onPick();
        return true;
      }}
    >
      {text}
    </div>
  );
}

function Chips(props: { card: Card }): Element {
  const card = props.card;
  const chips: Element[] = [];
  if (card.priority > 0) {
    chips.push(
      <div className={"kanban-priority kanban-priority-" + card.priority}>
        {"!" + card.priority}
      </div>
    );
  }
  if (card.project !== null) {
    const project = card.project;
    chips.push(
      <Chip
        className="kanban-chip-project"
        text={"+" + project}
        onPick={() => {
          filterProject.value = project;
        }}
      />
    );
  }
  if (card.agent !== null) {
    const agent = card.agent;
    chips.push(
      <Chip
        className="kanban-chip-agent"
        text={"@" + agent}
        onPick={() => {
          filterAgent.value = agent;
        }}
      />
    );
  }
  for (let at = 0; at < card.tags.length; at++) {
    const tag = card.tags[at];
    chips.push(
      <Chip
        className="kanban-chip-tag"
        text={"#" + tag}
        onPick={() => {
          filterTag.value = tag;
        }}
      />
    );
  }
  if (card.due !== null) {
    chips.push(<div className="kanban-chip kanban-chip-due">{"due " + card.due}</div>);
  }
  return <div className="kanban-chips">{chips}</div>;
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
  const isEditing = editing.value === key;
  const classes =
    "mui-card kanban-card" +
    (isSelected(key) ? " kanban-selected" : "") +
    (drag.active.value === key && drag.moving.value ? " kanban-dragging" : "");
  return (
    <div
      id={"kanban-card-" + key}
      className={classes}
      onPointerDown={(event) => {
        tapCtrl = event.ctrlKey;
        tapShift = event.shiftKey;
        if (!isEditing) {
          beginDrag(key, event);
        }
      }}
      onPointerMove={drag.move}
      onPointerUp={drag.release}
      onPointerCancel={drag.cancel}
      onClick={(event) => drag.click(key, event)}
    >
      <div className="kanban-card-title" title={card.title} when={!isEditing}>
        {shortTitle(card)}
      </div>
      <input
        id="kanban-edit-title"
        className="kanban-title-input"
        when={isEditing}
        value={editText.value}
        onInput={(value) => {
          editText.value = value;
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            commitEdit();
            return true;
          }
          if (event.key === "Escape") {
            cancelEdit();
            return true;
          }
          return false;
        }}
      />
      <Chips card={card} />
      <Progress card={card} />
    </div>
  );
}

// While a reply field is active the board's letter shortcuts stand down.
function startReply(key: string): void {
  if (replyFor.value !== key) {
    replyFor.value = key;
    replyText.value = "";
  }
}

// A Waiting card with the owner's reply field under it. Harmony records the
// reply and returns the card to its agent.
function WaitingCard(props: { card: Card }): Element {
  const key = cardKey(props.card);
  return (
    <div className="kanban-waiting">
      <CardView card={props.card} />
      <div className="kanban-reply-row">
        <input
          id={"kanban-reply-" + key}
          className="kanban-reply-input"
          placeholder="Reply"
          value={replyFor.value === key ? replyText.value : ""}
          onInput={(value) => {
            startReply(key);
            replyText.value = value;
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              sendBoardReply(key);
              return true;
            }
            if (event.key === "Escape") {
              replyFor.value = "";
              replyText.value = "";
              return true;
            }
            startReply(key);
            return false;
          }}
        />
        <button
          className="mui-tonal kanban-reply-send"
          disabled={replyFor.value !== key || replyText.value === ""}
          onClick={() => sendBoardReply(key)}
        >
          Send
        </button>
      </div>
    </div>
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

function AddField(props: { column: string }): Element {
  const column = props.column;
  return (
    <input
      id={"kanban-add-" + column}
      className="kanban-add-input"
      placeholder="Title +project @agent #tag !1 due:2026-12-31"
      value={addText.value}
      onInput={(value) => {
        addText.value = value;
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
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

function ColumnView(props: { column: Column }): Element {
  const column = props.column;
  const cards = visibleCards(column);
  const total = column.cards.length;
  const over = column.limit > 0 && total > column.limit;
  const full = column.limit > 0 && total >= column.limit;
  const count = column.limit > 0 ? total + " / " + column.limit : String(total);
  const target = drag.moving.value && dropColumn.value === column.dir;
  return (
    <div
      id={"kanban-column-" + column.dir}
      key={column.dir}
      className={"kanban-column" + (target ? " kanban-drop-target" : "")}
      style={"height:" + columnHeight() + "px"}
    >
      <div
        className={
          "kanban-column-header" +
          (over ? " kanban-over-limit" : full ? " kanban-full" : "")
        }
      >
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
        <div when={adding.value === column.dir}>
          <AddField column={column.dir} />
        </div>
        {cards.map((card) =>
          column.dir === "waiting" ? (
            <WaitingCard card={card} />
          ) : (
            <CardView card={card} />
          )
        )}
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
  return Math.max(120, viewport().height - TOOLBAR_HEIGHT - STATUS_HEIGHT);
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
    <div className="kanban-board" onFrame={(time) => drag.frame(time)}>
      {board.value === null ? <EmptyBoard /> : <Columns />}
      <DragPreview />
      <HoverPopover />
    </div>
  );
}

function selectionCount(): string {
  const count = selection.value.length;
  return count === 1 ? "1 card selected" : count + " cards selected";
}

function RuntimePicker(): Element {
  return (
    <select
      id="kanban-runtime"
      className="kanban-filter"
      aria-label="Agent runtime"
      value={runtime.value}
      onChange={(value) => chooseRuntime(value)}
    >
      {runtimes.value.map((item) => (
        <option value={item.id}>{item.label}</option>
      ))}
    </select>
  );
}

// The selected cards, and "Start task" for selected To Do cards: Harmony
// starts one task with the chosen runtime and moves the cards itself.
function SelectionBar(): Element {
  return (
    <div className="kanban-selection">
      <div className="mui-body kanban-selection-count">{selectionCount()}</div>
      <button className="mui-text" onClick={() => clearSelection()}>
        Clear
      </button>
      <div className="kanban-start" when={selectedTodo().length > 0}>
        {harmonyAvailable.value ? (
          <RuntimePicker />
        ) : (
          <div className="mui-caption kanban-muted">Harmony isn't available</div>
        )}
        <button
          className="mui-filled"
          disabled={!harmonyAvailable.value || runtime.value === ""}
          onClick={() => startTask()}
        >
          {"Start task (" + selectedTodo().length + ")"}
        </button>
      </div>
    </div>
  );
}

export function StatusBar(): Element {
  return (
    <div className="kanban-footer">
      {selection.value.length > 0 ? <SelectionBar /> : <div />}
      <div
        className={
          "kanban-status mui-caption" + (error.value !== "" ? " kanban-error" : "")
        }
      >
        {error.value !== "" ? error.value : status.value}
      </div>
    </div>
  );
}
