// The cards that wait for an answer in the terminal, and whether the keyboard is on one of them. The card (GateCard.term.tsx) says
// so here, and the shell's page keys ask (shell/pageShortcuts.pure.ts). The browser reads the card's own mark instead
// (shell/pageShortcuts.ts).
const cards = new Set<() => boolean>();

/** For a waiting card in the terminal: `has` says whether the keyboard is on it. Returns the removal. */
export function addWaitingCard(has: () => boolean): () => void {
  cards.add(has);
  return () => { cards.delete(has); };
}

/** Whether the keyboard is on a waiting card. */
export const onWaitingCard = (): boolean => [...cards].some((has) => has());

/** Something drawn, as far as asked here: what it stands in. */
export interface Drawn { parent?: unknown }

/** The message box of a chat in the terminal, as a card in the same chat needs it: the keyboard goes there from the card, and once
 *  nothing waits any more; from the empty box Shift+Tab goes to the card's answers. */
export interface MessageBox {
  /** The part of the screen it is drawn in: the page, or the Ask pane beside it (useKeyScope). */
  scope: unknown;
  /** Where it is drawn. */
  node: () => Drawn | null;
  focused: () => boolean;
  focus: () => void;
  /** What is written and attached, '' for nothing. */
  text: () => string;
}
const boxes = new Set<MessageBox>();
const heard = new Set<() => void>();

/** The box says that its focus or its text has changed. */
export const messageBoxChanged = (): void => { for (const fn of [...heard]) fn(); };

/** For the message box: it is there from now on. Returns the removal. */
export function addMessageBox(box: MessageBox): () => void {
  boxes.add(box);
  messageBoxChanged();
  return () => { boxes.delete(box); messageBoxChanged(); };
}

/** The message box of the chat `card` is drawn in, or null. Several chats can stand in one page (the Board's tiles): theirs is the only
 *  one in the smallest thing drawn around both. Where that holds more than one, nobody can say which: none. */
export function messageBox(scope: unknown, card: Drawn | null): MessageBox | null {
  const above = [...boxes].filter((b) => b.scope === scope).map((box) => {
    const all = new Set<unknown>();
    for (let n: Drawn | null | undefined = box.node(); n; n = n.parent as Drawn | null | undefined) all.add(n);
    return { box, all };
  });
  for (let n: Drawn | null | undefined = card; n; n = n.parent as Drawn | null | undefined) {
    const here = above.filter((x) => x.all.has(n));
    if (here.length > 0) return here.length === 1 ? here[0]!.box : null;
  }
  return null;
}

/** Whether the keyboard is in this message box with nothing in it: Shift+Tab leads from there to a waiting card's answers. */
export const inEmptyBox = (b: MessageBox | null): boolean => b !== null && b.focused() && b.text() === '';

export function onMessageBox(fn: () => void): () => void {
  heard.add(fn);
  return () => { heard.delete(fn); };
}
