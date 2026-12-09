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
import { argv } from "ziran/process/process";
import { BoardView, StatusBar, ToolBar } from "./board";
import { DetailDialog } from "./detail";
import { handleKey } from "./keys";
import { OpenerDialog } from "./opener";
import { openBoard, pollBoard, showOpener } from "./store";

// Screen composition: the toolbar, the columns and the status bar in one
// flex column, with the card detail and open dialogs above them. The board
// folder is the last command-line argument, or .kanban in the current folder.

const appearance = systemTheme();

let booted = false;

function startingPath(): string {
  const words = argv();
  if (words.length > 1) {
    const last = words[words.length - 1];
    const tail = ".zx";
    if (last.length < tail.length || last.slice(last.length - tail.length) !== tail) {
      return last;
    }
  }
  return ".kanban";
}

function boot(): boolean {
  if (booted) {
    return false;
  }
  booted = true;
  if (!openBoard(startingPath())) {
    showOpener();
  }
  focus("kanban-view");
  return true;
}

function frame(time: number): boolean {
  const themeChanged = appearance.frame(time);
  const booting = boot();
  const changed = pollBoard(time);
  return themeChanged || booting || changed;
}

// The native CSS has no viewport units, so the root takes the window size.
function rootSize(): string {
  const size = viewport();
  return ";width:" + size.width + "px;height:" + size.height + "px";
}

export function App(): Element {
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
      <OpenerDialog />
    </div>
  );
}
