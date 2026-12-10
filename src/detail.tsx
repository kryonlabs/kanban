import { viewport } from "ziran";
import type { Element } from "ziran";
import type { Card } from "ziran/kanban/kanban";
import { Popover } from "ziran/ui/popover";
import { RichEditor, richEditorState } from "ziran/ui/rich-editor";
import { CardTitle } from "./title";
import { extension } from "./extension";
import { fieldHeight } from "./layout";
import {
  addDetailLog,
  board,
  boardDir,
  cancelWaiting,
  closeDetail,
  confirmWaiting,
  detail,
  detailBody,
  detailLog,
  detailTitle,
  findCard,
  requestMove,
  saveDetail,
  saveTitle,
  splitKey,
  waitingAsk,
  waitingHistory,
  waitingText
} from "./store";

// Card details use the generic rich editor and optional application content.

const MODAL_WIDTH = 720;
const SHOWN = 50;
const titleEditor = richEditorState();
const bodyEditor = richEditorState();

let shownFor = "";
let logShown = SHOWN;

function detailCard(): Card | null {
  return detail.value === "" ? null : findCard(detail.value);
}

function resetCounts(): void {
  if (shownFor !== detail.value) {
    shownFor = detail.value;
    logShown = SHOWN;
  }
}

function modalWidth(): number {
  return Math.min(MODAL_WIDTH, viewport().width - 32);
}

function modalHeight(): number {
  return Math.max(240, viewport().height - 64);
}

function modalPosition(): { x: number; y: number } {
  return { x: Math.max(16, Math.floor((viewport().width - modalWidth()) / 2)), y: 32 };
}

function cardTitle(): string {
  const card = detailCard();
  return card === null ? "" : card.title;
}

/** The last COUNT items of a list, oldest first. */
function lastItems(items: string[], count: number): string[] {
  const shown: string[] = [];
  const first = Math.max(0, items.length - count);
  for (let at = first; at < items.length; at++) {
    shown.push(items[at]);
  }
  return shown;
}

function saveTitleOnly(): void {
  const key = detail.value;
  if (key === "") {
    return;
  }
  saveTitle(key, detailTitle.value);
}

function TitleField(): Element {
  return (
    <RichEditor
      state={() => titleEditor}
      id="kanban-detail-title"
      label="Title"
      singleLine={true}
      value={() => detailTitle.value}
      onInput={(value) => {
        detailTitle.value = value;
      }}
      onSubmit={saveTitleOnly}
    />
  );
}

function MoveActions(props: { card: Card }): Element {
  const current = board.value;
  const key = detail.value;
  return (
    <div className="kanban-move-row">
      {current === null
        ? []
        : current.columns.map((column) =>
            column.dir === props.card.column ? (
              <div className="kanban-move kanban-move-current">{column.label}</div>
            ) : (
              <button
                className="kanban-move"
                onClick={() => requestMove(key, column.dir)}
              >
                {"→ " + column.label}
              </button>
            )
          )}
    </div>
  );
}

function WaitingSection(props: { card: Card }): Element {
  const history = waitingHistory(props.card);
  return (
    <div className="kanban-section" when={history.length > 0}>
      <div className="mui-subtitle kanban-section-title">Waiting history</div>
      <div className="kanban-log">
        {lastItems(history, SHOWN).map((line) => (
          <div className="mui-caption kanban-log-line">{line}</div>
        ))}
      </div>
    </div>
  );
}

function LogSection(props: { card: Card }): Element {
  const log = props.card.log;
  return (
    <div className="kanban-section">
      <div className="mui-subtitle kanban-section-title">
        {"Log (" + log.length + ")"}
      </div>
      <button
        className="mui-text kanban-earlier"
        when={log.length > logShown}
        onClick={() => {
          logShown += SHOWN;
          return true;
        }}
      >
        Show earlier
      </button>
      <div className="kanban-log">
        {log.length === 0 ? (
          <div className="mui-caption kanban-muted">No history yet.</div>
        ) : (
          lastItems(log, logShown).map((line) => (
            <div className="mui-caption kanban-log-line">{line}</div>
          ))
        )}
      </div>
      <div className="kanban-inline-row">
        <input
          id="kanban-detail-log"
          className="kanban-detail-input"
          placeholder="Add a log line"
          value={detailLog.value}
          onInput={(value) => {
            detailLog.value = value;
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              addDetailLog();
              return true;
            }
            return false;
          }}
        />
        <button className="mui-outlined" onClick={() => addDetailLog()}>
          Add
        </button>
      </div>
    </div>
  );
}

