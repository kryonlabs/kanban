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
import { BoardView, StatusBar, ToolBar, columnsScrolled } from "./board";
import { DetailDialog, WaitingPrompt } from "./detail";
import { handleKey } from "./keys";
import { OpenerDialog } from "./opener";
import { folderArgument } from "./command-line";
import { loadRuntimes, useAgents as plugAgents } from "./agents";
import type { Agents } from "./agents";
import { runCommandLine as runCommands } from "./command-line";
import "../kanban.css";
import { openBoard, openOrCreate, pollBoard, showOpener } from "./store";

// Screen composition: the toolbar, the columns and the status bar in one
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
  if (opened) {
    loadRuntimes();
  } else {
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
    return themeChanged || booting || changed || scrolled;
  }
  return (
    <div
      id="kanban-view"
      className={appearance.className() + " kanban"}
      style={appearance.style() + rootSize()}
      tabIndex={-1}
      onFrame={frame}
      onKeyDown={handleKey}
    >
      <ToolBar />
      <BoardView />
      <StatusBar />
      <DetailDialog />
      <WaitingPrompt />
      <OpenerDialog />
    </div>
  );
}

// The package's entry for apps that build on the board: the board itself,
// an agents provider to plug in before it opens, and the command line.
export type {
  AgentResult,
  Agents,
  ChatMessage,
  ChatPage,
  Runtime,
  RuntimeList
} from "./agents";

export function useAgents(provider: Agents): void {
  plugAgents(provider);
}

export function runCommandLine(): void {
  runCommands();
}
