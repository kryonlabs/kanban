import { bounds, signal, viewport } from "ziran";
import type { Element, PointerEvent } from "ziran";
import { dragGesture } from "ziran/ui/drag";
import { Popover } from "ziran/ui/popover";
import { LinearProgress } from "ziran/mui/linear-progress";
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
  moveCard,
  openDetail,
  selected,
  showOpener,
  startAdding,
  status,
  visibleCards
} from "./store";

// The board: a toolbar with the board name and filters, one column per
// column folder with its WIP limit, and the cards. Cards are dragged between
// columns with the shared drag gesture; a drop renames the card file.

interface DragPoint {
  x: number;
  y: number;
}

export const dropColumn = signal("");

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

export const drag = dragGesture({
  tap: (key: string) => {
    if (selected.value === key) {
      openDetail(key);
    } else {
      selected.value = key;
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

function Chips(props: { card: Card }): Element {
  const card = props.card;
  const chips: Element[] = [];
  if (card.priority > 0) {
    chips.push(
      <div className={"mui-chip kanban-priority kanban-priority-" + card.priority}>
        {"!" + card.priority}
      </div>
    );
  }
  if (card.project !== null) {
    const project = card.project;
    chips.push(
      <div
        className="mui-chip kanban-chip-project"
        onClick={() => {
          filterProject.value = project;
          return true;
        }}
      >
        {"+" + project}
      </div>
    );
  }
  if (card.agent !== null) {
    const agent = card.agent;
    chips.push(
      <div
        className="mui-chip kanban-chip-agent"
        onClick={() => {
          filterAgent.value = agent;
          return true;
        }}
      >
        {"@" + agent}
      </div>
    );
  }
  for (let at = 0; at < card.tags.length; at++) {
    const tag = card.tags[at];
    chips.push(
      <div
        className="mui-chip kanban-chip-tag"
        onClick={() => {
          filterTag.value = tag;
          return true;
        }}
      >
        {"#" + tag}
      </div>
    );
  }
  if (card.due !== null) {
    chips.push(<div className="mui-chip kanban-chip-due">{"due " + card.due}</div>);
  }
  return <div className="kanban-chips">{chips}</div>;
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
    (selected.value === key ? " kanban-selected" : "") +
    (drag.active.value === key && drag.moving.value ? " kanban-dragging" : "");
  return (
    <div
      id={"kanban-card-" + key}
      className={classes}
      onPointerDown={(event) => {
        if (!isEditing) {
          beginDrag(key, event);
        }
      }}
      onPointerMove={drag.move}
      onPointerUp={drag.release}
      onPointerCancel={drag.cancel}
      onClick={(event) => drag.click(key, event)}
    >
      <div className="kanban-card-title" when={!isEditing}>
        {card.title === "" ? card.id : card.title}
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
      className={"kanban-column" + (target ? " kanban-drop-target" : "")}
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
      </div>
      <div className="kanban-cards">
        <div when={adding.value === column.dir}>
          <AddField column={column.dir} />
        </div>
        {cards.map((card) => (
          <CardView card={card} />
        ))}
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

function Columns(): Element {
  const current = board.value;
  return (
    <div className="kanban-columns">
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
    </div>
  );
}

export function StatusBar(): Element {
  return (
    <div
      className={
        "kanban-status mui-caption" + (error.value !== "" ? " kanban-error" : "")
      }
    >
      {error.value !== "" ? error.value : status.value}
    </div>
  );
}
