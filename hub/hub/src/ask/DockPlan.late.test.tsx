// The way on in the dock (PlanEnded) comes as a file of its own. When that file does not arrive, only this spot says so: the frame, the
// page and what is typed stay, and Try again asks for the file again.
// drawn: which part an error boundary replaces, and that a typed text outlives it, exists only in a drawn tree
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { agent, bootFixtureCore, chooseComputer, fixtureWorld } from '@core';
import type { ConvSnapshot, SignInTurn } from '@kit';
import kit from '@kit/strings.en.json';
import { ShellBoundaries } from '../shell/shellBoundary';
import { useDockSignIn } from './DockPlan';
import type { AskEngine } from './engine';

const file = vi.hoisted(() => ({ there: false, asked: 0 }));
vi.mock('@kit/agent/source', async (real) => ({ ...(await real<object>()), signInKeyOf: () => 'claude' }));
vi.mock('../pages/ai/parts/PlanEnded', () => {
  file.asked += 1;
  if (!file.there) throw new TypeError('Failed to fetch dynamically imported module: http://hub.test/assets/PlanEnded-1.js');
  return { PlanEnded: () => <p>Sign in again</p> };
});

const atlas = fixtureWorld.computers[0]!;
const REALM = fixtureWorld.realms[0]!.id;
const eng = { slot: { account: 'acc-1', name: 'atlas', project: atlas.project_id, computer: atlas.id, server: atlas.server_name, realm: REALM }, realmUsed: REALM, plans: () => Promise.reject(new Error('unused')) } as unknown as AskEngine;
const snap = { blocks: [] } as unknown as ConvSnapshot;

function Turn() {
  const draw = useDockSignIn(eng, 's-plan', snap, () => undefined, null);
  return <>{draw?.({} as SignInTurn)}</>;
}

describe('the way on in the dock, when its file does not arrive', () => {
  beforeEach(() => {
    file.there = false;
    file.asked = 0;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    bootFixtureCore({ rules: [] });
    chooseComputer(atlas);
    vi.spyOn(agent, 'readLive').mockResolvedValue({ stale: false, live: { fixed: { backend: 'claude_code' }, model: 'claude-opus-5-6' } } as never);
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('the frame, the page and the typed words stay, and Try again brings it', async () => {
    render(<ShellBoundaries themed={null} page={<p>The page alone</p>} full={() => <><nav>Menu</nav><Turn /><textarea aria-label="Message" /></>} />);
    const box = screen.getByLabelText<HTMLTextAreaElement>('Message');
    fireEvent.change(box, { target: { value: 'half a sentence' } });
    await waitFor(() => expect(file.asked).toBeGreaterThan(0));
    const again = await screen.findByRole('button', { name: kit['action.retry'] });
    expect(document.querySelector('[data-hub-bare]')).toBeNull();
    expect(screen.getByText('Menu')).toBeVisible();
    const before = file.asked;
    file.there = true;
    await act(async () => { fireEvent.click(again); });
    expect(await screen.findByText('Sign in again')).toBeVisible();
    expect(file.asked).toBeGreaterThan(before);
    expect(screen.getByLabelText('Message')).toBe(box);
    expect(box.value).toBe('half a sentence');
  });
});
