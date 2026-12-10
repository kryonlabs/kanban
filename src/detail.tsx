import { viewport } from "ziran";
import type { Element } from "ziran";
import type { Card } from "ziran/kanban/kanban";
import { Popover } from "ziran/ui/popover";
import {
  chatBefore,
  chatInput,
  chatMessages,
  chatState,
  chooseRuntime,
  agents,
  agentsReady,
  hasConversation,
  loadChat,
  runtime,
  runtimes,
  sendChat,
  startTaskFor
} from "./agents";
import type { ChatMessage } from "./agents";
import { fieldHeight } from "./layout";
import {
  addDetailLog,
  board,
  boardDir,
  cancelWaiting,
  checklistItems,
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
  titleLine,
  toggleChecklist,
  waitingAsk,
  waitingHistory,
  waitingText
} from "./store";

// Checklist rows are plain blocks until the native host renders <span>
// text, which the mui checkbox label needs.
//
// The card modal: the title line with its fields, the column and move
// actions, what the card waits for, the description and its checklist, the
// full log and a chat with the card's task. It floats over the board with a
// shadow and border; the board behind it is never dimmed. Escape, a click
// outside or the close button closes it.

const MODAL_WIDTH = 720;
const SHOWN = 50;

let shownFor = "";
let logShown = SHOWN;
let chatShown = SHOWN;

function detailCard(): Card | null {
  return detail.value === "" ? null : findCard(detail.value);
}

