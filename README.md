# Kanban

Kanban is the Ziran board for people and agents. A board is a project's
`.kanban/` folder, every column is a folder and every card is a
human-readable text file, as described in `plans/2026-12-09-kanban-formats.md`
of the Ziran checkout. All reading and writing goes through the
[kanban module](https://git.waozi.xyz/ziran/kanban) (`modules/kanban`, C99),
so the app, the agent commands and hand edits in a text editor always agree.
Kanban is a Kryon application in the [`kryon`](https://git.waozi.xyz/kryon)
organization.

## The `kanban` command

```text
kanban                     open ./.kanban
kanban FOLDER              open FOLDER/.kanban (or FOLDER itself when it is a
                           .kanban folder), creating the board with the
                           default columns when the folder has none
kanban add|pick|move|log|done|list|archive|help ...
                           the module's agent commands on $KANBAN_DIR or
                           ./.kanban; they print and exit without a window
```

Write `./list` to open a folder whose name is a command.

## Using it

- **Columns** come from `board.txt` and fill the window. Each column's card
  list scrolls on its own under a fixed header; when the columns do not fit,
  the board scrolls sideways. A column over its WIP limit shows its header
  in red; a full column shows its count in amber.
- **Cards** show their priority badge (`!1` red, `!2` amber, `!3` neutral),
  `+project`, `@agent`, `#tags`, due date and checklist progress. Titles are
  cut after about three lines. Chips stay on one line; a long chip ends with
  an ellipsis and shows its full text while hovered. Clicking a chip filters
  the board by it; the toolbar has the same filters.
- **Selecting**: click selects a card, Ctrl+click toggles one, Shift+click
  selects a range in a column, and Ctrl+A or "Select all" in a column's menu
  selects the whole column. Escape clears the selection. The footer shows
  how many cards are selected.
- **Starting a task**: with To Do cards selected, the footer offers the agent
  runtimes Harmony provides and "Start task". Harmony starts one task for
  the cards and moves them itself; the board follows its file changes. The
  last runtime is remembered.
- **Replying**: Waiting cards carry a reply field, and the card detail view
  has a reply box for Waiting cards and `@owner` questions. Harmony records
  the reply as the card's last `owner:` log line and returns the card to its
  agent.
- **Moving** a card: drag it to another column, or select it and press
  Ctrl+Left or Ctrl+Right. A move renames the card file into the column
  folder and logs `owner: moved from <column> to <column>`.
- **Editing**: F2 edits the title line in place. Enter (or clicking a
  selected card) opens the card with its title line, description and
  checklist, column and log. Only the parts that changed are written.
- **Adding**: the + button on a column, its menu or N opens a title field
  that takes the same fields as a card's first line, for example
  `Port Explorer +kryon !2 #ui due:2026-12-20`.
- **Live updates**: the app watches the board folders, so cards that agents
  add, pick up, move or log, hand edits and moves in a file manager appear
  right away.
- **Boards**: Ctrl+O opens a project folder or its `.kanban` folder, or
  creates a board with the default columns. "Archive done" moves done cards
  older than 30 days to `archive/`; it only runs when asked.
- Arrow keys select cards and F5 reloads.

## Harmony

Start task and Reply talk to Harmony's local runtime socket through the
app's `kanban-harmony` C service (`harmony/harmony.c`):

```text
GET  /v1/kanban/runtimes?board=<.kanban>  -> {ok, runtimes:[{id,label}]}
POST /v1/kanban/start  {"board","cards":["todo/x.txt"],"runtime"}
POST /v1/kanban/reply  {"board","card":"waiting/x.txt","text"}
```

Harmony authenticates the owner by the socket peer, so the app sends no
token. Without Harmony, both features say Harmony is not available and the
rest of the board works as before.

## Build and run

From the Ziran checkout root:

    npx tsc -p apps/kryon/kanban/tsconfig.json
    ./ziran run apps/kryon/kanban/kanban.tsx <project>
    ./ziran build apps/kryon/kanban/kanban.tsx --target native

The app depends on `ziran/kanban`, `ziran/mui`, `ziran/ui` and
`ziran/process` through `ziran.toml`; run `ziran install` after cloning.
