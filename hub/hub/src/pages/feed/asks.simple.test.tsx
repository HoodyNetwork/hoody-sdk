// A Bot's question that asks for a photo or a file, or sends the person to a page: what the parser keeps of it, what the deck does with
// its files, and what stands on the card.
import { CoreQueryProvider } from '@core';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerBoxProps } from '../bots/links';
import { createDeck, filesDone, verdictOf, type Outgoing, type Press, type Sent } from './deck';
import { createLine } from './line';
import { forgetTyped } from './own';
import { cardOf, feedOf, pageOf } from './parse';
import { CardFiles, FilesPlace } from './parts/CardFiles';
import { OneCard, colourOf, type OneCardProps } from './parts/OneCard';
import places from './parts/CardPlace.strings.en.json';
import strings from './parts/Run.strings.en.json';
import { SAMPLE_MODELS, SampleEngine } from './sampleEngine';
import type { Card } from './types';

/** The box itself has its own test (bots/answerbox.test.tsx): here it has two files, and says what it was given. */
const box = vi.hoisted(() => ({ props: null as unknown, files: [{ id: 'bf_1', name: 'error.jpg' }, { id: 'bf_2', name: 'phone.jpg' }], has: true, stop: vi.fn() }));
vi.mock('../bots/links', async (orig) => {
  const { useImperativeHandle } = await import('react');
  return {
    ...(await orig<object>()),
    AnswerBox: (p: AnswerBoxProps) => {
      box.props = p;
      useImperativeHandle(p.ref, () => ({ sendWith: (go) => box.has && (go(box.files), true), stop: box.stop }));
      return p.stage === 'open' ? <button onClick={() => p.onSend(box.files)}>send the box</button> : null;
    },
  };
});

const raw = (over: Record<string, unknown> = {}) => ({
  id: 'c1', feed: 'f1', bot: 'release-notes', kind: 'question', from: 'bot', title: 'Can you add a photo?', state: 'waiting', can: ['choice', 'own', 'skip', 'ignore'],
  choices: [{ id: 'a', text: 'Use this one' }], wants: 'photo', save_as: 'x', link: '', ...over,
});
const card = (over: Record<string, unknown> = {}): Card => cardOf(raw(over))!;

beforeEach(() => { box.has = true; box.stop.mockClear(); });
afterEach(() => forgetTyped());

describe('what is kept of the question', () => {
  it('names what it asks for, and only a question of a Bot does', () => {
    expect(card().wants).toBe('photo');
    expect(card({ wants: 'file' }).wants).toBe('file');
    expect(card({ wants: 'video' }).wants).toBeUndefined();
    expect(card({ from: 'made' }).wants).toBeUndefined();
  });
  it.each(['javascript:alert(1)', 'data:text/html,x', 'ftp://example.com/', '//example.com', '/account', '/computers?sel=atlas.0123456789ab&tab=storage', '/computers?sel=atlas.0123456789ab&tab=ports&x=1', '/computers?sel=atlas.0123&tab=ports', ''])(
    'takes no link from %s', (link) => { expect(card({ link }).link).toBeUndefined(); });
  it('takes an address of the web, and the page of a computer as the agent writes it', () => {
    expect(card({ link: 'https://example.com/a?b=1' }).link).toEqual({ to: 'web', url: 'https://example.com/a?b=1' });
    expect(card({ link: '/computers?sel=my-box.2.0123456789ab&tab=ports' }).link).toEqual({ to: 'hub', path: '/computers?sel=my-box.2.0123456789ab&tab=ports', computer: 'my-box.2', tab: 'ports' });
  });
  it('reads a folder that can not be read, and a level that does not count', () => {
    const e = new SampleEngine();
    const wire = e.create({ name: 'A', goal: 'b', folder: '/x', models: SAMPLE_MODELS.auto });
    expect(feedOf({ ...wire, unread: null, effort_notes: [] })).not.toMatchObject({ folderUnread: true });
    expect(feedOf({ ...wire, unread: { folder: false, bots: ['b'] } }).folderUnread).toBeUndefined();
    const f = feedOf({ ...wire, unread: { folder: true, bots: [] }, effort_notes: [{ field: 'models.work_effort', asked: 'high', efforts: ['low', 'odd'], message: 'm' }, { field: 'else', asked: 'high' }] });
    expect(f.folderUnread).toBe(true);
    expect(f.levelNotes).toEqual([{ row: 'model', asked: 'high', takes: ['low'] }]);
  });
});

