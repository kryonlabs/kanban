import { readData, signal, writeData } from "ziran";
import type { Card } from "ziran/kanban/kanban";
import {
  OWNER,
  boardDir,
  clearSelection,
  error,
  findCard,
  followCard,
  openDetail,
  selectedTodo,
  status
} from "./store";

// Optional agents. An app that runs agents for cards plugs in a provider
// with useAgents; it lists the runtimes that can take a task, starts one
// task for cards, and reads and sends a card's conversation. Without a
// provider the board hides every start and chat control. The provider owns
// the cards it starts: it moves them itself and the board follows the
// files, so this module never edits them.

export interface Runtime {
  id: string;
  label: string;
}

export interface ChatMessage {
  id: string;
  role: string;
  text: string;
  at: string;
}

export interface RuntimeList {
  ok: boolean;
  error: string;
  runtimes: Runtime[];
}

export interface ChatPage {
  ok: boolean;
  error: string;
  messages: ChatMessage[];
  before: number;
  session: string;
}

/** ok, or the error to show; session names a started task, and card is the
    card's current column/file key when the provider moved it. */
export interface AgentResult {
  ok: boolean;
  error: string;
  session: string;
  card: string;
}

export interface Agents {
  runtimes: (board: string) => RuntimeList;
  start: (board: string, cards: string[], runtime: string) => AgentResult;
  chat: (board: string, card: string, before: number) => ChatPage;
  send: (board: string, card: string, text: string) => AgentResult;
}

function noAgents(): Agents | null {
  return null;
}

function noRuntimes(): Runtime[] {
  return [];
}

function noMessages(): ChatMessage[] {
  return [];
}

function savedRuntime(): string {
  return readData("kanban", "runtime", "");
}

export const agents = signal(noAgents());
export const runtimes = signal(noRuntimes());
export const runtime = signal(savedRuntime());
export const agentsReady = signal(false);

export const chatCard = signal("");
export const chatMessages = signal(noMessages());
export const chatBefore = signal(0);
export const chatSession = signal("");
export const chatState = signal("");
export const chatInput = signal("");

/** Plugs in the app's agents provider. */
export function useAgents(provider: Agents): void {
  agents.value = provider;
}

/** Asks the provider which runtimes can take a task for this board. */
export function loadRuntimes(): void {
  const provider = agents.value;
  if (provider === null || boardDir.value === "") {
    return;
  }
  const list = provider.runtimes(boardDir.value);
  agentsReady.value = list.ok;
  runtimes.value = list.ok ? list.runtimes : noRuntimes();
  let known = false;
  for (let at = 0; at < runtimes.value.length; at++) {
    known = known || runtimes.value[at].id === runtime.value;
  }
  if (!known) {
    runtime.value = runtimes.value.length > 0 ? runtimes.value[0].id : "";
  }
}

export function chooseRuntime(id: string): void {
  runtime.value = id;
  writeData("kanban", "runtime", id);
}

/** Starts one task for CARDS with the chosen runtime. */
export function startTaskFor(cards: string[]): boolean {
  const provider = agents.value;
  if (provider === null || cards.length === 0 || runtime.value === "") {
    return false;
  }
  const result = provider.start(boardDir.value, cards, runtime.value);
  if (!result.ok) {
    error.value = result.error;
    return false;
  }
  error.value = "";
  status.value =
    "Starting " +
    (result.session === "" ? "a task" : "@" + result.session) +
    " for " +
    cards.length +
    (cards.length === 1 ? " card" : " cards");
  return true;
}

/** Starts one task for the selected To Do cards. */
export function startTask(): void {
  if (startTaskFor(selectedTodo())) {
    clearSelection();
  }
}

/** Loads the newest page of the card's conversation, or the page before
    the loaded messages when EARLIER is set. */
export function loadChat(key: string, earlier: boolean): void {
  const provider = agents.value;
  if (provider === null || key === "") {
    return;
  }
  if (chatCard.value !== key) {
    chatCard.value = key;
    chatMessages.value = noMessages();
    chatBefore.value = 0;
    chatSession.value = "";
    chatInput.value = "";
  }
  const page = provider.chat(boardDir.value, key, earlier ? chatBefore.value : 0);
  if (!page.ok) {
    chatState.value = page.error;
    return;
  }
  chatBefore.value = page.before;
  chatSession.value = page.session;
  chatState.value = "";
  if (earlier) {
    const merged: ChatMessage[] = [];
    for (let at = 0; at < page.messages.length; at++) {
      merged.push(page.messages[at]);
    }
    for (let at = 0; at < chatMessages.value.length; at++) {
      merged.push(chatMessages.value[at]);
    }
    chatMessages.value = merged;
  } else {
    chatMessages.value = page.messages;
  }
}

/** Sends the owner's message to the card's task and reloads the chat on
    the card's current key. */
export function sendChat(key: string): void {
  const provider = agents.value;
  const message = chatInput.value;
  if (provider === null || key === "" || message === "") {
    return;
  }
  const result = provider.send(boardDir.value, key, message);
  if (!result.ok) {
    chatState.value = result.error;
    return;
  }
  chatInput.value = "";
  chatState.value = "";
  status.value = "Message sent";
  let current = key;
  if (result.card !== "" && result.card !== key) {
    followCard(key, result.card);
    current = result.card;
  }
  loadChat(current, false);
}

/** A card talks to a task when it has an agent session, a task link or is
    waiting for the owner. */
export function hasConversation(card: Card): boolean {
  const agent = card.agent;
  const task = card.fields["task"];
  return (
    card.column === "waiting" ||
    (agent !== null && agent !== OWNER) ||
    (typeof task === "string" && task !== "")
  );
}

/** Opens the card modal and, with a provider, its conversation. */
export function openCard(key: string): void {
  openDetail(key);
  const card = findCard(key);
  if (agents.value !== null && card !== null && hasConversation(card)) {
    loadChat(key, false);
  } else {
    chatCard.value = key;
    chatMessages.value = noMessages();
    chatState.value = "";
  }
}
