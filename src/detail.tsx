import type { Element } from "ziran";
import type { Card } from "ziran/kanban/kanban";
import { Dialog, DialogActions, DialogBody } from "ziran/ui/dialog";
import {
  addDetailLog,
  board,
  closeDetail,
  detail,
  detailBody,
  detailLog,
  detailReply,
  detailTitle,
  findCard,
  moveCard,
  saveDetail,
  splitKey,
  wantsReply
} from "./store";
import { sendDetailReply } from "./harmony";

// The card detail view: the title line with its fields, the description and
// checklist as plain text, the column, and the card's log with a field to
// add a line. Saving writes only the parts that changed.

function ColumnSelect(props: { cardKey: string }): Element {
  const current = board.value;
  const key = props.cardKey;
  const column = splitKey(key).column;
  return (
    <select
      id="kanban-detail-column"
      aria-label="Column"
      value={column}
      onChange={(value) => moveCard(key, value)}
    >
      {current === null
        ? []
        : current.columns.map((item) => <option value={item.dir}>{item.label}</option>)}
    </select>
  );
}

function LogList(props: { lines: string[] }): Element {
  return (
    <div className="kanban-log">
      {props.lines.length === 0 ? (
        <p className="mui-caption">No history yet.</p>
      ) : (
        props.lines.map((line) => <p className="mui-caption kanban-log-line">{line}</p>)
      )}
    </div>
  );
}

function detailCard(): Card | null {
  return detail.value === "" ? null : findCard(detail.value);
}

function cardTitle(): string {
  const card = detailCard();
  return card === null ? "" : card.title;
}

function DetailColumn(): Element {
  const card = detailCard();
  return card === null ? <div /> : <ColumnSelect cardKey={detail.value} />;
}

function asksOwner(): boolean {
  const card = detailCard();
  return card !== null && wantsReply(card);
}

// The owner's answer to a Waiting card or an @owner question. Harmony
// records it as the card's last "owner:" log line and returns the card to
// the agent.
function ReplyBox(): Element {
  return (
    <div className="kanban-detail-reply">
      <div className="mui-subtitle kanban-log-heading">Reply to the agent</div>
      <div className="kanban-log-add">
        <input
          id="kanban-detail-reply"
          className="kanban-detail-input"
          placeholder="Your answer"
          value={detailReply.value}
          onInput={(value) => {
            detailReply.value = value;
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              sendDetailReply();
              return true;
            }
            return false;
          }}
        />
        <button
          className="mui-filled"
          disabled={detailReply.value === ""}
          onClick={() => sendDetailReply()}
        >
          Send reply
        </button>
      </div>
    </div>
  );
}

function DetailLog(): Element {
  const card = detailCard();
  return <LogList lines={card === null ? [] : card.log} />;
}

// The dialog is built once; it reads the open card only inside JSX
// expressions, which run again on every update.
export function DetailDialog(): Element {
  return (
    <Dialog
      id="kanban-detail"
      scrollable
      open={() => detailCard() !== null}
      label={() => "Card"}
      width={() => 560}
      onCancel={() => closeDetail()}
    >
      <h2 className="mui-h kanban-detail-heading">{cardTitle()}</h2>
      <DialogBody>
        <label className="mui-form-label kanban-dialog-label" for="kanban-detail-title">
          Title line
        </label>
        <input
          id="kanban-detail-title"
          className="kanban-detail-input"
          value={detailTitle.value}
          onInput={(value) => {
            detailTitle.value = value;
          }}
        />
        <label
          className="mui-form-label kanban-dialog-label"
          for="kanban-detail-column"
        >
          Column
        </label>
        {detail.value === "" ? <div /> : <DetailColumn />}
        <label className="mui-form-label kanban-dialog-label" for="kanban-detail-body">
          Description and checklist
        </label>
        <textarea
          id="kanban-detail-body"
          className="kanban-detail-body"
          rows={8}
          value={detailBody.value}
          onInput={(value) => {
            detailBody.value = value;
          }}
        />
        <div className="mui-subtitle kanban-log-heading">Log</div>
        {detail.value === "" ? <div /> : <DetailLog />}
        {asksOwner() ? <ReplyBox /> : <div />}
        <div className="kanban-log-add">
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
      </DialogBody>
      <DialogActions>
        <button className="mui-outlined" onClick={() => closeDetail()}>
          Cancel
        </button>
        <button className="mui-filled" onClick={() => saveDetail()}>
          Save
        </button>
      </DialogActions>
    </Dialog>
  );
}
