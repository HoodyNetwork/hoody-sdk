// Vitest: "Show my screen" as a person meets it in the chat input: the menu, the picture that goes nowhere before the press, the two
// kinds of no, the focus afterwards, another chat, a full message, a phone, a browser without the function, and a host that takes
// no pictures. The browser's window and its pictures are played; the rules alone are in showing.test.ts.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useRef, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Composer, type ComposerAttachment, type ComposerProps } from '../agent/Composer';
import agentStrings from '../agent/Conversation.strings.en.json';
import type { BrowserFacts } from './screen';
import type * as ScreenMod from './screen';
import type { Pixels } from './pixels';
import strings from './Show.strings.en.json';

const browser = vi.hoisted(() => ({ facts: {} as BrowserFacts, picks: 0, refuse: '' as '' | 'closed' | 'system', bytes: 10, whole: false }));
vi.mock('./screen', async (orig) => {
  const real = await orig<typeof ScreenMod>();
  return {
    ...real,
    browserFacts: () => browser.facts,
    canvasWith: (p: Pixels) => Object.assign(document.createElement('canvas'), { width: p.width, height: p.height }),
    browserScreen: {
      takePicture: async () => {
        browser.picks++;
        if (browser.refuse) throw real.screenError(browser.refuse);
        return { px: { width: 40, height: 30, data: new Uint8ClampedArray(40 * 30 * 4).fill(200) }, whole: browser.whole };
      },
      paint: { encode: async () => ({ size: browser.bytes, type: 'image/png' }), scale: (p: Pixels) => p },
    },
  };
});

const COMPUTER: BrowserFacts = { share: true, touch: false, platform: 'Linux x86_64' };
const added = vi.fn<(files: readonly File[]) => void>();
const sent = vi.fn();
const place = (o: Partial<{ chat: string; room: number; refused: string }> = {}) => ({ chat: 'one', target: null, computer: 'atlas', room: 4, max: 4, ...o });

/** A host as the Hub's are: it shows a file as a chip, and sends what it holds. */
function Host(o: Partial<ComposerProps>) {
  const [draft, setDraft] = useState('');
  const [atts, setAtts] = useState<ComposerAttachment[]>([]);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  return (
    <Composer
      draft={draft} setDraft={setDraft} inputRef={inputRef} placeholder="Ask anything" max={4000}
      canSend={atts.length > 0} onSend={sent} notes={[]} attachments={atts}
      onAddFiles={(files) => { if (files instanceof Promise) throw new Error('only the terminal hands over a read'); added(files); setAtts((a) => [...a, ...files.map((f) => ({ id: f.name, kind: 'image' as const, name: f.name, meta: '1 KB' }))]); }}
      onRemoveAttachment={() => {}} flash={false} onTyping={() => {}} screenshot={place()}
      {...o}
    />
  );
}

const box = () => screen.getByRole('textbox', { name: agentStrings['agent.composer'] });
const openMenu = (name: string = agentStrings['agent.add']) => { fireEvent.click(screen.getByRole('button', { name })); return within(screen.getByRole('menu')).getAllByRole('menuitem'); };
const press = async (label: string) => { const item = openMenu().find((x) => x.textContent?.includes(label)); await act(async () => { fireEvent.click(item as HTMLElement); }); };
const click = async (name: string) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })); }); };
const dialog = () => screen.findByRole('dialog', { name: strings['way.picture'] });

beforeEach(() => {
  Object.assign(browser, { facts: COMPUTER, picks: 0, refuse: '', bytes: 10, whole: false });
  added.mockReset();
  sent.mockReset();
});

