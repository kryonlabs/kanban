import "ziran/mui/palette.css";
import "ziran/mui/foundation.css";
import "ziran/mui/typography.css";
import "ziran/mui/controls.css";
import "ziran/mui/surfaces.css";
import "ziran/mui/progress.css";
import "ziran/mui/platform.css";
import { systemTheme } from "ziran/mui/system";
import { focus, viewport } from "ziran";
import type { Element } from "ziran";
import { BoardView, ToolBar, columnsScrolled, cardContextKey } from "./board";
import { DetailDialog, WaitingPrompt } from "./detail";
import { handleKey } from "./keys";
import { OpenerDialog } from "./opener";
import { folderArgument } from "./command-line";
import { extension, useBoardExtension as sourceUseBoardExtension } from "./extension";
import { fieldHeight as sourceFieldHeight } from "./layout";
import { ApplicationMenu, menuKey } from "./menu";
import { ErrorNotice } from "./notice";
import { runCommandLine as runCommands } from "./command-line";
import "../kanban.css";
import {
  openBoard,
  openOrCreate,
  pollBoard,
  showOpener,
  OWNER as sourceOWNER,
  board as sourceBoard,
  boardDir as sourceBoardDir,
  cardKey as sourceCardKey,
  clearSelection as sourceClearSelection,
  detail as sourceDetail,
  error as sourceError,
  findCard as sourceFindCard,
  followCard as sourceFollowCard,
  reload as sourceReload,
  selection as sourceSelection
} from "./store";

// Screen composition: the application menu, toolbar and columns in one
// flex column, with the card detail and open dialogs above them. A folder on
// the command line opens its board, creating it when missing; without one
// the app opens .kanban in the current folder.

let booted = false;

function boot(): boolean {
  if (booted) {
    return false;
  }
  booted = true;
  const folder = folderArgument();
  const opened = folder === "" ? openBoard(".kanban") : openOrCreate(folder);
  if (!opened) {
    showOpener();
  }
  focus("kanban-view");
  return true;
}

// The native CSS has no viewport units, so the root takes the window size.
function rootSize(): string {
  const size = viewport();
  return ";width:" + size.width + "px;height:" + size.height + "px";
}

// The system theme is read only when the window is built, so the agent
// commands never probe the desktop.
export function App(): Element {
  const appearance = systemTheme();
  function frame(time: number): boolean {
    const themeChanged = appearance.frame(time);
    const booting = boot();
    const changed = pollBoard(time);
    const scrolled = columnsScrolled();
    const extended = extension.frame === undefined ? false : extension.frame(time);
    return themeChanged || booting || changed || scrolled || extended;
  }
  return (
    <div
      id="kanban-view"
      className={appearance.className() + " kanban"}
      style={appearance.style() + rootSize()}
      tabIndex={-1}
      onFrame={frame}
      onKeyDown={(event) =>
        cardContextKey(event) ||
        menuKey(event) ||
        (extension.key !== undefined && extension.key(event)) ||
        handleKey(event)
      }
    >
      <ApplicationMenu />
      <ToolBar />
      <BoardView />
      <ErrorNotice />
      <DetailDialog />
      <WaitingPrompt />
      <OpenerDialog />
    </div>
  );
}

// Generic composition and board operations for applications built on this board.
export type { BoardExtension } from "./extension";

export function runCommandLine(): void {
  runCommands();
}

export const useBoardExtension = sourceUseBoardExtension;
export const fieldHeight = sourceFieldHeight;
export const OWNER = sourceOWNER;
export const board = sourceBoard;
export const boardDir = sourceBoardDir;
export const cardKey = sourceCardKey;
export const clearSelection = sourceClearSelection;
export const detail = sourceDetail;
export const error = sourceError;
export const findCard = sourceFindCard;
export const followCard = sourceFollowCard;
export const reload = sourceReload;
export const selection = sourceSelection;
