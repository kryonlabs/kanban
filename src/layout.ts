import type { Card } from "ziran/kanban/kanban";

// Card geometry for virtualized columns. The app wraps title words and packs
// chips into rows itself, with the same widths it uses for heights, and the
// card, its title and each chip row get exactly those heights in CSS. So a
// column can place any card without measuring it, and only the cards near
// the visible part are rendered. The numbers match kanban.css.

export const CARD_GAP = 8;
const CARD_CHROME = 24; // 10px padding top and bottom, 2px borders
const SECTION_GAP = 8;
const LINE = 20;
const TITLE_LINES = 3;
const CHIP_ROW_GAP = 4;
const CHIP_ROWS = 3;
const CHIP_GAP = 6;
const CHIP_PADDING = 16;
const CHIP_CHAR = 7.6;
const CHIP_MAX = 232;
const AGENT_CHIP_MAX = 180;
const PRIORITY_WIDTH = 28;
const CARD_TEXT_WIDTH = 232;
const OVERSCAN = 240;

export interface ChipSpec {
  kind: string;
  text: string;
  value: string;
  width: number;
}

// Approximate advance widths of the bold 14px title font, by glyph class.
function glyphWidth(ch: string): number {
  if (ch === " ") {
    return 4;
  }
  if ("ijlI.,:;'!|".includes(ch)) {
    return 3.9;
  }
  if ("ftr()[]-/".includes(ch)) {
    return 5.2;
  }
  if ("mwMW".includes(ch)) {
    return 11.2;
  }
  const code = ch.charCodeAt(0);
  if (code >= 65 && code <= 90) {
    return 9;
  }
  return 7.7;
}

function textWidth(text: string, from: number, to: number): number {
  let width = 0;
  for (let at = from; at < to; at++) {
    width += glyphWidth(text.charAt(at));
  }
  return width;
}

/** Title lines after greedy word wrapping at the card width. */
export function titleLines(title: string): number {
  let lines = 1;
  let used = 0;
  let at = 0;
  while (at < title.length) {
    let end = at;
    while (end < title.length && title.charAt(end) !== " ") {
      end++;
    }
    const word = textWidth(title, at, end);
    const space = used > 0 ? glyphWidth(" ") : 0;
    if (used > 0 && used + space + word > CARD_TEXT_WIDTH) {
      lines++;
      used = word;
    } else {
      used += space + word;
    }
    while (used > CARD_TEXT_WIDTH) {
      lines++;
      used -= CARD_TEXT_WIDTH;
    }
    at = end + 1;
  }
  return Math.min(TITLE_LINES, lines);
}

/** Rows for a title field: the wrapped title plus room for the next line. */
export function titleRows(title: string): number {
  let lines = 1;
  let used = 0;
  for (let at = 0; at < title.length; at++) {
    const ch = title.charAt(at);
    if (ch === "\n") {
      lines++;
      used = 0;
    } else {
      used += glyphWidth(ch);
      if (used > CARD_TEXT_WIDTH) {
        lines++;
        used = glyphWidth(ch);
      }
    }
  }
  return Math.min(8, lines + 1);
}

/** The CSS height of a wrapping text field: its rows at 20px plus 16px of
    padding and 2px of border. */
export function fieldHeight(text: string): string {
  return "height:" + (titleRows(text) * 20 + 18) + "px";
}

export function titleHeight(title: string): number {
  return titleLines(title) * LINE;
}

function chip(kind: string, text: string, value: string, max: number): ChipSpec {
  const width = Math.min(max, Math.ceil(text.length * CHIP_CHAR) + CHIP_PADDING);
  return { kind: kind, text: text, value: value, width: width };
}

