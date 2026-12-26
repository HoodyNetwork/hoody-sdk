// For the terminal tests of a chat app's drawer (src/pages/bots): opens one of its sections, from the list beside the content or,
// where there is no room for one, from the menu that stands in its place.
import strings from '../../src/pages/bots/strings.en.json';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../src/term/prim/semantics';
import type { PageSession } from './render';

type Role = Parameters<typeof queryAllByRole>[1];

/** The controls of a role on the screen whose name begins so. */
export const named = (s: PageSession, role: Role, begins: string): SemNode[] =>
  queryAllByRole(semanticsOf(s.renderer as never), role).filter((n) => (n.name ?? '').startsWith(begins));

/** Presses the first of them, once it is there. */
export async function pressNamed(s: PageSession, role: Role, begins: string): Promise<void> {
  for (let i = 0; i < 20 && named(s, role, begins).length === 0; i++) await s.settle();
  const at = named(s, role, begins)[0];
  if (!at) throw new Error(`no ${role} "${begins}" on the screen:\n${s.frame}`);
  act(at, 'press');
  await s.settle();
}

export async function openChatSection(s: PageSession, section: 'chats' | 'people' | 'settings'): Promise<void> {
  for (let i = 0; i < 20 && !s.frame.includes(strings['chan.rail.setup']); i++) await s.settle();
  if (named(s, 'button', strings['chan.rail']).length > 0) await pressNamed(s, 'button', strings['chan.rail']);
  await pressNamed(s, 'button', strings[`chan.rail.${section}`]);
}