describe('the files of an answer in the deck', () => {
  const started = (answers: Sent[]) => {
    const e = new SampleEngine();
    const wire = e.create({ name: 'A', goal: 'b', folder: '/x', models: SAMPLE_MODELS.auto }) as { id: string };
    const page = { ...pageOf({ revision: 1, feed: feedOf(wire) && wire, cards: [raw({ feed: wire.id })] }) };
    const sent: Outgoing[] = [];
    let n = 0;
    const deck = createDeck({ now: () => 0, newKey: () => `k${++n}`, later: () => () => undefined, ask: async () => ({ ok: false, lost: true }), send: async (out) => { sent.push(out); return answers.shift() ?? { ok: true, card: null, page: null }; } });
    deck.receive(page);
    return { deck, sent, c: page.cards[0]! };
  };
  const press: Press = { kind: 'own', text: 'Here', files: [{ id: 'bf_1', name: 'error.jpg' }], value: 'Here' };

  it.each(['file_gone', 'file_exists', 'no_folder'])('opens the card again after %s, with the words in their field', async (code) => {
    expect(verdictOf(code === 'file_gone' ? 404 : 409, code)).toBe('bring_back');
    const { deck, sent, c } = started([{ ok: false, lost: false, status: 409, code }]);
    deck.post(c, press);
    await waitFor(() => expect(deck.state().unfiled[c.id]).toMatchObject({ why: code }));
    expect(deck.state()).toMatchObject({ given: {}, outbox: [], takeable: null });
    // It is open, so another answer goes out, and nothing is said about the old one.
    expect(deck.post(c, { kind: 'own', text: 'Words only' })).not.toBeNull();
    expect(deck.state().unfiled).toEqual({});
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]!.key).not.toBe(sent[0]!.key);
  });
  it('is not left for later by a page that went on by itself, and is once somebody has read why', async () => {
    const { deck, sent, c } = started([{ ok: false, lost: false, status: 409, code: 'file_exists' }]);
    const line = createLine(deck);
    line.open();
    line.sees(0);
    deck.post(c, press);
    line.sees(1);
    await waitFor(() => expect(deck.state().unfiled[c.id]).toBeDefined());
    line.rests(1);
    expect(sent.map((x) => x.type === 'answer' && x.press.kind)).toEqual(['own']);
    expect(deck.state().unfiled[c.id]).toMatchObject({ why: 'file_exists' });
    // Back on it, and on again: that is somebody going past it.
    line.rests(0);
    line.rests(1);
    await waitFor(() => expect(sent.map((x) => x.type === 'answer' && x.press.kind)).toEqual(['own', 'skip']));
  });
  it('is done with the files only when the answer is there and Undo is over', async () => {
    const { deck, c } = started([]);
    const key = deck.post(c, press)!;
    expect(filesDone(deck.state(), c.id)).toBe(false);
    await waitFor(() => expect(deck.state().outbox).toEqual([]));
    expect(filesDone(deck.state(), c.id)).toBe(deck.state().takeable?.key !== key);
    deck.flush();
    expect(filesDone(deck.state(), c.id)).toBe(true);
    const refused = started([{ ok: false, lost: false, status: 409, code: 'file_exists' }]);
    refused.deck.post(refused.c, press);
    await waitFor(() => expect(refused.deck.state().unfiled[refused.c.id]?.files).toEqual(['error.jpg']));
    expect(filesDone(refused.deck.state(), refused.c.id)).toBe(false);
    // Words alone were the answer in the end.
    refused.deck.post(refused.c, { kind: 'own', text: 'Words only' });
    await waitFor(() => expect(refused.deck.state().outbox).toEqual([]));
    refused.deck.flush();
    expect(filesDone(refused.deck.state(), refused.c.id)).toBe(true);
  });
  it('wants the files again after an Undo, also on a card that had been ignored before', () => {
    const { deck, c } = started([]);
    deck.takeBack(deck.post(c, press)!);
    expect(filesDone(deck.state(), c.id)).toBe(false);
    deck.post(c, { kind: 'ignore' });
    const key = deck.post(c, press);
    expect(key).not.toBeNull();
    deck.takeBack(key!);
    expect(deck.state().given[c.id]?.press.kind).toBe('ignore');
    expect(filesDone(deck.state(), c.id)).toBe(false);
  });
  it('keeps the files with an answer that was lost, under its key', async () => {
    const { deck, c } = started([{ ok: false, lost: true }]);
    deck.post(c, press);
    await waitFor(() => expect(deck.state().connected).toBe(false));
    expect(deck.state().outbox).toMatchObject([{ key: 'k1', press: { files: [{ id: 'bf_1' }] } }]);
  });
});

