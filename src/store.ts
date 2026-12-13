import { extension } from "./extension";
import { focus, signal } from "ziran";
import {
  add,
  appendLog,
  archive,
  createBoard,
  loadBoard,
  move,
  pollWatch,
  readCard,
  remove,
  setBody,
  setTitle,
  unwatch,
  watch
} from "ziran/kanban/kanban";
import type { Board, Card, Column } from "ziran/kanban/kanban";
import { access, env, mkdir } from "ziran/process/process";

// Kanban application state. The board on disk is the only source of truth:
// every action calls the kanban module and then reloads, and the folder
// watch reloads after agents or hand edits change a card.

export const OWNER = "owner";

function noBoard(): Board | null {
  return null;
}

export const boardDir = signal("");
export const board = signal(noBoard());
export const status = signal("");
export const error = signal("");

function noKeys(): string[] {
  return [];
}

// Cards are named "column/id". selected is the focused card that keyboard
// navigation and Shift ranges start from; selection holds every selected
// card. detail is the card open in the detail view.
export const selected = signal("");
export const selection = signal(noKeys());
export const detail = signal("");

// Inline editing: the card whose title is edited, or the column whose new
// card field is open.
export const editing = signal("");
export const editText = signal("");
export const adding = signal("");
export const addText = signal("");

export const filterProject = signal("");
export const filterAgent = signal("");
export const filterTag = signal("");

export const openerVisible = signal(false);
export const openerPath = signal("");

let watchHandle = -1;

export function cardKey(card: Card): string {
  return card.column + "/" + card.id;
}

export function splitKey(key: string): { column: string; id: string } {
  const slash = key.indexOf("/");
  return { column: key.slice(0, slash), id: key.slice(slash + 1) };
}

/** The board folder for a path: a .kanban folder itself, or the .kanban
    folder of the project at that path. */
export function boardFolder(path: string): string {
  let trimmed = path;
  while (trimmed.length > 1 && trimmed.charAt(trimmed.length - 1) === "/") {
    trimmed = trimmed.slice(0, trimmed.length - 1);
  }
  const tail = ".kanban";
  const at = trimmed.length - tail.length;
  if (
    at >= 0 &&
    trimmed.slice(at) === tail &&
    (at === 0 || trimmed.charAt(at - 1) === "/")
  ) {
    return trimmed;
  }
  return trimmed + "/" + tail;
}

export function reload(): void {
  if (boardDir.value === "") {
    board.value = noBoard();
    return;
  }
  board.value = loadBoard(boardDir.value);
  if (board.value === null) {
    error.value = "No board at " + boardDir.value;
  }
}

function startWatching(): void {
  if (watchHandle > 0) {
    unwatch(watchHandle);
  }
  watchHandle = watch(boardDir.value);
}

/** Opens the board at PATH; returns false when it does not exist. */
export function openBoard(path: string): boolean {
  const dir = boardFolder(path);
  const loaded = loadBoard(dir);
  if (loaded === null) {
    error.value = "No board at " + dir;
    return false;
  }
  showBoard(dir, loaded);
  return true;
}

function showBoard(dir: string, loaded: Board): void {
  boardDir.value = dir;
  board.value = loaded;
  selected.value = "";
  selection.value = noKeys();
  detail.value = "";
  error.value = "";
  status.value = "Opened " + dir;
  startWatching();
  if (extension.boardOpened !== undefined) {
    extension.boardOpened();
  }
}

/** Creates a board at PATH with the default columns and opens it. */
export function createAndOpen(path: string, title: string): boolean {
  const dir = boardFolder(path);
  if (createBoard(dir, title) !== 0) {
    error.value = "Cannot create a board at " + dir + "; the project folder must exist";
    return false;
  }
  return openBoard(dir);
}

/** The last path segment, for a board title. */
function baseName(path: string): string {
  let end = path.length;
  while (end > 1 && path.charAt(end - 1) === "/") {
    end--;
  }
  let start = end;
  while (start > 0 && path.charAt(start - 1) !== "/") {
    start--;
  }
  return path.slice(start, end);
}

