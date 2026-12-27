# Kanban

Kanban is a reusable visual board for the Ziran ecosystem. A board is a project's
`.kanban/` folder, every column is a folder and every card is a
human-readable text file, as described in the [Kanban file format](https://git.waozi.xyz/ziran/kanban/src/branch/master/README.md). All reading and writing goes through the
[kanban module](https://git.waozi.xyz/ziran/kanban) (`modules/kanban`, C99),
so the app, command-line tools and hand edits in a text editor always agree.
Kanban is a Kryon application in the [`kryon`](https://git.waozi.xyz/kryon)
organization.

## The `kanban` command

```text
kanban                     open ./.kanban
kanban FOLDER              open FOLDER/.kanban (or FOLDER itself when it is a
                           .kanban folder), creating the board with the
                           default columns when the folder has none
kanban add|pick|move|log|done|list|archive|help ...
                           the module's card commands on $KANBAN_DIR or
                           ./.kanban; they print and exit without a window
```

Write `./list` to open a folder whose name is a command.

## Using it

- **Columns** come from `board.txt` and fill the window. Each column's card
  list scrolls on its own under a fixed header; when the columns do not fit,
  the board scrolls sideways. Each header shows how many cards the column
  holds.
- **Cards** show their priority badge (`!1` red, `!2` amber, `!3` neutral),
  `+project`, `@assignee`, `#tags`, due date and checklist progress. Titles are
  cut after three lines; chips stay on one line, stop after three rows with
  a `+N` chip, and long chips end with an ellipsis and show their full text
  while hovered. Clicking a chip filters the board by it.
- **Waiting**: a card shows what it waits for under its title, from its
  latest `waiting for:` log line (until a later `wait ended`) or its
  `waiting:` field. In Progress cards show it in muted amber. Waiting cards
  show their reason, and moving a card to Waiting asks for that reason first.
- **Filters**: the project, assignee and tag pickers search the board's values
  and list the most used first, at most 40 at a time.
- **Opening a card**: click a card or press Enter to open its details. The
  title is one logical line of formatted text; Enter saves the title. The
  description supports bold, italic, inline code, strikeout, headings, lists,
  quotes, code blocks and checkable lists. Select text and use the formatting
  toolbar or Ctrl+B/Ctrl+I; Ctrl+Z and Ctrl+Y undo and redo. Save writes the
  title and description; unchanged blocks retain their Markdown source.
  The details also show move buttons, waiting history, the newest 50 log lines
  with “Show earlier”, and the card's path. Escape or Close dismisses it;
  F2 opens directly on the title.
- **Selecting**: Ctrl+click toggles a card, Shift+click selects a range in a
  column, and Ctrl+A or "Select all" in a column's menu selects the whole
  column. Escape clears the selection. A plain click never selects.
- **Card menu**: right-click a card (or press Shift+F10 on the focused card)
  to open, edit, move it to any other column, or delete it. Arrow keys navigate
  the menu; Escape dismisses it. Deleting removes that card file.
- **Moving** a card: drag it to another column, use the modal's move
  buttons, or press Ctrl+Left or Ctrl+Right. A move renames the card file
  into the column folder and logs `owner: moved from <column> to <column>`.
- **Adding**: the + button on a column, its menu or N opens a wrapping title
  field that takes the same fields as a card's first line, for example
  `Port Explorer +kryon !2 #ui due:2026-12-20`.
- **Large boards**: each column renders only the cards near its visible
  part, so columns with thousands of cards load at once.
- **Live updates**: the app watches the board folders, so card changes from
  command-line tools, hand edits and moves in a file manager appear
  right away.
- **Boards**: Ctrl+O opens a project folder or its `.kanban` folder, or
  creates a board with the default columns. "Archive done" moves done cards
  older than 30 days to `archive/`; it only runs when asked.
- **Application menus**: File opens a board or closes the window; Board adds,
  reloads and archives; View clears filters and manages the selection; Tasks
  opens, edits and moves the focused card. F10 focuses the menu bar, Alt+F/B/V/T
  opens a menu, Left/Right switches menus, and Up/Down, Home/End, typeahead,
  Enter and Escape navigate the shared native menus. Ctrl+Q closes the window.
  Arrow keys move the card focus and F5 reloads.

## Building on the board

The package's `app` entry (`kryon/kanban/app`) exports the board, so another
app can add to it:

```tsx
import { App, runCommandLine, useBoardExtension } from "kryon/kanban/app";

runCommandLine();
useBoardExtension({
  controls: MyToolbar,
  detail: MyCardPanel,
  beforeMove: (card, destination) => handleMove(card, destination)
});

export default <window title="Kanban" w={1200} h={760}><App /></window>;
```

`BoardExtension` supplies optional toolbar content, card content, board/card
open notifications, menu commands, keyboard handling and frame work.
`beforeMove` runs before any filesystem change for drag, keyboard and detail
moves; return true when the extension handled or refused that move. Otherwise
normal board movement proceeds. The app also exports its board/detail/error
signals and generic selection, reload and follow-card helpers.

Runtime discovery, task starts, chat and their persistence belong to the
composing application. The generic board has no runtime provider or agent UI.

## Build and run

From the Ziran checkout root, run

    (cd ../../kryon/kanban && ../../ziran/ziran/ziran install)
    npx tsc -p ../../kryon/kanban/tsconfig.json
    ./ziran run ../../kryon/kanban/kanban.tsx <project>
    ./ziran build ../../kryon/kanban/kanban.tsx --target native

The app depends on `ziran/kanban`, `ziran/mui`, `ziran/ui` and
`ziran/process` through `ziran.toml`.
