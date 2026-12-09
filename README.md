# Kanban

Kanban is the Ziran board for people and agents. A board is a project's
`.kanban/` folder, every column is a folder and every card is a
human-readable text file, as described in `plans/2026-12-09-kanban-formats.md`
of the Ziran checkout. All reading and writing goes through the
[kanban module](https://git.waozi.xyz/ziran/kanban) (`modules/kanban`, C99),
so the app, the `kanban` command-line tool and hand edits in a text editor
always agree. Kanban is a Kryon application in the
[`kryon`](https://git.waozi.xyz/kryon) organization.

## Using it

- **Columns** come from `board.txt`. A column over its WIP limit shows its
  header in red; a full column shows its count in amber.
- **Cards** show their priority, `+project`, `@agent`, `#tags`, due date and
  checklist progress. Clicking a chip filters the board by it; the toolbar
  has the same filters by project, agent and tag.
- **Moving** a card: drag it to another column, or select it and press
  Ctrl+Left or Ctrl+Right. A move renames the card file into the column
  folder and adds a log line.
- **Editing**: F2 edits the title line in place. Enter (or clicking a
  selected card) opens the card with its title line, description and
  checklist, column and log. Only the parts that changed are written.
- **Adding**: the + button on a column or N opens a title field that takes
  the same fields as a card's first line, for example
  `Port Explorer +kryon !2 #ui due:2026-12-20`.
- **Live reload**: the app watches the column folders, so cards that agents
  pick up, hand edits and moves in a file manager appear immediately.
- **Boards**: Ctrl+O opens a project folder or its `.kanban` folder, or
  creates a board with the default columns. "Archive done" moves done cards
  older than 30 days to `archive/`; it only runs when asked.
- Arrow keys select cards, F5 reloads and Escape clears the selection.

## Build and run

From the Ziran checkout root:

    npx tsc -p apps/kryon/kanban/tsconfig.json
    ./ziran run apps/kryon/kanban/kanban.tsx <project>/.kanban
    ./ziran build apps/kryon/kanban/kanban.tsx --target native -o build/kanban-app

Without an argument the app opens `.kanban` in the current folder. The app
depends on `ziran/kanban`, `ziran/mui`, `ziran/ui` and `ziran/process`
through `ziran.toml`; run `ziran install` after cloning.