function projectOf(dir: string): string {
  const tail = "/.kanban";
  return dir.length > tail.length && dir.slice(dir.length - tail.length) === tail
    ? dir.slice(0, dir.length - tail.length)
    : ".";
}

/** Opens the board for a folder named on the command line, creating the
    folder's board with the default columns when it has none. */
export function openOrCreate(path: string): boolean {
  const dir = boardFolder(path);
  const loaded = loadBoard(dir);
  if (loaded !== null) {
    showBoard(dir, loaded);
    return true;
  }
  const project = projectOf(dir);
  if (!access(project) && !mkdir(project)) {
    error.value = "Cannot create the folder " + project;
    return false;
  }
  let title = baseName(project);
  if (title === "." || title === "") {
    const here = env("PWD");
    title = here === null ? "Board" : baseName(here);
  }
  if (!createAndOpen(dir, title)) {
    return false;
  }
  status.value = "Created a board at " + dir;
  return true;
}

/** Frame handler: reloads as soon as the folder watch reports a change.
    The watch read never blocks, so checking every frame is cheap, and a
    burst of writes between two frames becomes one reload. */
export function pollBoard(_time: number): boolean {
  if (watchHandle <= 0) {
    return false;
  }
  const changed = pollWatch(watchHandle, 0);
  if (changed.length === 0) {
    return false;
  }
  reload();
  return true;
}

export function findColumn(dir: string): Column | null {
  const current = board.value;
  if (current === null) {
    return null;
  }
  for (let at = 0; at < current.columns.length; at++) {
    if (current.columns[at].dir === dir) {
      return current.columns[at];
    }
  }
  return null;
}

export function findCard(key: string): Card | null {
  const place = splitKey(key);
  const column = findColumn(place.column);
  if (column === null) {
    return null;
  }
  for (let at = 0; at < column.cards.length; at++) {
    if (column.cards[at].id === place.id) {
      return column.cards[at];
    }
  }
  return null;
}

function hasTag(card: Card, tag: string): boolean {
  for (let at = 0; at < card.tags.length; at++) {
    if (card.tags[at] === tag) {
      return true;
    }
  }
  return false;
}

export function matchesFilters(card: Card): boolean {
  if (filterProject.value !== "" && card.project !== filterProject.value) {
    return false;
  }
  if (filterAgent.value !== "" && card.agent !== filterAgent.value) {
    return false;
  }
  return filterTag.value === "" || hasTag(card, filterTag.value);
}

export function visibleCards(column: Column): Card[] {
  const shown: Card[] = [];
  for (let at = 0; at < column.cards.length; at++) {
    if (matchesFilters(column.cards[at])) {
      shown.push(column.cards[at]);
    }
  }
  return shown;
}

export interface FilterValue {
  value: string;
  count: number;
}

function noValues(): FilterValue[] {
  return [];
}

interface Counts {
  items: FilterValue[];
  byName: Record<string, FilterValue>;
  highest: number;
}

function counts(): Counts {
  return { items: [], byName: {}, highest: 0 };
}

function countValue(group: Counts, value: string | null): void {
  if (value === null || value === "") {
    return;
  }
  const key = ":" + value;
  let item = group.byName[key];
  if (item === undefined) {
    item = { value, count: 0 };
    group.items.push(item);
    group.byName[key] = item;
  }
  item.count++;
  group.highest = Math.max(group.highest, item.count);
}

/** Bucket by frequency in board order, so ties stay stable even on large boards. */
function byUse(group: Counts): FilterValue[] {
  const buckets: Record<string, FilterValue[]> = {};
  for (let i = 0; i < group.items.length; i++) {
    const item = group.items[i];
    const key = String(item.count);
    if (buckets[key] === undefined) {
      buckets[key] = [];
    }
    buckets[key].push(item);
  }
  const sorted: FilterValue[] = [];
  for (let n = group.highest; n > 0; n--) {
    const bucket = buckets[String(n)];
    if (bucket !== undefined) {
      for (let i = 0; i < bucket.length; i++) {
        sorted.push(bucket[i]);
      }
    }
  }
  return sorted;
}

