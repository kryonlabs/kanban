import { parseJson, readData, signal, writeData } from "ziran";
import { service } from "ziran/host";
import {
  boardDir,
  clearSelection,
  detail,
  detailReply,
  error,
  replyFor,
  replyText,
  selectedTodo,
  status
} from "./store";

// Harmony's local kanban API, reached through the app's kanban-harmony C
// service (harmony/harmony.c) on Harmony's runtime socket. Harmony owns
// agents: it lists the runtimes, starts one task for the selected To Do
// cards and records owner replies, authenticating the owner by the socket
// peer. The app never moves or edits those cards itself; it shows the
// outcome and the board updates live from the files Harmony changes.
//
//   GET  /v1/kanban/runtimes?board=<.kanban>  -> {ok, runtimes:[{id,label}]}
//   POST /v1/kanban/start  {"board","cards":["todo/x.txt"],"runtime"}
//   POST /v1/kanban/reply  {"board","card":"waiting/x.txt","text"}
// 202 means Harmony accepted the request.

export interface Runtime {
  id: string;
  label: string;
}

function noRuntimes(): Runtime[] {
  return [];
}

export const runtimes = signal(noRuntimes());

function savedRuntime(): string {
  return readData("kanban", "runtime", "");
}

export const runtime = signal(savedRuntime());
export const harmonyAvailable = signal(false);

const invoke = service("kanban-harmony");

interface Answer {
  code: number;
  error: string;
  body: string;
}

function field(value: unknown, name: string): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return (value as Record<string, unknown>)[name];
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function call(method: string, path: string, body: string): Answer {
  const reply = invoke(JSON.stringify({ method: method, path: path, body: body }));
  if (reply === undefined) {
    return { code: 0, error: "Harmony is not available", body: "" };
  }
  const parsed = parseJson(reply);
  const code = parsed.ok ? field(parsed.value, "code") : null;
  return {
    code: typeof code === "number" ? code : 0,
    error: parsed.ok
      ? text(field(parsed.value, "error"))
      : "Harmony sent an invalid answer",
    body: parsed.ok ? text(field(parsed.value, "body")) : ""
  };
}

function accepted(answer: Answer): boolean {
  return answer.code >= 200 && answer.code < 300;
}

/** The message for a refused or failed request. */
function failure(answer: Answer): string {
  if (answer.code === 0) {
    return answer.error === "" ? "Harmony is not available" : answer.error;
  }
  const parsed = parseJson(answer.body);
  const message = parsed.ok ? text(field(parsed.value, "error")) : "";
  if (message !== "") {
    return "Harmony: " + message;
  }
  return answer.error !== ""
    ? "Harmony: " + answer.error
    : "Harmony answered " + answer.code;
}

const HEX = "0123456789ABCDEF";

function percent(byte: number): string {
  return "%" + HEX.charAt(Math.floor(byte / 16)) + HEX.charAt(byte % 16);
}

/** Percent-encodes a query value as UTF-8, keeping unreserved characters
    and slashes. */
function encode(value: string): string {
  let out = "";
  for (let at = 0; at < value.length; at++) {
    const ch = value.charAt(at);
    let code = value.charCodeAt(at);
    if (
      (code >= 48 && code <= 57) ||
      (code >= 65 && code <= 90) ||
      (code >= 97 && code <= 122) ||
      "-_.~/".includes(ch)
    ) {
      out += ch;
    } else if (code < 128) {
      out += percent(code);
    } else if (code < 2048) {
      out += percent(192 + Math.floor(code / 64)) + percent(128 + (code % 64));
    } else {
      const next = at + 1 < value.length ? value.charCodeAt(at + 1) : 0;
      if (code >= 55296 && code < 56320 && next >= 56320 && next < 57344) {
        code = 65536 + (code - 55296) * 1024 + (next - 56320);
        at++;
        out +=
          percent(240 + Math.floor(code / 262144)) +
          percent(128 + (Math.floor(code / 4096) % 64)) +
          percent(128 + (Math.floor(code / 64) % 64)) +
          percent(128 + (code % 64));
      } else {
        out +=
          percent(224 + Math.floor(code / 4096)) +
          percent(128 + (Math.floor(code / 64) % 64)) +
          percent(128 + (code % 64));
      }
    }
  }
  return out;
}

/** Asks Harmony which runtimes can take a task for this board. */
export function loadRuntimes(): void {
  if (boardDir.value === "") {
    return;
  }
  const answer = call("GET", "/v1/kanban/runtimes?board=" + encode(boardDir.value), "");
  harmonyAvailable.value = accepted(answer);
  if (!accepted(answer)) {
    runtimes.value = noRuntimes();
    return;
  }
  const parsed = parseJson(answer.body);
  const list = parsed.ok ? field(parsed.value, "runtimes") : null;
  const found: Runtime[] = [];
  if (Array.isArray(list)) {
    for (let at = 0; at < list.length; at++) {
      const id = text(field(list[at], "id"));
      const label = text(field(list[at], "label"));
      if (id !== "") {
        found.push({ id: id, label: label === "" ? id : label });
      }
    }
  }
  runtimes.value = found;
  let known = false;
  for (let at = 0; at < found.length; at++) {
    known = known || found[at].id === runtime.value;
  }
  if (!known) {
    runtime.value = found.length > 0 ? found[0].id : "";
  }
}

export function chooseRuntime(id: string): void {
  runtime.value = id;
  writeData("kanban", "runtime", id);
}

/** Starts one Harmony task for the selected To Do cards. */
export function startTask(): void {
  const cards = selectedTodo();
  if (cards.length === 0) {
    return;
  }
  if (runtime.value === "") {
    error.value = "Harmony is not available; no runtime to start the task with";
    return;
  }
  const answer = call(
    "POST",
    "/v1/kanban/start",
    JSON.stringify({ board: boardDir.value, cards: cards, runtime: runtime.value })
  );
  if (!accepted(answer)) {
    error.value = failure(answer);
    return;
  }
  const parsed = parseJson(answer.body);
  const session = parsed.ok ? text(field(parsed.value, "session")) : "";
  error.value = "";
  status.value =
    "Harmony is starting " +
    (session === "" ? "a task" : "@" + session) +
    " for " +
    cards.length +
    (cards.length === 1 ? " card" : " cards");
  clearSelection();
}

/** Sends the owner's reply to a card through Harmony; true when accepted. */
export function sendReply(key: string, reply: string): boolean {
  if (key === "" || reply === "") {
    return false;
  }
  const answer = call(
    "POST",
    "/v1/kanban/reply",
    JSON.stringify({ board: boardDir.value, card: key, text: reply })
  );
  if (!accepted(answer)) {
    error.value = failure(answer);
    return false;
  }
  error.value = "";
  status.value = "Reply sent";
  return true;
}

export function sendBoardReply(key: string): void {
  if (replyFor.value === key && sendReply(key, replyText.value)) {
    replyFor.value = "";
    replyText.value = "";
  }
}

export function sendDetailReply(): void {
  if (sendReply(detail.value, detailReply.value)) {
    detailReply.value = "";
  }
}
