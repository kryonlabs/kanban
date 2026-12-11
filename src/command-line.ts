import { print } from "ziran";
import { command } from "ziran/kanban/kanban";
import { argv, env, exit } from "ziran/process/process";

// One `kanban` command for visual and command-line use:
//
//   kanban [FOLDER]                 open FOLDER/.kanban, creating it when missing
//   kanban add|pick|move|log|done|list|archive|help ...
//
// The card commands run the kanban module's command-line tool on
// $KANBAN_DIR or ./.kanban and exit before any window opens. Write ./list
// to open a folder whose name is a command.

const COMMANDS = ["add", "pick", "move", "log", "done", "list", "archive", "help"];

function isCommand(word: string): boolean {
  for (let at = 0; at < COMMANDS.length; at++) {
    if (COMMANDS[at] === word) {
      return true;
    }
  }
  return false;
}

/** The index of the first argument after the program and its image. */
function firstArgument(words: string[]): number {
  const image = ".zx";
  if (words.length > 1) {
    const word = words[1];
    if (
      word.length > image.length &&
      word.slice(word.length - image.length) === image
    ) {
      return 2;
    }
  }
  return 1;
}

/** The folder named on the command line, or "" for the current folder. */
export function folderArgument(): string {
  const words = argv();
  const first = firstArgument(words);
  return words.length > first ? words[first] : "";
}

/** Runs a card command and exits; returns when the app should open. */
export function runCommandLine(): void {
  const words = argv();
  const first = firstArgument(words);
  if (words.length <= first || !isCommand(words[first])) {
    return;
  }
  const result = command(env("KANBAN_DIR") ?? ".kanban", words, first);
  if (result.output.length > 0) {
    print(result.output);
  }
  if (words[first] === "help") {
    print("       kanban [FOLDER]  (open FOLDER/.kanban, creating it when missing)");
  }
  exit(result.status);
}