describe('the card', () => {
  const draw = (c: Card, over: Partial<OneCardProps> = {}) => {
    const onPress = vi.fn<OneCardProps['onPress']>(() => true);
    const props: OneCardProps = {
      card: c, bot: 'Release notes', noMark: false, given: undefined, gone: false, isBack: false, about: '', made: undefined, off: false, isNear: true, isHere: true, opened: 0,
      onStay: vi.fn(), onPress, onNext: vi.fn(), onIgnore: vi.fn(), onLook: vi.fn(), onChat: undefined, ...over,
    };
    const at = (p: OneCardProps) => <CoreQueryProvider><FilesPlace value={{ botKey: (b) => `c~r~${b}`, folder: '/x' }}><OneCard {...p} /></FilesPlace></CoreQueryProvider>;
    const view = render(at(props));
    return { onPress, again: (more: Partial<OneCardProps>) => view.rerender(at({ ...props, ...more })) };
  };

  it('has the box from the start, for that Bot and that question, and no second way to write', async () => {
    draw(card());
    await screen.findByText('send the box');
    expect(box.props).toMatchObject({ botKey: 'c~r~release-notes', place: 'c1', wants: 'photo', stage: 'open', label: strings['card.withPhoto'] });
    expect(screen.queryByRole('button', { name: strings['card.own'] })).toBeNull();
  });
  it('sends the files without a word, and says their names', async () => {
    const { onPress } = draw(card());
    fireEvent.click(await screen.findByText('send the box'));
    expect(onPress).toHaveBeenCalledExactlyOnceWith({ kind: 'own', files: box.files, value: 'error.jpg, phone.jpg' }, true);
  });
  it('takes the files along with one of the answers, once', async () => {
    const { onPress } = draw(card());
    await screen.findByText('send the box');
    fireEvent.click(screen.getByRole('button', { name: /Use this one/ }));
    expect(onPress).toHaveBeenCalledExactlyOnceWith({ kind: 'choice', choice: 'a', value: 'Use this one', files: box.files }, true);
  });
  it('takes no press on an answer before the card has stood for a moment, so the second half of a double click sends nothing', async () => {
    let stands = false;
    const { onPress } = draw(card(), { stands: () => stands });
    await screen.findByText('send the box');
    fireEvent.click(screen.getByRole('button', { name: /Use this one/ }));
    expect(onPress).not.toHaveBeenCalled();
    stands = true;
    fireEvent.click(screen.getByRole('button', { name: /Use this one/ }));
    expect(onPress).toHaveBeenCalledOnce();
  });
  it('sends the answer alone where no file stands', async () => {
    box.has = false;
    const { onPress } = draw(card());
    await screen.findByText('send the box');
    fireEvent.click(screen.getByRole('button', { name: /Use this one/ }));
    expect(onPress).toHaveBeenCalledExactlyOnceWith({ kind: 'choice', choice: 'a', value: 'Use this one' });
  });
  it('keeps the box while the answer can be taken back, and lets go of it after', async () => {
    const { again } = draw(card());
    await screen.findByText('send the box');
    const given = { key: 'k', card: card(), press: { kind: 'choice' as const, choice: 'a', files: box.files }, stands: 'taken' as const };
    again({ given, canUndo: true });
    expect(box.props).toMatchObject({ stage: 'sent' });
    expect(screen.getByText('With it: error.jpg, phone.jpg')).toBeTruthy();
    again({ given, canUndo: false });
    expect(box.props).toMatchObject({ stage: 'over' });
  });
  it('sends nothing without words and files', async () => {
    const files = box.files;
    box.files = [];
    const { onPress } = draw(card());
    fireEvent.click(await screen.findByText('send the box'));
    box.files = files;
    expect(onPress).not.toHaveBeenCalled();
  });
  it('offers its answers only while no words stand there, for a press would leave them behind', async () => {
    draw(card());
    await screen.findByText('send the box');
    const write = (v: string) => act(() => (box.props as AnswerBoxProps).onText(v));
    write('The left one');
    expect(screen.queryByRole('button', { name: /Use this one/ })).toBeNull();
    write('');
    expect(screen.getByRole('button', { name: /Use this one/ })).toBeTruthy();
  });
  it('ends what is on its way when the question is ignored', async () => {
    const { again } = draw(card());
    await screen.findByText('send the box');
    expect(box.stop).not.toHaveBeenCalled();
    again({ given: { key: 'k', card: card(), press: { kind: 'ignore' }, stands: 'taken' } });
    expect(box.stop).toHaveBeenCalled();
  });
  it('never calls a computer by the bare word the agent writes for one', () => {
    draw(card({ wants: undefined, link: '/computers?sel=computer.0123456789ab&tab=permissions' }));
    expect(screen.getByRole('link', { name: 'Open the permissions of a computer' })).toBeTruthy();
  });
  it('says why the files are missing', async () => {
    draw(card(), { unfiled: { key: 'k1', card: card(), why: 'file_gone', files: ['error.jpg'] } });
    expect(await screen.findByText(strings['card.file_gone'])).toBeTruthy();
  });
  it('shows the colour beside a code, and beside nothing that only looks like one', () => {
    const of = (...texts: string[]) => texts.map((text) => colourOf(text, texts.map((x) => ({ text: x }))));
    expect(of('0B3D91', '1B3A6B', '264280')).toEqual(['#0B3D91', '#1B3A6B', '#264280']);
    expect(of('Navy #0b3d91', 'Another one')).toEqual(['#0b3d91', undefined]);
    expect(of('100000', '200000')).toEqual([undefined, undefined]);
    expect(of('facade', 'A plain wall')).toEqual([undefined, undefined]);
  });
  it('is a card like any other where nothing is asked for', () => {
    draw(card({ wants: '' }));
    expect(screen.queryByText('send the box')).toBeNull();
    expect(screen.getByRole('button', { name: strings['card.own'] })).toBeTruthy();
  });
  it('shows the whole address and opens it in a new tab', () => {
    const url = 'https://example.com/login/device?from=my-cli';
    draw(card({ wants: '', link: url }));
    const link = screen.getByRole('link', { name: new RegExp('example.com/login/device') });
    expect(link.getAttribute('href')).toBe(url);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(link.textContent).toContain(url);
  });
  it('shows the host of an address with a long id in it, and all of it when asked', () => {
    const url = 'https://example.com/commit/0123456789abcdef0123456789abcdef01234567';
    draw(card({ wants: '', link: url }));
    expect(screen.getByRole('button', { name: /example\.com/ }).textContent).not.toContain('0123456789');
    fireEvent.click(screen.getByRole('button', { name: places['place.whole'] }));
    expect(screen.getByRole('button', { name: /example\.com/ }).textContent).toContain(url);
  });
  it('shows no markup of the question as markup', () => {
    draw(card({ wants: '', title: '<img src=x onerror=1>', body: '<a href="https://example.com">here</a>' }));
    const all = screen.getByRole('group', { name: /img/ });
    expect(all.querySelector('img, a')).toBeNull();
    expect(within(all).getByText(/<a href/)).toBeTruthy();
  });
  it('asks for words alone where the Bot is not known here', () => {
    render(<CardFiles card={card()} wants="photo" stage="open" text="" max={10} onText={vi.fn()} onSend={vi.fn()} />);
    expect(screen.getByRole('textbox', { name: strings['card.withPhoto'] })).toBeTruthy();
  });
});
