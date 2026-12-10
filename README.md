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
  cut after three lines; chips stay on one line, stop after three rows with
  a `+N` chip, and long chips end with an ellipsis and show their full text
  while hovered. Clicking a chip filters the board by it.
- **Waiting**: a card shows what it waits for under its title, from its
  latest `waiting for:` log line (until a later `wait ended`) or its
  `waiting:` field. In Progress cards show it in muted amber, for automated
  waits such as builds or holds. Waiting means the owner's answer is needed:
  Waiting cards show "Needs your answer" with the question, and moving a card
  to Waiting asks for the question first.
- **Filters**: the project, agent and tag pickers search the board's values
  and list the most used first, at most 40 at a time.
- **Opening a card**: click a card (or press Enter) to open it in a modal
  over the board, which is never dimmed. It has the title line in a wrapping
  field (Enter saves, Shift+Enter breaks the line, and the file keeps one
  title line), the column with move buttons, the waiting history, the
  description, a checklist you can tick, the full log (newest 50, with
  "Show earlier"), the card's file path and a chat with its task. Escape,
  a click outside or the close button closes it. F2 opens it on the title.
- **Selecting**: Ctrl+click toggles a card, Shift+click selects a range in a
  column, and Ctrl+A or "Select all" in a column's menu selects the whole
  column. Escape clears the selection. A plain click never selects.
- **Starting a task**: with To Do cards selected, the footer offers the agent
  runtimes Harmony provides and "Start task"; a card without a task offers
  the same in its modal. Harmony starts one task for the cards and moves them
  itself; the board follows its file changes. The last runtime is remembered.
- **Chat**: a card with an `@agent` session, a `task:` link, or in Waiting
  shows its task's conversation in the modal, and your message goes to that
  task, so a Waiting question is answered right there.
- **Moving** a card: drag it to another column, use the modal's move
  buttons, or press Ctrl+Left or Ctrl+Right. A move renames the card file
  into the column folder and logs `owner: moved from <column> to <column>`.
- **Adding**: the + button on a column, its menu or N opens a wrapping title
  field that takes the same fields as a card's first line, for example
  `Port Explorer +kryon !2 #ui due:2026-12-20`.
- **Large boards**: each column renders only the cards near its visible
  part, so columns with thousands of cards load at once.
- **Live updates**: the app watches the board folders, so cards that agents
  add, pick up, move or log, hand edits and moves in a file manager appear
  right away.
- **Boards**: Ctrl+O opens a project folder or its `.kanban` folder, or
  creates a board with the default columns. "Archive done" moves done cards
  older than 30 days to `archive/`; it only runs when asked.
- Arrow keys move the focus between cards and F5 reloads.

## Harmony

Start task and Reply talk to Harmony's local runtime socket through the
app's `kanban-harmony` C service (`harmony/harmony.c`):

```text
GET  /v1/kanban/runtimes?board=<.kanban>   -> {ok, runtimes:[{id,label}]}
POST /v1/kanban/start  {"board","cards":["todo/x.txt"],"runtime"}
GET  /v1/kanban/chat?board=&card=[&before=] -> {messages, before, session}
POST /v1/kanban/chat   {"board","card","text"}
```

Harmony authenticates the owner by the socket peer, so the app sends no
token. Without Harmony, Start task and the chat say Harmony is not
available and the rest of the board works as before.

## Build and run

From the Ziran checkout root:

    npx tsc -p apps/kryon/kanban/tsconfig.json
    ./ziran run apps/kryon/kanban/kanban.tsx <project>
    ./ziran build apps/kryon/kanban/kanban.tsx --target native

The app depends on `ziran/kanban`, `ziran/mui`, `ziran/ui` and
`ziran/process` through `ziran.toml`; run `ziran install` after cloning.
