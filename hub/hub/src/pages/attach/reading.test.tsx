// Vitest: a window of the add menu tells its host when a read begins and when it is over: once, whether it ends by itself or the window
// is taken away in the middle of it (`gone`). From a URL… does so with the page's host and path, never its query.
// drawn: a window that is taken away in the middle of its read can only be tried with the window on the page
import type { Target } from '@core';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import strings from './Attach.strings.en.json';
import type * as AttachUrl from './attachUrl';
import { AttachUrlDialog } from './AttachUrlDialog';
import { useReading } from './reading';

const page = vi.hoisted(() => ({ answer: null as null | ((r: AttachUrl.UrlRead) => void) }));
vi.mock('./attachUrl', async (orig) => ({
  ...(await orig<typeof AttachUrl>()),
  readUrl: () => new Promise<AttachUrl.UrlRead>((ok) => { page.answer = ok; }),
}));

const told: string[] = [];
const onReading = (names: readonly string[]) => {
  told.push(`begin ${names.join(', ')}`);
  return (gone?: boolean) => { told.push(gone ? 'gone' : 'end'); };
};
beforeEach(() => { told.length = 0; page.answer = null; });

describe('one window\'s reads', () => {
  it('ends once, and leaving after that says nothing more', () => {
    const h = renderHook(() => useReading(onReading));
    h.result.current.begin(['a.txt', 'b.txt']);
    h.result.current.end();
    h.result.current.end();
    h.unmount();
    expect(told).toEqual(['begin a.txt, b.txt', 'end']);
  });
  it('is gone when the window is taken away before the end', () => {
    const h = renderHook(() => useReading(onReading));
    h.result.current.begin(['a.txt']);
    h.unmount();
    expect(told).toEqual(['begin a.txt', 'gone']);
  });
  it('needs no host (the AI chat)', () => {
    const h = renderHook(() => useReading(undefined));
    h.result.current.begin(['a.txt']);
    h.result.current.end();
    h.unmount();
    expect(told).toEqual([]);
  });
});

describe('From a URL…', () => {
  const target = { container: { id: 'c1', server_name: 'node' }, project: { id: 'p1' } } as unknown as Target;
  const open = () => {
    const onAdd = vi.fn();
    const view = render(<AttachUrlDialog target={target} onAdd={onAdd} onReading={onReading} onClose={() => undefined} />);
    fireEvent.change(screen.getByRole('textbox', { name: strings['conv.add.url.address'] }), { target: { value: 'https://example.com/docs/a?key=abc' } });
    return { onAdd, view };
  };
  const press = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: strings['conv.add.attach'] })); });
  it('a page that fails to load is over, and its query is told to nobody', async () => {
    open();
    await press();
    await act(async () => { page.answer!({ ok: false, why: 'status', status: 404 }); });
    expect(told).toEqual(['begin example.com/docs/a', 'end']);
  });
  it('taken away while it reads: gone, and nothing is added when the page answers after all', async () => {
    const { onAdd, view } = open();
    await press();
    view.unmount();
    await act(async () => { page.answer!({ ok: false, why: 'status', status: 404 }); });
    expect(told).toEqual(['begin example.com/docs/a', 'gone']);
    expect(onAdd).not.toHaveBeenCalled();
  });
});