let valuesBoard = noBoard();
let projectValues = noValues();
let agentValues = noValues();
let tagValues = noValues();

/** Every project, agent or tag on the board with how many cards use it,
    most used first. Counted once per loaded board. */
export function filterValues(kind: string): FilterValue[] {
  const current = board.value;
  if (current !== valuesBoard) {
    valuesBoard = current;
    const projects = counts();
    const agents = counts();
    const tags = counts();
    if (current !== null) {
      for (let at = 0; at < current.columns.length; at++) {
        const cards = current.columns[at].cards;
        for (let index = 0; index < cards.length; index++) {
          const card = cards[index];
          countValue(projects, card.project);
          countValue(agents, card.agent);
          for (let tag = 0; tag < card.tags.length; tag++) {
            countValue(tags, card.tags[tag]);
          }
        }
      }
    }
    projectValues = byUse(projects);
    agentValues = byUse(agents);
    tagValues = byUse(tags);
  }
  return kind === "project"
    ? projectValues
    : kind === "agent"
      ? agentValues
      : tagValues;
}

export function clearFilters(): void {
  filterProject.value = "";
  filterAgent.value = "";
  filterTag.value = "";
}

export function columnLabel(dir: string): string {
  const column = findColumn(dir);
  return column === null ? dir : column.label;
}

/** Moves a card into another column and logs the move. */
export function moveCard(key: string, to: string): void {
  const place = splitKey(key);
  if (place.column === to || findColumn(to) === null) {
    return;
  }
  const card = findCard(key);
  if (card === null) {
    return;
  }
  if (extension.beforeMove !== undefined && extension.beforeMove(card, to)) {
    return;
  }
  const moved = move(boardDir.value, place.id, place.column, to);
  if (moved === null) {
    error.value = "Cannot move " + place.id + "; it may have been moved already";
    reload();
    return;
  }
  appendLog(
    boardDir.value,
    to,
    moved,
    OWNER,
    "moved from " + place.column + " to " + to
  );
  error.value = "";
  status.value = "Moved to " + columnLabel(to);
  followMove(key, to + "/" + moved);
  if (detail.value === key) {
    detail.value = to + "/" + moved;
  }
  reload();
}

/** Deletes the clicked card and drops its references from the current view. */
export function deleteCard(key: string): void {
  const card = findCard(key);
  if (card === null) {
    return;
  }
  if (remove(boardDir.value, card.column, card.id) !== 0) {
    error.value = "Cannot delete " + card.title;
    reload();
    return;
  }
  const kept: string[] = [];
  for (let at = 0; at < selection.value.length; at++) {
    if (selection.value[at] !== key) {
      kept.push(selection.value[at]);
    }
  }
  selection.value = kept;
  if (selected.value === key) {
    selected.value = "";
  }
  if (detail.value === key) {
    detail.value = "";
  }
  if (editing.value === key) {
    cancelEdit();
  }
  error.value = "";
  status.value = "Deleted " + card.title;
  reload();
}

/** Moves the card to the neighbouring column, -1 left or 1 right. */
export function shiftCard(key: string, step: number): void {
  const current = board.value;
  if (current === null) {
    return;
  }
  const place = splitKey(key);
  for (let at = 0; at < current.columns.length; at++) {
    if (current.columns[at].dir === place.column) {
      const target = at + step;
      if (target >= 0 && target < current.columns.length) {
        requestMove(key, current.columns[target].dir);
      }
      return;
    }
  }
}

export function startAdding(column: string): void {
  adding.value = column;
  addText.value = "";
  focus("kanban-add-" + column);
}

/** A title line is one line: typed line breaks become spaces. */
export function oneLine(text: string): string {
  let out = "";
  for (let at = 0; at < text.length; at++) {
    const ch = text.charAt(at);
    out += ch === "\n" || ch === "\r" ? " " : ch;
  }
  return out;
}

