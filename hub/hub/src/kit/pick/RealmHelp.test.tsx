// Vitest: the "?" beside Realms says what a realm is, and only what is true where it stands: what choosing one does for a computer
// or a key, and what happens with none chosen where that is allowed.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen, userEvent } from '@app/testing';
import { RealmHelp, type RealmHelpProps } from './RealmHelp';
import strings from './strings.en.json';

afterEach(cleanup);
const inRealm = strings['realm.noneIn'].replace('{{realm}}', 'Lab');
const LINES = [strings['realm.forComputer'], strings['realm.forKey'], strings['realm.noneAll'], inRealm];

describe('RealmHelp', () => {
  it.each<[string, RealmHelpProps, string[]]>([
    ['alone', {}, []],
    ['a key', { about: 'key' }, [strings['realm.forKey']]],
    ['a computer that needs one', { about: 'computer' }, [strings['realm.forComputer']]],
    ['a computer in no realm', { about: 'computer', none: '' }, [strings['realm.forComputer'], strings['realm.noneAll']]],
    ['a computer made in a realm', { about: 'computer', none: 'Lab' }, [strings['realm.forComputer'], inRealm]],
  ])('%s', async (_name, props, said) => {
    const router = createRouter({
      routeTree: createRootRoute({ component: () => <RealmHelp {...props} /> }),
      history: createMemoryHistory({ initialEntries: ['/'] }),
    });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    await userEvent.click(await screen.findByRole('button', { name: strings['realm.help'] }));
    const box = await screen.findByRole('dialog', { name: strings['realm.help'] });
    for (const k of ['pr.projectIs', 'pr.realmIs', 'pr.each'] as const) expect(box).toHaveTextContent(strings[k]);
    for (const line of LINES) {
      if (said.includes(line)) expect(box).toHaveTextContent(line);
      else expect(box).not.toHaveTextContent(line);
    }
  });
});