describe('Show my screen', () => {
  it('stands after Upload files; the picture is shown first, a press makes it a chip, and nothing is sent', async () => {
    render(<Host />);
    expect(openMenu().slice(0, 2).map((x) => x.textContent)).toEqual([expect.stringContaining(agentStrings['agent.addUpload']), expect.stringContaining(strings['way.picture'])]);
    await act(async () => { fireEvent.click(screen.getAllByRole('menuitem')[1] as HTMLElement); });
    expect((await dialog()).textContent).toContain(strings['picture.body']);
    expect([browser.picks, added.mock.calls.length]).toEqual([1, 0]);
    await click(strings['picture.use']);
    await waitFor(() => expect(added).toHaveBeenCalledTimes(1));
    expect(within(screen.getByRole('list', { name: agentStrings['agent.attList'] })).getByText(/^screen .*\.png$/)).toBeInTheDocument();
    await waitFor(() => expect(box()).toHaveFocus());
    expect(sent).not.toHaveBeenCalled();
  });

  it('Cancel adds nothing and the focus goes to the message box', async () => {
    render(<Host />);
    await press(strings['way.picture']);
    await dialog();
    await click('Cancel');
    expect(added).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(box()).toHaveFocus());
  });

  it('Cancel, the close button, Escape and leaving the page let the picture go: it never comes back by itself, and nothing is stored', async () => {
    const stored = vi.spyOn(Storage.prototype, 'setItem');
    let r = render(<Host />);
    const ways: (() => Promise<void> | void)[] = [
      () => click('Cancel'),
      async () => { await act(async () => { fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' })); }); },
      () => { fireEvent.keyDown(screen.getByRole('application', { name: strings['picture.alt'] }), { key: 'Escape' }); },
      () => { r.unmount(); r = render(<Host />); },
    ];
    for (const [n, leave] of ways.entries()) {
      await press(strings['way.picture']);
      await dialog();
      await leave();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(screen.queryByRole('application')).toBeNull();
      // One question to the browser for each press: no way out asks again or keeps the old picture for later.
      expect(browser.picks).toBe(n + 1);
    }
    expect([added.mock.calls.length, stored.mock.calls.length]).toEqual([0, 0]);
    stored.mockRestore();
  });

  it("a model that sees no pictures is said on the row and under the picture; the way stays open, because the model can be changed", async () => {
    render(<Host show={{ ...place(), blind: true }} />);
    const row = openMenu()[1] as HTMLElement;
    expect(row.textContent).toContain(strings.blind);
    expect(row).not.toHaveAttribute('aria-disabled', 'true');
    await act(async () => { fireEvent.click(row); });
    expect((await dialog()).textContent).toContain(strings.blind);
    expect(screen.getByRole('button', { name: strings['picture.use'] })).toBeEnabled();
  });

  it("the person's no says nothing and leaves the focus in the message box; the system's no gets one sentence, with the place on a Mac", async () => {
    browser.refuse = 'closed';
    render(<Host />);
    await press(strings['way.picture']);
    expect([screen.queryByRole('dialog'), screen.queryByRole('status')]).toEqual([null, null]);
    await waitFor(() => expect(box()).toHaveFocus());
    browser.refuse = 'system';
    browser.facts = { ...COMPUTER, platform: 'macOS' };
    await press(strings['way.picture']);
    expect(screen.getByText(strings['said.system.mac'])).toBeInTheDocument();
    await click(agentStrings['agent.shot.dismiss']);
    expect(screen.queryByText(strings['said.system.mac'])).toBeNull();
    expect(box()).toHaveFocus();
    browser.facts = COMPUTER;
    await press(strings['way.picture']);
    expect(screen.getByText(strings['said.system'])).toBeInTheDocument();
  });

  it('a picture too large for the chat stays in view, with what to do', async () => {
    browser.bytes = 9e6;
    render(<Host />);
    await press(strings['way.picture']);
    await dialog();
    await click(strings['picture.use']);
    expect(await screen.findByRole('alert')).toHaveTextContent(strings['said.large']);
    expect(added).not.toHaveBeenCalled();
  });

  it('drawn by the keyboard: arrows place a box, Enter uses it, Undo takes it back; Escape first removes the box', async () => {
    browser.whole = true;
    render(<Host />);
    await press(strings['way.picture']);
    await dialog();
    const canvas = screen.getByRole('application', { name: strings['picture.alt'] });
    const undo = () => screen.getByRole('button', { name: strings['picture.undo'] });
    expect(undo()).toBeDisabled();
    expect(screen.getByText(strings['picture.whole'])).toBeInTheDocument();
    fireEvent.keyDown(canvas, { key: 'ArrowRight' });
    expect(screen.getByText('Box: 35% from the left, 40% from the top, 30% wide, 20% high.')).toBeInTheDocument();
    fireEvent.keyDown(canvas, { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(undo()).toBeDisabled();
    fireEvent.keyDown(canvas, { key: 'ArrowRight' });
    fireEvent.keyDown(canvas, { key: 'Enter' });
    expect(undo()).toBeEnabled();
    await click(strings['picture.undo']);
    expect(undo()).toBeDisabled();
  });

  it('another chat closes the picture and adds nothing', async () => {
    const r = render(<Host />);
    await press(strings['way.picture']);
    await dialog();
    r.rerender(<Host screenshot={place({ chat: 'two' })} />);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(added).not.toHaveBeenCalled();
  });

  it('a full message and a chat that takes no files switch it off and say why; one that fills up meanwhile keeps the picture and waits', async () => {
    const r = render(<Host screenshot={place({ room: 0 })} />);
    expect(openMenu()[1]).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('menu').textContent).toContain(strings['off.full']);
    r.unmount();
    const q = render(<Host />);
    await press(strings['way.picture']);
    await dialog();
    q.rerender(<Host screenshot={place({ refused: 'This chat is closed.' })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('This chat is closed.');
    expect(screen.getByRole('button', { name: strings['picture.use'] })).toBeDisabled();
  });

  it('while the chat reads another file the press waits: a picture handed over then would be lost', async () => {
    const here = { chat: 'one', room: 4 };
    const r = render(<Host show={here} />);
    await press(strings['way.picture']);
    await dialog();
    const use = () => screen.getByRole('button', { name: strings['picture.use'] });
    r.rerender(<Host show={{ ...here, busy: true }} />);
    expect(use()).toBeDisabled();
    r.rerender(<Host show={here} />);
    expect(use()).toBeEnabled();
  });
});

describe('where there is no screen to show', () => {
  it('a phone opens its camera or its photos, and what comes is a chip', () => {
    browser.facts = { ...COMPUTER, touch: true };
    const { container } = render(<Host />);
    expect(openMenu().slice(0, 3).map((x) => x.textContent)).toEqual([agentStrings['agent.addUpload'], strings['way.photo'], strings['way.choose']].map((x) => expect.stringContaining(x)));
    const camera = container.querySelector<HTMLInputElement>('input[capture]') as HTMLInputElement;
    expect([camera.accept, camera.multiple]).toEqual(['image/*', false]);
    const opened = vi.spyOn(camera, 'click');
    fireEvent.click(screen.getAllByRole('menuitem')[1] as HTMLElement);
    expect(opened).toHaveBeenCalledTimes(1);
    const photo = new File(['x'], 'IMG_1.jpg', { type: 'image/jpeg' });
    fireEvent.change(camera, { target: { files: [photo] } });
    expect(added).toHaveBeenCalledWith([photo]);
    expect(browser.picks).toBe(0);
  });

  it('a browser without the function says how to paste a screenshot on this system, and never asks', async () => {
    browser.facts = { share: false, touch: false, platform: 'Win32' };
    render(<Host />);
    await press(strings['way.picture']);
    expect((await dialog()).textContent).toContain(strings['paste.windows'] + strings['paste.then']);
    await click(strings['paste.ok']);
    await waitFor(() => expect(box()).toHaveFocus());
    await press(strings['way.picture']);
    fireEvent.keyDown(await dialog(), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect([browser.picks, added.mock.calls.length]).toEqual([0, 0]);
  });
});

describe('the host decides', () => {
  it('one that cannot take a picture, or takes no files, does not offer it', () => {
    const r = render(<Host show={false} screenshot={null} />);
    expect(screen.getByRole('button', { name: agentStrings['agent.attach'] })).toBeInTheDocument();
    r.unmount();
    render(<Host onAddFiles={undefined} />);
    expect(screen.queryByRole('button', { name: agentStrings['agent.add'] })).toBeNull();
  });
  it("a host's own name for the add button stays when it becomes a menu (a Bot's chat)", () => {
    render(<Host attachLabel="Attach files" screenshot={null} show={{ chat: 'bot', room: 1 }} />);
    expect(openMenu('Attach files').map((x) => x.textContent)).toEqual([expect.stringContaining(agentStrings['agent.addUpload']), expect.stringContaining(strings['way.picture'])]);
  });
});
