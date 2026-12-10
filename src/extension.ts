import type { Element, KeyEvent } from "ziran";
import type { Card } from "ziran/kanban/kanban";
import type { MenuItem } from "ziran/mui/menu";

/** Composition hooks for apps that add actions or content to the board.
 * beforeMove returns true when the extension handled or refused the move.
 * It runs before any file operation, for every move route. */
export interface BoardExtension {
  controls?: () => Element;
  detail?: (card: Card) => Element;
  opened?: (card: Card) => void;
  boardOpened?: () => void;
  beforeMove?: (card: Card, to: string) => boolean;
  commands?: () => MenuItem[];
  command?: (id: string) => void;
  key?: (event: KeyEvent) => boolean;
  frame?: (time: number) => boolean;
}

export const extension: BoardExtension = {};

export function useBoardExtension(value: BoardExtension): void {
  extension.controls = value.controls;
  extension.detail = value.detail;
  extension.opened = value.opened;
  extension.boardOpened = value.boardOpened;
  extension.beforeMove = value.beforeMove;
  extension.commands = value.commands;
  extension.command = value.command;
  extension.key = value.key;
  extension.frame = value.frame;
}