export function commitAdd(): void {
  const column = adding.value;
  const title = oneLine(addText.value);
  adding.value = "";
  addText.value = "";
  if (column === "" || title === "") {
    return;
  }
  const id = add(boardDir.value, column, title, null);
  if (id === null) {
    error.value = "Cannot add the card";
    return;
  }
  selected.value = column + "/" + id;
  status.value = "Added " + id;
  reload();
}

/** The title line as written in the file, for inline editing. */
export function titleLine(key: string): string {
  const place = splitKey(key);
  const file = readCard(boardDir.value, place.column, place.id);
  if (file === null) {
    return "";
  }
  const end = file.raw.indexOf("\n");
  let line = end < 0 ? file.raw : file.raw.slice(0, end);
  if (line.length > 0 && line.charAt(line.length - 1) === "\r") {
    line = line.slice(0, line.length - 1);
  }
  return line;
}

/** F2 edits the title in the card's modal. */
export function startEditing(key: string): void {
  openDetail(key);
  focus("kanban-detail-title");
}

/** Saves a changed title line; the card is renamed when its words change. */
export function saveTitle(key: string, typed: string): string {
  const text = oneLine(typed);
  const place = splitKey(key);
  if (text === "" || text === titleLine(key)) {
    return key;
  }
  const id = setTitle(boardDir.value, place.column, place.id, text);
  if (id === null) {
    error.value = "Cannot save the title";
    return key;
  }
  const renamed = place.column + "/" + id;
  if (selected.value === key) {
    selected.value = renamed;
  }
  selection.value = selection.value.map((item) => (item === key ? renamed : item));
  if (detail.value === key) {
    detail.value = renamed;
  }
  reload();
  return renamed;
}

export function commitEdit(): void {
  const key = editing.value;
  editing.value = "";
  if (key !== "") {
    saveTitle(key, editText.value);
  }
  focus("kanban-view");
}

export function cancelEdit(): void {
  editing.value = "";
  adding.value = "";
  focus("kanban-view");
}

/** The description and checklist as edited: the body after its blank line. */
export function bodyText(card: Card): string {
  const body = card.body;
  if (body.length > 0 && body.charAt(0) === "\n") {
    return body.slice(1);
  }
  if (body.length > 1 && body.charAt(0) === "\r" && body.charAt(1) === "\n") {
    return body.slice(2);
  }
  return body;
}

export function saveBody(key: string, text: string): boolean {
  const card = findCard(key);
  if (card === null) {
    error.value = "Cannot save a card that no longer exists";
    return false;
  }
  if (text === bodyText(card)) {
    return true;
  }
  const place = splitKey(key);
  if (setBody(boardDir.value, place.column, place.id, text) !== 0) {
    error.value = "Cannot save the description";
    return false;
  }
  reload();
  return true;
}

export function addLog(key: string, text: string): void {
  if (text === "") {
    return;
  }
  const place = splitKey(key);
  if (appendLog(boardDir.value, place.column, place.id, OWNER, text) !== 0) {
    error.value = "Cannot add the log line";
  }
  reload();
}

export function archiveDone(): void {
  const moved = archive(boardDir.value, 30);
  status.value =
    moved < 0 ? "" : moved === 1 ? "Archived 1 card" : "Archived " + moved + " cards";
  error.value = moved < 0 ? "Cannot archive done cards" : "";
  reload();
}

export const detailTitle = signal("");
export const detailBody = signal("");
export const detailLog = signal("");
export const detailReply = signal("");

export function openDetail(key: string): void {
  const card = findCard(key);
  if (card === null) {
    return;
  }
  selected.value = key;
  detail.value = key;
  detailTitle.value = titleLine(key);
  detailBody.value = bodyText(card);
  detailLog.value = "";
  detailReply.value = "";
  focus("kanban-detail-title");
  if (extension.opened !== undefined) {
    extension.opened(card);
  }
}

/** Opens a card through the common detail path used by pointer and keyboard. */
export function openCard(key: string): void {
  openDetail(key);
}

/** Saves the detail view's title and description; unchanged parts are not
    written, so the file keeps its bytes. */