function resetCounts(): void {
  if (shownFor !== detail.value) {
    shownFor = detail.value;
    logShown = SHOWN;
    chatShown = SHOWN;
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
  const renamed = saveTitle(key, detailTitle.value);
  detailTitle.value = titleLine(renamed);
}

function TitleField(): Element {
  return (
    <textarea
      id="kanban-detail-title"
      className="kanban-detail-input kanban-title-field"
      style={fieldHeight(detailTitle.value)}
      value={detailTitle.value}
      onInput={(value) => {
        detailTitle.value = value;
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.shiftKey) {
          saveTitleOnly();
          return true;
        }
        return false;
      }}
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

function countDone(items: { done: boolean }[]): number {
  let done = 0;
  for (let at = 0; at < items.length; at++) {
    done += items[at].done ? 1 : 0;
  }
  return done;
}

function Checklist(): Element {
  const key = detail.value;
  const items = checklistItems(detailBody.value);
  const shown = items.length > SHOWN ? SHOWN : items.length;
  const rows: Element[] = [];
  for (let at = 0; at < shown; at++) {
    const item = items[at];
    rows.push(
      <div
        id={"kanban-check-" + item.line}
        className={"kanban-check-row" + (item.done ? " kanban-check-done" : "")}
        role="checkbox"
        aria-checked={item.done}
        tabIndex={0}
        onClick={() => {
          toggleChecklist(key, item.line);
          return true;
        }}
        onKeyDown={(event) => {
          if (event.key === " " || event.key === "Enter") {
            toggleChecklist(key, item.line);
            return true;
          }
          return false;
        }}
      >
        <div className="kanban-check-box">{item.done ? "\u2713" : ""}</div>
        <div className="kanban-check-text">{item.text}</div>
      </div>
    );
  }
  if (items.length > shown) {
    rows.push(
      <div className="mui-caption kanban-muted">
        {items.length - shown + " more items in the description"}
      </div>
    );
  }
  return (
    <div className="kanban-section" when={items.length > 0}>
      <div className="mui-subtitle kanban-section-title">
        {"Checklist " + countDone(items) + "/" + items.length}
      </div>
      <div className="kanban-checklist">{rows}</div>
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

function speaker(message: ChatMessage): string {
  return message.role === "user" ? "You" : "Agent";
}

function lastMessages(count: number): ChatMessage[] {
  const all = chatMessages.value;
  const shown: ChatMessage[] = [];
  for (let at = Math.max(0, all.length - count); at < all.length; at++) {
    shown.push(all[at]);
  }
  return shown;
}

// The card's task conversation from the agents provider: the agent's messages and the
// owner's, with the owner's message box under them.
function ChatPanel(): Element {
  const key = detail.value;
  return (
    <div className="kanban-section">
      <div className="mui-subtitle kanban-section-title">Chat with the task</div>
      <button
        className="mui-text kanban-earlier"
        when={chatBefore.value > 0 || chatMessages.value.length > chatShown}
        onClick={() => {
          if (chatMessages.value.length <= chatShown) {
            loadChat(key, true);
          }
          chatShown += SHOWN;
          return true;
        }}
      >
        Load earlier
      </button>
      <div className="kanban-chat">
        {chatMessages.value.length === 0 ? (
          <div className="mui-caption kanban-muted">
            {chatState.value === "" ? "No messages yet." : chatState.value}
          </div>
        ) : (
          lastMessages(chatShown).map((message) => (
            <div
              className={
                message.role === "user"
                  ? "kanban-message kanban-message-own"
                  : "kanban-message"
              }
            >
              <div className="mui-caption kanban-message-who">
                {speaker(message) + (message.at === "" ? "" : " · " + message.at)}
              </div>
              <div className="kanban-message-text">{message.text}</div>
            </div>
          ))
        )}
      </div>
      <div
        className="mui-caption kanban-error"
        when={chatState.value !== "" && chatMessages.value.length > 0}
      >
        {chatState.value}
      </div>
      <div className="kanban-inline-row">
        <textarea
          id="kanban-chat-input"
          className="kanban-detail-input"
          placeholder="Message the task"
          style={fieldHeight(chatInput.value)}
          value={chatInput.value}
          onInput={(value) => {
            chatInput.value = value;
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              sendChat(key);
              return true;
            }
            return false;
          }}
        />
        <button
          className="mui-filled"
          disabled={chatInput.value === ""}
          onClick={() => sendChat(key)}
        >
          Send
        </button>
      </div>
    </div>
  );
}

function firstRuntimes(): { id: string; label: string }[] {
  const shown: { id: string; label: string }[] = [];
  const all = runtimes.value;
  for (let at = 0; at < all.length && at < 50; at++) {
    shown.push(all[at]);
  }
  return shown;
}

// A card without a task: start one for it with the chosen runtime.
function StartPanel(): Element {
  const key = detail.value;
  return (
    <div className="kanban-section">
      <div className="mui-subtitle kanban-section-title">No task yet</div>
      <div className="kanban-inline-row">
        {agentsReady.value ? (
          <select
            id="kanban-detail-runtime"
            className="kanban-runtime"
            aria-label="Agent runtime"
            value={runtime.value}
            onChange={(value) => chooseRuntime(value)}
          >
            {firstRuntimes().map((item) => (
              <option value={item.id}>{item.label}</option>
            ))}
          </select>
        ) : (
          <div className="mui-caption kanban-muted">No agent runtimes</div>
        )}
        <button
          className="mui-filled"
          disabled={!agentsReady.value || runtime.value === ""}
          onClick={() => {
            startTaskFor([key]);
            return true;
          }}
        >
          Start task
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
          Enter saves, Shift+Enter breaks the line; the file keeps one title line.
        </div>
      </div>
      <div className="kanban-section">
        <div className="mui-subtitle kanban-section-title">Column</div>
        <MoveActions card={card} />
      </div>
      <WaitingSection card={card} />
      {agents.value === null ? (
        <div when={false} />
      ) : hasConversation(card) ? (
        <ChatPanel />
      ) : (
        <StartPanel />
      )}
      <div className="kanban-section">
        <div className="mui-subtitle kanban-section-title">Description</div>
        <textarea
          id="kanban-detail-body"
          className="kanban-detail-input kanban-detail-body"
          style="height:176px"
          value={detailBody.value}
          onInput={(value) => {
            detailBody.value = value;
          }}
        />
      </div>
      <Checklist />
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
            {cardTitle()}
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
