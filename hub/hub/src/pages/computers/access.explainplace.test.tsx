// The list's "Ask the Agent" stands in the "..." of the page's head and opens the kit's drawer; how a question went shows in
// that drawer, never in the page under it.
import { afterEach, describe, expect, it } from 'vitest';
import { dropAskDraft, useAskDock } from '@kit/ask';
import { act, renderHook, renderPage, screen, userEvent, within } from '@app/testing';
import ask from '@kit/widgets/AskAgent.strings.en.json';
import { computers, resetAccess } from './fixtures';
import page from './page';
import { resetAccessAsks } from './parts/AccessDrawer';
import strings from './strings.en.json';

const settle = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

/** The list's Ask the Agent: an entry in the "..." of the page's head. */
async function openAsk() {
  // The entry is about the computers of the list: it is there once they are.
  await screen.findByRole('link', { name: computers[0]!.name }, { timeout: 30000 });
  await userEvent.click(await screen.findByRole('button', { name: strings['head.more'] }, { timeout: 30000 }));
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(strings['head.askAccess']) }, { timeout: 8000 }));
  return screen.findByRole('dialog');
}

describe('computers list: where Ask the Agent says how it went', () => {
  afterEach(() => {
    act(() => dropAskDraft());
    resetAccess();
    resetAccessAsks();
  });

  it('the outcome shows in the drawer it opens, not in the page', async () => {
    await renderPage(page);
    const dock = renderHook(() => useAskDock()).result;
    const d = await openAsk();
    await userEvent.click(within(d).getByRole('button', { name: ask['aa.explain'] }));
    let taken: ReturnType<ReturnType<typeof useAskDock>['takeDraft']>;
    for (let n = 0; n < 80 && !dock.current.draft; n++) await settle(50);
    act(() => { taken = dock.current.takeDraft(); });
    act(() => taken?.onStart?.('unknown'));
    const note = await within(d).findByText(ask['aa.unknown']);
    expect(note.closest('main')).toBeNull();
    expect(screen.getAllByText(ask['aa.unknown'])).toHaveLength(1);
  }, 60000);
});