function ModalContent(): Element {
  resetCounts();
  const card = detailCard();
  if (card === null) {
    return <div />;
  }
  return (
    <div className="kanban-modal-content">
      <div
        className="mui-caption kanban-path"
        title={boardDir.value + "/" + detail.value}
      >
        {boardDir.value + "/" + detail.value}
      </div>
      <div className="kanban-section">
        <div className="mui-subtitle kanban-section-title">Title line</div>
        <TitleField />
        <div className="mui-caption kanban-muted">
          Enter saves the title. Formatting and pasted text stay on one line.
        </div>
      </div>
      <div className="kanban-section">
        <div className="mui-subtitle kanban-section-title">Column</div>
        <MoveActions card={card} />
      </div>
      <WaitingSection card={card} />
      {extension.detail === undefined ? <div when={false} /> : extension.detail(card)}
      <div className="kanban-section">
        <div className="mui-subtitle kanban-section-title">Description</div>
        <RichEditor
          state={() => bodyEditor}
          id="kanban-detail-body"
          label="Description"
          value={() => detailBody.value}
          onInput={(value) => {
            detailBody.value = value;
          }}
        />
      </div>
      <LogSection card={card} />
    </div>
  );
}

export function DetailDialog(): Element {
  return (
    <Popover
      id="kanban-card-modal"
      className="kanban-modal"
      open={() => detailCard() !== null}
      position={modalPosition}
      width={modalWidth}
      onClose={() => closeDetail()}
    >
      <div className="kanban-modal-frame" style={"height:" + modalHeight() + "px"}>
        <div className="kanban-modal-header">
          <div className="kanban-modal-title" title={cardTitle()}>
            {detail.value === "" ? <div /> : <CardTitle title={cardTitle()} />}
          </div>
          <button
            className="mui-icon-button kanban-close"
            aria-label="Close"
            onClick={() => {
              closeDetail();
              return true;
            }}
          >
            {"✕"}
          </button>
        </div>
        <div className="kanban-modal-scroll">
          {detail.value === "" ? <div /> : <ModalContent />}
        </div>
        <div className="kanban-modal-actions">
          <button className="mui-outlined" onClick={() => closeDetail()}>
            Close
          </button>
          <button className="mui-filled" onClick={() => saveDetail()}>
            Save
          </button>
        </div>
      </div>
    </Popover>
  );
}

// Asked when a card moves to Waiting without a question: Waiting means the
// owner's answer is needed, so the card states what it needs.
export function WaitingPrompt(): Element {
  return (
    <Popover
      id="kanban-waiting-prompt"
      className="kanban-modal"
      open={() => waitingAsk.value !== ""}
      position={() => ({
        x: Math.max(16, Math.floor((viewport().width - 440) / 2)),
        y: 120
      })}
      width={440}
      onClose={() => cancelWaiting()}
    >
      <div className="kanban-prompt">
        <div className="mui-subtitle">What does this card need from you?</div>
        <div className="mui-caption kanban-muted">
          {"Moving " + splitKey(waitingAsk.value).id + " to Waiting"}
        </div>
        <textarea
          id="kanban-waiting-question"
          className="kanban-detail-input"
          placeholder="The question or decision for the owner"
          style={fieldHeight(waitingText.value)}
          value={waitingText.value}
          onInput={(value) => {
            waitingText.value = value;
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              confirmWaiting();
              return true;
            }
            if (event.key === "Escape") {
              cancelWaiting();
              return true;
            }
            return false;
          }}
        />
        <div className="kanban-modal-actions">
          <button className="mui-outlined" onClick={() => cancelWaiting()}>
            Cancel
          </button>
          <button
            className="mui-filled"
            disabled={waitingText.value === ""}
            onClick={() => confirmWaiting()}
          >
            Move to Waiting
          </button>
        </div>
      </div>
    </Popover>
  );
}