export function saveDetail(): void {
  const key = detail.value;
  if (key === "") {
    return;
  }
  if (oneLine(detailTitle.value) === "") {
    error.value = "The title cannot be empty";
    return;
  }
  const renamed = saveTitle(key, detailTitle.value);
  if (oneLine(detailTitle.value) !== titleLine(renamed)) {
    return;
  }
  if (saveBody(renamed, detailBody.value)) {
    closeDetail();
  }
}

export function addDetailLog(): void {
  addLog(detail.value, detailLog.value);
  detailLog.value = "";
}

/** Keeps the modal, focus and selection on a card that an agent moved or
    renamed: FROM and TO are column/file keys. */
export function followCard(from: string, to: string): void {
  reload();
  followMove(from, to);
  if (detail.value === from) {
    detail.value = to;
  }
}

export function closeDetail(): void {
  detail.value = "";
  focus("kanban-view");
}

export function showOpener(): void {
  openerPath.value = boardDir.value;
  openerVisible.value = true;
  focus("kanban-open-path");
}

export function hideOpener(): void {
  openerVisible.value = false;
  focus("kanban-view");
}

// ---- Selection

export function isSelected(key: string): boolean {
  const keys = selection.value;
  for (let at = 0; at < keys.length; at++) {
    if (keys[at] === key) {
      return true;
    }
  }
  return false;
}

/** Keeps the focus and any selection on a card that was renamed or moved. */
function followMove(from: string, to: string): void {
  selected.value = to;
  selection.value = selection.value.map((item) => (item === from ? to : item));
}

export function selectOnly(key: string): void {
  selected.value = key;
  selection.value = key === "" ? noKeys() : [key];
}

export function clearSelection(): void {
  selectOnly("");
}

export function toggleSelect(key: string): void {
  const kept: string[] = [];
  const keys = selection.value;
  for (let at = 0; at < keys.length; at++) {
    if (keys[at] !== key) {
      kept.push(keys[at]);
    }
  }
  if (kept.length === keys.length) {
    kept.push(key);
  }
  selected.value = key;
  selection.value = kept;
}

/** Selects the visible cards between the focused card and KEY when both are
    in one column; otherwise selects KEY alone. */
export function selectRange(key: string): void {
  const from = selected.value;
  const place = splitKey(key);
  const column = findColumn(place.column);
  if (from === "" || column === null || splitKey(from).column !== place.column) {
    selectOnly(key);
    return;
  }
  const cards = visibleCards(column);
  let first = -1;
  let last = -1;
  for (let at = 0; at < cards.length; at++) {
    const item = cardKey(cards[at]);
    if (item === from || item === key) {
      if (first < 0) {
        first = at;
      }
      last = at;
    }
  }
  const keys: string[] = [];
  for (let at = first; at >= 0 && at <= last; at++) {
    keys.push(cardKey(cards[at]));
  }
  selection.value = keys;
}

/** Selects every visible card of a column. */
export function selectColumn(dir: string): void {
  const column = findColumn(dir);
  if (column === null) {
    return;
  }
  const cards = visibleCards(column);
  const keys: string[] = [];
  for (let at = 0; at < cards.length; at++) {
    keys.push(cardKey(cards[at]));
  }
  selection.value = keys;
  selected.value = keys.length > 0 ? keys[0] : "";
}

// ---- Waiting

function trimText(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && (text.charAt(start) === " " || text.charAt(start) === "\t")) {
    start++;
  }
  while (
    end > start &&
    (text.charAt(end - 1) === " " ||
      text.charAt(end - 1) === "\t" ||
      text.charAt(end - 1) === "\r")
  ) {
    end--;
  }
  return text.slice(start, end);
}

/** What a card waits for now: the latest "waiting for:" log line unless a
    "wait ended" line follows it, else the card's waiting: field, else "". */