/** The card's chips packed into rows that fit the card width. */
export function chipLayout(card: Card): ChipSpec[][] {
  const chips: ChipSpec[] = [];
  if (card.priority > 0) {
    chips.push({
      kind: "priority",
      text: "!" + card.priority,
      value: "",
      width: PRIORITY_WIDTH
    });
  }
  if (card.project !== null) {
    chips.push(chip("project", "+" + card.project, card.project, CHIP_MAX));
  }
  if (card.agent !== null) {
    chips.push(chip("agent", "@" + card.agent, card.agent, AGENT_CHIP_MAX));
  }
  for (let at = 0; at < card.tags.length; at++) {
    chips.push(chip("tag", "#" + card.tags[at], card.tags[at], CHIP_MAX));
  }
  if (card.due !== null) {
    chips.push(chip("due", "due " + card.due, card.due, CHIP_MAX));
  }
  const rows: ChipSpec[][] = [];
  let row: ChipSpec[] = [];
  let used = 0;
  for (let at = 0; at < chips.length; at++) {
    const next = chips[at];
    if (row.length > 0 && used + CHIP_GAP + next.width > CARD_TEXT_WIDTH) {
      rows.push(row);
      row = [];
      used = 0;
    }
    used += (row.length > 0 ? CHIP_GAP : 0) + next.width;
    row.push(next);
  }
  if (row.length > 0) {
    rows.push(row);
  }
  return capRows(rows, chips.length);
}

/** At most CHIP_ROWS rows; the last one ends with a "+N" chip for the rest. */
function capRows(rows: ChipSpec[][], total: number): ChipSpec[][] {
  if (rows.length <= CHIP_ROWS) {
    return rows;
  }
  const kept: ChipSpec[][] = [];
  let shown = 0;
  for (let at = 0; at < CHIP_ROWS; at++) {
    kept.push(rows[at]);
    shown += rows[at].length;
  }
  const last = kept[CHIP_ROWS - 1];
  const more = chip("more", "", "", CHIP_MAX);
  let used = 0;
  const fitted: ChipSpec[] = [];
  for (let at = 0; at < last.length; at++) {
    const rest = total - (shown - last.length + fitted.length);
    const label = "+" + rest;
    const room =
      CARD_TEXT_WIDTH - Math.ceil(label.length * CHIP_CHAR) - CHIP_PADDING - CHIP_GAP;
    if (used + (fitted.length > 0 ? CHIP_GAP : 0) + last[at].width > room) {
      break;
    }
    used += (fitted.length > 0 ? CHIP_GAP : 0) + last[at].width;
    fitted.push(last[at]);
  }
  const hidden = total - (shown - last.length + fitted.length);
  more.text = "+" + hidden;
  more.width = Math.ceil(more.text.length * CHIP_CHAR) + CHIP_PADDING;
  fitted.push(more);
  kept[CHIP_ROWS - 1] = fitted;
  return kept;
}

export function chipsHeight(rows: number): number {
  return rows === 0 ? 0 : rows * LINE + (rows - 1) * CHIP_ROW_GAP;
}

/** The card box height for its title, status line, chips and checklist
    progress. */
export function cardHeight(card: Card, title: string, status: boolean): number {
  let height = CARD_CHROME + titleHeight(title);
  if (status) {
    height += SECTION_GAP + LINE;
  }
  const rows = chipLayout(card).length;
  if (rows > 0) {
    height += SECTION_GAP + chipsHeight(rows);
  }
  if (card.checklistTotal > 0) {
    height += SECTION_GAP + LINE;
  }
  return height;
}

/** The space a card takes in its column, including the gap below it. */
export function rowHeight(card: Card, title: string, status: boolean): number {
  return cardHeight(card, title, status) + CARD_GAP;
}

export interface WindowRow {
  index: number;
  before: number;
}

export interface CardWindow {
  rows: WindowRow[];
  after: number;
}

/** The rows to render for a scroll offset and visible height, plus any
    retained rows, each with the empty space before it. */
export function cardWindow(
  heights: number[],
  offset: number,
  visible: number,
  retained: number[]
): CardWindow {
  const top = offset - OVERSCAN;
  const bottom = offset + visible + OVERSCAN;
  const rows: WindowRow[] = [];
  let position = 0;
  let previousEnd = 0;
  for (let index = 0; index < heights.length; index++) {
    const end = position + heights[index];
    let keep = end > top && position < bottom;
    for (let at = 0; !keep && at < retained.length; at++) {
      keep = retained[at] === index;
    }
    if (keep) {
      rows.push({ index: index, before: position - previousEnd });
      previousEnd = end;
    }
    position = end;
  }
  return { rows: rows, after: position - previousEnd };
}

/** Empty space as blocks small enough for the native scene's 16-bit
    dimensions. */
export function spaceBlocks(height: number): number[] {
  const blocks: number[] = [];
  let left = height;
  while (left > 0) {
    const part = Math.min(32000, left);
    blocks.push(part);
    left -= part;
  }
  return blocks;
}
