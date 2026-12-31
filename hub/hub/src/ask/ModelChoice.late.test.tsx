// The sign-in's terminal under a message that waits for a plan comes with the Board's files. When they do not arrive, only this spot says
// so: the frame, the message's row and what is typed stay, and Try again asks for the file again.
// drawn: which part an error boundary replaces, and that the row beside it stays, exists only in a drawn tree
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentType } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore, chooseComputer, fixtureWorld, plan } from '@core';
import kit from '@kit/strings.en.json';
import { ShellBoundaries } from '../shell/shellBoundary';
import type * as C from './conv';
import type { AskEngine } from './engine';
import { PlanRow } from './ModelChoice';
import strings from './strings.en.json';

const file = vi.hoisted(() => ({ there: false, asked: 0 }));
// The sign-in with its details open: only the terminal it draws matters here.
vi.mock('@kit', async (real) => ({ ...(await real<object>()), PlanWindow: ({ screen: Terminal }: { screen: ComponentType<{ term: number; target: object; title: string }> }) => <Terminal term={1} target={{}} title="Sign-in" /> }));
vi.mock('../pages/board/links', () => {
  file.asked += 1;
  if (!file.there) throw new TypeError('Failed to fetch dynamically imported module: http://hub.test/assets/links-1.js');
  return { PlanScreen: () => <p>The terminal</p> };
});

const atlas = fixtureWorld.computers[0]!;
const REALM = fixtureWorld.realms[0]!.id;
const eng = { slot: { account: 'acc-1', name: 'atlas', project: atlas.project_id, computer: atlas.id, server: atlas.server_name, realm: REALM }, realmUsed: REALM, resend: vi.fn(), hasOwnChoices: () => false } as unknown as AskEngine;
const msg = { id: 'm1', state: 'notSent', text: 'Hello', reason: 'ask.planOut.claude' } as unknown as C.UserMsg;

describe('the terminal of a sign-in in the dock, when its file does not arrive', () => {
  beforeEach(() => {
    file.there = false;
    file.asked = 0;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    bootFixtureCore({ rules: [] });
    chooseComputer(atlas);
  });
  afterEach(() => { cleanup(); plan.endPlanJobs(); vi.restoreAllMocks(); });

  it('the frame, the row and the typed words stay, and Try again brings it', async () => {
    render(<ShellBoundaries themed={null} page={<p>The page alone</p>} full={() => <><nav>Menu</nav><PlanRow msg={msg} eng={eng} member="claude" /><textarea aria-label="Message" /></>} />);
    const box = screen.getByLabelText<HTMLTextAreaElement>('Message');
    fireEvent.change(box, { target: { value: 'half a sentence' } });
    await waitFor(() => expect(file.asked).toBeGreaterThan(0));
    const again = await screen.findByRole('button', { name: kit['action.retry'] });
    expect(document.querySelector('[data-hub-bare]')).toBeNull();
    expect(screen.getByText('Menu')).toBeVisible();
    expect(screen.getByText(strings['ask.notSent'])).toBeVisible();
    const before = file.asked;
    file.there = true;
    await act(async () => { fireEvent.click(again); });
    expect(await screen.findByText('The terminal')).toBeVisible();
    expect(file.asked).toBeGreaterThan(before);
    expect(screen.getByLabelText('Message')).toBe(box);
    expect(box.value).toBe('half a sentence');
  });
});