export function waitingFor(card: Card): string {
  const marker = "waiting for:";
  for (let at = card.log.length - 1; at >= 0; at--) {
    const line = card.log[at];
    if (line.indexOf("wait ended") >= 0) {
      return "";
    }
    const found = line.indexOf(marker);
    if (found >= 0) {
      return trimText(line.slice(found + marker.length));
    }
  }
  const field = card.fields["waiting"];
  return typeof field === "string" ? field : "";
}

/** Every "waiting for:" and "wait ended" log line, oldest first, for the
    card's modal. */
export function waitingHistory(card: Card): string[] {
  const lines: string[] = [];
  for (let at = 0; at < card.log.length; at++) {
    const line = card.log[at];
    if (line.indexOf("waiting for:") >= 0 || line.indexOf("wait ended") >= 0) {
      lines.push(line);
    }
  }
  return lines;
}

// A move into Waiting needs the question for the owner first.
export const waitingAsk = signal("");
export const waitingText = signal("");

/** Moves a card; a move into Waiting without a stated question asks for
    one first. */
export function requestMove(key: string, to: string): void {
  const card = findCard(key);
  if (to === "waiting" && card !== null && waitingFor(card) === "") {
    waitingAsk.value = key;
    waitingText.value = "";
    focus("kanban-waiting-question");
    return;
  }
  moveCard(key, to);
}

export function confirmWaiting(): void {
  const key = waitingAsk.value;
  const question = oneLine(waitingText.value);
  if (key === "" || question === "") {
    return;
  }
  waitingAsk.value = "";
  waitingText.value = "";
  moveCard(key, "waiting");
  const moved = selected.value;
  const place = splitKey(moved);
  if (
    appendLog(
      boardDir.value,
      place.column,
      place.id,
      OWNER,
      "waiting for: " + question
    ) !== 0
  ) {
    error.value = "Cannot save the question";
  }
  reload();
}

export function cancelWaiting(): void {
  waitingAsk.value = "";
  waitingText.value = "";
}

// ---- Checklist

export interface ChecklistItem {
  line: number;
  done: boolean;
  text: string;
}

function lineStarts(text: string): number[] {
  const starts: number[] = [0];
  for (let at = 0; at < text.length; at++) {
    if (text.charAt(at) === "\n") {
      starts.push(at + 1);
    }
  }
  return starts;
}

function lineAt(text: string, starts: number[], index: number): string {
  const end = index + 1 < starts.length ? starts[index + 1] - 1 : text.length;
  return text.slice(starts[index], end);
}

function checkboxAt(line: string): number {
  let at = 0;
  while (at < line.length && (line.charAt(at) === " " || line.charAt(at) === "\t")) {
    at++;
  }
  const bullet = line.charAt(at);
  if (
    (bullet === "-" || bullet === "*") &&
    line.slice(at + 1, at + 3) === " [" &&
    line.charAt(at + 4) === "]"
  ) {
    return at + 3;
  }
  return -1;
}

/** The "- [ ]" and "- [x]" lines of a description. */
export function checklistItems(text: string): ChecklistItem[] {
  const starts = lineStarts(text);
  const items: ChecklistItem[] = [];
  for (let index = 0; index < starts.length; index++) {
    const line = lineAt(text, starts, index);
    const box = checkboxAt(line);
    if (box >= 0) {
      const mark = line.charAt(box);
      if (mark === " " || mark === "x" || mark === "X") {
        items.push({
          line: index,
          done: mark !== " ",
          text: trimText(line.slice(box + 2))
        });
      }
    }
  }
  return items;
}

/** Ticks or clears one checklist line in the modal's description and saves
    the description right away. */
export function toggleChecklist(key: string, lineIndex: number): void {
  const text = detailBody.value;
  const starts = lineStarts(text);
  if (lineIndex >= starts.length) {
    return;
  }
  const line = lineAt(text, starts, lineIndex);
  const box = checkboxAt(line);
  if (box < 0) {
    return;
  }
  const mark = line.charAt(box) === " " ? "x" : " ";
  const at = starts[lineIndex] + box;
  detailBody.value = text.slice(0, at) + mark + text.slice(at + 1);
  saveBody(key, detailBody.value);
}
